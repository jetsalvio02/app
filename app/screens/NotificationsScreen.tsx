"use client"
import { Ionicons } from "@expo/vector-icons"
import { endOfDay, format, isAfter, isToday, parse } from "date-fns"
import { addDoc, collection, doc, getDocs, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore"
import { useCallback, useEffect, useState } from "react"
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

// Helper function to normalize date for comparison
const normalizeDate = (dateValue: any): string => {
  if (typeof dateValue === "string") {
    return dateValue
  }
  // Handle Firestore Timestamp
  if (dateValue && typeof dateValue === "object" && dateValue.toDate) {
    return dateValue.toDate().toISOString().split("T")[0]
  }
  // Handle Date object
  if (dateValue instanceof Date) {
    return dateValue.toISOString().split("T")[0]
  }
  return ""
}

type NotificationType = {
  id: string
  title: string
  message: string
  timestamp: Date
  type: "Event" | "Announcement" | "System"
  priority: "high" | "medium" | "low"
  isRead: boolean
  userId?: string
  eventId?: string
  announcementId?: string
  createdAt: Date
}

const NotificationsScreen = () => {
  const { user } = useAuth()
  const [notifications, setNotifications] = useState<NotificationType[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState<"all" | "today" | "upcoming">("today")
  const [unreadCount, setUnreadCount] = useState(0)

  // Create notification when new event is created
  const createEventNotification = async (eventData: any) => {
    try {
      const notificationData = {
        title: `New Event: ${eventData.title || "Untitled Event"}`,
        message: `A new event has been scheduled at ${eventData.place || "TBD"}. Date: ${eventData.date || "TBD"}`,
        type: "Event",
        priority: isToday(parse(eventData.date || new Date().toISOString(), "yyyy-MM-dd", new Date()))
          ? "high"
          : "medium",
        isRead: false,
        userId: user?.uid || "",
        eventId: eventData.id,
        timestamp: new Date(),
        createdAt: new Date(),
      }

      // Add notification to Firestore
      await addDoc(collection(db, "notifications"), notificationData)
      console.log("✅ Event notification created successfully")
    } catch (error) {
      console.error("❌ Error creating event notification:", error)
    }
  }

  // Create notification when new announcement is created
  const createAnnouncementNotification = async (announcementData: any) => {
    try {
      const notificationData = {
        title: `New Announcement: ${announcementData.title || "Untitled Announcement"}`,
        message: announcementData.description || "New announcement has been posted",
        type: "Announcement",
        priority: "medium",
        isRead: false,
        userId: user?.uid || "",
        announcementId: announcementData.id,
        timestamp: new Date(),
        createdAt: new Date(),
      }

      // Add notification to Firestore
      await addDoc(collection(db, "notifications"), notificationData)
      console.log("✅ Announcement notification created successfully")
    } catch (error) {
      console.error("❌ Error creating announcement notification:", error)
    }
  }

  // Fetch notifications from Firestore
  const fetchNotifications = async () => {
    try {
      // Fetch stored notifications
      const notificationsSnap = await getDocs(
        query(collection(db, "notifications"), where("userId", "==", user?.uid || ""), orderBy("createdAt", "desc")),
      )

      const storedNotifications = notificationsSnap.docs.map((doc) => {
        const data = doc.data()
        return {
          id: doc.id,
          title: data.title,
          message: data.message,
          timestamp: data.timestamp?.toDate() || new Date(),
          type: data.type,
          priority: data.priority,
          isRead: data.isRead || false,
          userId: data.userId,
          eventId: data.eventId,
          announcementId: data.announcementId,
          createdAt: data.createdAt?.toDate() || new Date(),
        }
      })

      // Also fetch recent events and announcements as notifications if no stored notifications exist
      if (storedNotifications.length === 0) {
        const eventsSnap = await getDocs(collection(db, "events"))
        const announcementsSnap = await getDocs(collection(db, "announcements"))

        const eventNotifications = eventsSnap.docs.map((doc) => {
          const data = doc.data()
          const date = parse(data.date, "yyyy-MM-dd", new Date())
          return {
            id: `event_${doc.id}`,
            title: `Event: ${data.title}`,
            message: data.place ? `Location: ${data.place}` : "No location specified",
            timestamp: date,
            type: "Event" as const,
            priority: isToday(date) ? ("high" as const) : ("medium" as const),
            isRead: false,
            userId: user?.uid || "",
            eventId: doc.id,
            announcementId: undefined,
            createdAt: date,
          }
        })

        const announcementNotifications = announcementsSnap.docs.map((doc) => {
          const data = doc.data()
          const date = data.date ? parse(data.date, "yyyy-MM-dd", new Date()) : new Date()
          return {
            id: `announcement_${doc.id}`,
            title: `Announcement: ${data.title}`,
            message: data.description || "No description provided",
            timestamp: date,
            type: "Announcement" as const,
            priority: isToday(date) ? ("high" as const) : ("low" as const),
            isRead: false,
            userId: user?.uid || "",
            eventId: undefined,
            announcementId: doc.id,
            createdAt: date,
          }
        })

        storedNotifications.push(...eventNotifications, ...announcementNotifications)
      }

      let filteredNotifications = [...storedNotifications]

      // Apply filter
      const now = new Date()
      switch (filter) {
        case "today":
          filteredNotifications = filteredNotifications.filter((item) => isToday(item.timestamp))
          break
        case "upcoming":
          filteredNotifications = filteredNotifications.filter((item) => isAfter(item.timestamp, endOfDay(now)))
          break
        default:
          // Show all
          break
      }

      // Sort by recency (closest to current time first), then priority, then creation time
      filteredNotifications.sort((a, b) => {
        const timeDiffA = Math.abs(now.getTime() - a.timestamp.getTime())
        const timeDiffB = Math.abs(now.getTime() - b.timestamp.getTime())

        // First, sort by how close the date is to current time (smaller time difference = more recent)
        if (timeDiffA !== timeDiffB) {
          return timeDiffA - timeDiffB
        }

        // If same time difference, sort by priority
        const priorityOrder: { [key: string]: number } = { high: 3, medium: 2, low: 1 }
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[b.priority] - priorityOrder[a.priority]
        }

        // Finally, sort by creation time (most recent first)
        return b.createdAt.getTime() - a.createdAt.getTime()
      })

      setNotifications(filteredNotifications)

      // Update unread count
      const unread = filteredNotifications.filter((n) => !n.isRead).length
      setUnreadCount(unread)
    } catch (err) {
      console.log("Error fetching notifications:", err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  // Set up real-time listeners for events and announcements
  useEffect(() => {
    if (!user?.uid) return

    console.log("🔄 Setting up real-time notification listeners")

    // Listen for new events
    const eventsUnsubscribe = onSnapshot(
      query(collection(db, "events"), orderBy("date", "desc")),
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === "added") {
            const docData = change.doc.data()
            const eventData = {
              id: change.doc.id,
              title: docData.title || "Untitled Event",
              place: docData.place || "TBD",
              date: docData.date || new Date().toISOString().split("T")[0],
              ...docData,
            }
            console.log("📅 New event detected:", eventData.title)
            createEventNotification(eventData)
          }
        })
      },
      (error) => {
        console.error("❌ Events listener error:", error)
      },
    )

    // Listen for new announcements
    const announcementsUnsubscribe = onSnapshot(
      query(collection(db, "announcements"), orderBy("date", "desc")),
      (snapshot) => {
        snapshot.docChanges().forEach((change) => {
          if (change.type === "added") {
            const docData = change.doc.data()
            const announcementData = {
              id: change.doc.id,
              title: docData.title || "Untitled Announcement",
              description: docData.description || "No description provided",
              ...docData,
            }
            console.log("📢 New announcement detected:", announcementData.title)
            createAnnouncementNotification(announcementData)
          }
        })
      },
      (error) => {
        console.error("❌ Announcements listener error:", error)
      },
    )

    // Listen for notification changes
    const notificationsUnsubscribe = onSnapshot(
      query(collection(db, "notifications"), where("userId", "==", user.uid), orderBy("createdAt", "desc")),
      (snapshot) => {
        console.log("🔔 Notifications updated")
        fetchNotifications()
      },
      (error) => {
        console.error("❌ Notifications listener error:", error)
      },
    )

    return () => {
      console.log("🔌 Disconnecting notification listeners")
      eventsUnsubscribe()
      announcementsUnsubscribe()
      notificationsUnsubscribe()
    }
  }, [user?.uid])

  useEffect(() => {
    if (user?.uid) {
      fetchNotifications()
    }
  }, [filter, user?.uid])

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchNotifications()
  }, [])

  const markAsRead = async (id: string) => {
    try {
      // Update local state immediately
      setNotifications((prev) => prev.map((item) => (item.id === id ? { ...item, isRead: true } : item)))

      // Update unread count
      setUnreadCount((prev) => Math.max(0, prev - 1))

      // Update in Firestore if it's a stored notification
      if (!id.startsWith("event_") && !id.startsWith("announcement_")) {
        await updateDoc(doc(db, "notifications", id), { isRead: true })
        console.log("✅ Notification marked as read:", id)
      }
    } catch (error) {
      console.error("❌ Error marking notification as read:", error)
    }
  }

  const markAllAsRead = async () => {
    try {
      // Update local state
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })))
      setUnreadCount(0)

      // Update all unread notifications in Firestore
      const unreadNotifications = notifications.filter(
        (n) => !n.isRead && !n.id.startsWith("event_") && !n.id.startsWith("announcement_"),
      )

      const updatePromises = unreadNotifications.map((notification) =>
        updateDoc(doc(db, "notifications", notification.id), { isRead: true }),
      )

      await Promise.all(updatePromises)
      console.log("✅ All notifications marked as read")
    } catch (error) {
      console.error("❌ Error marking all notifications as read:", error)
    }
  }

  const getTypeIcon = (type: string) => {
    switch (type) {
      case "Event":
        return "calendar"
      case "Announcement":
        return "megaphone"
      case "System":
        return "settings"
      default:
        return "notifications"
    }
  }

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "high":
        return "#EF4444"
      case "medium":
        return "#F59E0B"
      case "low":
        return "#10B981"
      default:
        return "#6B7280"
    }
  }

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.headerContent}>
        <View style={styles.headerIconContainer}>
          <Ionicons name="notifications" size={32} color="#3B82F6" />
          {unreadCount > 0 && (
            <View style={styles.notificationBadge}>
              <Text style={styles.notificationBadgeText}>{unreadCount > 99 ? "99+" : unreadCount}</Text>
            </View>
          )}
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>Stay updated with events and announcements</Text>
        </View>
        {unreadCount > 0 && (
          <TouchableOpacity style={styles.markAllButton} onPress={markAllAsRead} activeOpacity={0.7}>
            <Text style={styles.markAllButtonText}>Mark All Read</Text>
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.statsContainer}>
      </View>
    </View>
  )

  const renderFilters = () => (
    <View style={styles.filtersContainer}>
      <View style={styles.filterRow}>
        {[
          { key: "today", label: "Today", icon: "today" },
          { key: "upcoming", label: "Upcoming", icon: "arrow-forward" },
          { key: "all", label: "All", icon: "list" },
        ].map(({ key, label, icon }) => (
          <TouchableOpacity
            key={key}
            style={[styles.filterButton, filter === key && styles.filterButtonActive]}
            onPress={() => setFilter(key as any)}
            activeOpacity={0.7}
          >
            <Ionicons
              name={icon as any}
              size={18}
              color={filter === key ? "#FFFFFF" : "#6B7280"}
              style={styles.filterIcon}
            />
            <Text style={[styles.filterText, filter === key && styles.filterTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  )

  const renderItem = ({ item }: { item: NotificationType }) => (
    <TouchableOpacity
      style={[styles.card, !item.isRead && styles.unreadCard]}
      onPress={() => markAsRead(item.id)}
      activeOpacity={0.7}
    >
      <View style={styles.cardHeader}>
        <View style={styles.iconContainer}>
          <Ionicons name={getTypeIcon(item.type) as any} size={24} color="#3B82F6" />
        </View>
        <View style={styles.cardContent}>
          <View style={styles.titleRow}>
            <Text style={[styles.cardTitle, !item.isRead && styles.unreadTitle]} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={[styles.priorityDot, { backgroundColor: getPriorityColor(item.priority) }]} />
          </View>
          <Text style={styles.cardMessage} numberOfLines={3}>
            {item.message}
          </Text>
          <View style={styles.cardFooter}>
            <View style={styles.typeContainer}>
              <View
                style={[
                  styles.typeBadge,
                  {
                    backgroundColor:
                      item.type === "Event" ? "#EBF4FF" : item.type === "Announcement" ? "#F0FDF4" : "#F3F4F6",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeText,
                    {
                      color: item.type === "Event" ? "#3B82F6" : item.type === "Announcement" ? "#10B981" : "#6B7280",
                    },
                  ]}
                >
                  {item.type}
                </Text>
              </View>
            </View>
            <View style={styles.timeContainer}>
              <Ionicons name="time" size={14} color="#6B7280" />
              <Text style={styles.timeText}>{format(item.timestamp, "MMM d, h:mm a")}</Text>
            </View>
          </View>
        </View>
      </View>
      {!item.isRead && <View style={styles.unreadIndicator} />}
    </TouchableOpacity>
  )

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="notifications-outline" size={64} color="#D1D5DB" />
      <Text style={styles.emptyTitle}>No Notifications</Text>
      <Text style={styles.emptySubtitle}>
        {filter === "today"
          ? "No notifications for today."
          : filter === "upcoming"
            ? "No upcoming notifications."
            : "You're all caught up!"}
      </Text>
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar
          barStyle={isIOS ? "dark-content" : "dark-content"}
          backgroundColor={isIOS ? undefined : "#FFFFFF"}
          translucent={false}
        />
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Loading notifications...</Text>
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
      <FlatList
        data={notifications}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={
          <View>
            {renderHeader()}
            {renderFilters()}
          </View>
        }
        ListEmptyComponent={renderEmptyState}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#3B82F6"]} />}
        contentContainerStyle={[styles.listContent, notifications.length === 0 && styles.emptyListContent]}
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
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  headerIconContainer: {
    position: "relative",
  },
  notificationBadge: {
    position: "absolute",
    top: -8,
    right: -8,
    backgroundColor: "#EF4444",
    borderRadius: 12,
    minWidth: 24,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  notificationBadgeText: {
    fontSize: 10,
    fontWeight: isIOS ? "700" : "bold",
    color: "#FFFFFF",
  },
  headerText: {
    marginLeft: 16,
    flex: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 16,
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
  },
  markAllButton: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  markAllButtonText: {
    fontSize: 12,
    fontWeight: isIOS ? "600" : "bold",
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
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#3B82F6",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  filtersContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  filterButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  filterButtonActive: {
    backgroundColor: "#3B82F6",
    borderColor: "#3B82F6",
  },
  filterIcon: {
    marginRight: 6,
  },
  filterText: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#6B7280",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  listContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  separator: {
    height: 12,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    position: "relative",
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
  unreadCard: {
    borderLeftWidth: 4,
    borderLeftColor: "#3B82F6",
    backgroundColor: "#FEFEFE",
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  iconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EBF4FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 12,
  },
  cardContent: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    flex: 1,
    marginRight: 8,
    lineHeight: 20,
  },
  unreadTitle: {
    color: "#1F2937",
    fontWeight: isIOS ? "700" : "bold",
  },
  priorityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  cardMessage: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 20,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  typeContainer: {
    flexDirection: "row",
    alignItems: "center",
  },
  typeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  typeText: {
    fontSize: 12,
    fontWeight: isIOS ? "600" : "bold",
  },
  timeContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  timeText: {
    fontSize: 12,
    color: "#6B7280",
  },
  unreadIndicator: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#3B82F6",
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 24,
  },
})

export default NotificationsScreen
