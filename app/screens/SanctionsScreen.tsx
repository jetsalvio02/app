"use client"

import { Ionicons } from "@expo/vector-icons"
import { useFocusEffect, useNavigation, useRoute, type NavigationProp } from "@react-navigation/native"
import { format } from "date-fns"
import { collection, doc, DocumentSnapshot, getDoc, getDocs, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore"
import { useCallback, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { auth, db } from "../../src/firebase/config"
import type { AttendanceRecord, DrawerStackParamList, UserType, ViewingStudent } from "../../src/navigation/types"

const { width: screenWidth } = Dimensions.get("window")
const isIOS = Platform.OS === "ios"
const isAndroid = Platform.OS === "android"
const isWeb = Platform.OS === "web"

const scale = (size: number) => {
  const baseWidth = 375
  const scaleFactor = screenWidth / baseWidth

  // Cap scaling for larger screens (web/tablet)
  if (screenWidth > 768) {
    // For tablets and desktop, use a gentler scale
    const maxScale = 1.2
    return size * Math.min(scaleFactor * 0.7, maxScale)
  } else if (screenWidth > 480) {
    // For larger phones, moderate scaling
    return size * Math.min(scaleFactor, 1.3)
  }

  // For mobile, use normal scaling
  return size * scaleFactor
}

const scaleFont = (size: number) => {
  if (screenWidth > 768) {
    // Desktop/tablet: use fixed sizes
    return size
  } else if (screenWidth > 480) {
    // Large phones: moderate scaling
    return size * 1.1
  }
  return size
}

const getContainerWidth = () => {
  if (isWeb && screenWidth > 1024) {
    return 1024 // Max width for desktop
  }
  return screenWidth
}

interface SanctionLevel {
  level: number
  name: string
  description: string
  color: string
  icon: string
  minAbsences: number
  maxAbsences: number
  actions: string[]
}

interface SanctionRecord {
  id: string
  studentId: string
  sanctionLevel: number
  sanctionName: string
  reason: string
  dateIssued: Date
  status: "active" | "resolved" | "appealed"
  issuedBy: string
}

interface AttendanceStats {
  totalAbsent: number
}

interface PaymentOption {
  absences: number
  amount: number
  communityServiceHours: number
}

type StudentDesignation = "Regular" | "Working" | "Parenting" | "PWD"

const regularPenalties: PaymentOption[] = [
  { absences: 1, amount: 25, communityServiceHours: 1 },
  { absences: 2, amount: 35, communityServiceHours: 1.5 },
  { absences: 3, amount: 45, communityServiceHours: 2 },
  { absences: 4, amount: 55, communityServiceHours: 2.5 },
  { absences: 5, amount: 65, communityServiceHours: 3 },
  { absences: 6, amount: 80, communityServiceHours: 3.5 },
  { absences: 7, amount: 90, communityServiceHours: 4 },
  { absences: 8, amount: 100, communityServiceHours: 4.5 },
  { absences: 9, amount: 130, communityServiceHours: 5 },
  { absences: 10, amount: 150, communityServiceHours: 5.5 },
  { absences: 11, amount: 200, communityServiceHours: 6 }, // 11 above
]

const workingPenalties: PaymentOption[] = [
  { absences: 1, amount: 15, communityServiceHours: 1 },
  { absences: 2, amount: 25, communityServiceHours: 1.5 },
  { absences: 3, amount: 35, communityServiceHours: 2 },
  { absences: 4, amount: 45, communityServiceHours: 2.5 },
  { absences: 5, amount: 55, communityServiceHours: 3 },
  { absences: 6, amount: 65, communityServiceHours: 3.5 },
  { absences: 7, amount: 75, communityServiceHours: 4 },
  { absences: 8, amount: 85, communityServiceHours: 4.5 },
  { absences: 9, amount: 95, communityServiceHours: 5 },
  { absences: 10, amount: 105, communityServiceHours: 5.5 },
  { absences: 11, amount: 150, communityServiceHours: 6 }, // 11 above
]

const parentingPenalties: PaymentOption[] = [
  { absences: 1, amount: 15, communityServiceHours: 1 },
  { absences: 2, amount: 25, communityServiceHours: 1.5 },
  { absences: 3, amount: 35, communityServiceHours: 2 },
  { absences: 4, amount: 45, communityServiceHours: 2.5 },
  { absences: 5, amount: 55, communityServiceHours: 3 },
  { absences: 6, amount: 65, communityServiceHours: 3.5 },
  { absences: 7, amount: 75, communityServiceHours: 4 },
  { absences: 8, amount: 85, communityServiceHours: 4.5 },
  { absences: 9, amount: 95, communityServiceHours: 5 },
  { absences: 10, amount: 105, communityServiceHours: 5.5 },
  { absences: 11, amount: 150, communityServiceHours: 6 }, // 11 above
]

const pwdPenalties: PaymentOption[] = [
  { absences: 1, amount: 15, communityServiceHours: 1 },
  { absences: 2, amount: 25, communityServiceHours: 1.5 },
  { absences: 3, amount: 35, communityServiceHours: 2 },
  { absences: 4, amount: 45, communityServiceHours: 2.5 },
  { absences: 5, amount: 55, communityServiceHours: 3 },
  { absences: 6, amount: 65, communityServiceHours: 3.5 },
  { absences: 7, amount: 75, communityServiceHours: 4 },
  { absences: 8, amount: 85, communityServiceHours: 4.5 },
  { absences: 9, amount: 95, communityServiceHours: 5 },
  { absences: 10, amount: 105, communityServiceHours: 5.5 },
  { absences: 11, amount: 150, communityServiceHours: 6 }, // 11 above
]

const getPenaltiesForDesignation = (designation: StudentDesignation): PaymentOption[] => {
  switch (designation) {
    case "Regular":
      return regularPenalties
    case "Working":
      return workingPenalties
    case "Parenting":
      return parentingPenalties
    case "PWD":
      return pwdPenalties
    default:
      return regularPenalties
  }
}

const safeConvertToDate = (dateValue: any): Date => {
  try {
    if (dateValue instanceof Date) {
      return dateValue
    }

    if (dateValue && typeof dateValue.toDate === "function") {
      return dateValue.toDate()
    }

    if (dateValue && typeof dateValue.seconds === "number") {
      return new Date(dateValue.seconds * 1000)
    }

    if (typeof dateValue === "string") {
      const parsed = new Date(dateValue)
      if (!isNaN(parsed.getTime())) {
        return parsed
      }
    }

    if (typeof dateValue === "number") {
      return new Date(dateValue)
    }

    console.warn("Unable to parse date value:", dateValue, "Using current date as fallback")
    return new Date()
  } catch (error) {
    console.error("Error converting date:", error, "Date value:", dateValue)
    return new Date()
  }
}

const SanctionsScreen = () => {
  const navigation = useNavigation<NavigationProp<DrawerStackParamList>>()
  const route = useRoute()

  console.log("🔍 SanctionsScreen - Full route object:", route)
  console.log("🔍 SanctionsScreen - Route name:", route.name)
  console.log("🔍 SanctionsScreen - Route key:", route.key)
  console.log("🔍 SanctionsScreen - Raw route params:", route.params)

  const viewingStudent = (route.params as any)?.viewingStudent as ViewingStudent | undefined
  const isAdminView = !!viewingStudent

  console.log("🔍 SanctionsScreen received route params:", route.params)
  console.log("👤 ViewingStudent data:", viewingStudent)
  console.log("🔒 Is Admin View:", isAdminView)

  console.log("📋 Student being processed:", {
    studentId: viewingStudent?.studentId || "NO_STUDENT_ID",
    fullName: viewingStudent?.fullName || "NO_FULL_NAME",
    department: viewingStudent?.department || "NO_DEPARTMENT",
  })

  const [sanctionHistory, setSanctionHistory] = useState<SanctionRecord[]>([])
  const [attendanceRecords, setAttendanceRecords] = useState<AttendanceRecord[]>([])
  const [userInfo, setUserInfo] = useState<UserType | null>(null)
  const [currentUser, setCurrentUser] = useState<UserType | null>(null)
  const [loading, setLoading] = useState(true)
  const [attendanceStats, setAttendanceStats] = useState<AttendanceStats>({
    totalAbsent: 0,
  })
  const [userDesignation, setUserDesignation] = useState<StudentDesignation>("Regular")
  const [selectedDesignation, setSelectedDesignation] = useState<StudentDesignation>("Regular")
  const [updatingDesignation, setUpdatingDesignation] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    setSelectedDesignation(userDesignation)
  }, [userDesignation])

  useEffect(() => {
    if (!userId) return

    const unsubscribe = onSnapshot(doc(db, "users", userId), (docSnap: DocumentSnapshot) => {
      if (docSnap.exists()) {
        const data = docSnap.data()
        if (data.designation) {
          const desig = data.designation.toLowerCase()
          if (desig === "regular" || desig === "working" || desig === "parenting" || desig === "pwd") {
            const newDesignation = (desig.charAt(0).toUpperCase() + desig.slice(1)) as StudentDesignation
            setUserDesignation(newDesignation)
          }
        }
      }
    })

    return unsubscribe
  }, [userId])

  const updateUserDesignation = async (newDesignation: StudentDesignation) => {
    try {
      setUpdatingDesignation(true)
      const studentId = isAdminView ? viewingStudent?.studentId : currentUser?.studentId
      if (!studentId) {
        Alert.alert("Error", "Unable to identify student.")
        return
      }

      // Query user document by studentId field
      const q = query(collection(db, "users"), where("studentId", "==", studentId))
      const querySnapshot = await getDocs(q)
      if (querySnapshot.empty) {
        Alert.alert("Error", "User document not found.")
        return
      }
      const userDoc = querySnapshot.docs[0]
      const userDocRef = doc(db, "users", userDoc.id)

      await updateDoc(userDocRef, {
        designation: newDesignation.toLowerCase(),
      })

      setUserDesignation(newDesignation)
      console.log(`✅ Updated designation to ${newDesignation} for student ${studentId}`)
    } catch (error) {
      console.error("❌ Error updating designation:", error)
      Alert.alert("Error", "Failed to update designation.")
    } finally {
      setUpdatingDesignation(false)
    }
  }

  const handleDesignationChange = async (designation: StudentDesignation) => {
    setSelectedDesignation(designation)
    setUserDesignation(designation) // Update immediately for instant UI feedback
    await updateUserDesignation(designation)
  }

  useEffect(() => {
    console.log("🔄 Route params changed, resetting state...")
    setLoading(true)
    setSanctionHistory([])
    setAttendanceRecords([])
    setUserInfo(null)
    setAttendanceStats({
      totalAbsent: 0,
    })
  }, [route.params])

  useFocusEffect(
    useCallback(() => {
      console.log("🔄 Screen focused, fetching user data...")
      fetchUserData()
    }, [viewingStudent?.studentId, isAdminView]),
  )

  useEffect(() => {
    console.log("🔄 ViewingStudent changed:", viewingStudent)
    console.log("🔄 IsAdminView changed:", isAdminView)
    if (viewingStudent) {
      console.log("🔄 New student data:", {
        fullName: viewingStudent.fullName,
        studentId: viewingStudent.studentId,
        department: viewingStudent.department,
      })
      fetchUserData()
    }
  }, [viewingStudent])

  const fetchUserData = async () => {
    try {
      console.log("🔄 fetchUserData called - isAdminView:", isAdminView, "viewingStudent:", viewingStudent?.fullName)

      const currentAuthUser = auth.currentUser
      if (!currentAuthUser) {
        Alert.alert("Error", "User not authenticated.")
        navigation.goBack()
        return
      }

      const currentUserRef = doc(db, "users", currentAuthUser.uid)
      const currentUserSnap = await getDoc(currentUserRef)
      if (!currentUserSnap.exists()) {
        Alert.alert("Error", "User profile not found.")
        navigation.goBack()
        return
      }

      const currentUserData = currentUserSnap.data() as UserType
      setCurrentUser(currentUserData)
      console.log("👤 Current user loaded:", currentUserData.fullName, currentUserData.studentId)

      if (isAdminView && viewingStudent) {
        console.log("📋 Setting up admin view for student:", viewingStudent.fullName, viewingStudent.studentId)
        console.log("📋 ViewingStudent full data:", viewingStudent)

        // Fetch designation from Firestore for viewingStudent
        // Query user document by studentId field
        const q = query(collection(db, "users"), where("studentId", "==", viewingStudent.studentId))
        const querySnapshot = await getDocs(q)
        let designationFromFirestore: StudentDesignation = "Regular"
        if (!querySnapshot.empty) {
          const studentData = querySnapshot.docs[0].data()
          if (studentData.designation) {
            const desig = studentData.designation.toLowerCase()
            if (desig === "regular" || desig === "working" || desig === "parenting" || desig === "pwd") {
              designationFromFirestore = (desig.charAt(0).toUpperCase() + desig.slice(1)) as StudentDesignation
            }
          }
        }
        setUserDesignation(designationFromFirestore)

        const studentUserInfo = {
          id: viewingStudent.studentId,
          uid: viewingStudent.studentId,
          fullName: viewingStudent.fullName,
          studentId: viewingStudent.studentId,
          email: "",
          department: viewingStudent.department,
          course: viewingStudent.course || "",
          year: viewingStudent.year || "",
          section: viewingStudent.section || "",
          isAdmin: false,
          role: "user" as const,
        }

        console.log("📋 Setting userInfo to:", studentUserInfo)
        setUserInfo(studentUserInfo)
        setUserId(viewingStudent.studentId)
        console.log("📊 About to fetch attendance for studentId:", viewingStudent.studentId)
        await fetchAttendanceRecords(viewingStudent.studentId)
        await fetchSanctionHistory(viewingStudent.studentId)
      } else {
        console.log("👤 Setting up regular user view for:", currentUserData.fullName, currentUserData.studentId)
        setUserInfo(currentUserData)
        setUserId(currentUserData.studentId)

        // Fetch designation from Firestore for currentUser
        // Query user document by studentId field
        const q = query(collection(db, "users"), where("studentId", "==", currentUserData.studentId))
        const querySnapshot = await getDocs(q)
        let designationFromFirestore: StudentDesignation = "Regular"
        if (!querySnapshot.empty) {
          const userData = querySnapshot.docs[0].data()
          if (userData.designation) {
            const desig = userData.designation.toLowerCase()
            if (desig === "regular" || desig === "working" || desig === "parenting" || desig === "pwd") {
              designationFromFirestore = (desig.charAt(0).toUpperCase() + desig.slice(1)) as StudentDesignation
            }
          }
        }
        setUserDesignation(designationFromFirestore)

        await fetchAttendanceRecords(currentUserData.studentId)
        await fetchSanctionHistory(currentUserData.studentId)
      }
    } catch (error) {
      console.error("Error fetching user data:", error)
      Alert.alert("Error", "Failed to load user data.")
    } finally {
      setLoading(false)
    }
  }

  const fetchAttendanceRecords = async (studentId: string) => {
    try {
      console.log("📊 Fetching attendance records for studentId:", studentId)

      const attendanceQuery = query(
        collection(db, "attendances"),
        where("studentId", "==", studentId),
        orderBy("timestamp", "desc"),
      )
      const snapshot = await getDocs(attendanceQuery)
      const records: AttendanceRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data()
        return {
          id: docSnap.id,
          fullName: data.fullName ?? "",
          studentId: data.studentId ?? "",
          department: data.department ?? "",
          course: data.course ?? "",
          year: data.year ?? "",
          section: data.section ?? "",
          eventId: data.eventId ?? "",
          eventName: data.eventName ?? "",
          venue: data.venue ?? "",
          type: data.type ?? "checkin",
          status: data.status ?? "N/A",
          timestamp: data.timestamp?.toDate?.() ?? new Date(),
          viewedByAdmin: data.viewedByAdmin ?? false,
          displayTime: data.displayTime ?? "",
        }
      })

      console.log(`📊 Found ${records.length} attendance records for student ${studentId}`)
      console.log(
        `📊 Records for ${studentId}:`,
        records.map((r) => ({ eventName: r.eventName, status: r.status, studentId: r.studentId })),
      )
      setAttendanceRecords(records)
      calculateAttendanceStats(records)
    } catch (error) {
      console.error("Error fetching attendance records:", error)
    }
  }

  const calculateAttendanceStats = (records: AttendanceRecord[]) => {
    const absentCount = records.filter((record) => record.status === "Absent").length

    const newStats = {
      totalAbsent: absentCount,
    }

    console.log("📊 Calculated attendance stats:", newStats)
    setAttendanceStats(newStats)
  }

  const fetchSanctionHistory = async (studentId: string) => {
    try {
      console.log("⚖️ Fetching sanction history for studentId:", studentId)

      const q = query(collection(db, "sanctions"), where("studentId", "==", studentId), orderBy("dateIssued", "desc"))
      const snapshot = await getDocs(q)

      const history: SanctionRecord[] = snapshot.docs.map((doc) => {
        const data = doc.data()
        console.log("📄 Processing sanction document:", doc.id, "Data:", data)

        return {
          id: doc.id,
          studentId: data.studentId || "",
          sanctionLevel: data.sanctionLevel || 0,
          sanctionName: data.sanctionName || "",
          reason: data.reason || "",
          dateIssued: safeConvertToDate(data.dateIssued),
          status: data.status || "active",
          issuedBy: data.issuedBy || "",
        }
      })

      console.log(`⚖️ Found ${history.length} sanction records for student ${studentId}`)
      console.log("⚖️ Processed sanction history:", history)
      setSanctionHistory(history)
    } catch (error) {
      console.error("Error fetching sanction history:", error)
      setSanctionHistory([])
    }
  }

  const getPaymentInfo = (): PaymentOption | null => {
    const totalAbsences = attendanceStats.totalAbsent
    if (totalAbsences === 0) return null
    if (totalAbsences >= 7) {
      return { absences: totalAbsences, amount: 200, communityServiceHours: totalAbsences }
    }
    const penalties = getPenaltiesForDesignation(selectedDesignation)
    return penalties.find((option) => option.absences === totalAbsences) || null
  }

  const handleBackNavigation = () => {
    try {
      console.log("🔙 Back button pressed from SanctionsScreen")
      console.log("🔙 Current user department:", currentUser?.department)
      console.log("🔙 Is admin view:", isAdminView)

      if (isAdminView && currentUser?.isAdmin) {
        const department = currentUser.department
        console.log("🔙 Navigating back to department student list:", department)

        switch (department) {
          case "CBA":
            navigation.navigate("CMATAttendance")
            break
          case "CCJ":
            navigation.navigate("COCAttendance")
            break
          case "CEAS":
            navigation.navigate("CEASAttendance")
            break
          default:
            if (navigation.canGoBack()) {
              navigation.goBack()
            } else {
              navigation.navigate("Home")
            }
        }
      } else {
        if (navigation.canGoBack()) {
          navigation.goBack()
        } else {
          navigation.navigate("Home")
        }
      }
    } catch (error) {
      console.error("❌ Back navigation error:", error)
      try {
        navigation.navigate("Home")
      } catch (fallbackError) {
        console.error("❌ Fallback navigation error:", fallbackError)
      }
    }
  }

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <TouchableOpacity onPress={handleBackNavigation} style={styles.backButton} activeOpacity={0.7}>
        <Ionicons name="arrow-back" size={24} color="#1F2937" />
      </TouchableOpacity>
      <View style={styles.headerContent}>
        <Text style={styles.headerTitle}>
          {isAdminView ? `${userInfo?.fullName}'s Record` : "My Attendance Record"}
        </Text>
        <Text style={styles.headerSubtitle}>
          {isAdminView ? "Student disciplinary status" : "View your attendance status and penalties"}
        </Text>
      </View>
      {isAdminView && (
        <View style={styles.adminBadge}>
          <Ionicons name="shield-checkmark" size={14} color="#3B82F6" />
          <Text style={styles.adminBadgeText}>ADMIN</Text>
        </View>
      )}
    </View>
  )

  const renderStudentInfo = () => {
    if (!userInfo) return null

    return (
      <View style={styles.studentInfoContainer}>
        <View style={styles.studentHeader}>
          <View style={styles.avatarContainer}>
            <Ionicons name="person-circle" size={screenWidth > 768 ? 64 : 56} color="#3B82F6" />
          </View>
          <View style={styles.studentDetails}>
            <Text style={styles.studentName}>{userInfo.fullName}</Text>
            <Text style={styles.studentId}>ID: {userInfo.studentId}</Text>
            <Text style={styles.studentDepartment}>
              {userInfo.department} - {userInfo.course}
            </Text>
            {userInfo.year && userInfo.section && (
              <Text style={styles.studentSection}>
                {userInfo.year} - {userInfo.section}
              </Text>
            )}
          </View>
        </View>
        {isAdminView && (
          <View style={styles.adminViewIndicator}>
            <Ionicons name="eye" size={14} color="#6B7280" />
            <Text style={styles.adminViewText}>Viewed by: {currentUser?.fullName}</Text>
          </View>
        )}
      </View>
    )
  }

  const renderAttendanceStats = () => (
    <View style={styles.statsContainer}>
      <Text style={styles.sectionTitle}>Attendance Summary</Text>
      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <View style={[styles.statIconContainer, { backgroundColor: "#FEE2E2" }]}>
            <Ionicons name="close-circle" size={24} color="#EF4444" />
          </View>
          <Text style={styles.statNumber}>{attendanceStats.totalAbsent}</Text>
          <Text style={styles.statLabel}>Total Absences</Text>
        </View>
      </View>
    </View>
  )


  const renderCurrentStatus = () => {
    const paymentInfo = getPaymentInfo()

    if (!paymentInfo) return null

    return (
      <View style={styles.statusContainer}>
        <View style={styles.statusHeader}>
          <Ionicons name="wallet" size={20} color="#10B981" />
          <Text style={styles.sectionTitle}>Payment Options</Text>
        </View>
        <View style={styles.penaltyContainer}>
          <View style={styles.penaltyOptions}>
            <View style={[styles.penaltyOption, styles.paymentOptionCard]}>
              <View style={styles.penaltyOptionHeader}>
                <View style={[styles.penaltyIconBadge, { backgroundColor: "#DCFCE7" }]}>
                  <Ionicons name="cash" size={24} color="#10B981" />
                </View>
                <Text style={styles.penaltyOptionTitle}>Payment Option</Text>
              </View>
              <Text style={styles.penaltyAmount}>₱{paymentInfo.amount}</Text>
              <Text style={styles.penaltyDescription}>
                Pay fine for {paymentInfo.absences} effective absence{paymentInfo.absences > 1 ? "s" : ""}
              </Text>
            </View>
            <View style={styles.penaltyDivider}>
              <View style={styles.penaltyDividerLine} />
              <Text style={styles.penaltyDividerText}>OR</Text>
              <View style={styles.penaltyDividerLine} />
            </View>
            <View style={[styles.penaltyOption, styles.serviceOptionCard]}>
              <View style={styles.penaltyOptionHeader}>
                <View style={[styles.penaltyIconBadge, { backgroundColor: "#DBEAFE" }]}>
                  <Ionicons name="people" size={24} color="#3B82F6" />
                </View>
                <Text style={styles.penaltyOptionTitle}>Community Service</Text>
              </View>
              <Text style={styles.penaltyAmount}>
                {paymentInfo.communityServiceHours} Hour{paymentInfo.communityServiceHours > 1 ? "s" : ""}
              </Text>
              <Text style={styles.penaltyDescription}>Complete community service as alternative to payment</Text>
            </View>
          </View>
        </View>
      </View>
    )
  }

  const renderPaymentSchedule = () => {
    const penalties = getPenaltiesForDesignation(selectedDesignation)

    return (
      <View style={styles.scheduleContainer}>
        <View style={styles.scheduleHeaderSection}>
          {/* <Ionicons name="list" size={20} color="#6366F1" /> */}
          <Text style={styles.sectionTitle}>Payment Schedule Reference ({selectedDesignation})</Text>
        </View>
        <View style={styles.scheduleTable}>
          <View style={styles.scheduleHeader}>
            <Text style={[styles.scheduleHeaderText, { flex: 1 }]}>Absences</Text>
            <Text style={[styles.scheduleHeaderText, { flex: 1.2 }]}>Payment</Text>
            <Text style={[styles.scheduleHeaderText, { flex: 1.2 }]}>Community Service</Text>
          </View>
          {penalties.map((option: PaymentOption, index: number) => (
            <View
              key={index}
              style={[
                styles.scheduleRow,
                attendanceStats.totalAbsent === option.absences && styles.scheduleRowActive,
                index === penalties.length - 1 && styles.scheduleRowLast,
              ]}
            >
              <Text style={[styles.scheduleCell, { flex: 1 }]}>
                {option.absences}
                {option.absences === 11 ? "+" : ""}
              </Text>
              <Text style={[styles.scheduleCell, styles.scheduleCellAmount, { flex: 1.2 }]}>₱{option.amount}</Text>
              <Text style={[styles.scheduleCell, { flex: 1.2 }]}>{option.communityServiceHours}h</Text>
            </View>
          ))}
        </View>
        <View style={styles.scheduleNote}>
          <Ionicons name="information-circle" size={18} color="#3B82F6" />
          <Text style={styles.scheduleNoteText}>
            Students can choose between paying or completing community service hours.
          </Text>
        </View>
      </View>
    )
  }

  const renderSanctionHistory = () => (
    <View style={styles.historyContainer}>
      <View style={styles.historyHeaderSection}>
        <Ionicons name="document-text" size={20} color="#F59E0B" />
        <Text style={styles.sectionTitle}>Disciplinary History</Text>
      </View>
      {sanctionHistory.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <Ionicons name="shield-checkmark" size={56} color="#10B981" />
          </View>
          <Text style={styles.emptyText}>No disciplinary actions</Text>
          <Text style={styles.emptySubtext}>
            {isAdminView ? "This student has a clean record" : "You have a clean disciplinary record"}
          </Text>
        </View>
      ) : (
        sanctionHistory.map((record) => (
          <View key={record.id} style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <View style={styles.historyLeft}>
                <View style={styles.historyIconContainer}>
                  <Ionicons name="warning" size={20} color="#F59E0B" />
                </View>
                <View style={styles.historyInfo}>
                  <Text style={styles.historyName}>{record.sanctionName}</Text>
                  <Text style={styles.historyReason}>{record.reason}</Text>
                  <Text style={styles.historyDate}>{format(record.dateIssued, "MMM dd, yyyy")}</Text>
                </View>
              </View>
            </View>
          </View>
        ))
      )}
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle={isIOS ? "dark-content" : "dark-content"}
          backgroundColor={isIOS ? undefined : "#FFFFFF"}
          translucent={false}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading attendance record...</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle={isIOS ? "dark-content" : "dark-content"}
        backgroundColor={isIOS ? undefined : "#FFFFFF"}
        translucent={false}
      />
      {renderHeader()}
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={isIOS}
        overScrollMode={isAndroid ? "never" : undefined}
      >
        {renderStudentInfo()}
        {renderAttendanceStats()}
        {renderCurrentStatus()}
        {renderPaymentSchedule()}
        {renderSanctionHistory()}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    ...(isWeb && screenWidth > 1024
      ? {
          alignItems: "center",
        }
      : {}),
  },
  headerContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: screenWidth > 768 ? 24 : 20,
    paddingVertical: screenWidth > 768 ? 20 : 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  backButton: {
    padding: 8,
    marginRight: 12,
    borderRadius: 10,
    backgroundColor: "#F3F4F6",
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: scaleFont(20),
    fontWeight: isIOS ? "700" : "bold",
    color: "#111827",
    marginBottom: 2,
  },
  headerSubtitle: {
    fontSize: scaleFont(14),
    color: "#6B7280",
    marginTop: 2,
    fontWeight: isIOS ? "400" : "normal",
  },
  adminBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#DBEAFE",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
  },
  adminBadgeText: {
    fontSize: scaleFont(11),
    fontWeight: isIOS ? "700" : "bold",
    color: "#3B82F6",
    letterSpacing: 0.5,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: scaleFont(16),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
    textAlign: "center",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  studentInfoContainer: {
    backgroundColor: "#FFFFFF",
    marginTop: 16,
    marginHorizontal: screenWidth > 768 ? 24 : 20,
    borderRadius: 16,
    padding: screenWidth > 768 ? 24 : 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  studentHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarContainer: {
    marginRight: 16,
  },
  studentDetails: {
    flex: 1,
  },
  studentName: {
    fontSize: scaleFont(20),
    fontWeight: isIOS ? "700" : "bold",
    color: "#111827",
    marginBottom: 6,
  },
  studentId: {
    fontSize: scaleFont(14),
    color: "#6B7280",
    marginBottom: 4,
    fontWeight: isIOS ? "500" : "400",
  },
  studentDepartment: {
    fontSize: scaleFont(14),
    color: "#6B7280",
    marginBottom: 2,
  },
  studentSection: {
    fontSize: scaleFont(14),
    color: "#6B7280",
  },
  adminViewIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  adminViewText: {
    fontSize: scaleFont(13),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  statsContainer: {
    backgroundColor: "#FFFFFF",
    marginTop: 16,
    marginHorizontal: screenWidth > 768 ? 24 : 20,
    borderRadius: 16,
    padding: screenWidth > 768 ? 24 : 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  sectionTitle: {
    fontSize: scaleFont(17),
    fontWeight: isIOS ? "700" : "bold",
    color: "#111827",
    marginBottom: 16,
  },
  statsGrid: {
    flexDirection: "row",
    gap: 12,
  },
  statCard: {
    flex: 1,
    backgroundColor: "#FAFAFA",
    borderRadius: 14,
    padding: 20,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  statIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  statNumber: {
    fontSize: scaleFont(32),
    fontWeight: isIOS ? "700" : "bold",
    color: "#111827",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: scaleFont(13),
    color: "#6B7280",
    textAlign: "center",
    fontWeight: isIOS ? "500" : "400",
  },
  conversionInfo: {
    gap: 12,
  },
  conversionCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F0F9FF",
    padding: 12,
    borderRadius: 8,
    gap: 12,
  },
  conversionDetails: {
    flex: 1,
  },
  conversionTitle: {
    fontSize: scaleFont(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  conversionText: {
    fontSize: scaleFont(12),
    color: "#6B7280",
    marginBottom: 2,
  },
  conversionResult: {
    fontSize: scaleFont(12),
    color: "#3B82F6",
    fontWeight: isIOS ? "500" : "400",
  },
  totalAbsenceCard: {
    backgroundColor: "#FEF2F2",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  totalAbsenceLabel: {
    fontSize: scaleFont(12),
    color: "#7F1D1D",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: 4,
  },
  totalAbsenceNumber: {
    fontSize: scaleFont(20),
    fontWeight: isIOS ? "700" : "bold",
    color: "#DC2626",
  },
  statusContainer: {
    backgroundColor: "#FFFFFF",
    marginTop: 16,
    marginHorizontal: screenWidth > 768 ? 24 : 20,
    borderRadius: 16,
    padding: screenWidth > 768 ? 24 : 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  statusHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  statusCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 16,
    borderLeftWidth: 4,
  },
  statusIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  statusInfo: {
    flex: 1,
  },
  statusName: {
    fontSize: scaleFont(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 2,
  },
  statusLevel: {
    fontSize: scaleFont(12),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  statusDescription: {
    fontSize: scaleFont(14),
    color: "#374151",
    lineHeight: 20,
    marginBottom: 16,
  },
  penaltyContainer: {
    marginTop: 0,
  },
  penaltyOptions: {
    gap: 16,
  },
  penaltyOption: {
    backgroundColor: "#FAFAFA",
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  paymentOptionCard: {
    borderLeftWidth: 4,
    borderLeftColor: "#10B981",
  },
  serviceOptionCard: {
    borderLeftWidth: 4,
    borderLeftColor: "#3B82F6",
  },
  penaltyOptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  penaltyIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  penaltyOptionTitle: {
    fontSize: scaleFont(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#111827",
  },
  penaltyAmount: {
    fontSize: scaleFont(28),
    fontWeight: isIOS ? "700" : "bold",
    color: "#111827",
    marginBottom: 6,
  },
  penaltyDescription: {
    fontSize: scaleFont(13),
    color: "#6B7280",
    lineHeight: 18,
  },
  penaltyDivider: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
  },
  penaltyDividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#E5E7EB",
  },
  penaltyDividerText: {
    fontSize: scaleFont(12),
    color: "#9CA3AF",
    fontWeight: isIOS ? "700" : "bold",
    letterSpacing: 1,
  },
  actionsContainer: {
    marginTop: 8,
  },
  actionsTitle: {
    fontSize: scaleFont(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 8,
  },
  actionItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 6,
  },
  actionText: {
    fontSize: scaleFont(12),
    color: "#374151",
    flex: 1,
    lineHeight: 16,
  },
  scheduleContainer: {
    backgroundColor: "#FFFFFF",
    marginTop: 16,
    marginHorizontal: screenWidth > 768 ? 24 : 20,
    borderRadius: 16,
    padding: screenWidth > 768 ? 24 : 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  scheduleHeaderSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  scheduleTable: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    overflow: "hidden",
  },
  scheduleHeader: {
    flexDirection: "row",
    backgroundColor: "#F9FAFB",
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 2,
    borderBottomColor: "#E5E7EB",
  },
  scheduleHeaderText: {
    fontSize: scaleFont(13),
    fontWeight: isIOS ? "700" : "bold",
    color: "#374151",
    textAlign: "center",
    letterSpacing: 0.3,
  },
  scheduleRow: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  scheduleRowActive: {
    backgroundColor: "#EFF6FF",
    borderLeftWidth: 3,
    borderLeftColor: "#3B82F6",
  },
  scheduleRowLast: {
    borderBottomWidth: 0,
  },
  scheduleCell: {
    fontSize: scaleFont(14),
    color: "#374151",
    textAlign: "center",
    fontWeight: isIOS ? "500" : "400",
  },
  scheduleCellAmount: {
    fontWeight: isIOS ? "600" : "bold",
    color: "#111827",
  },
  scheduleNote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    marginTop: 16,
    backgroundColor: "#EFF6FF",
    padding: 14,
    borderRadius: 12,
  },
  scheduleNoteText: {
    flex: 1,
    fontSize: scaleFont(13),
    color: "#374151",
    lineHeight: 18,
  },
  historyContainer: {
    backgroundColor: "#FFFFFF",
    marginTop: 16,
    marginHorizontal: screenWidth > 768 ? 24 : 20,
    borderRadius: 16,
    padding: screenWidth > 768 ? 24 : 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  historyHeaderSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  historyCard: {
    backgroundColor: "#FAFAFA",
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderLeftWidth: 4,
    borderLeftColor: "#F59E0B",
  },
  historyHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  historyLeft: {
    flexDirection: "row",
    alignItems: "flex-start",
    flex: 1,
  },
  historyIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
    backgroundColor: "#FEF3C7",
  },
  historyInfo: {
    flex: 1,
  },
  historyName: {
    fontSize: scaleFont(15),
    fontWeight: isIOS ? "600" : "bold",
    color: "#111827",
    marginBottom: 4,
  },
  historyReason: {
    fontSize: scaleFont(13),
    color: "#6B7280",
    lineHeight: 18,
    marginBottom: 6,
  },
  historyDate: {
    fontSize: scaleFont(12),
    color: "#9CA3AF",
    fontWeight: isIOS ? "500" : "400",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: scaleFont(10),
    fontWeight: isIOS ? "700" : "bold",
    color: "#FFFFFF",
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 48,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: "#D1FAE5",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyText: {
    fontSize: scaleFont(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: scaleFont(14),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
  },
  designationContainer: {
    backgroundColor: "#FFFFFF",
    marginTop: 16,
    marginHorizontal: screenWidth > 768 ? 24 : 20,
    borderRadius: 16,
    padding: screenWidth > 768 ? 24 : 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  designationHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  designationSubtitle: {
    fontSize: scaleFont(14),
    color: "#6B7280",
    marginBottom: 16,
    lineHeight: 20,
  },
  designationOptions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  designationOption: {
    flex: 1,
    minWidth: screenWidth > 768 ? 120 : 80,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#E5E7EB",
    minHeight: 56,
  },
  designationOptionActive: {
    backgroundColor: "#3B82F6",
    borderColor: "#3B82F6",
  },
  designationOptionText: {
    fontSize: scaleFont(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
  },
  designationOptionTextActive: {
    color: "#FFFFFF",
  },
  designationCheckmark: {
    marginTop: 4,
  },
})

export default SanctionsScreen
