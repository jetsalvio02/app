"use client"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import { format, isAfter, isBefore, isToday, parse } from "date-fns"
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, type Unsubscribe } from "firebase/firestore"
import { useCallback, useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useAuth } from "../../hooks/useAuth"
import { db } from "../../src/firebase/config"
import { filterEventsByCurrentAcademicYear } from "../../utils/academicYear"
import type { EventType } from "../navigation/types"

const screenWidth = Dimensions.get("window").width
const filterButtonWidth = (screenWidth - 72) / 4 // Adjusted for 4 buttons with proper spacing

type EventWithDate = EventType & { fullDate: Date }

// Enhanced formatTime function to handle undefined values
const formatTime = (time: string | undefined): string => {
  if (!time) return "N/A"
  try {
    return format(parse(time, "hh:mm a", new Date()), "h:mm a")
  } catch {
    return time
  }
}

const formatDate = (dateString: string) => {
  try {
    const date = parse(dateString, "yyyy-MM-dd", new Date())
    return format(date, "MMM dd, yyyy")
  } catch {
    return dateString
  }
}

const getStatusLabel = (status: string) => {
  switch (status) {
    case "wholeday":
      return "Wholeday"
    case "half_day_morning":
      return "Half-day Morning"
    case "half_day_afternoon":
      return "Half-day Afternoon"
    default:
      return "Wholeday"
  }
}

function isDateRange(value: any): value is { start: Date; end: Date; label: string } {
  return (
    value &&
    typeof value === "object" &&
    "start" in value &&
    "end" in value &&
    "label" in value &&
    value.start instanceof Date &&
    value.end instanceof Date
  )
}

const normalizeDate = (dateValue: any): string => {
  if (typeof dateValue === "string") {
    return dateValue
  }
  // Handle Firestore Timestamp
  if (dateValue && typeof dateValue === "object" && "toDate" in dateValue && typeof dateValue.toDate === "function") {
    return dateValue.toDate().toISOString().split("T")[0]
  }
  // Handle Date object
  if (dateValue instanceof Date) {
    return dateValue.toISOString().split("T")[0]
  }
  // Handle date range object with start/end
  if (isDateRange(dateValue)) {
    return dateValue.start.toISOString().split("T")[0]
  }
  return ""
}

const EventsScreen = () => {
  const navigation = useNavigation<any>()
  const { user } = useAuth()
  const isAdmin = (user as any)?.isAdmin
  const [events, setEvents] = useState<EventWithDate[]>([])
  const [filteredEvents, setFilteredEvents] = useState<EventWithDate[]>([])
  const [activeFilter, setActiveFilter] = useState("All")
  const [refreshing, setRefreshing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [isRealTimeConnected, setIsRealTimeConnected] = useState(false)

  const applyFilter = (filter: string, eventList: EventWithDate[] = events) => {
    const now = new Date()
    let filtered = eventList

    switch (filter) {
      case "Today":
        filtered = eventList.filter((event) => isToday(event.fullDate))
        break
      case "Upcoming":
        filtered = eventList.filter((event) => isAfter(event.fullDate, now) && !isToday(event.fullDate))
        break
      case "Past":
        filtered = eventList.filter((event) => isBefore(event.fullDate, now) && !isToday(event.fullDate))
        break
      default:
        filtered = [...eventList]
    }

    setFilteredEvents(filtered.sort((a, b) => b.createdAt?.toMillis() - a.createdAt?.toMillis()))
  }

  // Enhanced real-time listener setup
  useEffect(() => {
    let unsubscribe: Unsubscribe

    const setupRealtimeListener = () => {
      try {
        setLoading(true)
        console.log("🔄 Setting up real-time events listener")
        const q = query(collection(db, "events"), orderBy("createdAt", "desc"))

        unsubscribe = onSnapshot(
          q,
          (snapshot) => {
            console.log("📡 Real-time events update received:", snapshot.docs.length, "events")
            const data = snapshot.docs.map((docSnap) => ({
              id: docSnap.id,
              ...docSnap.data(),
            })) as EventType[]

            const parsed: EventWithDate[] = data.map((event) => {
              try {
                // Normalize the date first
                const normalizedDate = normalizeDate(event.date)
                if (!normalizedDate) {
                  console.warn("Invalid date for event:", event.id, event.title, event.date)
                  return {
                    ...event,
                    fullDate: new Date(), // fallback to current date
                  }
                }

                // Use the first available time for date parsing
                const timeForDate =
                  event.morningAttendanceInStart || event.afternoonAttendanceInStart || event.startTime || "12:00 PM"

                // Try parsing with time first, fallback to date only
                let fullDate: Date
                try {
                  fullDate = parse(`${normalizedDate} ${timeForDate}`, "yyyy-MM-dd hh:mm a", new Date())
                  // Validate the parsed date
                  if (isNaN(fullDate.getTime())) {
                    throw new Error("Invalid parsed date")
                  }
                } catch {
                  // Fallback to date only parsing
                  fullDate = parse(normalizedDate, "yyyy-MM-dd", new Date())
                  if (isNaN(fullDate.getTime())) {
                    console.warn("Could not parse date for event:", event.id, event.title, normalizedDate)
                    fullDate = new Date() // ultimate fallback
                  }
                }

                return {
                  ...event,
                  date: normalizedDate,
                  fullDate,
                }
              } catch (error) {
                console.error("Error parsing event date:", event.id, event.title, error)
                return {
                  ...event,
                  fullDate: new Date(), // fallback to current date
                }
              }
            })

            // Filter events by current academic year
            const currentAcademicYearEvents = filterEventsByCurrentAcademicYear(parsed)
            console.log(
              "📅 Filtered events by current academic year:",
              currentAcademicYearEvents.length,
              "out of",
              parsed.length,
            )

            setEvents(currentAcademicYearEvents)
            applyFilter(activeFilter, currentAcademicYearEvents)
            setIsRealTimeConnected(true)
            setLoading(false)
            console.log("✅ Events real-time connection established successfully")
          },
          (error) => {
            console.error("❌ Real-time events listener error:", error)
            setIsRealTimeConnected(false)
            setLoading(false)
            if (error.code === "permission-denied") {
              Alert.alert("Access Denied", "You don't have permission to view events.")
            } else {
              Alert.alert(
                "Connection Error",
                "Failed to connect to real-time updates. Please check your internet connection and try again.",
              )
            }
          },
        )
        console.log("🔄 Real-time events listener setup completed")
      } catch (error) {
        console.error("❌ Error setting up real-time events listener:", error)
        setLoading(false)
        setIsRealTimeConnected(false)
      }
    }

    setupRealtimeListener()

    return () => {
      if (unsubscribe) {
        console.log("🔌 Disconnecting real-time events listener")
        unsubscribe()
        setIsRealTimeConnected(false)
      }
    }
  }, [])

  // Apply filter when activeFilter changes
  useEffect(() => {
    applyFilter(activeFilter)
  }, [activeFilter, events])

  const onRefresh = useCallback(async () => {
    setRefreshing(true)
    console.log("🔄 Manual refresh triggered for events")
    // The real-time listener will automatically update the data
    setTimeout(() => {
      setRefreshing(false)
      console.log("✅ Manual refresh completed for events")
    }, 1000)
  }, [])

  const handleFilterPress = (filter: string) => {
    setActiveFilter(filter)
  }

  const handleDelete = (eventId: string, title: string) => {
    Alert.alert("Delete Event", `Are you sure you want to delete "${title}"? This action cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            console.log("🗑️ Deleting event:", eventId, title)
            await deleteDoc(doc(db, "events", eventId))
            console.log("✅ Event deleted successfully")
            Alert.alert("Success", "Event deleted successfully.")
          } catch (error) {
            console.error("❌ Error deleting event:", error)
            Alert.alert("Error", "Failed to delete event. Please try again.")
          }
        },
      },
    ])
  }

  const getFilterCount = (filter: string) => {
    const now = new Date()
    switch (filter) {
      case "Today":
        return events.filter((event) => isToday(event.fullDate)).length
      case "Upcoming":
        return events.filter((event) => isAfter(event.fullDate, now) && !isToday(event.fullDate)).length
      case "Past":
        return events.filter((event) => isBefore(event.fullDate, now) && !isToday(event.fullDate)).length
      default:
        return events.length
    }
  }

  const getEventStatus = (event: EventWithDate) => {
    const now = new Date()
    if (isToday(event.fullDate)) {
      return { status: "today", color: "#10B981", bgColor: "#ECFDF5", text: "Today" }
    } else if (isAfter(event.fullDate, now)) {
      return { status: "upcoming", color: "#3B82F6", bgColor: "#EBF4FF", text: "Upcoming" }
    } else {
      return { status: "past", color: "#6B7280", bgColor: "#F3F4F6", text: "Past" }
    }
  }

  // Enhanced getEventScheduleInfo function with proper null checks
  const getEventScheduleInfo = (event: EventType) => {
    const status = event.status || "wholeday"

    // Determine which schedules to show based on status
    const showMorning = status === "wholeday" || status === "half_day_morning"
    const showAfternoon = status === "wholeday" || status === "half_day_afternoon"

    const schedules = []

    // Morning schedule with proper null checks
    if (
      showMorning &&
      event.morningAttendanceInStart &&
      event.morningAttendanceInEnd &&
      event.morningAttendanceOutStart &&
      event.morningAttendanceOutEnd
    ) {
      schedules.push({
        label: "Morning",
        checkIn: `${formatTime(event.morningAttendanceInStart)} - ${formatTime(event.morningAttendanceInEnd)}`,
        checkOut: `${formatTime(event.morningAttendanceOutStart)} - ${formatTime(event.morningAttendanceOutEnd)}`,
      })
    }

    // Afternoon schedule with proper null checks
    if (
      showAfternoon &&
      event.afternoonAttendanceInStart &&
      event.afternoonAttendanceInEnd &&
      event.afternoonAttendanceOutStart &&
      event.afternoonAttendanceOutEnd
    ) {
      schedules.push({
        label: "Afternoon",
        checkIn: `${formatTime(event.afternoonAttendanceInStart)} - ${formatTime(event.afternoonAttendanceInEnd)}`,
        checkOut: `${formatTime(event.afternoonAttendanceOutStart)} - ${formatTime(event.afternoonAttendanceOutEnd)}`,
      })
    }

    // Fallback to legacy fields if new structure is not available
    if (schedules.length === 0 && event.startTime && event.checkOutStart) {
      schedules.push({
        label: "Schedule",
        checkIn: `${formatTime(event.startTime)} - ${formatTime(event.endTime)}`,
        checkOut: `${formatTime(event.checkOutStart)} - ${formatTime(event.checkOutEnd)}`,
      })
    }

    // If no schedules are available, provide a default message
    if (schedules.length === 0) {
      schedules.push({
        label: "Schedule",
        checkIn: "Time not set",
        checkOut: "Time not set",
      })
    }

    return schedules
  }

  const renderFilter = (label: string, icon: string) => {
    const count = getFilterCount(label)
    const isActive = activeFilter === label
    return (
      <TouchableOpacity
        key={label}
        onPress={() => handleFilterPress(label)}
        style={[styles.filterButton, isActive && styles.activeFilter, { width: filterButtonWidth }]}
        activeOpacity={0.7}
      >
        <View style={styles.filterContent}>
          <Ionicons name={icon as any} size={16} color={isActive ? "#FFFFFF" : "#6B7280"} style={styles.filterIcon} />
          <Text style={[styles.filterText, isActive && styles.activeFilterText]}>{label}</Text>
          {count > 0 && (
            <View style={[styles.filterBadge, isActive && styles.activeFilterBadge]}>
              <Text style={[styles.filterBadgeText, isActive && styles.activeFilterBadgeText]}>{count}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    )
  }

  const renderItem = ({ item }: { item: EventWithDate }) => {
    const eventStatus = getEventStatus(item)
    const schedules = getEventScheduleInfo(item)
    const statusLabel = getStatusLabel(item.status || "wholeday")

    return (
      <TouchableOpacity style={styles.card} activeOpacity={0.7} onPress={() => handleEventPress(item)}>
        {/* Header */}
        <View style={styles.cardHeader}>
          <View style={styles.cardTitleContainer}>
            <Text style={styles.cardTitle} numberOfLines={2}>
              {item.title}
            </Text>
            <View style={styles.statusRow}>
              <View style={[styles.statusBadge, { backgroundColor: eventStatus.bgColor }]}>
                <Text style={[styles.statusText, { color: eventStatus.color }]}>{eventStatus.text}</Text>
              </View>
              <View style={styles.eventTypeBadge}>
                <Text style={styles.eventTypeText}>{statusLabel}</Text>
              </View>
            </View>
          </View>
          {isAdmin && (
            <View style={styles.adminIndicator}>
              <Ionicons name="shield-checkmark" size={16} color="#3B82F6" />
            </View>
          )}
        </View>

        {/* Event Details */}
        <View style={styles.detailsContainer}>
          <View style={styles.detailRow}>
            <Ionicons name="calendar-outline" size={18} color="#6B7280" />
            <Text style={styles.detailLabel}>Date</Text>
            <Text style={styles.detailValue}>{formatDate(item.date)}</Text>
          </View>
          <View style={styles.detailRow}>
            <Ionicons name="location-outline" size={18} color="#6B7280" />
            <Text style={styles.detailLabel}>Venue</Text>
            <Text style={styles.detailValue} numberOfLines={2}>
              {item.place}
            </Text>
          </View>
          {item.requiredToAttend && item.requiredToAttend.length > 0 && (
            <View style={styles.detailRow}>
              <Ionicons name="school-outline" size={18} color="#6B7280" />
              <Text style={styles.detailLabel}>Required</Text>
              <Text style={styles.detailValue} numberOfLines={2}>
                {item.requiredToAttend.join(", ")}
              </Text>
            </View>
          )}
          {item.assignedOfficers && item.assignedOfficers.length > 0 && (
            <View style={styles.detailRow}>
              <Ionicons name="people-outline" size={18} color="#6B7280" />
              <Text style={styles.detailLabel}>Officers</Text>
              <Text style={styles.detailValue} numberOfLines={2}>
                {item.assignedOfficers.join(", ")}
              </Text>
            </View>
          )}
        </View>

        {/* Schedule Section */}
        <View style={styles.timeSection}>
          <Text style={styles.timeSectionTitle}>Schedule</Text>
          {schedules.map((schedule, index) => (
            <View key={index} style={styles.scheduleBlock}>
              {schedules.length > 1 && <Text style={styles.scheduleLabel}>{schedule.label}</Text>}
              <View style={styles.timeContainer}>
                <View style={styles.timeBlock}>
                  <View style={styles.timeHeader}>
                    <Ionicons name="log-in-outline" size={16} color="#10B981" />
                    <Text style={styles.timeTitle}>Time-in</Text>
                  </View>
                  <Text style={styles.timeText}>{schedule.checkIn}</Text>
                </View>
                <View style={styles.timeDivider} />
                <View style={styles.timeBlock}>
                  <View style={styles.timeHeader}>
                    <Ionicons name="log-out-outline" size={16} color="#EF4444" />
                    <Text style={styles.timeTitle}>Time-out</Text>
                  </View>
                  <Text style={styles.timeText}>{schedule.checkOut}</Text>
                </View>
              </View>
            </View>
          ))}
        </View>

        {/* Reminder */}
        <View style={styles.reminderContainer}>
          <Ionicons name="information-circle-outline" size={16} color="#3B82F6" />
          <Text style={styles.reminderText}>Attendance tracking required for this event</Text>
        </View>

        {/* Admin Controls */}
        {isAdmin && (
          <View style={styles.adminControls}>
            <TouchableOpacity
              style={[styles.adminButton, styles.editButton]}
              onPress={() =>
                navigation.navigate("CreateEvent", {
                  isEdit: true,
                  event: item,
                })
              }
              activeOpacity={0.7}
            >
              <Ionicons name="pencil-outline" size={16} color="#3B82F6" />
              <Text style={styles.editButtonText}>Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.adminButton, styles.deleteButton]}
              onPress={() => handleDelete(item.id, item.title)}
              activeOpacity={0.7}
            >
              <Ionicons name="trash-outline" size={16} color="#EF4444" />
              <Text style={styles.deleteButtonText}>Delete</Text>
            </TouchableOpacity>
          </View>
        )}
      </TouchableOpacity>
    )
  }

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="calendar-outline" size={64} color="#D1D5DB" />
      <Text style={styles.emptyTitle}>No Events</Text>
      <Text style={styles.emptySubtitle}>
        {activeFilter === "All" ? "There are no events scheduled." : `No events found for "${activeFilter}".`}
      </Text>
      {isAdmin && (
        <TouchableOpacity
          style={styles.createButton}
          onPress={() => navigation.navigate("CreateEvent")}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
          <Text style={styles.createButtonText}>Create Event</Text>
        </TouchableOpacity>
      )}
    </View>
  )

  // Connection Indicator Component
  const ConnectionIndicator = () => (
    <View style={[styles.connectionIndicator, isRealTimeConnected && styles.connected]}>
      <View style={[styles.connectionDot, isRealTimeConnected && styles.connectedDot]} />
      <Text style={[styles.connectionText, isRealTimeConnected && styles.connectedText]}>
        {isRealTimeConnected ? "Live" : "Offline"}
      </Text>
    </View>
  )

  const handleEventPress = (event: EventWithDate) => {
    if (isAdmin) {
      navigation.navigate("CreateEvent", {
        isEdit: true,
        event: event,
      })
    } else {
      const eventStatus = getEventStatus(event)
      if (eventStatus.status === "today") {
        navigation.navigate("CheckInOut", {
          type: "checkin",
          fullName: user?.fullName || "User",
          eventId: event.id,
          studentId: (user as any)?.studentId,
          department: (user as any)?.department,
          eventTitle: event.title,
          eventLocation: event.place,
          eventLatitude: event.latitude,
          eventLongitude: event.longitude,
          eventRadius: event.radius || 100,
        })
      } else {
        Alert.alert("Event Not Today", "You can only check in/out for today's events.")
      }
    }
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading events...</Text>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Events</Text>
          <Text style={styles.headerSubtitle}>Track attendance for scheduled activities</Text>
        </View>
        <View style={styles.headerRight}>
          <ConnectionIndicator />
          {isAdmin && (
            <TouchableOpacity
              style={styles.addButton}
              onPress={() => navigation.navigate("CreateEvent")}
              activeOpacity={0.7}
            >
              <Ionicons name="add" size={24} color="#3B82F6" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Filters */}
      <View style={styles.filterContainer}>
        <View style={styles.filterRow}>
          {[
            { label: "All", icon: "list-outline" },
            { label: "Today", icon: "today-outline" },
            { label: "Upcoming", icon: "arrow-forward-outline" },
            { label: "Past", icon: "time-outline" },
          ].map(({ label, icon }) => renderFilter(label, icon))}
        </View>
      </View>

      {/* Content */}
      <FlatList
        data={filteredEvents}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={["#3B82F6"]} tintColor="#3B82F6" />
        }
        contentContainerStyle={[styles.listContent, filteredEvents.length === 0 && styles.emptyListContent]}
        ListEmptyComponent={renderEmptyState}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6B7280",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: "#FFFFFF",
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
    flex: 1,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: "#6B7280",
    lineHeight: 20,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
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
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#EF4444",
  },
  connectedText: {
    color: "#10B981",
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
  },
  filterContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  filterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 6,
  },
  filterButton: {
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 10,
    paddingHorizontal: 6,
  },
  activeFilter: {
    backgroundColor: "#3B82F6",
    borderColor: "#3B82F6",
  },
  filterContent: {
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterIcon: {
    marginBottom: 4,
  },
  filterText: {
    fontSize: 11,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#6B7280",
    textAlign: "center",
  },
  activeFilterText: {
    color: "#FFFFFF",
  },
  filterBadge: {
    position: "absolute",
    top: -8,
    right: -8,
    backgroundColor: "#EF4444",
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  activeFilterBadge: {
    backgroundColor: "#FFFFFF",
  },
  filterBadgeText: {
    fontSize: 9,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
  },
  activeFilterBadgeText: {
    color: "#3B82F6",
  },
  listContent: {
    padding: 20,
  },
  emptyListContent: {
    flexGrow: 1,
  },
  separator: {
    height: 16,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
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
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  cardTitleContainer: {
    flex: 1,
    marginRight: 12,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    lineHeight: 24,
    marginBottom: 8,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  eventTypeBadge: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  eventTypeText: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#6B7280",
  },
  adminIndicator: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "#EBF4FF",
    alignItems: "center",
    justifyContent: "center",
  },
  detailsContainer: {
    marginBottom: 16,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  detailLabel: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#6B7280",
    marginLeft: 12,
    minWidth: 60,
  },
  detailValue: {
    fontSize: 14,
    color: "#1F2937",
    flex: 1,
    marginLeft: 12,
  },
  timeSection: {
    marginBottom: 16,
  },
  timeSectionTitle: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 12,
  },
  scheduleBlock: {
    marginBottom: 12,
  },
  scheduleLabel: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginBottom: 8,
  },
  timeContainer: {
    flexDirection: "row",
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 16,
  },
  timeBlock: {
    flex: 1,
  },
  timeHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  timeTitle: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginLeft: 6,
  },
  timeText: {
    fontSize: 14,
    color: "#6B7280",
  },
  timeDivider: {
    width: 1,
    backgroundColor: "#E5E7EB",
    marginHorizontal: 16,
  },
  reminderContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EBF4FF",
    padding: 12,
    borderRadius: 8,
    marginBottom: 16,
  },
  reminderText: {
    fontSize: 13,
    color: "#3B82F6",
    marginLeft: 8,
    flex: 1,
  },
  adminControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  adminButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 8,
    flex: 1,
    justifyContent: "center",
  },
  editButton: {
    backgroundColor: "#EBF4FF",
    marginRight: 8,
  },
  deleteButton: {
    backgroundColor: "#FEF2F2",
    marginLeft: 8,
  },
  editButtonText: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#3B82F6",
    marginLeft: 6,
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#EF4444",
    marginLeft: 6,
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginTop: 16,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 16,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 24,
    marginBottom: 24,
  },
  createButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#3B82F6",
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  createButtonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
    marginLeft: 8,
  },
})

export default EventsScreen
