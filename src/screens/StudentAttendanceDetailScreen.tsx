"use client"

import { Ionicons } from "@expo/vector-icons"
import { useNavigation, useRoute } from "@react-navigation/native"
import { format } from "date-fns"
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, where } from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from "../../hooks/useAuth"
import { db } from "../../src/firebase/config"

const isIOS = Platform.OS === "ios"

type AttendanceRecord = {
  id: string
  type: string
  status: string
  timestamp: Date
  eventName: string
  venue: string
  displayTime?: string
  authMethod?: string
}

type RouteParams = {
  fullName: string
  studentId: string
  department?: string
  course?: string
  year?: string
  section?: string
}

const StudentAttendanceDetailScreen = () => {
  const route = useRoute()
  const navigation = useNavigation()
  const { user } = useAuth()
  const { 
    fullName, 
    studentId, 
    department = "Unknown", 
    course = "", 
    year = "", 
    section = "" 
  } = route.params as RouteParams

  const [records, setRecords] = useState<AttendanceRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [isRealTimeConnected, setIsRealTimeConnected] = useState(false)
  const [attendanceStats, setAttendanceStats] = useState({
    totalEvents: 0,
    checkIns: 0,
    checkOuts: 0,
    presentCount: 0,
    lateCount: 0,
    absentCount: 0,
    attendanceRate: 0,
  })

  // Activity logging function
  const logActivity = async (action: string, details: string) => {
    try {
      await addDoc(collection(db, "activityLogs"), {
        userId: user?.uid || "system",
        userEmail: user?.email || "system@app.com",
        userName: user?.displayName || user?.fullName || "System",
        action: action,
        timestamp: new Date().toISOString(),
        details: details,
        studentId: studentId,
        studentName: fullName,
        department: department,
        ipAddress: "N/A",
        deviceInfo: isIOS ? "iOS Device" : "Android Device",
        createdAt: serverTimestamp(),
      })
      console.log("📝 Activity logged:", action, details)
    } catch (error) {
      console.error("❌ Failed to log activity:", error)
    }
  }

  useEffect(() => {
    setupRealtimeAttendanceTracking()
    return () => {
      logActivity(
        "student_attendance_detail_closed",
        `Closed attendance details for ${fullName} (${studentId})`
      )
    }
  }, [studentId])

  useEffect(() => {
    calculateAttendanceStats()
  }, [records])

  const calculateAttendanceStats = () => {
    const totalEvents = records.length
    const checkIns = records.filter((r) => r.type.toLowerCase() === "checkin").length
    const checkOuts = records.filter((r) => r.type.toLowerCase() === "checkout").length
    
    const presentCount = records.filter((r) => 
      r.status.toLowerCase().includes("present") || 
      r.status.toLowerCase().includes("on time")
    ).length
    
    const lateCount = records.filter((r) => 
      r.status.toLowerCase().includes("late")
    ).length
    
    const absentCount = records.filter((r) => 
      r.status.toLowerCase().includes("absent")
    ).length

    const attendanceRate = totalEvents > 0 ? ((presentCount + lateCount) / totalEvents) * 100 : 0

    setAttendanceStats({
      totalEvents,
      checkIns,
      checkOuts,
      presentCount,
      lateCount,
      absentCount,
      attendanceRate,
    })
  }

  const setupRealtimeAttendanceTracking = async () => {
    try {
      // Log that user accessed student attendance details
      await logActivity(
        "student_attendance_detail_accessed",
        `Accessed attendance details for ${fullName} (${studentId}) from ${department} department`
      )

      const q = query(
        collection(db, "attendances"), 
        where("studentId", "==", studentId), 
        orderBy("timestamp", "desc")
      )

      const unsubscribe = onSnapshot(
        q,
        async (snapshot) => {
          console.log("📡 Real-time attendance update for", fullName, ":", snapshot.docs.length, "records")
          
          const data: AttendanceRecord[] = snapshot.docs.map((doc) => {
            const d = doc.data()
            return {
              id: doc.id,
              type: d.type ?? "checkin",
              status: d.status ?? "Present",
              timestamp: d.timestamp?.toDate?.() ?? new Date(),
              eventName: d.eventName ?? "Unknown Event",
              venue: d.venue ?? d.place ?? "Unknown Venue",
              displayTime: d.displayTime ?? "",
              authMethod: d.authMethod ?? "Manual",
            }
          })

          setRecords(data)
          setLoading(false)
          setRefreshing(false)
          setIsRealTimeConnected(true)

          // Log real-time attendance data sync
          await logActivity(
            "student_attendance_realtime_sync",
            `Real-time attendance sync for ${fullName}: ${data.length} records loaded`
          )
        },
        async (error) => {
          console.error("❌ Real-time attendance error:", error)
          setLoading(false)
          setRefreshing(false)
          setIsRealTimeConnected(false)
          
          await logActivity(
            "student_attendance_realtime_error",
            `Real-time attendance connection failed for ${fullName}: ${error.message}`
          )
        }
      )

      return () => {
        unsubscribe()
        console.log("🔌 Disconnected attendance listener for", fullName)
      }
    } catch (error) {
      console.error("❌ Error setting up attendance tracking:", error)
      setLoading(false)
      setIsRealTimeConnected(false)
    }
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await logActivity(
      "student_attendance_manual_refresh",
      `User manually refreshed attendance for ${fullName} (${studentId})`
    )
    // Real-time listener handles updates, just reset UI state
    setTimeout(() => setRefreshing(false), 500)
  }

  const getStatusColor = (status: string) => {
    const statusLower = status.toLowerCase()
    if (statusLower.includes("on time") || statusLower.includes("present")) return "#10B981"
    if (statusLower.includes("late")) return "#F59E0B"
    if (statusLower.includes("absent")) return "#EF4444"
    return "#6B7280"
  }

  const getStatusIcon = (status: string) => {
    const statusLower = status.toLowerCase()
    if (statusLower.includes("on time") || statusLower.includes("present")) return "checkmark-circle"
    if (statusLower.includes("late")) return "time"
    if (statusLower.includes("absent")) return "close-circle"
    return "help-circle"
  }

  const getAuthMethodIcon = (method: string) => {
    return method === "BIOMETRIC" ? "finger-print" : "keypad"
  }

  const handleBackPress = () => {
    if (navigation.canGoBack()) {
      navigation.goBack()
    }
  }

  const renderItem = ({ item }: { item: AttendanceRecord }) => {
    const time = item.displayTime || format(item.timestamp, "hh:mm a")
    const date = format(item.timestamp, "MMM dd, yyyy")
    const statusColor = getStatusColor(item.status)
    const statusIcon = getStatusIcon(item.status)
    const authIcon = getAuthMethodIcon(item.authMethod || "Manual")

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={[styles.statusIndicator, { backgroundColor: statusColor }]}>
            <Ionicons name={statusIcon as any} size={20} color="#FFFFFF" />
          </View>
          <View style={styles.cardContent}>
            <Text style={styles.eventName} numberOfLines={1}>{item.eventName}</Text>
            <Text style={[styles.status, { color: statusColor }]}>
              {item.type.toUpperCase()} • {item.status}
            </Text>
          </View>
          <View style={styles.timeContainer}>
            <Text style={styles.time}>{time}</Text>
            <Text style={styles.date}>{date}</Text>
          </View>
        </View>
        
        <View style={styles.cardBody}>
          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={16} color="#6B7280" />
            <Text style={styles.detail}>{item.venue}</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name={authIcon as any} size={16} color="#6B7280" />
            <Text style={styles.detail}>Auth: {item.authMethod || "Manual"}</Text>
          </View>
        </View>
      </View>
    )
  }

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      {/* Back Button */}
      <TouchableOpacity style={styles.backButton} onPress={handleBackPress} activeOpacity={0.7}>
        <Ionicons name="arrow-back" size={24} color="#1F2937" />
      </TouchableOpacity>

      <View style={styles.headerContent}>
        <View style={styles.studentInfoContainer}>
          <Ionicons name="person-circle" size={50} color="#3B82F6" />
          <View style={styles.headerText}>
            <Text style={styles.title}>{fullName}</Text>
            <Text style={styles.subtitle}>ID: {studentId}</Text>
            {course && year && section && (
              <Text style={styles.academicInfo}>
                {course} • {year} • Section {section}
              </Text>
            )}
            <Text style={styles.departmentText}>{department} Department</Text>
          </View>
          {/* Real-time connection indicator */}
          <View style={[styles.connectionIndicator, isRealTimeConnected && styles.connected]}>
            <View style={[styles.connectionDot, isRealTimeConnected && styles.connectedDot]} />
            <Text style={[styles.connectionText, isRealTimeConnected && styles.connectedText]}>
              {isRealTimeConnected ? "Live" : "Offline"}
            </Text>
          </View>
        </View>
      </View>

      {/* Enhanced Stats Container */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{attendanceStats.totalEvents}</Text>
          <Text style={styles.statLabel}>Total Events</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statNumber, { color: "#10B981" }]}>{attendanceStats.presentCount}</Text>
          <Text style={styles.statLabel}>Present</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statNumber, { color: "#F59E0B" }]}>{attendanceStats.lateCount}</Text>
          <Text style={styles.statLabel}>Late</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={[styles.statNumber, { color: "#EF4444" }]}>{attendanceStats.absentCount}</Text>
          <Text style={styles.statLabel}>Absent</Text>
        </View>
      </View>

      {/* Attendance Rate */}
      <View style={styles.attendanceRateContainer}>
        <Text style={styles.attendanceRateLabel}>Attendance Rate</Text>
        <Text style={styles.attendanceRateValue}>
          {attendanceStats.attendanceRate.toFixed(1)}%
        </Text>
      </View>
    </View>
  )

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="document-text-outline" size={64} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>No Attendance Records</Text>
      <Text style={styles.emptySubtitle}>
        {fullName} hasn't checked in to any events yet.
      </Text>
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Loading attendance records...</Text>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
      <FlatList
        data={records}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmptyState}
        refreshControl={
          <RefreshControl 
            refreshing={refreshing} 
            onRefresh={onRefresh} 
            colors={["#3B82F6"]} 
            tintColor="#3B82F6"
          />
        }
        contentContainerStyle={styles.listContainer}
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
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  headerContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 24,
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
    position: "absolute",
    top: 24,
    left: 20,
    zIndex: 1,
    padding: 8,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
  },
  headerContent: {
    marginTop: 40,
    marginBottom: 20,
  },
  studentInfoContainer: {
    flexDirection: "row",
    alignItems: "center",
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
    fontSize: 16,
    color: "#6B7280",
    marginBottom: 2,
  },
  academicInfo: {
    fontSize: 14,
    color: "#9CA3AF",
    marginBottom: 2,
  },
  departmentText: {
    fontSize: 14,
    color: "#3B82F6",
    fontWeight: isIOS ? "500" : "400",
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
  statsContainer: {
    flexDirection: "row",
    justifyContent: "space-around",
    marginBottom: 16,
  },
  statItem: {
    alignItems: "center",
  },
  statNumber: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#3B82F6",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    color: "#6B7280",
    textAlign: "center",
    fontWeight: isIOS ? "500" : "400",
  },
  attendanceRateContainer: {
    backgroundColor: "#F8FAFC",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  attendanceRateLabel: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 4,
    fontWeight: isIOS ? "500" : "400",
  },
  attendanceRateValue: {
    fontSize: 28,
    fontWeight: isIOS ? "700" : "bold",
    color: "#3B82F6",
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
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
    marginBottom: 12,
  },
  statusIndicator: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardContent: {
    flex: 1,
  },
  eventName: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 2,
  },
  status: {
    fontSize: 14,
    fontWeight: isIOS ? "500" : "400",
  },
  timeContainer: {
    alignItems: "flex-end",
  },
  time: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
  },
  date: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 2,
  },
  cardBody: {
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detail: {
    fontSize: 14,
    color: "#374151",
    flex: 1,
  },
  separator: {
    height: 12,
  },
  emptyContainer: {
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: isIOS ? "600" : "bold",
    color: "#9CA3AF",
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#6B7280",
    textAlign: "center",
  },
})

export default StudentAttendanceDetailScreen
