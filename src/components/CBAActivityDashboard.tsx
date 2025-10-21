"use client"

import { useEffect, useState } from "react"
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Dimensions, Platform } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useCBAActivityLogger } from "../../hooks/useCBAActivityLogger"
import type { CBAActivityLog, CBAActionType } from "../../services/cbaActivityLogger"

const { width: screenWidth } = Dimensions.get("window")
const isIOS = Platform.OS === "ios"

const scale = (size: number) => {
  const baseWidth = 375
  return (screenWidth / baseWidth) * size
}

interface ActivitySummary {
  totalActivities: number
  activityTypes: Record<CBAActionType, number>
  studentsViewed: number
  searchesPerformed: number
}

const CBAActivityDashboard = () => {
  const { getCBAActivityLogs, getUserActivitySummary } = useCBAActivityLogger()
  const [recentActivities, setRecentActivities] = useState<CBAActivityLog[]>([])
  const [activitySummary, setActivitySummary] = useState<ActivitySummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedTimeframe, setSelectedTimeframe] = useState<7 | 30 | 90>(7)

  useEffect(() => {
    loadDashboardData()
  }, [selectedTimeframe])

  const loadDashboardData = async () => {
    try {
      setLoading(true)
      // Load recent activities
      const activities = await getCBAActivityLogs(20)
      setRecentActivities(activities)
      // Load activity summary
      const summary = await getUserActivitySummary(selectedTimeframe)
      setActivitySummary(summary)
    } catch (error) {
      console.error("Error loading CBA dashboard data:", error)
    } finally {
      setLoading(false)
    }
  }

  const getActionTypeIcon = (actionType: CBAActionType): string => {
    const iconMap: Record<CBAActionType, string> = {
      screen_access: "eye",
      student_search: "search",
      student_filter: "filter",
      student_view: "person",
      student_detail_access: "document-text",
      attendance_check: "checkmark-circle",
      data_refresh: "refresh",
      data_export: "download",
      bulk_action: "layers",
      sanctions_view: "warning",
      report_generation: "bar-chart",
      admin_action: "shield",
      system_event: "settings",
    }
    return iconMap[actionType] || "information-circle"
  }

  const getActionTypeColor = (actionType: CBAActionType): string => {
    const colorMap: Record<CBAActionType, string> = {
      screen_access: "#3B82F6",
      student_search: "#10B981",
      student_filter: "#F59E0B",
      student_view: "#8B5CF6",
      student_detail_access: "#06B6D4",
      attendance_check: "#10B981",
      data_refresh: "#6B7280",
      data_export: "#EF4444",
      bulk_action: "#F97316",
      sanctions_view: "#DC2626",
      report_generation: "#059669",
      admin_action: "#7C3AED",
      system_event: "#374151",
    }
    return colorMap[actionType] || "#6B7280"
  }

  const formatActionType = (actionType: CBAActionType): string => {
    return actionType
      .split("_")
      .map((word: string) => word.charAt(0).toUpperCase() + word.slice(1))
      .join(" ")
  }

  const renderSummaryCard = (title: string, value: number, icon: string, color: string) => (
    <View style={[styles.summaryCard, { borderLeftColor: color }]}>
      <View style={styles.summaryCardHeader}>
        <Ionicons name={icon as any} size={scale(24)} color={color} />
        <Text style={styles.summaryCardTitle}>{title}</Text>
      </View>
      <Text style={[styles.summaryCardValue, { color }]}>{value}</Text>
    </View>
  )

  const renderActivityItem = (activity: CBAActivityLog, index: number) => (
    <View key={activity.id || index} style={styles.activityItem}>
      <View style={[styles.activityIcon, { backgroundColor: getActionTypeColor(activity.actionType) }]}>
        <Ionicons name={getActionTypeIcon(activity.actionType) as any} size={scale(16)} color="#FFFFFF" />
      </View>
      <View style={styles.activityContent}>
        <Text style={styles.activityDescription} numberOfLines={2}>
          {activity.description}
        </Text>
        <View style={styles.activityMeta}>
          <Text style={styles.activityType}>{formatActionType(activity.actionType)}</Text>
          <Text style={styles.activityTime}>{activity.timestamp?.toDate?.()?.toLocaleString() || "Unknown time"}</Text>
        </View>
      </View>
    </View>
  )

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Loading CBA Activity Dashboard...</Text>
      </View>
    )
  }

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>CBA Activity Dashboard</Text>
        <Text style={styles.headerSubtitle}>Monitor all CBA department activities</Text>
      </View>

      {/* Timeframe Selector */}
      <View style={styles.timeframeContainer}>
        <Text style={styles.timeframeLabel}>Timeframe:</Text>
        <View style={styles.timeframeButtons}>
          {[7, 30, 90].map((days) => (
            <TouchableOpacity
              key={days}
              style={[styles.timeframeButton, selectedTimeframe === days && styles.timeframeButtonActive]}
              onPress={() => setSelectedTimeframe(days as 7 | 30 | 90)}
            >
              <Text
                style={[styles.timeframeButtonText, selectedTimeframe === days && styles.timeframeButtonTextActive]}
              >
                {days} days
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      {/* Summary Cards */}
      {activitySummary && (
        <View style={styles.summaryContainer}>
          <View style={styles.summaryRow}>
            {renderSummaryCard("Total Activities", activitySummary.totalActivities, "pulse", "#3B82F6")}
            {renderSummaryCard("Students Viewed", activitySummary.studentsViewed, "people", "#10B981")}
          </View>
          <View style={styles.summaryRow}>
            {renderSummaryCard("Searches", activitySummary.searchesPerformed, "search", "#F59E0B")}
            {renderSummaryCard(
              "Activity Types",
              Object.keys(activitySummary.activityTypes).length,
              "layers",
              "#8B5CF6",
            )}
          </View>
        </View>
      )}

      {/* Activity Types Breakdown */}
      {activitySummary && Object.keys(activitySummary.activityTypes).length > 0 && (
        <View style={styles.breakdownContainer}>
          <Text style={styles.sectionTitle}>Activity Breakdown</Text>
          {Object.entries(activitySummary.activityTypes).map(([type, count]) => (
            <View key={type} style={styles.breakdownItem}>
              <View style={styles.breakdownLeft}>
                <Ionicons
                  name={getActionTypeIcon(type as CBAActionType) as any}
                  size={scale(20)}
                  color={getActionTypeColor(type as CBAActionType)}
                />
                <Text style={styles.breakdownType}>{formatActionType(type as CBAActionType)}</Text>
              </View>
              <Text style={[styles.breakdownCount, { color: getActionTypeColor(type as CBAActionType) }]}>{count}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Recent Activities */}
      <View style={styles.activitiesContainer}>
        <Text style={styles.sectionTitle}>Recent Activities</Text>
        {recentActivities.length > 0 ? (
          recentActivities.map(renderActivityItem)
        ) : (
          <View style={styles.emptyState}>
            <Ionicons name="document-text" size={scale(48)} color="#9CA3AF" />
            <Text style={styles.emptyStateText}>No recent activities</Text>
          </View>
        )}
      </View>
    </ScrollView>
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
    fontSize: scale(16),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingVertical: scale(24),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  headerTitle: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: scale(4),
  },
  headerSubtitle: {
    fontSize: scale(16),
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
  },
  timeframeContainer: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  timeframeLabel: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginBottom: scale(12),
  },
  timeframeButtons: {
    flexDirection: "row",
    gap: scale(8),
  },
  timeframeButton: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: scale(16),
    paddingVertical: scale(8),
    borderRadius: scale(20),
  },
  timeframeButtonActive: {
    backgroundColor: "#3B82F6",
  },
  timeframeButtonText: {
    fontSize: scale(14),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  timeframeButtonTextActive: {
    color: "#FFFFFF",
  },
  summaryContainer: {
    paddingHorizontal: scale(20),
    paddingVertical: scale(16),
    gap: scale(12),
  },
  summaryRow: {
    flexDirection: "row",
    gap: scale(12),
  },
  summaryCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: scale(12),
    padding: scale(16),
    borderLeftWidth: 4,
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
  summaryCardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: scale(8),
    gap: scale(8),
  },
  summaryCardTitle: {
    fontSize: scale(14),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  summaryCardValue: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
  },
  breakdownContainer: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: scale(20),
    marginBottom: scale(16),
    borderRadius: scale(12),
    padding: scale(16),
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
  sectionTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: scale(16),
  },
  breakdownItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: scale(8),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F3F4F6",
  },
  breakdownLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(12),
  },
  breakdownType: {
    fontSize: scale(14),
    color: "#374151",
    fontWeight: isIOS ? "500" : "400",
  },
  breakdownCount: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
  },
  activitiesContainer: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: scale(20),
    marginBottom: scale(20),
    borderRadius: scale(12),
    padding: scale(16),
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
  activityItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    paddingVertical: scale(12),
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F3F4F6",
    gap: scale(12),
  },
  activityIcon: {
    width: scale(32),
    height: scale(32),
    borderRadius: scale(16),
    alignItems: "center",
    justifyContent: "center",
  },
  activityContent: {
    flex: 1,
  },
  activityDescription: {
    fontSize: scale(14),
    color: "#374151",
    lineHeight: scale(20),
    marginBottom: scale(4),
  },
  activityMeta: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  activityType: {
    fontSize: scale(12),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  activityTime: {
    fontSize: scale(12),
    color: "#9CA3AF",
  },
  emptyState: {
    alignItems: "center",
    paddingVertical: scale(40),
  },
  emptyStateText: {
    fontSize: scale(16),
    color: "#9CA3AF",
    marginTop: scale(12),
  },
})

export default CBAActivityDashboard
