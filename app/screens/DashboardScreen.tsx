"use client";

import { Ionicons } from "@expo/vector-icons";
import {
  collection,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import type React from "react";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BarChart, PieChart } from "react-native-chart-kit";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDeviceVerification } from "../../hooks/useDeviceVerification";
import { db } from "../../src/firebase/config";
import type { EventType } from "../../src/navigation/types";

const screenWidth = Dimensions.get("window").width;

interface DepartmentAttendance {
  department: string;
  attended: number;
  total: number;
  percentage: number;
  color: string;
}

interface AttendanceTrend {
  date: string;
  percentage: number;
}

interface TimeActivity {
  hour: string;
  checkIns: number;
  checkOuts: number;
}

interface DashboardScreenProps {
  navigation: any;
}

const DashboardScreen: React.FC<DashboardScreenProps> = ({ navigation }) => {
  const { isVerifying, isVerified, error } = useDeviceVerification();
  const [selectedEvent, setSelectedEvent] = useState<EventType | null>(null);
  const [events, setEvents] = useState<EventType[]>([]);
  const [departmentData, setDepartmentData] = useState<DepartmentAttendance[]>(
    []
  );
  const [attendanceTrends, setAttendanceTrends] = useState<AttendanceTrend[]>(
    []
  );
  const [timeActivityData, setTimeActivityData] = useState<TimeActivity[]>([]);
  const [overallStats, setOverallStats] = useState({ present: 0, absent: 0 });
  const [eventAttendances, setEventAttendances] = useState<any[]>([]);
  const [unsubscribeAttendance, setUnsubscribeAttendance] = useState<
    (() => void) | null
  >(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const departmentColors = {
    CEAS: "#10b981",
    CMAT: "#f59e0b",
    COC: "#8b5cf6",
  };

  const chartConfig = {
    backgroundColor: "#ffffff",
    backgroundGradientFrom: "#ffffff",
    backgroundGradientTo: "#ffffff",
    decimalPlaces: 0,
    color: (opacity = 1) => `rgba(64, 142, 224, ${opacity})`,
    labelColor: (opacity = 1) => `rgba(100, 116, 139, ${opacity})`,
    style: {
      borderRadius: 16,
    },
    propsForDots: {
      r: "6",
      strokeWidth: "2",
      stroke: "#408EE0",
    },
  };

  useEffect(() => {
    fetchEvents();
  }, []);

  useEffect(() => {
    // Unsubscribe from previous listener
    if (unsubscribeAttendance) {
      unsubscribeAttendance();
    }

    if (selectedEvent) {
      setLoading(true);
      const attendanceQuery = query(
        collection(db, "attendances"),
        where("eventId", "==", selectedEvent.id)
      );
      const unsub = onSnapshot(
        attendanceQuery,
        (snapshot: any) => {
          const attendances: any[] = [];
          snapshot.forEach((doc: any) => {
            attendances.push({ id: doc.id, ...doc.data() });
          });
          setEventAttendances(attendances);
          computeRealTimeData(attendances);
          setLoading(false);
        },
        (error: any) => {
          console.error("Error listening to attendances:", error);
          setLoading(false);
        }
      );

      setUnsubscribeAttendance(() => unsub);
    } else {
      setEventAttendances([]);
      setDepartmentData([]);
      setOverallStats({ present: 0, absent: 0 });
      setTimeActivityData([]);
      setLoading(false);
    }

    // Cleanup on unmount or event change
    return () => {
      if (unsubscribeAttendance) {
        unsubscribeAttendance();
      }
    };
  }, [selectedEvent]);

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const eventsRef = collection(db, "events");
      const q = query(eventsRef, orderBy("date", "desc"));
      const querySnapshot = await getDocs(q);

      const eventsData: EventType[] = [];
      querySnapshot.forEach((doc) => {
        const eventData = { id: doc.id, ...doc.data() } as EventType;
        eventsData.push(eventData);
      });

      setEvents(eventsData);
      if (eventsData.length > 0 && !selectedEvent) {
        setSelectedEvent(eventsData[0]);
      }
    } catch (error) {
      console.error("Error fetching events:", error);
    } finally {
      setLoading(false);
    }
  };

  const computeRealTimeData = async (attendances: any[]) => {
    if (!selectedEvent) return;

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const departments = ["CEAS", "CMAT", "COC"];
    const departmentStats: DepartmentAttendance[] = [];
    let totalPresent = 0;
    let totalAbsent = 0;

    for (const dept of departments) {
      const studentsQuery = query(
        collection(db, "users"),
        where("department", "==", dept)
      );
      const studentsSnapshot = await getDocs(studentsQuery);

      const totalStudents = studentsSnapshot.size;

      const deptAttendances = attendances.filter(
        (att) =>
          att.department === dept &&
          att.timestamp?.toDate &&
          att.timestamp.toDate() >= today &&
          att.timestamp.toDate() < tomorrow
      );

      let checkedInCount = 0;
      deptAttendances.forEach((att) => {
        const status = att.status?.toLowerCase() || "";
        const type = att.type?.toLowerCase() || "";
        if (
          status.includes("present") ||
          status.includes("on time") ||
          status.includes("checked in") ||
          type === "checkin"
        ) {
          checkedInCount++;
        }
      });

      const percentage =
        totalStudents > 0
          ? Math.round((checkedInCount / totalStudents) * 100)
          : 0;

      departmentStats.push({
        department: dept,
        attended: checkedInCount,
        total: totalStudents,
        percentage: percentage,
        color: departmentColors[dept as keyof typeof departmentColors],
      });

      totalPresent += checkedInCount;
      totalAbsent += totalStudents - checkedInCount;
    }

    setDepartmentData(departmentStats);
    setOverallStats({ present: totalPresent, absent: totalAbsent });

    // Compute time activity
    computeTimeActivity(attendances);
  };

  const computeTimeActivity = (attendances: any[]) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);

    const hourlyData: {
      [key: string]: { checkIns: number; checkOuts: number };
    } = {};

    // Initialize hours
    for (let i = 7; i <= 18; i++) {
      const hour = i.toString().padStart(2, "0");
      hourlyData[hour] = { checkIns: 0, checkOuts: 0 };
    }

    attendances.forEach((att) => {
      const timestamp = att.timestamp?.toDate?.();

      if (timestamp && timestamp >= today && timestamp < tomorrow) {
        const hour = timestamp.getHours().toString().padStart(2, "0");
        const type = att.type?.toLowerCase() || "";

        if (hourlyData[hour]) {
          if (type === "checkin") {
            hourlyData[hour].checkIns++;
          } else if (type === "checkout") {
            hourlyData[hour].checkOuts++;
          }
        }
      }
    });

    const activityData: TimeActivity[] = Object.entries(hourlyData).map(
      ([hour, data]) => ({
        hour: `${hour}:00`,
        checkIns: data.checkIns,
        checkOuts: data.checkOuts,
      })
    );

    setTimeActivityData(activityData);
  };

  const onRefresh = async () => {
    setRefreshing(true);
    // Data is now updated in real-time via onSnapshot, so just refresh the UI
    setTimeout(() => setRefreshing(false), 1000);
  };

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.container} edges={["top"]}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#408EE0" />
          <Text style={styles.loadingText}>Loading dashboard...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const pieChartData = [
    {
      name: "Present",
      population: overallStats.present,
      color: "#10b981",
      legendFontColor: "#1e293b",
      legendFontSize: 14,
    },
    {
      name: "Absent",
      population: overallStats.absent,
      color: "#ef4444",
      legendFontColor: "#1e293b",
      legendFontSize: 14,
    },
  ];

  const barChartData = {
    labels: departmentData.map((d) => d.department),
    datasets: [
      {
        data: departmentData.map((d) => d.percentage),
        colors: departmentData.map(
          (d, index) =>
            (opacity = 1) =>
              d.color
        ),
      },
    ],
  };

  const lineChartData = {
    labels: attendanceTrends.map((t) => t.date),
    datasets: [
      {
        data:
          attendanceTrends.length > 0
            ? attendanceTrends.map((t) => t.percentage)
            : [0],
        color: (opacity = 1) => `rgba(64, 142, 224, ${opacity})`,
        strokeWidth: 3,
      },
    ],
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor="#408EE0"
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerLeft}>
              <Text style={styles.title}>Attendance Dashboard</Text>
              <Text style={styles.subtitle}>
                Real-time analytics & insights
              </Text>
            </View>
            <View style={styles.liveIndicatorBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
        </View>

        <View style={styles.eventSelector}>
          <View style={styles.sectionHeader}>
            <Ionicons name="calendar-outline" size={20} color="#64748b" />
            <Text style={styles.sectionLabel}>Select Event</Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipContainer}
            contentContainerStyle={styles.chipContentContainer}
          >
            {events.map((event) => (
              <TouchableOpacity
                key={event.id}
                style={[
                  styles.eventChip,
                  selectedEvent?.id === event.id && styles.selectedEventChip,
                ]}
                onPress={() => setSelectedEvent(event)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.eventChipText,
                    selectedEvent?.id === event.id &&
                      styles.selectedEventChipText,
                  ]}
                >
                  {event.title}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.chartSection}>
          <View style={styles.chartHeader}>
            <Ionicons name="pie-chart-outline" size={22} color="#408EE0" />
            <Text style={styles.chartTitle}>Attendance Overview</Text>
          </View>
          <View style={styles.chartCard}>
            {overallStats.present + overallStats.absent > 0 ? (
              <PieChart
                data={pieChartData}
                width={screenWidth - 60}
                height={220}
                chartConfig={chartConfig}
                accessor="population"
                backgroundColor="transparent"
                paddingLeft="15"
                absolute
              />
            ) : (
              <View style={styles.emptyChart}>
                <Ionicons name="pie-chart-outline" size={48} color="#cbd5e1" />
                <Text style={styles.emptyChartText}>No data available</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.chartSection}>
          <View style={styles.chartHeader}>
            <Ionicons name="bar-chart-outline" size={22} color="#408EE0" />
            <Text style={styles.chartTitle}>Department Comparison</Text>
          </View>
          <View style={styles.chartCard}>
            {departmentData.length > 0 ? (
              <BarChart
                data={barChartData}
                width={screenWidth - 60}
                height={220}
                chartConfig={chartConfig}
                yAxisLabel=""
                yAxisSuffix="%"
                fromZero
                showValuesOnTopOfBars
                withCustomBarColorFromData
                flatColor
                style={styles.chart}
              />
            ) : (
              <View style={styles.emptyChart}>
                <Ionicons name="bar-chart-outline" size={48} color="#cbd5e1" />
                <Text style={styles.emptyChartText}>No data available</Text>
              </View>
            )}
          </View>
        </View>

        <View style={styles.chartSection}>
          <View style={styles.chartHeader}>
            <Ionicons name="time-outline" size={22} color="#408EE0" />
            <Text style={styles.chartTitle}>Daily Participation Activity</Text>
          </View>
          <View style={styles.chartCard}>
            {timeActivityData.length > 0 ? (
              <View>
                <View style={styles.legendContainer}>
                  <View style={styles.legendItem}>
                    <View
                      style={[styles.legendDot, { backgroundColor: "#10b981" }]}
                    />
                    <Text style={styles.legendText}>Time-Ins</Text>
                  </View>
                  <View style={styles.legendItem}>
                    <View
                      style={[styles.legendDot, { backgroundColor: "#f59e0b" }]}
                    />
                    <Text style={styles.legendText}>Time-outs</Text>
                  </View>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.timeActivityContainer}>
                    {timeActivityData.map((item, index) => {
                      const maxValue = Math.max(
                        ...timeActivityData.map((d) =>
                          Math.max(d.checkIns, d.checkOuts)
                        )
                      );
                      const checkInHeight =
                        maxValue > 0 ? (item.checkIns / maxValue) * 120 : 0;
                      const checkOutHeight =
                        maxValue > 0 ? (item.checkOuts / maxValue) * 120 : 0;

                      return (
                        <View key={index} style={styles.timeActivityItem}>
                          <View style={styles.barsContainer}>
                            <View style={styles.barWrapper}>
                              <View
                                style={[
                                  styles.activityBar,
                                  {
                                    height: checkInHeight,
                                    backgroundColor: "#10b981",
                                  },
                                ]}
                              />
                              <Text style={styles.barValue}>
                                {item.checkIns}
                              </Text>
                            </View>
                            <View style={styles.barWrapper}>
                              <View
                                style={[
                                  styles.activityBar,
                                  {
                                    height: checkOutHeight,
                                    backgroundColor: "#f59e0b",
                                  },
                                ]}
                              />
                              <Text style={styles.barValue}>
                                {item.checkOuts}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.timeLabel}>{item.hour}</Text>
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            ) : (
              <View style={styles.emptyChart}>
                <Ionicons name="time-outline" size={48} color="#cbd5e1" />
                <Text style={styles.emptyChartText}>
                  No activity data available
                </Text>
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f8fafc",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    color: "#64748b",
    fontWeight: "600",
  },
  header: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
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
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  headerLeft: {
    flex: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.5,
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 15,
    color: "#64748b",
    fontWeight: "500",
  },
  liveIndicatorBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fef2f2",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#fecaca",
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: "#ef4444",
    marginRight: 6,
  },
  liveText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#dc2626",
    letterSpacing: 0.5,
  },
  eventSelector: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingVertical: 20,
    marginTop: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#e2e8f0",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 16,
  },
  sectionLabel: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1e293b",
    letterSpacing: -0.2,
  },
  chipContainer: {
    flexDirection: "row",
  },
  chipContentContainer: {
    paddingRight: 20,
  },
  eventChip: {
    backgroundColor: "#f8fafc",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    marginRight: 12,
    borderWidth: 1,
    borderColor: "#e2e8f0",
  },
  selectedEventChip: {
    backgroundColor: "#408EE0",
    borderColor: "#408EE0",
    ...Platform.select({
      ios: {
        shadowColor: "#408EE0",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  eventChipText: {
    fontSize: 14,
    color: "#64748b",
    fontWeight: "600",
  },
  selectedEventChipText: {
    color: "#fff",
    fontWeight: "700",
  },
  chartSection: {
    paddingHorizontal: 20,
    paddingTop: 24,
  },
  chartHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  chartTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
  },
  chartCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  chart: {
    borderRadius: 16,
  },
  emptyChart: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 12,
  },
  emptyChartText: {
    fontSize: 14,
    color: "#64748b",
    fontWeight: "600",
  },
  legendContainer: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 24,
    marginBottom: 20,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  legendDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  legendText: {
    fontSize: 13,
    color: "#475569",
    fontWeight: "600",
  },
  timeActivityContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 16,
    paddingVertical: 10,
  },
  timeActivityItem: {
    alignItems: "center",
    gap: 8,
  },
  barsContainer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 4,
    height: 140,
  },
  barWrapper: {
    alignItems: "center",
    justifyContent: "flex-end",
    width: 20,
    height: "100%",
  },
  activityBar: {
    width: "100%",
    borderRadius: 4,
    minHeight: 4,
  },
  barValue: {
    fontSize: 10,
    color: "#64748b",
    fontWeight: "600",
    marginTop: 4,
  },
  timeLabel: {
    fontSize: 11,
    color: "#64748b",
    fontWeight: "600",
  },
  statsContainer: {
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  statsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  statsHeaderLeft: {
    flex: 1,
  },
  statsTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0f172a",
    letterSpacing: -0.3,
    marginBottom: 4,
  },
  statsSubtitle: {
    fontSize: 13,
    color: "#64748b",
    fontWeight: "500",
  },
  refreshButton: {
    padding: 8,
    backgroundColor: "#eff6ff",
    borderRadius: 8,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 16,
  },
  emptyStateText: {
    fontSize: 15,
    color: "#64748b",
    fontWeight: "600",
  },
  statCard: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#e2e8f0",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  statCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  departmentInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  departmentIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 16,
  },
  departmentInitial: {
    fontSize: 18,
    fontWeight: "800",
    color: "#fff",
  },
  departmentDetails: {
    flex: 1,
  },
  departmentName: {
    fontSize: 18,
    fontWeight: "800",
    color: "#0f172a",
    marginBottom: 4,
    letterSpacing: -0.3,
  },
  departmentSubtext: {
    fontSize: 14,
    color: "#64748b",
    fontWeight: "600",
  },
  percentageContainer: {
    alignItems: "flex-end",
  },
  percentage: {
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -1,
  },
  progressContainer: {
    marginTop: 4,
  },
  progressTrack: {
    height: 10,
    backgroundColor: "#f1f5f9",
    borderRadius: 5,
    overflow: "hidden",
  },
  progressBar: {
    height: "100%",
    borderRadius: 5,
  },
});

export default DashboardScreen;
