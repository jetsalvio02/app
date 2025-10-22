"use client";
import { Ionicons } from "@expo/vector-icons";
import { endOfWeek, format, startOfWeek } from "date-fns";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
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
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { auth, db } from "../../src/firebase/config";
import type { AttendanceRecord, UserType } from "../../src/navigation/types";
import { processMissedAttendanceForUser } from "../../src/utils/notificationUtils";

const { width: screenWidth } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";

interface AttendanceStats {
  total: number;
  onTime: number;
  absent: number;
  thisWeek: number;
}

interface CombinedAttendanceRecord {
  id: string;
  eventId: string;
  eventName: string;
  venue: string;
  timestamp: Date;
  checkIn?: AttendanceRecord;
  checkOut?: AttendanceRecord;
  isComplete: boolean;
  completionRatio: string; // "0/2", "1/2", or "2/2"
  overallStatus: string;
  viewedByAdmin: boolean;
  hasCheckInAction: boolean; // Actually performed check-in (not absent)
  hasCheckOutAction: boolean; // Actually performed check-out (not absent)
}

const AttendancesScreen = () => {
  const [attendances, setAttendances] = useState<CombinedAttendanceRecord[]>(
    []
  );
  const [stats, setStats] = useState<AttendanceStats>({
    total: 0,
    onTime: 0,
    absent: 0,
    thisWeek: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const combineAttendanceRecords = (
    records: AttendanceRecord[]
  ): CombinedAttendanceRecord[] => {
    const eventMap = new Map<string, CombinedAttendanceRecord>();

    records.forEach((record) => {
      const eventId = record.eventId;

      if (!eventMap.has(eventId)) {
        eventMap.set(eventId, {
          id: `${eventId}_combined`,
          eventId: record.eventId,
          eventName: record.eventName,
          venue: record.venue,
          timestamp: record.timestamp,
          checkIn: undefined,
          checkOut: undefined,
          isComplete: false,
          completionRatio: "0/2",
          overallStatus: "No Actions",
          viewedByAdmin: record.viewedByAdmin,
          hasCheckInAction: false,
          hasCheckOutAction: false,
        });
      }

      const combined = eventMap.get(eventId)!;

      if (record.type === "checkin") {
        combined.checkIn = record;
        // Use check-in timestamp as the primary timestamp
        combined.timestamp = record.timestamp;
        // Check if this is an actual action (not absent)
        combined.hasCheckInAction = record.status !== "Absent";
      } else if (record.type === "checkout") {
        combined.checkOut = record;
        // Check if this is an actual action (not absent)
        combined.hasCheckOutAction = record.status !== "Absent";
      }

      // Update viewed status (if any record is viewed, mark as viewed)
      combined.viewedByAdmin = combined.viewedByAdmin || record.viewedByAdmin;
    });

    // Process completion status for each combined record
    return Array.from(eventMap.values())
      .map((combined) => {
        const hasCheckInRecord = !!combined.checkIn;
        const hasCheckOutRecord = !!combined.checkOut;
        const hasCheckInAction = combined.hasCheckInAction;
        const hasCheckOutAction = combined.hasCheckOutAction;

        // Count actual completed actions (not absent records)
        const completedActions =
          (hasCheckInAction ? 1 : 0) + (hasCheckOutAction ? 1 : 0);

        // Determine completion ratio based on actual actions performed
        if (completedActions === 0) {
          combined.completionRatio = "0/2";
          combined.isComplete = false;
        } else if (completedActions === 1) {
          combined.completionRatio = "1/2";
          combined.isComplete = false;
        } else {
          combined.completionRatio = "2/2";
          combined.isComplete = true;
        }

        // Determine overall status based on what was actually completed
        if (completedActions === 0) {
          // No actions completed
          if (hasCheckInRecord && hasCheckOutRecord) {
            // Both records exist but both are absent
            combined.overallStatus = "Fully Absent";
          } else if (hasCheckInRecord) {
            // Only check-in record exists and it's absent
            combined.overallStatus = "Time-In Absent";
          } else if (hasCheckOutRecord) {
            // Only check-out record exists and it's absent
            combined.overallStatus = "Time-Out Absent";
          } else {
            // No records at all (shouldn't happen in normal flow)
            combined.overallStatus = "No Records";
          }
        } else if (completedActions === 1) {
          // Only one action completed
          if (hasCheckInAction && !hasCheckOutAction) {
            // Check-in completed, check-out either absent or missing
            const checkInStatus = combined.checkIn!.status;
            if (hasCheckOutRecord) {
              // Check-out record exists but is absent
              combined.overallStatus = `Time-In ${checkInStatus}, Time-Out Absent`;
            } else {
              // No check-out record yet (still pending)
              combined.overallStatus = `Time-In ${checkInStatus} (Pending Time-Out)`;
            }
          } else if (!hasCheckInAction && hasCheckOutAction) {
            // Check-out completed, check-in is absent
            const checkOutStatus = combined.checkOut!.status;
            combined.overallStatus = `Time-In Absent, Time-Out ${checkOutStatus}`;
          }
        } else {
          // Both actions completed
          combined.overallStatus = "Completed On Time";
        }

        return combined;
      })
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  };

  const fetchAttendanceRecords = async () => {
    try {
      console.log("🔄 Fetching attendance records...");
      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.log("❌ No current user");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      console.log("👤 Current user:", currentUser.uid);
      const userRef = doc(db, "users", currentUser.uid);
      const userSnap = await getDoc(userRef);

      if (!userSnap.exists()) {
        console.log("❌ User document not found");
        setLoading(false);
        setRefreshing(false);
        return;
      }

      const userData = userSnap.data() as UserType;
      console.log("👤 User data:", userData);

      const attendanceQuery = query(
        collection(db, "attendances"),
        where("userId", "==", currentUser.uid),
        orderBy("timestamp", "desc")
      );

      console.log("📊 Executing attendance query...");
      const snapshot = await getDocs(attendanceQuery);
      console.log("📊 Query results:", snapshot.size, "records found");

      const records: AttendanceRecord[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        console.log("📝 Record:", docSnap.id, data);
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
          autoGenerated: data.autoGenerated ?? false,
          reason: data.reason ?? "",
          authMethod: data.authMethod ?? "MANUAL",
        };
      });

      console.log("✅ Processed records:", records.length);

      const combinedRecords = combineAttendanceRecords(records);
      console.log("🔗 Combined records:", combinedRecords.length);

      combinedRecords.forEach((record) => {
        console.log(
          `📊 Event: ${record.eventName} - Ratio: ${record.completionRatio} - Status: ${record.overallStatus}`
        );
        console.log(
          `   Check-In Action: ${record.hasCheckInAction}, Check-Out Action: ${record.hasCheckOutAction}`
        );
      });

      setAttendances(combinedRecords);
      calculateStats(records);
    } catch (error) {
      console.error("❌ Error fetching attendance records:", error);
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      Alert.alert(
        "Error",
        `Failed to load attendance records: ${errorMessage}`
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const calculateStats = (records: AttendanceRecord[]) => {
    const now = new Date();
    const weekStart = startOfWeek(now);
    const weekEnd = endOfWeek(now);

    const stats = records.reduce(
      (acc, record) => {
        acc.total++;
        switch (record.status) {
          case "On Time":
            acc.onTime++;
            break;
          case "Absent":
            acc.absent++;
            break;
        }

        if (record.timestamp >= weekStart && record.timestamp <= weekEnd) {
          acc.thisWeek++;
        }

        return acc;
      },
      { total: 0, onTime: 0, absent: 0, thisWeek: 0 }
    );

    setStats(stats);
  };

  const forceRefresh = async () => {
    console.log("🔄 Force refreshing attendance records...");
    setRefreshing(true);
    try {
      await fetchAttendanceRecords();
      Alert.alert(
        "Refresh Complete",
        "Attendance records have been refreshed."
      );
    } catch (error) {
      console.error("Error during force refresh:", error);
      Alert.alert("Refresh Error", "Failed to refresh attendance records.");
    }
  };

  useEffect(() => {
    const fetchAndProcess = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        console.log("❌ No current user");
        setLoading(false);
        return;
      }
      await processMissedAttendanceForUser(
        currentUser.uid,
        currentUser.displayName || "User"
      );
      await fetchAttendanceRecords();
    };
    fetchAndProcess();
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    fetchAttendanceRecords();
  };

  const getStatusColor = (status: string) => {
    if (status.includes("On Time") || status.includes("Completed On Time")) {
      return "#10B981";
    } else if (status.includes("Late") || status.includes("Pending")) {
      return "#F59E0B";
    } else if (status.includes("Absent") || status.includes("No")) {
      return "#EF4444";
    } else {
      return "#6B7280";
    }
  };

  const getStatusIcon = (status: string) => {
    if (status.includes("On Time") || status.includes("Completed On Time")) {
      return "checkmark-circle";
    } else if (status.includes("Late") || status.includes("Pending")) {
      return "time";
    } else if (status.includes("Absent") || status.includes("No")) {
      return "close-circle";
    } else {
      return "help-circle";
    }
  };

  const getCompletionColor = (ratio: string) => {
    switch (ratio) {
      case "2/2":
        return "#10B981"; // Green - fully completed
      case "1/2":
        return "#F59E0B"; // Orange - partially completed
      case "0/2":
        return "#EF4444"; // Red - no actions completed
      default:
        return "#6B7280";
    }
  };

  const getCompletionIcon = (ratio: string) => {
    switch (ratio) {
      case "2/2":
        return "checkmark-circle";
      case "1/2":
        return "time";
      case "0/2":
        return "close-circle";
      default:
        return "help-circle";
    }
  };

  const getDateLabel = (date: Date) => {
    // Show full date and time instead of relative labels like Today or Yesterday
    return format(date, "MMM dd, yyyy hh:mm a");
  };

  const renderAttendanceDetail = (
    record: AttendanceRecord | undefined,
    type: "Time In" | "Time Out"
  ) => {
    if (!record) {
      return (
        <View style={styles.attendanceDetail}>
          <View style={styles.attendanceDetailHeader}>
            <Text style={styles.attendanceDetailType}>{type}</Text>
            <View
              style={[styles.miniStatusBadge, { backgroundColor: "#9CA3AF" }]}
            >
              <Ionicons name="help-circle" size={12} color="#FFFFFF" />
            </View>
          </View>
          <Text style={[styles.attendanceDetailStatus, { color: "#9CA3AF" }]}>
            No Record
          </Text>
          <Text style={styles.attendanceDetailTime}>Not recorded yet</Text>
        </View>
      );
    }

    const isActualAction = record.status !== "Absent";

    return (
      <View style={styles.attendanceDetail}>
        <View style={styles.attendanceDetailHeader}>
          <Text style={styles.attendanceDetailType}>{type}</Text>
          <View
            style={[
              styles.miniStatusBadge,
              { backgroundColor: getStatusColor(record.status) },
            ]}
          >
            <Ionicons
              name={getStatusIcon(record.status)}
              size={12}
              color="#FFFFFF"
            />
          </View>
          {record.autoGenerated && (
            <View style={styles.autoGeneratedMini}>
              <Ionicons name="cog" size={10} color="#6B7280" />
            </View>
          )}
        </View>
        <Text
          style={[
            styles.attendanceDetailStatus,
            { color: getStatusColor(record.status) },
          ]}
        >
          {record.status}
        </Text>
        <Text style={styles.attendanceDetailTime}>
          {record.status === "Absent" && record.displayTime === "N/A"
            ? "Event ended - No action"
            : record.displayTime || format(record.timestamp, "hh:mm a")}
        </Text>
        {record.authMethod && isActualAction && (
          <Text style={styles.attendanceDetailAuth}>
            via {record.authMethod === "BIOMETRIC" ? "Biometric" : "Manual"}
          </Text>
        )}
        {record.reason && (
          <Text style={styles.attendanceDetailReason} numberOfLines={2}>
            {record.reason}
          </Text>
        )}
      </View>
    );
  };

  const renderItem = ({ item }: { item: CombinedAttendanceRecord }) => (
    <TouchableOpacity style={styles.card} activeOpacity={0.7}>
      <View style={styles.cardHeader}>
        <View style={styles.cardTitleContainer}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.eventName}
          </Text>
          <View style={styles.cardMetaContainer}>
            <View
              style={[
                styles.completionBadge,
                { backgroundColor: getCompletionColor(item.completionRatio) },
              ]}
            >
              <Ionicons
                name={getCompletionIcon(item.completionRatio)}
                size={12}
                color="#FFFFFF"
              />
              <Text style={styles.completionText}>{item.completionRatio}</Text>
            </View>
            {item.completionRatio === "1/2" && (
              <View style={styles.incompleteBadge}>
                <Ionicons name="warning" size={12} color="#F59E0B" />
                <Text style={styles.incompleteText}>Incomplete</Text>
              </View>
            )}
            {item.completionRatio === "0/2" && (
              <View style={styles.noActionBadge}>
                <Ionicons name="close-circle" size={12} color="#EF4444" />
                <Text style={styles.noActionText}>No Actions</Text>
              </View>
            )}
          </View>
        </View>
        <View
          style={[
            styles.statusBadge,
            { backgroundColor: getStatusColor(item.overallStatus) },
          ]}
        >
          <Ionicons
            name={getStatusIcon(item.overallStatus)}
            size={16}
            color="#FFFFFF"
          />
        </View>
      </View>

      <View style={styles.cardContent}>
        <View style={styles.cardRow}>
          <Ionicons name="calendar-outline" size={16} color="#6B7280" />
          <Text style={styles.cardDetail}>{getDateLabel(item.timestamp)}</Text>
        </View>
        <View style={styles.cardRow}>
          <Ionicons name="location-outline" size={16} color="#6B7280" />
          <Text style={styles.cardDetail} numberOfLines={1}>
            {item.venue}
          </Text>
        </View>
      </View>

      <View style={styles.attendanceDetailsContainer}>
        {renderAttendanceDetail(item.checkIn, "Time In")}
        {renderAttendanceDetail(item.checkOut, "Time Out")}
      </View>

      <View style={styles.cardFooter}>
        <View style={styles.statusContainer}>
          <Text
            style={[
              styles.statusText,
              { color: getStatusColor(item.overallStatus) },
            ]}
            numberOfLines={2}
          >
            {item.overallStatus}
          </Text>
          <Text style={styles.completionStatusText}>
            Actions completed: {item.completionRatio}
            {item.completionRatio === "1/2" && " (Incomplete)"}
            {item.completionRatio === "0/2" && " (No Actions)"}
            {item.completionRatio === "2/2" && " (Complete)"}
          </Text>
        </View>
        {!item.viewedByAdmin && (
          <View style={styles.newIndicator}>
            <Text style={styles.newIndicatorText}>New</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <Ionicons name="document-text-outline" size={64} color="#9CA3AF" />
      </View>
      <Text style={styles.emptyTitle}>No Attendance Records</Text>
      <Text style={styles.emptySubtitle}>
        Your attendance records will appear here after you participate in
        events. Records show completion status as 0/2, 1/2, or 2/2 based on
        time-in and time-out actions.
      </Text>
    </View>
  );

  const renderHeader = () => (
    <View style={styles.header}>
      <View style={styles.headerLeft}>
        <Text style={styles.headerTitle}>My Attendance</Text>
        <Text style={styles.headerSubtitle}>
          Track your event participation
        </Text>
      </View>
      <TouchableOpacity
        onPress={forceRefresh}
        style={styles.debugButton}
        disabled={refreshing}
      >
        <Ionicons
          name="refresh-circle"
          size={28}
          color={refreshing ? "#93C5FD" : "#3B82F6"}
        />
      </TouchableOpacity>
    </View>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        {renderHeader()}
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading attendance records...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
      <FlatList
        data={attendances}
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
            progressViewOffset={Platform.OS === "android" ? 20 : 0}
          />
        }
        contentContainerStyle={[
          styles.listContainer,
          attendances.length === 0 && styles.emptyListContainer,
        ]}
        showsVerticalScrollIndicator={false}
        removeClippedSubviews={Platform.OS === "android"}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        initialNumToRender={10}
        windowSize={10}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingTop: Platform.OS === "android" ? 20 : 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 3,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  headerLeft: {
    flex: 1,
  },
  debugButton: {
    padding: 8,
    borderRadius: 20,
    backgroundColor: "#EBF4FF",
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 15,
    color: "#6B7280",
    marginTop: 4,
    fontWeight: Platform.OS === "ios" ? "400" : "normal",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6B7280",
    fontWeight: Platform.OS === "ios" ? "500" : "400",
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: Platform.OS === "ios" ? 20 : 16,
  },
  emptyListContainer: {
    flexGrow: 1,
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#F3F4F6",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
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
    marginBottom: 12,
  },
  cardTitleContainer: {
    flex: 1,
    marginRight: 12,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#1F2937",
    lineHeight: 24,
  },
  cardMetaContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 8,
    flexWrap: "wrap",
    gap: 6,
  },
  completionBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  completionText: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
    marginLeft: 4,
  },
  incompleteBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
  },
  incompleteText: {
    fontSize: 10,
    color: "#92400E",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    marginLeft: 2,
  },
  noActionBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 8,
  },
  noActionText: {
    fontSize: 10,
    color: "#DC2626",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    marginLeft: 2,
  },
  statusBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  cardContent: {
    gap: 10,
    marginBottom: 12,
  },
  cardRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  cardDetail: {
    fontSize: 14,
    color: "#374151",
    marginLeft: 10,
    flex: 1,
    fontWeight: Platform.OS === "ios" ? "400" : "normal",
    lineHeight: 20,
  },
  attendanceDetailsContainer: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  attendanceDetail: {
    flex: 1,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: "#F3F4F6",
  },
  attendanceDetailHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  attendanceDetailType: {
    fontSize: 11,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#6B7280",
    flex: 1,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  miniStatusBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  autoGeneratedMini: {
    marginLeft: 4,
  },
  attendanceDetailStatus: {
    fontSize: 13,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    marginBottom: 4,
  },
  attendanceDetailTime: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 2,
  },
  attendanceDetailAuth: {
    fontSize: 10,
    color: "#9CA3AF",
    marginTop: 2,
    fontStyle: "italic",
  },
  attendanceDetailReason: {
    fontSize: 10,
    color: "#EF4444",
    fontStyle: "italic",
    marginTop: 4,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F3F4F6",
  },
  statusContainer: {
    flex: 1,
    marginRight: 12,
  },
  statusText: {
    fontSize: 15,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    lineHeight: 20,
  },
  completionStatusText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    fontWeight: Platform.OS === "ios" ? "400" : "normal",
  },
  newIndicator: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  newIndicatorText: {
    fontSize: 11,
    color: "#FFFFFF",
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    letterSpacing: 0.5,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    paddingVertical: 60,
    minHeight: screenWidth * 1.2,
  },
  emptyIconContainer: {
    backgroundColor: "#F3F4F6",
    borderRadius: 50,
    padding: 32,
    marginBottom: 24,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 12,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 15,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 22,
    maxWidth: 320,
  },
});

export default AttendancesScreen;
