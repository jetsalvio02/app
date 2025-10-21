"use client"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import { format, formatDistanceToNow, isToday, isYesterday, parseISO } from "date-fns"
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
  type Unsubscribe,
} from "firebase/firestore"
import type React from "react"
import { useCallback, useEffect, useMemo, useState } from "react"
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

const screenWidth = Dimensions.get("window").width
const isIOS = Platform.OS === "ios"
const isWeb = Platform.OS === "web"

const scale = (size: number) => {
  const baseWidth = 375
  const scaledSize = (screenWidth / baseWidth) * size

  // Cap scaling on web to prevent oversized elements
  if (isWeb) {
    return Math.min(scaledSize, size * 1.2)
  }

  return scaledSize
}

// Enhanced TypeScript interfaces
interface ActivityLogType {
  id: string
  userId: string
  userEmail: string
  userName: string
  action: string
  timestamp: string
  eventId?: string
  eventTitle?: string
  details?: string
  ipAddress?: string
  deviceInfo?: string
  isAdmin?: boolean
  department?: string
  createdAt?: any
  updatedAt?: any
}

interface User {
  uid: string
  email?: string
  displayName?: string
  isAdmin?: boolean
  department?: string
  fullName?: string
}

interface SearchBarProps {
  searchQuery: string
  onSearchChange: (text: string) => void
  onClear: () => void
}

interface ActivityCardProps {
  item: ActivityLogType
  index: number
  currentUserId?: string
  isAdmin?: boolean
  isCBAAdmin?: boolean
  onDelete: (item: ActivityLogType) => void
  onViewDetails: (item: ActivityLogType) => void
}

interface EmptyStateProps {
  searchQuery: string
  onClearSearch: () => void
}

interface StatsCardProps {
  title: string
  value: string
  icon: string
  color: string
  backgroundColor: string
}

interface ActivityDetailModalProps {
  visible: boolean
  activity: ActivityLogType | null
  onClose: () => void
  onDelete: (item: ActivityLogType) => void
  isCBAAdmin: boolean
}

// Constants
const ADMIN_USERS = ["Rhea Lyn Benong", "Roie Gonzaga", "Normyn Mamar"]
const ITEMS_PER_BATCH = 15

// Utility functions
const getActionDescription = (action: string): string => {
  const actionLower = action.toLowerCase()
  const actionMap: Record<string, string> = {
    login: "Signed In",
    logout: "Signed Out",
    signup: "Account Created",
    register: "Registered",
    checkin: "Checked In",
    checkout: "Checked Out",
    event_create: "Created Event",
    event_update: "Updated Event",
    announcement_create: "Posted Announcement",
    cba_student_list_access: "Viewed Student List",
    cba_student_search: "Searched Students",
    cba_student_filter: "Filtered Students",
    cba_student_view: "Viewed Student Profile",
    cba_student_refresh: "Refreshed Data",
    cba_student_data_fetch: "Loaded Data",
    cba_student_fetch_error: "Data Error",
  }

  for (const [key, value] of Object.entries(actionMap)) {
    if (actionLower.includes(key)) return value
  }
  return "Activity"
}

const getActionIcon = (action: string): string => {
  const actionLower = action.toLowerCase()
  if (actionLower.includes("login")) return "log-in"
  if (actionLower.includes("logout")) return "log-out"
  if (actionLower.includes("checkin")) return "checkmark-circle"
  if (actionLower.includes("checkout")) return "exit"
  if (actionLower.includes("create")) return "add-circle"
  if (actionLower.includes("update")) return "create"
  if (actionLower.includes("search")) return "search"
  if (actionLower.includes("view")) return "eye"
  if (actionLower.includes("error")) return "warning"
  return "flash"
}

const getActionColor = (action: string): string => {
  const actionLower = action.toLowerCase()
  if (actionLower.includes("login")) return "#10B981"
  if (actionLower.includes("logout")) return "#F59E0B"
  if (actionLower.includes("checkin")) return "#3B82F6"
  if (actionLower.includes("checkout")) return "#8B5CF6"
  if (actionLower.includes("create")) return "#06B6D4"
  if (actionLower.includes("error")) return "#EF4444"
  return "#6B7280"
}

const getUserDisplayName = (log: ActivityLogType, currentUserId?: string, isCurrentUserAdmin?: boolean): string => {
  const name = log.userName || log.userEmail?.split("@")[0] || "Unknown User"
  const isCurrentUser = log.userId === currentUserId
  let userType = "Student"

  if (
    Boolean(log.isAdmin) ||
    (isCurrentUser && Boolean(isCurrentUserAdmin)) ||
    ADMIN_USERS.some((adminName) => name.toLowerCase().includes(adminName.toLowerCase())) ||
    log.userEmail?.toLowerCase().includes("admin")
  ) {
    userType = "Admin"
  }

  return isCurrentUser ? "You" : name
}

const formatDateTime = (
  timestamp: string,
): {
  full: string
  relative: string
  date: string
  time: string
  dayLabel: string
} => {
  try {
    let date: Date
    if (timestamp.includes("T") || timestamp.includes("-")) {
      date = parseISO(timestamp)
    } else {
      date = new Date(Number.parseInt(timestamp))
    }

    let dayLabel = ""
    if (isToday(date)) {
      dayLabel = "Today"
    } else if (isYesterday(date)) {
      dayLabel = "Yesterday"
    } else {
      dayLabel = format(date, "MMM dd")
    }

    return {
      full: format(date, "MMMM dd, yyyy 'at' h:mm a"),
      relative: formatDistanceToNow(date, { addSuffix: true }),
      date: format(date, "MMM dd, yyyy"),
      time: format(date, "h:mm a"),
      dayLabel,
    }
  } catch (error) {
    console.error("Error formatting date:", error, "Timestamp:", timestamp)
    return {
      full: timestamp,
      relative: timestamp,
      date: timestamp,
      time: "",
      dayLabel: "Unknown",
    }
  }
}

// Component: Stats Card
const StatsCard: React.FC<StatsCardProps> = ({ title, value, icon, color, backgroundColor }) => (
  <View style={[styles.statsCard, { backgroundColor }]}>
    <View style={styles.statsIconContainer}>
      <Ionicons name={icon as any} size={scale(20)} color={color} />
    </View>
    <View style={styles.statsContent}>
      <Text style={styles.statsValue}>{value}</Text>
      <Text style={styles.statsTitle}>{title}</Text>
    </View>
  </View>
)

// Component: Search Bar
const SearchBar: React.FC<SearchBarProps> = ({ searchQuery, onSearchChange, onClear }) => (
  <View style={styles.searchContainer}>
    <View style={styles.searchInputContainer}>
      <Ionicons name="search" size={scale(20)} color="#9CA3AF" style={styles.searchIcon} />
      <TextInput
        style={styles.searchInput}
        placeholder="Search your activities..."
        placeholderTextColor="#9CA3AF"
        value={searchQuery}
        onChangeText={onSearchChange}
        autoCorrect={false}
        autoCapitalize="none"
        clearButtonMode="while-editing"
        returnKeyType="search"
      />
      {searchQuery.length > 0 && (
        <TouchableOpacity onPress={onClear} style={styles.clearButton}>
          <Ionicons name="close-circle" size={scale(20)} color="#9CA3AF" />
        </TouchableOpacity>
      )}
    </View>
  </View>
)

// Component: Activity Card
const ActivityCard: React.FC<ActivityCardProps> = ({
  item,
  index,
  currentUserId,
  isAdmin,
  isCBAAdmin,
  onDelete,
  onViewDetails,
}) => {
  const displayName = getUserDisplayName(item, currentUserId, isAdmin)
  const description = getActionDescription(item.action)
  const dateTime = formatDateTime(item.timestamp)
  const actionIcon = getActionIcon(item.action)
  const actionColor = getActionColor(item.action)

  const handleDelete = () => {
    Alert.alert(
      "Delete Activity",
      `Are you sure you want to delete this activity?\n\n"${description}" - ${dateTime.full}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => onDelete(item),
        },
      ],
    )
  }

  return (
    <TouchableOpacity style={styles.activityCard} onPress={() => onViewDetails(item)} activeOpacity={0.7}>
      <View style={styles.cardContent}>
        <View style={styles.cardLeft}>
          <View style={[styles.actionIconContainer, { backgroundColor: `${actionColor}15` }]}>
            <Ionicons name={actionIcon as any} size={scale(20)} color={actionColor} />
          </View>
          <View style={styles.activityInfo}>
            <Text style={styles.activityDescription}>{description}</Text>
            <Text style={styles.activityUser}>{displayName}</Text>
            {item.details && (
              <Text style={styles.activityDetails} numberOfLines={2}>
                {item.details}
              </Text>
            )}
          </View>
        </View>

        <View style={styles.cardRight}>
          <Text style={styles.timeLabel}>{dateTime.dayLabel}</Text>
          <Text style={styles.timeValue}>{dateTime.time}</Text>

          <View style={styles.cardActions}>
            <TouchableOpacity
              onPress={() => onViewDetails(item)}
              style={styles.viewButton}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="eye" size={scale(16)} color="#3B82F6" />
            </TouchableOpacity>

            {isCBAAdmin && (
              <TouchableOpacity
                onPress={handleDelete}
                style={styles.deleteButton}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="trash" size={scale(16)} color="#EF4444" />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </TouchableOpacity>
  )
}

// Component: Activity Detail Modal
const ActivityDetailModal: React.FC<ActivityDetailModalProps> = ({
  visible,
  activity,
  onClose,
  onDelete,
  isCBAAdmin,
}) => {
  if (!activity) return null

  const dateTime = formatDateTime(activity.timestamp)
  const displayName = getUserDisplayName(activity)
  const description = getActionDescription(activity.action)
  const actionIcon = getActionIcon(activity.action)
  const actionColor = getActionColor(activity.action)

  const handleDelete = () => {
    Alert.alert(
      "Delete Activity",
      `Are you sure you want to delete this activity?\n\n"${description}" - ${dateTime.full}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            onDelete(activity)
            onClose()
          },
        },
      ],
    )
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <TouchableOpacity onPress={onClose} style={styles.modalCloseButton}>
            <Ionicons name="close" size={scale(24)} color="#6B7280" />
          </TouchableOpacity>
          <Text style={styles.modalTitle}>Activity Details</Text>
          {isCBAAdmin && (
            <TouchableOpacity onPress={handleDelete} style={styles.modalDeleteButton}>
              <Ionicons name="trash" size={scale(20)} color="#EF4444" />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
          <View style={styles.modalActivityHeader}>
            <View style={[styles.modalActionIcon, { backgroundColor: `${actionColor}15` }]}>
              <Ionicons name={actionIcon as any} size={scale(32)} color={actionColor} />
            </View>
            <View style={styles.modalActivityInfo}>
              <Text style={styles.modalActivityTitle}>{description}</Text>
              <Text style={styles.modalActivityUser}>{displayName}</Text>
              <Text style={styles.modalActivityTime}>{dateTime.full}</Text>
            </View>
          </View>

          {activity.details && (
            <View style={styles.detailCard}>
              <Text style={styles.detailCardTitle}>Description</Text>
              <Text style={styles.detailCardContent}>{activity.details}</Text>
            </View>
          )}

          {activity.eventTitle && (
            <View style={styles.detailCard}>
              <Text style={styles.detailCardTitle}>Related Event</Text>
              <Text style={styles.detailCardContent}>{activity.eventTitle}</Text>
            </View>
          )}

          <View style={styles.detailCard}>
            <Text style={styles.detailCardTitle}>Technical Information</Text>
            <View style={styles.techInfoRow}>
              <Text style={styles.techInfoLabel}>Action Type:</Text>
              <Text style={styles.techInfoValue}>{activity.action}</Text>
            </View>
            <View style={styles.techInfoRow}>
              <Text style={styles.techInfoLabel}>User ID:</Text>
              <Text style={styles.techInfoValue}>{activity.userId}</Text>
            </View>
            <View style={styles.techInfoRow}>
              <Text style={styles.techInfoLabel}>Email:</Text>
              <Text style={styles.techInfoValue}>{activity.userEmail}</Text>
            </View>
            {activity.deviceInfo && (
              <View style={styles.techInfoRow}>
                <Text style={styles.techInfoLabel}>Device:</Text>
                <Text style={styles.techInfoValue}>{activity.deviceInfo}</Text>
              </View>
            )}
            <View style={styles.techInfoRow}>
              <Text style={styles.techInfoLabel}>Log ID:</Text>
              <Text style={styles.techInfoValue}>{activity.id}</Text>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  )
}

// Component: Empty State
const EmptyState: React.FC<EmptyStateProps> = ({ searchQuery, onClearSearch }) => (
  <View style={styles.emptyContainer}>
    <View style={styles.emptyIconContainer}>
      <Ionicons name="document-text-outline" size={scale(64)} color="#D1D5DB" />
    </View>
    <Text style={styles.emptyTitle}>{searchQuery ? "No matching activities" : "No activities yet"}</Text>
    <Text style={styles.emptySubtitle}>
      {searchQuery
        ? `No activities match "${searchQuery}". Try a different search term.`
        : "Your activities will appear here as you use the app."}
    </Text>
    {searchQuery && (
      <TouchableOpacity onPress={onClearSearch} style={styles.clearSearchButton}>
        <Text style={styles.clearSearchText}>Clear Search</Text>
      </TouchableOpacity>
    )}
  </View>
)

// Main Component
const ActivityLogScreen: React.FC = () => {
  const navigation = useNavigation<any>()
  const { user } = useAuth()
  const isAdmin = Boolean((user as any)?.isAdmin)
  const isCBAAdmin = Boolean(user?.department === "CBA" && user?.isAdmin && user?.fullName === "Rhea Lyn Benong")

  // State management
  const [activityLogs, setActivityLogs] = useState<ActivityLogType[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [refreshing, setRefreshing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [isRealTimeConnected, setIsRealTimeConnected] = useState(false)
  const [selectedActivity, setSelectedActivity] = useState<ActivityLogType | null>(null)
  const [modalVisible, setModalVisible] = useState(false)

  // Memoized filtered logs and stats
  const filteredLogs = useMemo(() => {
    if (!searchQuery.trim()) return activityLogs
    const searchLower = searchQuery.toLowerCase()
    return activityLogs.filter((log) => {
      const displayName = getUserDisplayName(log, user?.uid, isAdmin)
      const description = getActionDescription(log.action)
      const dateTime = formatDateTime(log.timestamp)
      return (
        log.userName?.toLowerCase().includes(searchLower) ||
        log.userEmail?.toLowerCase().includes(searchLower) ||
        log.action?.toLowerCase().includes(searchLower) ||
        description.toLowerCase().includes(searchLower) ||
        displayName.toLowerCase().includes(searchLower) ||
        log.department?.toLowerCase().includes(searchLower) ||
        dateTime.full.toLowerCase().includes(searchLower) ||
        log.details?.toLowerCase().includes(searchLower)
      )
    })
  }, [activityLogs, searchQuery, user?.uid, isAdmin])

  const stats = useMemo(() => {
    const today = new Date()
    const todayLogs = activityLogs.filter((log) => {
      const logDate = new Date(log.timestamp)
      return isToday(logDate)
    })

    const loginLogs = activityLogs.filter((log) => log.action.toLowerCase().includes("login"))
    const totalActivities = activityLogs.length

    return {
      today: todayLogs.length.toString(),
      total: totalActivities.toString(),
      logins: loginLogs.length.toString(),
    }
  }, [activityLogs])

  // Delete activity function
  const deleteActivity = async (activity: ActivityLogType) => {
    try {
      console.log("🗑️ Deleting activity log:", activity.id)
      await deleteDoc(doc(db, "activityLogs", activity.id))
      console.log("✅ Activity log deleted successfully")
      Alert.alert("Success", "Activity deleted successfully")
    } catch (error) {
      console.error("❌ Error deleting activity log:", error)
      Alert.alert("Error", "Failed to delete activity. Please try again.")
    }
  }

  // View activity details
  const viewActivityDetails = (activity: ActivityLogType) => {
    setSelectedActivity(activity)
    setModalVisible(true)
  }

  // Enhanced real-time listener setup
  useEffect(() => {
    if (!user?.uid) {
      setLoading(false)
      setActivityLogs([])
      return
    }

    let unsubscribe: Unsubscribe

    const setupRealtimeListener = () => {
      try {
        setLoading(true)

        let q
        if (isCBAAdmin) {
          console.log("🔍 Setting up CBA admin query")
          q = query(collection(db, "activityLogs"), orderBy("timestamp", "desc"), limit(1000))
        } else if (isAdmin) {
          console.log("🔍 Setting up admin query")
          q = query(collection(db, "activityLogs"), orderBy("timestamp", "desc"), limit(500))
        } else {
          console.log("🔍 Setting up user query")
          q = query(
            collection(db, "activityLogs"),
            where("userId", "==", user.uid),
            orderBy("timestamp", "desc"),
            limit(200),
          )
        }

        unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            console.log("📡 Real-time update received:", snapshot.docs.length, "logs")
            const data = snapshot.docs.map((docSnap) => {
              const docData = docSnap.data()
              return {
                id: docSnap.id,
                userId: docData.userId || "",
                userEmail: docData.userEmail || "",
                userName: docData.userName || "",
                action: docData.action || "",
                timestamp: docData.timestamp || "",
                eventId: docData.eventId || "",
                eventTitle: docData.eventTitle || "",
                details: docData.details || "",
                ipAddress: docData.ipAddress || "",
                deviceInfo: docData.deviceInfo || "",
                isAdmin: Boolean(docData.isAdmin),
                department: docData.department || "",
                createdAt: docData.createdAt,
                updatedAt: docData.updatedAt,
              } as ActivityLogType
            })

            // Filter for CBA-related activities if CBA admin
            let filteredData = data
            if (isCBAAdmin) {
              filteredData = data.filter((log) => {
                return (
                  log.department === "CBA" ||
                  log.action.toLowerCase().includes("cba") ||
                  log.userEmail?.toLowerCase().includes("cba") ||
                  log.userName === "Rhea Lyn Benong"
                )
              })
              console.log(`🎯 Filtered ${data.length} logs to ${filteredData.length} CBA-related activities`)
            }

            setActivityLogs(filteredData)
            setIsRealTimeConnected(true)
            setLoading(false)
            console.log("✅ Real-time connection established successfully")
          },
          (error) => {
            console.error("❌ Real-time listener error:", error)
            setIsRealTimeConnected(false)
            setLoading(false)
            if (error.code === "permission-denied") {
              Alert.alert("Access Denied", "You don't have permission to view activity logs.")
            } else {
              Alert.alert(
                "Connection Error",
                "Failed to connect to real-time updates. Please check your internet connection and try again.",
              )
            }
          },
        )
        console.log("🔄 Real-time listener setup completed")
      } catch (error) {
        console.error("❌ Error setting up real-time listener:", error)
        setLoading(false)
        setIsRealTimeConnected(false)
      }
    }

    setupRealtimeListener()

    return () => {
      if (unsubscribe) {
        console.log("🔌 Disconnecting real-time listener")
        unsubscribe()
        setIsRealTimeConnected(false)
      }
    }
  }, [user?.uid, isAdmin, isCBAAdmin])

  // Handlers
  const handleSearch = useCallback((text: string) => {
    setSearchQuery(text)
  }, [])

  const handleClearSearch = useCallback(() => {
    setSearchQuery("")
  }, [])

  const onRefresh = useCallback(async () => {
    if (!user) {
      setRefreshing(false)
      return
    }
    setRefreshing(true)
    console.log("🔄 Manual refresh triggered")
    setTimeout(() => {
      setRefreshing(false)
      console.log("✅ Manual refresh completed")
    }, 1000)
  }, [user])

  // Render functions
  const renderActivityCard = useCallback(
    ({ item, index }: { item: ActivityLogType; index: number }) => (
      <ActivityCard
        item={item}
        index={index}
        currentUserId={user?.uid}
        isAdmin={isAdmin}
        isCBAAdmin={isCBAAdmin}
        onDelete={deleteActivity}
        onViewDetails={viewActivityDetails}
      />
    ),
    [user?.uid, isAdmin, isCBAAdmin],
  )

  // Loading state
  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar
          barStyle={isIOS ? "dark-content" : "dark-content"}
          backgroundColor={isIOS ? undefined : "#FFFFFF"}
          translucent={false}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading your activities...</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle={isIOS ? "dark-content" : "dark-content"}
        backgroundColor={isIOS ? undefined : "#FFFFFF"}
        translucent={false}
      />

      <View style={styles.contentWrapper}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <Text style={styles.headerTitle}>My Activities</Text>
            <Text style={styles.headerSubtitle}>
              {isCBAAdmin
                ? "Monitor all CBA student activities"
                : isAdmin
                  ? "Monitor all user activities"
                  : "Track your app usage and activities"}
            </Text>

            {/* Connection Status */}
            <View style={styles.connectionStatus}>
              <View style={[styles.connectionDot, isRealTimeConnected && styles.connectedDot]} />
              <Text style={[styles.connectionText, isRealTimeConnected && styles.connectedText]}>
                {isRealTimeConnected ? "Live updates" : "Offline"}
              </Text>
            </View>
          </View>

          {isCBAAdmin && (
            <View style={styles.adminBadge}>
              <Ionicons name="shield-checkmark" size={scale(16)} color="#3B82F6" />
              <Text style={styles.adminBadgeText}>CBA ADMIN</Text>
            </View>
          )}
        </View>

        {/* Stats Cards */}
        <View style={styles.statsContainer}>
          <StatsCard title="Today" value={stats.today} icon="today" color="#3B82F6" backgroundColor="#EBF8FF" />
          <StatsCard title="Total" value={stats.total} icon="bar-chart" color="#10B981" backgroundColor="#F0FDF4" />
          <StatsCard title="Sign-ins" value={stats.logins} icon="log-in" color="#F59E0B" backgroundColor="#FFFBEB" />
        </View>

        {/* Search Bar */}
        <SearchBar searchQuery={searchQuery} onSearchChange={handleSearch} onClear={handleClearSearch} />

        {/* Activities List */}
        <FlatList
          data={filteredLogs}
          keyExtractor={(item) => item.id}
          renderItem={renderActivityCard}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#3B82F6"]} tintColor="#3B82F6" />
          }
          ListEmptyComponent={<EmptyState searchQuery={searchQuery} onClearSearch={handleClearSearch} />}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          initialNumToRender={ITEMS_PER_BATCH}
          maxToRenderPerBatch={10}
          windowSize={10}
          removeClippedSubviews={true}
        />

        {/* Activity Detail Modal */}
        <ActivityDetailModal
          visible={modalVisible}
          activity={selectedActivity}
          onClose={() => {
            setModalVisible(false)
            setSelectedActivity(null)
          }}
          onDelete={deleteActivity}
          isCBAAdmin={isCBAAdmin}
        />
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    ...Platform.select({
      web: {
        alignItems: "center",
      },
    }),
  },
  contentWrapper: {
    flex: 1,
    width: "100%",
    ...Platform.select({
      web: {
        maxWidth: 1200,
      },
    }),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingText: {
    marginTop: scale(16),
    fontSize: scale(16),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingTop: scale(20),
    paddingBottom: scale(16),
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
      web: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
    }),
  },
  headerContent: {
    marginBottom: scale(12),
  },
  headerTitle: {
    fontSize: scale(28),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: scale(4),
  },
  headerSubtitle: {
    fontSize: scale(16),
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
    marginBottom: scale(8),
  },
  connectionStatus: {
    flexDirection: "row",
    alignItems: "center",
  },
  connectionDot: {
    width: scale(8),
    height: scale(8),
    borderRadius: scale(4),
    backgroundColor: "#EF4444",
    marginRight: scale(6),
  },
  connectedDot: {
    backgroundColor: "#10B981",
  },
  connectionText: {
    fontSize: scale(12),
    fontWeight: isIOS ? "500" : "400",
    color: "#EF4444",
  },
  connectedText: {
    color: "#10B981",
  },
  adminBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EBF8FF",
    paddingHorizontal: scale(12),
    paddingVertical: scale(6),
    borderRadius: scale(16),
    alignSelf: "flex-start",
    gap: scale(4),
  },
  adminBadgeText: {
    fontSize: scale(12),
    fontWeight: isIOS ? "600" : "bold",
    color: "#3B82F6",
  },
  statsContainer: {
    flexDirection: "row",
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
    gap: scale(12),
  },
  statsCard: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    padding: scale(16),
    borderRadius: scale(12),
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
      web: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
      },
    }),
  },
  statsIconContainer: {
    marginRight: scale(12),
  },
  statsContent: {
    flex: 1,
  },
  statsValue: {
    fontSize: scale(20),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: scale(2),
  },
  statsTitle: {
    fontSize: scale(12),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  searchContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: scale(12),
    paddingHorizontal: scale(16),
    paddingVertical: scale(12),
  },
  searchIcon: {
    marginRight: scale(12),
  },
  searchInput: {
    flex: 1,
    fontSize: scale(16),
    color: "#1F2937",
    fontWeight: isIOS ? "400" : "normal",
  },
  clearButton: {
    marginLeft: scale(8),
    padding: scale(4),
  },
  listContainer: {
    paddingHorizontal: scale(20),
    paddingTop: scale(16),
    paddingBottom: scale(40),
  },
  activityCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(16),
    marginBottom: scale(12),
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
      web: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
    }),
  },
  cardContent: {
    flexDirection: "row",
    alignItems: "center",
    padding: scale(16),
  },
  cardLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  actionIconContainer: {
    width: scale(40),
    height: scale(40),
    borderRadius: scale(20),
    alignItems: "center",
    justifyContent: "center",
    marginRight: scale(12),
  },
  activityInfo: {
    flex: 1,
  },
  activityDescription: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: scale(2),
  },
  activityUser: {
    fontSize: scale(14),
    color: "#6B7280",
    marginBottom: scale(4),
  },
  activityDetails: {
    fontSize: scale(12),
    color: "#9CA3AF",
    lineHeight: scale(16),
  },
  cardRight: {
    alignItems: "flex-end",
  },
  timeLabel: {
    fontSize: scale(12),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: scale(2),
  },
  timeValue: {
    fontSize: scale(14),
    color: "#1F2937",
    fontWeight: isIOS ? "600" : "bold",
    marginBottom: scale(8),
  },
  cardActions: {
    flexDirection: "row",
    gap: scale(8),
  },
  viewButton: {
    padding: scale(8),
    borderRadius: scale(8),
    backgroundColor: "#EBF8FF",
  },
  deleteButton: {
    padding: scale(8),
    borderRadius: scale(8),
    backgroundColor: "#FEF2F2",
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: scale(60),
    paddingHorizontal: scale(40),
  },
  emptyIconContainer: {
    marginBottom: scale(16),
  },
  emptyTitle: {
    fontSize: scale(20),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginBottom: scale(8),
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: scale(16),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: scale(24),
    marginBottom: scale(16),
  },
  clearSearchButton: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: scale(20),
    paddingVertical: scale(10),
    borderRadius: scale(8),
  },
  clearSearchText: {
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
  // Modal Styles
  modalContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  modalCloseButton: {
    padding: scale(8),
  },
  modalTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
  },
  modalDeleteButton: {
    padding: scale(8),
    backgroundColor: "#FEF2F2",
    borderRadius: scale(8),
  },
  modalContent: {
    flex: 1,
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
  },
  modalActivityHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: scale(24),
    padding: scale(16),
    backgroundColor: "#F8FAFC",
    borderRadius: scale(12),
  },
  modalActionIcon: {
    width: scale(48),
    height: scale(48),
    borderRadius: scale(24),
    alignItems: "center",
    justifyContent: "center",
    marginRight: scale(16),
  },
  modalActivityInfo: {
    flex: 1,
  },
  modalActivityTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: scale(4),
  },
  modalActivityUser: {
    fontSize: scale(14),
    color: "#6B7280",
    marginBottom: scale(4),
  },
  modalActivityTime: {
    fontSize: scale(12),
    color: "#9CA3AF",
  },
  detailCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(12),
    padding: scale(16),
    marginBottom: scale(16),
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  detailCardTitle: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: scale(8),
  },
  detailCardContent: {
    fontSize: scale(14),
    color: "#6B7280",
    lineHeight: scale(20),
  },
  techInfoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: scale(4),
  },
  techInfoLabel: {
    fontSize: scale(14),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  techInfoValue: {
    fontSize: scale(14),
    color: "#1F2937",
    fontWeight: isIOS ? "400" : "normal",
    flex: 1,
    textAlign: "right",
  },
})

export default ActivityLogScreen
