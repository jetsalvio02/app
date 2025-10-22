"use client"

import { Ionicons } from "@expo/vector-icons"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from "../../hooks/useAuth"

const isIOS = Platform.OS === "ios"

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
  status: string
  severity: string
}

const CEASSanctionsScreen = () => {
  const { user } = useAuth()
  const [sanctions, setSanctions] = useState<SanctionRecord[]>([])
  const [filteredSanctions, setFilteredSanctions] = useState<SanctionRecord[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedFilter, setSelectedFilter] = useState<"all" | "active" | "resolved">("all")
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const isAdmin = user?.isAdmin || user?.role === "admin"

  useEffect(() => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to view this screen.")
      return
    }
    loadSanctions()
  }, [isAdmin])

  useEffect(() => {
    filterSanctions()
  }, [sanctions, searchQuery, selectedFilter])

  const loadSanctions = async () => {
    try {
      setLoading(true)
      // Mock data for CEAS department sanctions
      const mockSanctions: SanctionRecord[] = [
        {
          id: "1",
          studentId: "CEAS-2024-001",
          fullName: "Emily Chen",
          department: "CEAS",
          course: "Computer Science",
          year: "3rd Year",
          section: "A",
          sanctionType: "warning",
          reason: "Plagiarism",
          description: "Submitted copied code for programming assignment without proper attribution",
          dateIssued: "2024-01-20",
          issuedBy: "Prof. Anderson",
          status: "active",
          severity: "medium",
        },
        {
          id: "2",
          studentId: "CEAS-2024-002",
          fullName: "David Park",
          department: "CEAS",
          course: "Mathematics",
          year: "2nd Year",
          section: "B",
          sanctionType: "probation",
          reason: "Academic Misconduct",
          description: "Unauthorized collaboration during final examination",
          dateIssued: "2024-01-14",
          issuedBy: "Prof. Wilson",
          status: "active",
          severity: "high",
        },
      ]
      setSanctions(mockSanctions)
    } catch (error) {
      console.error("Error loading sanctions:", error)
      Alert.alert("Error", "Failed to load sanctions data")
    } finally {
      setLoading(false)
    }
  }

  const filterSanctions = () => {
    let filtered = sanctions

    if (selectedFilter !== "all") {
      filtered = filtered.filter((sanction) => sanction.status === selectedFilter)
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(
        (sanction) =>
          sanction.fullName.toLowerCase().includes(query) ||
          sanction.studentId.toLowerCase().includes(query) ||
          sanction.reason.toLowerCase().includes(query),
      )
    }

    setFilteredSanctions(filtered)
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await loadSanctions()
    setRefreshing(false)
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "low":
        return "#10B981"
      case "medium":
        return "#F59E0B"
      case "high":
        return "#EF4444"
      case "critical":
        return "#7C2D12"
      default:
        return "#6B7280"
    }
  }

  const renderFilterButton = (filter: "all" | "active" | "resolved", label: string) => (
    <TouchableOpacity
      style={[styles.filterButton, selectedFilter === filter && styles.activeFilterButton]}
      onPress={() => setSelectedFilter(filter)}
    >
      <Text style={[styles.filterButtonText, selectedFilter === filter && styles.activeFilterButtonText]}>{label}</Text>
    </TouchableOpacity>
  )

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.accessDeniedContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <Ionicons name="library-outline" size={64} color="#EF4444" />
        <Text style={styles.accessDeniedTitle}>Access Denied</Text>
        <Text style={styles.accessDeniedText}>You don't have permission to view CEAS sanctions.</Text>
      </SafeAreaView>
    )
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#7C3AED" />
        <Text style={styles.loadingText}>Loading CEAS sanctions...</Text>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>CEAS Sanctions</Text>
            <Text style={styles.headerSubtitle}>College of Education, Arts & Sciences</Text>
          </View>
          <View style={styles.statsContainer}>
            <Text style={styles.statsText}>{filteredSanctions.length} records</Text>
          </View>
        </View>

        {/* Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#9CA3AF" style={styles.searchIcon} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search by name, ID, or reason..."
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholderTextColor="#9CA3AF"
          />
        </View>

        {/* Filter Buttons */}
        <View style={styles.filterContainer}>
          {renderFilterButton("all", "All")}
          {renderFilterButton("active", "Active")}
          {renderFilterButton("resolved", "Resolved")}
        </View>
      </View>

      {/* Sanctions List */}
      <FlatList
        data={filteredSanctions}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.sanctionCard}>
            <View style={styles.sanctionHeader}>
              <View style={styles.studentInfo}>
                <Text style={styles.studentName}>{item.fullName}</Text>
                <Text style={styles.studentId}>{item.studentId}</Text>
              </View>
              <View style={[styles.severityBadge, { backgroundColor: getSeverityColor(item.severity) }]}>
                <Text style={styles.severityText}>{item.severity.toUpperCase()}</Text>
              </View>
            </View>

            <View style={styles.sanctionDetails}>
              <View style={styles.detailRow}>
                <Ionicons name="library-outline" size={16} color="#EF4444" />
                <Text style={styles.sanctionType}>{item.sanctionType.toUpperCase()}</Text>
              </View>
              <Text style={styles.reason}>{item.reason}</Text>
              <Text style={styles.description} numberOfLines={2}>
                {item.description}
              </Text>
            </View>

            <View style={styles.sanctionFooter}>
              <Text style={styles.dateText}>Issued: {item.dateIssued}</Text>
              <View style={[styles.statusBadge, { backgroundColor: item.status === "active" ? "#FEE2E2" : "#D1FAE5" }]}>
                <Text style={[styles.statusText, { color: item.status === "active" ? "#DC2626" : "#059669" }]}>
                  {item.status.toUpperCase()}
                </Text>
              </View>
            </View>
          </TouchableOpacity>
        )}
        contentContainerStyle={styles.listContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="library-outline" size={64} color="#9CA3AF" />
            <Text style={styles.emptyTitle}>No Sanctions Found</Text>
            <Text style={styles.emptyText}>
              {searchQuery ? "Try adjusting your search criteria" : "No sanctions recorded for CEAS department"}
            </Text>
          </View>
        }
      />
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  headerTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#7C3AED",
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#6B7280",
    marginTop: 4,
  },
  statsContainer: {
    alignItems: "flex-end",
  },
  statsText: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 16,
    marginBottom: 16,
    height: 48,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#374151",
  },
  filterContainer: {
    flexDirection: "row",
    gap: 8,
  },
  filterButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#F3F4F6",
  },
  activeFilterButton: {
    backgroundColor: "#7C3AED",
  },
  filterButtonText: {
    fontSize: 14,
    fontWeight: isIOS ? "500" : "400",
    color: "#6B7280",
  },
  activeFilterButtonText: {
    color: "#FFFFFF",
  },
  listContainer: {
    padding: 20,
  },
  sanctionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderLeftWidth: 4,
    borderLeftColor: "#7C3AED",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  sanctionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
  },
  studentId: {
    fontSize: 14,
    color: "#6B7280",
    marginTop: 2,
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
  sanctionDetails: {
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  sanctionType: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#EF4444",
    marginLeft: 8,
  },
  reason: {
    fontSize: 16,
    fontWeight: isIOS ? "500" : "400",
    color: "#374151",
    marginBottom: 4,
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
  },
  dateText: {
    fontSize: 12,
    color: "#9CA3AF",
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
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    fontSize: 16,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 24,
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
  },
  accessDeniedContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 40,
  },
  accessDeniedTitle: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#EF4444",
    marginTop: 24,
    marginBottom: 16,
  },
  accessDeniedText: {
    fontSize: 16,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 24,
  },
})

export default CEASSanctionsScreen
