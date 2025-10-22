"use client"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import {
  addDoc,
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc
} from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Modal,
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
import { SafeAreaView } from "react-native-safe-area-context"
import { useAuth } from "../../hooks/useAuth"
import { db } from "../../src/firebase/config"
import type { DrawerStackParamList } from "../navigation/types"

const { width: screenWidth } = Dimensions.get("window")
const isIOS = Platform.OS === "ios"

// Responsive scaling
const scale = (size: number) => {
  const baseWidth = 375
  return (screenWidth / baseWidth) * size
}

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
  status: "active" | "resolved" | "appealed"
  severity: string
  createdAt: any
  updatedAt?: any
}

interface StudentSummary {
  studentId: string
  fullName: string
  department: string
  course: string
  year: string
  section: string
  totalSanctions: number
  activeSanctions: number
  resolvedSanctions: number
  appealedSanctions: number
  highSeveritySanctions: number
  lastSanctionDate: string
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL"
}

interface FilterOptions {
  department: string
  course: string
  year: string
  section: string
  status: string
  severity: string
  sanctionType: string
  riskLevel: string
}

const AdminSanctionsTrackingScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const { user } = useAuth()

  const [allSanctions, setAllSanctions] = useState<SanctionRecord[]>([])
  const [studentSummaries, setStudentSummaries] = useState<StudentSummary[]>([])
  const [filteredSummaries, setFilteredSummaries] = useState<StudentSummary[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [isRealTimeConnected, setIsRealTimeConnected] = useState(false)
  const [selectedStudent, setSelectedStudent] = useState<StudentSummary | null>(null)
  const [studentDetailModalVisible, setStudentDetailModalVisible] = useState(false)
  const [selectedStudentSanctions, setSelectedStudentSanctions] = useState<SanctionRecord[]>([])
  const [viewMode, setViewMode] = useState<"summary" | "detailed">("summary")

  // Filter states
  const [filters, setFilters] = useState<FilterOptions>({
    department: "ALL",
    course: "ALL",
    year: "ALL",
    section: "ALL",
    status: "ALL",
    severity: "ALL",
    sanctionType: "ALL",
    riskLevel: "ALL",
  })

  // Filter options
  const departmentOptions = ["ALL", "CBA", "CICS", "COE", "CAS", "NURSING"]
  const courseOptions = ["ALL", "BSIT", "BSBA", "BSA", "BUSINESS ADMINISTRATION", "ACCOUNTING", "MARKETING", "FINANCE"]
  const yearOptions = ["ALL", "1ST YEAR", "2ND YEAR", "3RD YEAR", "4TH YEAR"]
  const sectionOptions = ["ALL", "A", "B", "C", "D"]
  const statusOptions = ["ALL", "ACTIVE", "RESOLVED", "APPEALED"]
  const severityOptions = ["ALL", "LOW", "MEDIUM", "HIGH"]
  const sanctionTypeOptions = ["ALL", "WARNING", "PROBATION", "SUSPENSION", "EXPULSION"]
  const riskLevelOptions = ["ALL", "LOW", "MEDIUM", "HIGH", "CRITICAL"]

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin"

  // Activity logging function
  const logActivity = async (action: string, details: string, studentData?: StudentSummary) => {
    try {
      if (!user?.uid) return

      const logData: any = {
        userId: user.uid,
        userEmail: user.email || "unknown@app.com",
        userName: user.displayName || user.fullName || user.email || "Unknown Admin",
        action: action,
        timestamp: new Date().toISOString(),
        details: details,
        department: "ADMIN",
        ipAddress: "N/A",
        deviceInfo: Platform.OS === "ios" ? "iOS Device" : "Android Device",
        createdAt: serverTimestamp(),
      }

      if (studentData) {
        logData.targetStudentId = studentData.studentId
        logData.targetStudentName = studentData.fullName
        logData.targetDepartment = studentData.department
      }

      await addDoc(collection(db, "activityLogs"), logData)
      console.log("📝 Admin activity logged:", action)
    } catch (error: any) {
      console.warn("⚠️ Failed to log admin activity:", error.message)
    }
  }

  useEffect(() => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to view this screen.")
      navigation.goBack()
      return
    }
    setupRealtimeSanctionsTracking()
  }, [isAdmin])

  useEffect(() => {
    if (allSanctions.length > 0) {
      generateStudentSummaries()
    }
  }, [allSanctions])

  useEffect(() => {
    filterStudentSummaries()
  }, [studentSummaries, searchQuery, filters])

  const setupRealtimeSanctionsTracking = () => {
    try {
      setLoading(true)

      // Set up real-time listener for all sanctions
      const sanctionsQuery = query(
        collection(db, "sanctions"),
        orderBy("createdAt", "desc"),
        limit(1000)
      )

      const unsubscribe = onSnapshot(
        sanctionsQuery,
        async (snapshot) => {
          console.log("📡 Real-time admin sanctions update:", snapshot.docs.length, "total sanctions")

          const sanctionsList: SanctionRecord[] = snapshot.docs.map((doc) => {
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
              dateIssued: data.dateIssued?.toDate ? 
                data.dateIssued.toDate().toLocaleDateString() : 
                (typeof data.dateIssued === 'string' ? data.dateIssued : new Date().toLocaleDateString()),
              issuedBy: data.issuedBy || "",
              status: data.status || "active",
              severity: data.severity || "LOW",
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
            }
          })

          setAllSanctions(sanctionsList)
          setIsRealTimeConnected(true)
          setLoading(false)

          // Log admin access
          await logActivity(
            "admin_sanctions_tracking_accessed",
            `Admin accessed sanctions tracking dashboard - Total sanctions: ${sanctionsList.length}`
          )
        },
        async (error) => {
          console.error("❌ Real-time admin sanctions error:", error)
          setIsRealTimeConnected(false)
          setLoading(false)

          await logActivity(
            "admin_sanctions_tracking_error",
            `Failed to load admin sanctions tracking: ${error.message}`
          )

          Alert.alert(
            "Connection Error",
            "Unable to connect to the sanctions database. Please try again later.",
            [{ text: "OK" }]
          )
        }
      )

      return unsubscribe
    } catch (error) {
      console.error("❌ Error setting up admin sanctions tracking:", error)
      setLoading(false)
      setIsRealTimeConnected(false)
    }
  }

  const generateStudentSummaries = () => {
    const studentMap = new Map<string, StudentSummary>()

    allSanctions.forEach((sanction) => {
      const key = sanction.studentId
      
      if (!studentMap.has(key)) {
        studentMap.set(key, {
          studentId: sanction.studentId,
          fullName: sanction.fullName,
          department: sanction.department,
          course: sanction.course,
          year: sanction.year,
          section: sanction.section,
          totalSanctions: 0,
          activeSanctions: 0,
          resolvedSanctions: 0,
          appealedSanctions: 0,
          highSeveritySanctions: 0,
          lastSanctionDate: sanction.dateIssued,
          riskLevel: "LOW",
        })
      }

      const summary = studentMap.get(key)!
      summary.totalSanctions++

      // Count by status
      if (sanction.status === "active") summary.activeSanctions++
      else if (sanction.status === "resolved") summary.resolvedSanctions++
      else if (sanction.status === "appealed") summary.appealedSanctions++

      // Count high severity sanctions
      if (sanction.severity === "HIGH") summary.highSeveritySanctions++

      // Update last sanction date
      const currentDate = new Date(sanction.dateIssued)
      const lastDate = new Date(summary.lastSanctionDate)
      if (currentDate > lastDate) {
        summary.lastSanctionDate = sanction.dateIssued
      }
    })

    // Calculate risk levels
    const summaries = Array.from(studentMap.values()).map((summary) => {
      let riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL" = "LOW"

      if (summary.totalSanctions >= 10 || summary.highSeveritySanctions >= 3) {
        riskLevel = "CRITICAL"
      } else if (summary.totalSanctions >= 6 || summary.highSeveritySanctions >= 2) {
        riskLevel = "HIGH"
      } else if (summary.totalSanctions >= 3 || summary.highSeveritySanctions >= 1) {
        riskLevel = "MEDIUM"
      }

      return { ...summary, riskLevel }
    })

    // Sort by risk level and total sanctions
    summaries.sort((a, b) => {
      const riskOrder = { CRITICAL: 4, HIGH: 3, MEDIUM: 2, LOW: 1 }
      const riskDiff = riskOrder[b.riskLevel] - riskOrder[a.riskLevel]
      if (riskDiff !== 0) return riskDiff
      return b.totalSanctions - a.totalSanctions
    })

    setStudentSummaries(summaries)
  }

  const filterStudentSummaries = () => {
    let filtered = studentSummaries

    // Apply filters
    if (filters.department !== "ALL") {
      filtered = filtered.filter(s => s.department === filters.department)
    }
    if (filters.course !== "ALL") {
      filtered = filtered.filter(s => s.course === filters.course)
    }
    if (filters.year !== "ALL") {
      filtered = filtered.filter(s => s.year === filters.year)
    }
    if (filters.section !== "ALL") {
      filtered = filtered.filter(s => s.section === filters.section)
    }
    if (filters.riskLevel !== "ALL") {
      filtered = filtered.filter(s => s.riskLevel === filters.riskLevel)
    }

    // Search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(s =>
        s.fullName.toLowerCase().includes(query) ||
        s.studentId.toLowerCase().includes(query) ||
        s.department.toLowerCase().includes(query) ||
        s.course.toLowerCase().includes(query)
      )
    }

    setFilteredSummaries(filtered)
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await logActivity("admin_sanctions_tracking_refresh", "Admin manually refreshed sanctions tracking")
    setTimeout(() => {
      setRefreshing(false)
    }, 1000)
  }

  const getRiskLevelColor = (riskLevel: string) => {
    switch (riskLevel) {
      case "CRITICAL": return "#7C2D12"
      case "HIGH": return "#DC2626"
      case "MEDIUM": return "#F59E0B"
      case "LOW": return "#10B981"
      default: return "#6B7280"
    }
  }

  const viewStudentDetails = async (student: StudentSummary) => {
    setSelectedStudent(student)
    
    // Get all sanctions for this student
    const studentSanctions = allSanctions.filter(s => s.studentId === student.studentId)
    setSelectedStudentSanctions(studentSanctions)
    setStudentDetailModalVisible(true)

    await logActivity(
      "admin_student_sanctions_detail_viewed",
      `Admin viewed detailed sanctions for ${student.fullName} (${student.studentId}) - ${student.totalSanctions} sanctions`,
      student
    )
  }

  const updateSanctionStatus = async (sanctionId: string, newStatus: "active" | "resolved" | "appealed") => {
    try {
      await updateDoc(doc(db, "sanctions", sanctionId), {
        status: newStatus,
        updatedAt: serverTimestamp(),
      })

      // Update local state
      setAllSanctions(prev =>
        prev.map(sanction =>
          sanction.id === sanctionId ? { ...sanction, status: newStatus } : sanction
        )
      )

      setSelectedStudentSanctions(prev =>
        prev.map(sanction =>
          sanction.id === sanctionId ? { ...sanction, status: newStatus } : sanction
        )
      )

      const sanction = allSanctions.find(s => s.id === sanctionId)
      if (sanction) {
        await logActivity(
          "admin_sanction_status_updated",
          `Admin updated sanction status for ${sanction.fullName} (${sanction.studentId}) from ${sanction.status} to ${newStatus}`
        )
      }

      Alert.alert("Success", `Sanction status updated to ${newStatus}`)
    } catch (error) {
      console.error("Error updating sanction:", error)
      Alert.alert("Error", "Failed to update sanction status")
    }
  }

  const renderFilterButton = (
    options: string[],
    currentValue: string,
    onSelect: (value: string) => void,
    label: string
  ) => (
    <View style={styles.filterGroup}>
      <Text style={styles.filterGroupLabel}>{label}:</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {options.map((option) => (
          <TouchableOpacity
            key={option}
            style={[styles.filterButton, currentValue === option && styles.activeFilterButton]}
            onPress={() => onSelect(option)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterButtonText, currentValue === option && styles.activeFilterButtonText]}>
              {option}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  )

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <TouchableOpacity 
        onPress={() => navigation.goBack()} 
        style={styles.backButton} 
        activeOpacity={0.7}
      >
        <Ionicons name="arrow-back" size={scale(24)} color="#1F2937" />
      </TouchableOpacity>

      <View style={styles.headerContent}>
        <View style={styles.headerTitleRow}>
          <Ionicons name="analytics" size={scale(32)} color="#DC2626" />
          <View style={styles.headerText}>
            <Text style={styles.title}>Sanctions Tracking</Text>
            <Text style={styles.subtitle}>Administrative Dashboard</Text>
          </View>
          
          <View style={[styles.connectionIndicator, isRealTimeConnected && styles.connected]}>
            <View style={[styles.connectionDot, isRealTimeConnected && styles.connectedDot]} />
            <Text style={[styles.connectionText, isRealTimeConnected && styles.connectedText]}>
              {isRealTimeConnected ? "Live" : "Offline"}
            </Text>
          </View>
        </View>

        {/* View Mode Toggle */}
        <View style={styles.viewModeContainer}>
          <TouchableOpacity
            style={[styles.viewModeButton, viewMode === "summary" && styles.activeViewModeButton]}
            onPress={() => setViewMode("summary")}
          >
            <Ionicons name="list" size={scale(16)} color={viewMode === "summary" ? "#FFFFFF" : "#6B7280"} />
            <Text style={[styles.viewModeText, viewMode === "summary" && styles.activeViewModeText]}>
              Summary
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewModeButton, viewMode === "detailed" && styles.activeViewModeButton]}
            onPress={() => setViewMode("detailed")}
          >
            <Ionicons name="grid" size={scale(16)} color={viewMode === "detailed" ? "#FFFFFF" : "#6B7280"} />
            <Text style={[styles.viewModeText, viewMode === "detailed" && styles.activeViewModeText]}>
              Detailed
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Statistics */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{filteredSummaries.length}</Text>
          <Text style={styles.statLabel}>Students</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{allSanctions.filter(s => s.status === "active").length}</Text>
          <Text style={styles.statLabel}>Active</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{filteredSummaries.filter(s => s.riskLevel === "CRITICAL").length}</Text>
          <Text style={styles.statLabel}>Critical</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{allSanctions.length}</Text>
          <Text style={styles.statLabel}>Total</Text>
        </View>
      </View>
    </View>
  )

  const renderSearchAndFilters = () => (
    <View style={styles.filtersContainer}>
      {/* Search Bar */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={scale(20)} color="#6B7280" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search students..."
          placeholderTextColor="#9CA3AF"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      {/* Filters */}
      {renderFilterButton(departmentOptions, filters.department, (value) => setFilters(prev => ({...prev, department: value})), "Department")}
      {renderFilterButton(courseOptions, filters.course, (value) => setFilters(prev => ({...prev, course: value})), "Course")}
      {renderFilterButton(yearOptions, filters.year, (value) => setFilters(prev => ({...prev, year: value})), "Year")}
      {renderFilterButton(riskLevelOptions, filters.riskLevel, (value) => setFilters(prev => ({...prev, riskLevel: value})), "Risk Level")}
    </View>
  )

  const renderStudentSummaryCard = ({ item }: { item: StudentSummary }) => (
    <TouchableOpacity
      style={[styles.studentCard, { borderLeftColor: getRiskLevelColor(item.riskLevel) }]}
      activeOpacity={0.7}
      onPress={() => viewStudentDetails(item)}
    >
      <View style={styles.cardHeader}>
        <View style={styles.studentInfo}>
          <Text style={styles.studentName} numberOfLines={1}>{item.fullName}</Text>
          <Text style={styles.studentId}>ID: {item.studentId}</Text>
          <Text style={styles.studentDepartment}>{item.department} - {item.course}</Text>
          <Text style={styles.studentSection}>{item.year} - Section {item.section}</Text>
        </View>
        <View style={styles.riskBadgeContainer}>
          <View style={[styles.riskBadge, { backgroundColor: getRiskLevelColor(item.riskLevel) }]}>
            <Text style={styles.riskBadgeText}>{item.riskLevel}</Text>
          </View>
        </View>
      </View>

      <View style={styles.sanctionsStats}>
        <View style={styles.statBox}>
          <Text style={styles.statBoxNumber}>{item.totalSanctions}</Text>
          <Text style={styles.statBoxLabel}>Total</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statBoxNumber, { color: "#EF4444" }]}>{item.activeSanctions}</Text>
          <Text style={styles.statBoxLabel}>Active</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statBoxNumber, { color: "#F59E0B" }]}>{item.appealedSanctions}</Text>
          <Text style={styles.statBoxLabel}>Appealed</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={[styles.statBoxNumber, { color: "#10B981" }]}>{item.resolvedSanctions}</Text>
          <Text style={styles.statBoxLabel}>Resolved</Text>
        </View>
      </View>

      <View style={styles.cardFooter}>
        <Text style={styles.lastSanctionText}>Last: {item.lastSanctionDate}</Text>
        <Ionicons name="chevron-forward" size={scale(16)} color="#9CA3AF" />
      </View>
    </TouchableOpacity>
  )

  const renderStudentDetailModal = () => (
    <Modal
      visible={studentDetailModalVisible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => setStudentDetailModalVisible(false)}
    >
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <TouchableOpacity
            onPress={() => setStudentDetailModalVisible(false)}
            style={styles.modalCloseButton}
          >
            <Ionicons name="close" size={scale(24)} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>
            {selectedStudent?.fullName} - Sanctions Detail
          </Text>
        </View>

        {selectedStudent && (
          <View style={styles.modalStudentInfo}>
            <Text style={styles.modalStudentName}>{selectedStudent.fullName}</Text>
            <Text style={styles.modalStudentDetails}>
              {selectedStudent.studentId} • {selectedStudent.department} • {selectedStudent.course}
            </Text>
            <View style={[styles.modalRiskBadge, { backgroundColor: getRiskLevelColor(selectedStudent.riskLevel) }]}>
              <Text style={styles.modalRiskBadgeText}>Risk Level: {selectedStudent.riskLevel}</Text>
            </View>
          </View>
        )}

        <FlatList
          data={selectedStudentSanctions}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={styles.sanctionDetailCard}>
              <View style={styles.sanctionDetailHeader}>
                <Text style={styles.sanctionDetailType}>{item.sanctionType}</Text>
                <View style={[styles.sanctionDetailStatus, { backgroundColor: `${getRiskLevelColor(item.severity)}20` }]}>
                  <Text style={[styles.sanctionDetailStatusText, { color: getRiskLevelColor(item.severity) }]}>
                    {item.status.toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text style={styles.sanctionDetailReason}>{item.reason}</Text>
              <Text style={styles.sanctionDetailDescription} numberOfLines={2}>{item.description}</Text>
              <View style={styles.sanctionDetailFooter}>
                <Text style={styles.sanctionDetailDate}>Issued: {item.dateIssued}</Text>
                <Text style={styles.sanctionDetailIssuer}>By: {item.issuedBy}</Text>
              </View>
              
              {/* Admin Actions */}
              <View style={styles.adminActions}>
                <TouchableOpacity
                  style={[styles.actionButton, { backgroundColor: "#10B981" }]}
                  onPress={() => updateSanctionStatus(item.id, "resolved")}
                >
                  <Text style={styles.actionButtonText}>Resolve</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, { backgroundColor: "#F59E0B" }]}
                  onPress={() => updateSanctionStatus(item.id, "appealed")}
                >
                  <Text style={styles.actionButtonText}>Appeal</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, { backgroundColor: "#EF4444" }]}
                  onPress={() => updateSanctionStatus(item.id, "active")}
                >
                  <Text style={styles.actionButtonText}>Activate</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
          contentContainerStyle={styles.modalListContainer}
          showsVerticalScrollIndicator={false}
        />
      </SafeAreaView>
    </Modal>
  )

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="analytics-outline" size={scale(64)} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>No Student Data Found</Text>
      <Text style={styles.emptySubtitle}>
        {searchQuery ? "Try adjusting your search criteria" : "No sanctions data available"}
      </Text>
    </View>
  )

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.accessDeniedContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <Ionicons name="shield-outline" size={scale(64)} color="#EF4444" />
        <Text style={styles.accessDeniedTitle}>Access Denied</Text>
        <Text style={styles.accessDeniedText}>You don't have permission to view sanctions tracking.</Text>
      </SafeAreaView>
    )
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#DC2626" />
        <Text style={styles.loadingText}>Loading sanctions tracking data...</Text>
      </SafeAreaView>
    )
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ flexGrow: 1 }}>
      <SafeAreaView>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <FlatList
          data={filteredSummaries}
          keyExtractor={(item) => item.studentId}
          renderItem={renderStudentSummaryCard}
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
        {renderStudentDetailModal()}
      </SafeAreaView>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  headerContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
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
    padding: scale(8),
    marginBottom: scale(12),
    borderRadius: scale(8),
    backgroundColor: "#F3F4F6",
    alignSelf: "flex-start",
  },
  headerContent: {
    marginBottom: scale(16),
  },
  headerTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: scale(16),
  },
  headerText: {
    marginLeft: scale(16),
    flex: 1,
  },
  title: {
    fontSize: scale(20),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: scale(14),
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
  },
  connectionIndicator: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    paddingHorizontal: scale(8),
    paddingVertical: scale(4),
    borderRadius: scale(12),
  },
  connected: {
    backgroundColor: "#F0FDF4",
  },
  connectionDot: {
    width: scale(6),
    height: scale(6),
    borderRadius: scale(3),
    backgroundColor: "#EF4444",
    marginRight: scale(4),
  },
  connectedDot: {
    backgroundColor: "#10B981",
  },
  connectionText: {
    fontSize: scale(10),
    fontWeight: isIOS ? "600" : "bold",
    color: "#EF4444",
  },
  connectedText: {
    color: "#10B981",
  },
  viewModeContainer: {
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    borderRadius: scale(8),
    padding: scale(2),
  },
  viewModeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: scale(8),
    paddingHorizontal: scale(12),
    borderRadius: scale(6),
    gap: scale(6),
  },
  activeViewModeButton: {
    backgroundColor: "#DC2626",
  },
  viewModeText: {
    fontSize: scale(12),
    fontWeight: isIOS ? "500" : "400",
    color: "#6B7280",
  },
  activeViewModeText: {
    color: "#FFFFFF",
  },
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  statItem: {
    alignItems: "center",
  },
  statNumber: {
    fontSize: scale(18),
    fontWeight: isIOS ? "700" : "bold",
    color: "#DC2626",
    marginBottom: scale(4),
  },
  statLabel: {
    fontSize: scale(10),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
    textAlign: "center",
  },
  filtersContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingBottom: scale(16),
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: scale(12),
    paddingHorizontal: scale(16),
    paddingVertical: scale(12),
    marginBottom: scale(16),
  },
  searchIcon: {
    marginRight: scale(12),
  },
  searchInput: {
    flex: 1,
    fontSize: scale(16),
    color: "#1F2937",
  },
  filterGroup: {
    marginBottom: scale(12),
  },
  filterGroupLabel: {
    fontSize: scale(12),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginBottom: scale(8),
  },
  filterButton: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: scale(12),
    paddingVertical: scale(6),
    borderRadius: scale(16),
    marginRight: scale(8),
  },
  activeFilterButton: {
    backgroundColor: "#DC2626",
  },
  filterButtonText: {
    fontSize: scale(11),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  activeFilterButtonText: {
    color: "#FFFFFF",
  },
  listContainer: {
    paddingHorizontal: scale(20),
    paddingTop: scale(16),
    paddingBottom: scale(40),
  },
  studentCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(16),
    padding: scale(16),
    borderLeftWidth: 4,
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
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: scale(12),
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: scale(2),
  },
  studentId: {
    fontSize: scale(12),
    color: "#6B7280",
    marginBottom: scale(2),
  },
  studentDepartment: {
    fontSize: scale(12),
    color: "#6B7280",
    marginBottom: scale(2),
  },
  studentSection: {
    fontSize: scale(12),
    color: "#6B7280",
  },
  riskBadgeContainer: {
    alignItems: "flex-end",
  },
  riskBadge: {
    paddingHorizontal: scale(8),
    paddingVertical: scale(4),
    borderRadius: scale(12),
  },
  riskBadgeText: {
    fontSize: scale(10),
    fontWeight: isIOS ? "700" : "bold",
    color: "#FFFFFF",
  },
  sanctionsStats: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: scale(12),
    paddingVertical: scale(12),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: "#E5E7EB",
  },
  statBox: {
    alignItems: "center",
  },
  statBoxNumber: {
    fontSize: scale(16),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: scale(2),
  },
  statBoxLabel: {
    fontSize: scale(10),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  lastSanctionText: {
    fontSize: scale(12),
    color: "#9CA3AF",
  },
  separator: {
    height: scale(12),
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: scale(60),
  },
  emptyTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#9CA3AF",
    marginTop: scale(16),
    marginBottom: scale(8),
  },
  emptySubtitle: {
    fontSize: scale(14),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: scale(20),
    paddingHorizontal: scale(20),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingText: {
    fontSize: scale(16),
    color: "#6B7280",
    marginTop: scale(16),
    textAlign: "center",
  },
  accessDeniedContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: scale(40),
  },
  accessDeniedTitle: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#EF4444",
    marginTop: scale(24),
    marginBottom: scale(16),
  },
  accessDeniedText: {
    fontSize: scale(16),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: scale(24),
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  modalCloseButton: {
    padding: scale(8),
    marginRight: scale(12),
    borderRadius: scale(8),
    backgroundColor: "#F3F4F6",
  },
  modalTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    flex: 1,
  },
  modalStudentInfo: {
    backgroundColor: "#FFFFFF",
    padding: scale(20),
    marginBottom: scale(16),
    alignItems: "center",
  },
  modalStudentName: {
    fontSize: scale(20),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: scale(4),
  },
  modalStudentDetails: {
    fontSize: scale(14),
    color: "#6B7280",
    marginBottom: scale(12),
  },
  modalRiskBadge: {
    paddingHorizontal: scale(12),
    paddingVertical: scale(6),
    borderRadius: scale(16),
  },
  modalRiskBadgeText: {
    fontSize: scale(12),
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
  modalListContainer: {
    paddingHorizontal: scale(20),
    paddingBottom: scale(40),
  },
  sanctionDetailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(12),
    padding: scale(16),
    marginBottom: scale(12),
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  sanctionDetailHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: scale(8),
  },
  sanctionDetailType: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#DC2626",
  },
  sanctionDetailStatus: {
    paddingHorizontal: scale(8),
    paddingVertical: scale(4),
    borderRadius: scale(12),
  },
  sanctionDetailStatusText: {
    fontSize: scale(10),
    fontWeight: isIOS ? "700" : "bold",
  },
  sanctionDetailReason: {
    fontSize: scale(14),
    fontWeight: isIOS ? "500" : "400",
    color: "#374151",
    marginBottom: scale(4),
  },
  sanctionDetailDescription: {
    fontSize: scale(12),
    color: "#6B7280",
    lineHeight: scale(16),
    marginBottom: scale(8),
  },
  sanctionDetailFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: scale(12),
  },
  sanctionDetailDate: {
    fontSize: scale(11),
    color: "#9CA3AF",
  },
  sanctionDetailIssuer: {
    fontSize: scale(11),
    color: "#9CA3AF",
  },
  adminActions: {
    flexDirection: "row",
    gap: scale(8),
    paddingTop: scale(8),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  actionButton: {
    flex: 1,
    paddingVertical: scale(8),
    paddingHorizontal: scale(12),
    borderRadius: scale(8),
    alignItems: "center",
  },
  actionButtonText: {
    fontSize: scale(12),
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
})

export default AdminSanctionsTrackingScreen
