"use client"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation, useRoute } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import {
  addDoc,
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where
} from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from "../../hooks/useAuth"
import { auth, db } from "../../src/firebase/config"
import type { DrawerStackParamList, ViewingStudent } from "../navigation/types"

const isIOS = Platform.OS === "ios"

type NavigationProp = NativeStackNavigationProp<DrawerStackParamList>

interface SanctionRecord {
  id: string
  studentId: string
  fullName: string
  department: string
  course: string
  year: string
  section: string
  sanctionType: string
  reason: string
  description: string
  dateIssued: string
  issuedBy: string
  status: "active" | "resolved" | "appealed" | "completed"
  severity: string
  createdAt: any
  updatedAt?: any
}

interface UserType {
  id?: string
  uid: string
  fullName: string
  studentId: string
  email: string
  department: string
  course?: string
  year?: string
  section?: string
  isAdmin: boolean
  role: string
}

type RouteParams = {
  viewingStudent?: ViewingStudent
}

const CMATSanctionsScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const route = useRoute()
  const { user } = useAuth()
  
  // Check if admin is viewing another student's sanctions
  const { viewingStudent } = (route.params as RouteParams) || {}
  const isAdminView = !!viewingStudent

  const [sanctions, setSanctions] = useState<SanctionRecord[]>([])
  const [filteredSanctions, setFilteredSanctions] = useState<SanctionRecord[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedFilter, setSelectedFilter] = useState<"all" | "active" | "resolved" | "appealed">("all")
  const [severityFilter, setSeverityFilter] = useState<string>("ALL")
  const [sanctionTypeFilter, setSanctionTypeFilter] = useState<string>("ALL")
  const [activeTab, setActiveTab] = useState<"active" | "history">("active")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [isRealTimeConnected, setIsRealTimeConnected] = useState(false)
  const [userInfo, setUserInfo] = useState<UserType | null>(null)
  const [currentUser, setCurrentUser] = useState<UserType | null>(null)

  // Filter options
  const severityOptions = ["ALL", "LOW", "MEDIUM", "HIGH"]
  const sanctionTypeOptions = ["ALL", "WARNING", "PROBATION", "SUSPENSION", "EXPULSION"]

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin"

  // Enhanced activity logging function
  const logActivity = async (action: string, details: string, sanctionData?: SanctionRecord) => {
    try {
      if (!user?.uid) {
        console.warn("⚠️ Cannot log activity: User not authenticated")
        return
      }

      const logData: any = {
        userId: user.uid,
        userEmail: user.email || "unknown@app.com",
        userName: user.displayName || user.fullName || user.email || "Unknown User",
        action: action,
        timestamp: new Date().toISOString(),
        details: details,
        department: "CMAT",
        ipAddress: "N/A",
        deviceInfo: Platform.OS === "ios" ? "iOS Device" : "Android Device",
        createdAt: serverTimestamp(),
      }

      if (sanctionData) {
        logData.studentId = sanctionData.studentId
        logData.studentName = sanctionData.fullName
        logData.sanctionId = sanctionData.id
        logData.sanctionType = sanctionData.sanctionType
        logData.sanctionStatus = sanctionData.status
      }

      await addDoc(collection(db, "activityLogs"), logData)
      console.log("📝 Activity logged successfully:", action)
    } catch (error: any) {
      console.warn("⚠️ Failed to log activity (non-blocking):", error.message)
    }
  }

  useEffect(() => {
    fetchUserData()
  }, [])

  useEffect(() => {
    filterSanctions()
  }, [sanctions, searchQuery, selectedFilter, severityFilter, sanctionTypeFilter, activeTab])

  const fetchUserData = async () => {
    try {
      const currentAuthUser = auth.currentUser
      if (!currentAuthUser) {
        Alert.alert("Error", "User not authenticated.")
        navigation.goBack()
        return
      }

      // Get current user (the one logged in)
      const currentUserRef = doc(db, "users", currentAuthUser.uid)
      const currentUserSnap = await getDoc(currentUserRef)
      if (!currentUserSnap.exists()) {
        Alert.alert("Error", "User profile not found.")
        navigation.goBack()
        return
      }

      const currentUserData = currentUserSnap.data() as UserType
      setCurrentUser(currentUserData)

      if (isAdminView && viewingStudent) {
        // Admin is viewing another student's sanctions
        console.log(`🔍 Admin viewing CMAT sanctions for: ${viewingStudent.fullName} (${viewingStudent.studentId})`)
        
        setUserInfo({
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
          role: "user",
        })

        // Fetch sanctions for the student being viewed
        await setupRealtimeSanctionsTracking(viewingStudent.studentId)
      } else {
        // Regular user viewing their own sanctions
        console.log(`👤 User viewing their own CMAT sanctions: ${currentUserData.fullName} (${currentUserData.studentId})`)
        setUserInfo(currentUserData)
        
        // Fetch sanctions for the logged-in user
        await setupRealtimeSanctionsTracking(currentUserData.studentId)
      }
    } catch (error) {
      console.error("Error fetching user data:", error)
      Alert.alert("Error", "Failed to load user data.")
      setLoading(false)
    }
  }

  const setupRealtimeSanctionsTracking = async (studentId: string) => {
  try {
    setLoading(true)
    
    // Simplified query to avoid composite index requirement
    const sanctionsQuery = query(
      collection(db, "sanctions"),
      where("studentId", "==", studentId),
      limit(50)
    )

    const unsubscribe = onSnapshot(
      sanctionsQuery,
      async (snapshot) => {
        console.log("📡 Real-time sanctions update for student:", studentId, "- Found:", snapshot.docs.length, "documents")
        
        let sanctionsList: SanctionRecord[] = snapshot.docs.map((doc) => {
          const data = doc.data()
          return {
            id: doc.id,
            studentId: data.studentId || "",
            fullName: data.fullName || "",
            department: data.department || "",
            course: data.course || "",
            year: data.year || "",
            section: data.section || "",
            sanctionType: data.sanctionType || "",
            reason: data.reason || "",
            description: data.description || "",
            // Convert Firestore timestamp to string
            dateIssued: data.dateIssued?.toDate ? 
              data.dateIssued.toDate().toLocaleDateString() : 
              (typeof data.dateIssued === 'string' ? data.dateIssued : new Date().toLocaleDateString()),
            issuedBy: data.issuedBy || "",
            status: data.status || "active",
            severity: data.severity || "LOW",
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          }
        }) as SanctionRecord[]

        // Filter by CMAT department in memory
        sanctionsList = sanctionsList.filter(sanction => 
          sanction.department === "CMAT" || sanction.department === "cmat"
        )

        // Sort by date issued (most recent first)
        sanctionsList.sort((a, b) => {
          const dateA = new Date(a.dateIssued || new Date())
          const dateB = new Date(b.dateIssued || new Date())
          return dateB.getTime() - dateA.getTime()
        })

        console.log("📋 Filtered CMAT sanctions:", sanctionsList.length)
        setSanctions(sanctionsList)
        setIsRealTimeConnected(true)
        setLoading(false)

        // Log sanctions access
        await logActivity(
          "individual_cmat_sanctions_accessed",
          `Accessed individual CMAT sanctions for ${userInfo?.fullName || 'student'} (${studentId}) - Found ${sanctionsList.length} sanctions${isAdminView ? ' (Admin View)' : ''}`,
        )
      },
      async (error) => {
        console.error("❌ Real-time CMAT sanctions error:", error)
        setIsRealTimeConnected(false)
        setSanctions([])
        setLoading(false)

        // Log error
        await logActivity(
          "individual_cmat_sanctions_error", 
          `Failed to load CMAT sanctions for student ${studentId}: ${error.message}`
        )

        // Show user-friendly error message
        if (error.message.includes("permission")) {
          Alert.alert(
            "Permission Error",
            "You don't have permission to access your sanctions data. Please contact your administrator.",
            [{ text: "OK" }],
          )
        } else if (error.message.includes("index")) {
          Alert.alert(
            "Database Setup",
            "The database is being optimized. Please try again in a moment.",
            [{ text: "OK" }],
          )
        } else {
          Alert.alert(
            "Connection Error", 
            "Unable to connect to the sanctions database. Please try again later.", 
            [{ text: "OK" }]
          )
        }
      },
    )

    return unsubscribe
  } catch (error) {
    console.error("❌ Error setting up real-time sanctions tracking:", error)
    setLoading(false)
    setIsRealTimeConnected(false)
    setSanctions([])
  }
}

  const filterSanctions = () => {
    let filtered = sanctions

    // Filter by tab: active or history
    if (activeTab === "active") {
      filtered = filtered.filter((sanction) => sanction.status === "active")
    } else if (activeTab === "history") {
      filtered = filtered.filter((sanction) => sanction.status !== "active")
    }

    // Filter by status
    if (selectedFilter !== "all") {
      filtered = filtered.filter((sanction) => sanction.status === selectedFilter)
    }

    // Filter by severity
    if (severityFilter !== "ALL") {
      filtered = filtered.filter((sanction) => sanction.severity === severityFilter)
    }

    // Filter by sanction type
    if (sanctionTypeFilter !== "ALL") {
      filtered = filtered.filter((sanction) => sanction.sanctionType === sanctionTypeFilter)
    }

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(
        (sanction) =>
          sanction.reason.toLowerCase().includes(query) ||
          sanction.sanctionType.toLowerCase().includes(query) ||
          sanction.description.toLowerCase().includes(query) ||
          sanction.issuedBy.toLowerCase().includes(query),
      )
    }

    setFilteredSanctions(filtered)
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await logActivity("individual_cmat_sanctions_manual_refresh", "User manually refreshed individual CMAT sanctions")
    setTimeout(() => {
      setRefreshing(false)
    }, 1000)
  }

  const getSeverityColor = (severity: string) => {
    switch (severity?.toUpperCase()) {
      case "LOW":
        return "#10B981"
      case "MEDIUM":
        return "#F59E0B"
      case "HIGH":
        return "#EF4444"
      default:
        return "#6B7280"
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "#EF4444"
      case "resolved":
        return "#10B981"
      case "appealed":
        return "#F59E0B"
      default:
        return "#6B7280"
    }
  }

  const getSanctionTypeIcon = (type: string) => {
    switch (type?.toUpperCase()) {
      case "WARNING":
        return "warning"
      case "PROBATION":
        return "time"
      case "SUSPENSION":
        return "ban"
      case "EXPULSION":
        return "close-circle"
      default:
        return "alert-circle"
    }
  }

  const renderFilterButton = (
    filter: string,
    label: string,
    currentFilter: string,
    setFilter: (filter: string) => void,
  ) => (
    <TouchableOpacity
      key={filter}
      style={[styles.filterButton, currentFilter === filter && styles.activeFilterButton]}
      onPress={() => setFilter(filter)}
      activeOpacity={0.7}
    >
      <Text style={[styles.filterButtonText, currentFilter === filter && styles.activeFilterButtonText]}>
        {label}
      </Text>
    </TouchableOpacity>
  )

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <TouchableOpacity 
        onPress={() => navigation.goBack()} 
        style={styles.backButton} 
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back" size={24} color="#1F2937" />
      </TouchableOpacity>
      
      <View style={styles.headerContent}>
        <View style={styles.headerTitleRow}>
          <Ionicons name="shield-checkmark" size={32} color="#EF4444" />
          <View style={styles.headerText}>
            <Text style={styles.title}>
              {isAdminView ? `${userInfo?.fullName}'s CMAT Sanctions` : "My CMAT Sanctions"}
            </Text>
            <Text style={styles.subtitle}>
              College of Management, Accountancy and Technology
              {isAdminView && (
                <Text style={styles.filterIndicator}> • Admin View</Text>
              )}
            </Text>
          </View>
          
          {/* Real-time connection indicator */}
          <View style={[styles.connectionIndicator, isRealTimeConnected && styles.connected]}>
            <View style={[styles.connectionDot, isRealTimeConnected && styles.connectedDot]} />
            <Text style={[styles.connectionText, isRealTimeConnected && styles.connectedText]}>
              {isRealTimeConnected ? "Live" : "Offline"}
            </Text>
          </View>
        </View>

        {/* Student Info Card */}
        {userInfo && (
          <View style={styles.studentInfoCard}>
            <View style={styles.studentHeader}>
              <View style={styles.avatarContainer}>
                <Ionicons name="person-circle" size={40} color="#3B82F6" />
              </View>
              <View style={styles.studentDetails}>
                <View style={styles.nameAndButtons}>
                  <Text style={styles.studentName}>{userInfo.fullName}</Text>
                  {isAdminView && (
                    <View style={styles.actionButtons}>
                      <TouchableOpacity style={styles.actionButton} onPress={handleComplete}>
                        <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                        <Text style={styles.actionButtonText}>Complete</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.actionButton} onPress={handleSanctionHistory}>
                        <Ionicons name="time" size={16} color="#3B82F6" />
                        <Text style={styles.actionButtonText}>History</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
                <Text style={styles.studentId}>ID: {userInfo.studentId}</Text>
                <Text style={styles.studentDepartment}>
                  {userInfo.department} - {userInfo.course}
                </Text>
                {userInfo.year && userInfo.section && (
                  <Text style={styles.studentSection}>
                    {userInfo.year} - Section {userInfo.section}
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
        )}

        {/* Tabs */}
        <View style={styles.tabsContainer}>
          <TouchableOpacity
            style={[styles.tab, activeTab === "active" && styles.activeTab]}
            onPress={() => setActiveTab("active")}
            activeOpacity={0.7}
          >
            <Ionicons name="alert-circle" size={18} color={activeTab === "active" ? "#EF4444" : "#6B7280"} />
            <Text style={[styles.tabText, activeTab === "active" && styles.activeTabText]}>Active</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === "history" && styles.activeTab]}
            onPress={() => setActiveTab("history")}
            activeOpacity={0.7}
          >
            <Ionicons name="time" size={18} color={activeTab === "history" ? "#10B981" : "#6B7280"} />
            <Text style={[styles.tabText, activeTab === "history" && styles.activeTabText]}>History</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsContainer}>
        {activeTab === "active" ? (
          <>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.length}</Text>
              <Text style={styles.statLabel}>Active</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.filter((s) => s.severity === "HIGH").length}</Text>
              <Text style={styles.statLabel}>High Risk</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.filter((s) => s.severity === "MEDIUM").length}</Text>
              <Text style={styles.statLabel}>Medium</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.filter((s) => s.severity === "LOW").length}</Text>
              <Text style={styles.statLabel}>Low</Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.length}</Text>
              <Text style={styles.statLabel}>History</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.filter((s) => s.status === "resolved").length}</Text>
              <Text style={styles.statLabel}>Resolved</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.filter((s) => s.status === "appealed").length}</Text>
              <Text style={styles.statLabel}>Appealed</Text>
            </View>
            <View style={styles.statItem}>
              <Text style={styles.statNumber}>{filteredSanctions.filter((s) => s.status === "completed").length}</Text>
              <Text style={styles.statLabel}>Completed</Text>
            </View>
          </>
        )}
      </View>
    </View>
  )

  const renderSearchAndFilters = () => (
    <View style={styles.filtersContainer}>
      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#6B7280" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search your sanctions..."
          placeholderTextColor="#9CA3AF"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {/* Status Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Text style={styles.filterLabel}>Status:</Text>
        {["all", "active", "resolved", "appealed"].map((status) => (
          <TouchableOpacity
            key={`status-${status}`}
            style={[styles.filterButton, selectedFilter === status && styles.activeFilterButton]}
            onPress={() => setSelectedFilter(status as any)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterButtonText, selectedFilter === status && styles.activeFilterButtonText]}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Severity Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Text style={styles.filterLabel}>Severity:</Text>
        {severityOptions.map((severity) => renderFilterButton(severity, severity, severityFilter, setSeverityFilter))}
      </ScrollView>

      {/* Sanction Type Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Text style={styles.filterLabel}>Type:</Text>
        {sanctionTypeOptions.map((type) => renderFilterButton(type, type, sanctionTypeFilter, setSanctionTypeFilter))}
      </ScrollView>
    </View>
  )

  const renderSanctionCard = ({ item }: { item: SanctionRecord }) => (
    <TouchableOpacity
      style={styles.sanctionCard}
      activeOpacity={0.7}
      onPress={async () => {
        await logActivity(
          "individual_cmat_sanction_detail_accessed",
          `Accessed sanction details: ${item.sanctionType} - ${item.reason}${isAdminView ? ' (Admin View)' : ''}`,
          item,
        )
        
        Alert.alert(
          "Sanction Details",
          `${item.sanctionType}\n\nReason: ${item.reason}\n\nDescription: ${item.description}\n\nIssued by: ${item.issuedBy}\nDate: ${item.dateIssued}\nStatus: ${item.status.toUpperCase()}`,
          [
            { text: "OK", style: "default" },
            ...(isAdminView && activeTab === "active" ? [{
              text: "Complete",
              style: "destructive" as const,
              onPress: () => {
                Alert.alert(
                  "Complete Sanction",
                  "Are you sure you want to mark this sanction as completed?",
                  [
                    { text: "Cancel", style: "cancel" as const },
                    { text: "Complete", style: "destructive" as const, onPress: () => updateSanctionStatus(item.id, "completed") }
                  ]
                )
              }
            }] : []),
            ...(isAdminView ? [{
              text: "Manage Status",
              onPress: () => {
                Alert.alert("Update Status", "Change sanction status:", [
                  { text: "Cancel", style: "cancel" as const },
                  { text: "Mark Active", onPress: () => updateSanctionStatus(item.id, "active") },
                  { text: "Mark Resolved", onPress: () => updateSanctionStatus(item.id, "resolved") },
                  { text: "Mark Appealed", onPress: () => updateSanctionStatus(item.id, "appealed") },
                ])
              }
            }] : [])
          ]
        )
      }}
    >
      <View style={styles.cardHeader}>
        <View style={styles.sanctionTypeContainer}>
          <Ionicons name={getSanctionTypeIcon(item.sanctionType) as any} size={20} color="#EF4444" />
          <Text style={styles.sanctionType}>{item.sanctionType}</Text>
        </View>
        <View style={styles.badgeContainer}>
          <View style={[styles.severityBadge, { backgroundColor: getSeverityColor(item.severity) }]}>
            <Text style={styles.severityText}>{item.severity}</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: `${getStatusColor(item.status)}20` }]}>
            <Text style={[styles.statusText, { color: getStatusColor(item.status) }]}>
              {item.status.toUpperCase()}
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.reason}>{item.reason}</Text>
        <Text style={styles.description} numberOfLines={3}>
          {item.description}
        </Text>
        
        <View style={styles.sanctionFooter}>
          <View style={styles.footerLeft}>
            <Text style={styles.dateText}>Issued: {item.dateIssued}</Text>
            <Text style={styles.issuedByText}>By: {item.issuedBy}</Text>
          </View>
          <View style={styles.footerRight}>
            <Ionicons name="calendar" size={14} color="#9CA3AF" />
          </View>
        </View>
      </View>
    </TouchableOpacity>
  )

  const updateSanctionStatus = async (sanctionId: string, newStatus: "active" | "resolved" | "appealed" | "completed") => {
  if (!isAdminView) {
    Alert.alert("Access Denied", "Only administrators can update sanction status.")
    return
  }

  try {
    const sanction = sanctions.find((s) => s.id === sanctionId)
    
    await updateDoc(doc(db, "sanctions", sanctionId), {
      status: newStatus,
      updatedAt: serverTimestamp(),
    })

    setSanctions((prev) =>
      prev.map((sanction) =>
        sanction.id === sanctionId ? { 
          ...sanction, 
          status: newStatus, 
          updatedAt: new Date().toLocaleDateString()
        } : sanction,
      ),
    )

    if (sanction) {
      await logActivity(
        "individual_cmat_sanction_status_updated",
        `Updated sanction status for ${sanction.fullName} (${sanction.studentId}) from ${sanction.status} to ${newStatus}`,
        sanction,
      )
    }

    Alert.alert("Success", `Sanction status updated to ${newStatus}`)
  } catch (error) {
    console.error("Error updating sanction:", error)
    Alert.alert("Error", "Failed to update sanction status")
  }
}

const handleComplete = async () => {
  if (!isAdminView) return

  Alert.alert("Complete All Sanctions", "Are you sure you want to mark all active sanctions as completed?", [
    { text: "Cancel", style: "cancel" },
    { text: "Complete", style: "destructive", onPress: async () => {
      try {
        const activeSanctions = sanctions.filter(s => s.status === 'active')
        for (const sanction of activeSanctions) {
          await updateDoc(doc(db, "sanctions", sanction.id), {
            status: "completed",
            updatedAt: serverTimestamp(),
          })
        }
        // update local state
        setSanctions(prev => prev.map(s => s.status === 'active' ? { ...s, status: 'completed', updatedAt: new Date().toLocaleDateString() } : s))
        await logActivity("all_cmat_sanctions_completed", `Completed all active sanctions for ${userInfo?.fullName} (${userInfo?.studentId})`)
        Alert.alert("Success", "All active sanctions marked as completed")
      } catch (error) {
        console.error("Error completing sanctions:", error)
        Alert.alert("Error", "Failed to complete sanctions")
      }
    }}
  ])
}

const handleSanctionHistory = async () => {
  if (!isAdminView || !userInfo || !currentUser) return

  try {
    // Store the complete sanctions history
    await addDoc(collection(db, "sanctionsHistory"), {
      studentId: userInfo.studentId,
      fullName: userInfo.fullName,
      department: userInfo.department,
      course: userInfo.course,
      year: userInfo.year,
      section: userInfo.section,
      sanctions: sanctions, // Store all current sanctions
      totalSanctions: sanctions.length,
      activeSanctions: sanctions.filter(s => s.status === 'active').length,
      completedSanctions: sanctions.filter(s => s.status === 'completed').length,
      resolvedSanctions: sanctions.filter(s => s.status === 'resolved').length,
      appealedSanctions: sanctions.filter(s => s.status === 'appealed').length,
      createdBy: currentUser.fullName,
      createdById: currentUser.uid,
      createdAt: serverTimestamp(),
      historyType: "complete_sanctions_history",
    })

    // Log the activity
    await logActivity(
      "cmat_sanctions_history_stored",
      `Stored complete sanctions history for ${userInfo.fullName} (${userInfo.studentId}) - ${sanctions.length} total sanctions`
    )

    // Switch to history tab
    setActiveTab('history')

    Alert.alert("Success", "Sanctions history has been stored and archived.")
  } catch (error) {
    console.error("Error storing sanctions history:", error)
    Alert.alert("Error", "Failed to store sanctions history.")
  }
}

const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="document-outline" size={64} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>
        {isAdminView ? "No Sanctions Found" : "No Sanctions on Record"}
      </Text>
      <Text style={styles.emptySubtitle}>
        {searchQuery
          ? "Try adjusting your search criteria"
          : isAdminView 
          ? "This student has no CMAT sanctions on record"
          : "You have a clean disciplinary record"}
      </Text>
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#EF4444" />
        <Text style={styles.loadingText}>
          Loading {isAdminView ? "student" : "your"} CMAT sanctions...
        </Text>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <FlatList
        data={filteredSanctions}
        keyExtractor={(item) => item.id}
        renderItem={renderSanctionCard}
        ListHeaderComponent={
          <View>
            {renderHeader()}
            {renderSearchAndFilters()}
          </View>
        }
        ListEmptyComponent={renderEmptyState}
        contentContainerStyle={styles.listContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  headerContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  backButton: {
    padding: 8,
    marginBottom: 12,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
    alignSelf: "flex-start",
  },
  headerContent: {
    marginBottom: 16,
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  headerText: {
    marginLeft: 16,
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
  },
  filterIndicator: {
    fontSize: 12,
    color: "#F59E0B",
    fontWeight: isIOS ? "600" : "bold",
  },
  connectionIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  connected: {
    backgroundColor: "#F0FDF4",
  },
  connectionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#EF4444",
    marginRight: 4,
  },
  connectedDot: {
    backgroundColor: "#10B981",
  },
  connectionText: {
    fontSize: 10,
    fontWeight: isIOS ? "600" : "bold",
    color: "#EF4444",
  },
  connectedText: {
    color: "#10B981",
  },
  studentInfoCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  studentHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  avatarContainer: {
    marginRight: 12,
  },
  studentDetails: {
    flex: 1,
  },
  nameAndButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 2,
  },
  actionButtons: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 4,
  },
  actionButtonText: {
    fontSize: 12,
    color: "#374151",
    fontWeight: isIOS ? "500" : "400",
  },
  studentName: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 2,
  },
  studentId: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 2,
  },
  studentDepartment: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 2,
  },
  studentSection: {
    fontSize: 12,
    color: "#6B7280",
  },
  adminViewIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 12,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: "flex-start",
  },
  adminViewText: {
    fontSize: 10,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  tabsContainer: {
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 6,
  },
  activeTab: {
    backgroundColor: "#FFFFFF",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  tabText: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#6B7280",
  },
  activeTabText: {
    color: "#1F2937",
  },
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  statItem: {
    alignItems: "center",
  },
  statNumber: {
    fontSize: 18,
    fontWeight: isIOS ? "700" : "bold",
    color: "#EF4444",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 10,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
    textAlign: "center",
  },
  filtersContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#1F2937",
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  filterLabel: {
    fontSize: 12,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginRight: 12,
    minWidth: 50,
  },
  filterButton: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginRight: 8,
  },
  activeFilterButton: {
    backgroundColor: "#EF4444",
  },
  filterButtonText: {
    fontSize: 11,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  activeFilterButtonText: {
    color: "#FFFFFF",
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  sanctionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sanctionTypeContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  sanctionType: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#EF4444",
    marginLeft: 8,
  },
  badgeContainer: {
    alignItems: "flex-end",
    gap: 4,
  },
  severityBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  severityText: {
    fontSize: 10,
    fontWeight: isIOS ? "700" : "bold",
    color: "#FFFFFF",
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 10,
    fontWeight: isIOS ? "700" : "bold",
  },
  cardBody: {
    gap: 8,
  },
  reason: {
    fontSize: 16,
    fontWeight: isIOS ? "500" : "400",
    color: "#374151",
  },
  description: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 20,
  },
  sanctionFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  footerLeft: {
    flex: 1,
  },
  footerRight: {
    marginLeft: 12,
  },
  dateText: {
    fontSize: 12,
    color: "#9CA3AF",
    marginBottom: 2,
  },
  issuedByText: {
    fontSize: 12,
    color: "#9CA3AF",
  },
  separator: {
    height: 12,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: isIOS ? "600" : "bold",
    color: "#9CA3AF",
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingText: {
    fontSize: 16,
    color: "#6B7280",
    marginTop: 16,
    textAlign: "center",
  },
})

export default CMATSanctionsScreen
