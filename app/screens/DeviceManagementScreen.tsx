"use client"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import { collection, deleteDoc, doc, getDocs, onSnapshot, updateDoc } from "firebase/firestore"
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
import { SafeAreaView } from "react-native-safe-area-context"
import { useAuth } from "../../hooks/useAuth"
import { db } from "../../src/firebase/config"
import type { DrawerStackParamList } from "../navigation/types"

const isIOS = Platform.OS === "ios"

type NavigationProp = NativeStackNavigationProp<DrawerStackParamList>

interface StudentDevice {
  id: string
  name: string
  email: string
  department: string
  course: string
  year: string
  section: string
  deviceName: string
  deviceId: string
  deviceFingerprint: string
  deviceModel: string
  isDeviceRegistered: boolean
  deviceDocId: string | null
  registeredAt: Date | null
  isAccountSet: boolean
}

const DeviceManagementScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const { user } = useAuth()

  const [students, setStudents] = useState<StudentDevice[]>([])
  const [filteredStudents, setFilteredStudents] = useState<StudentDevice[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState("")

  useEffect(() => {
    // Subscribe to real-time updates of userDevices collection
    const unsubscribe = onSnapshot(collection(db, "userDevices"), handleDevicesSnapshot, handleError)

    // Initial fetch of users and devices
    fetchStudentsAndDevices()

    return () => {
      if (unsubscribe) unsubscribe()
    }
  }, [])

  useEffect(() => {
    filterAndSortStudents()
  }, [students, searchQuery])

  const fetchStudentsAndDevices = async () => {
    try {
      setLoading(true)
      setError(null)

      // Fetch users
      const usersSnapshot = await getDocs(collection(db, "users"))
      const usersList = usersSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as any)

      // Fetch devices
      const devicesSnapshot = await getDocs(collection(db, "userDevices"))
      const devicesList = devicesSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as any)

      const mergedList = usersList
        .filter((user: any) => user.role === "student") // Only show students
        .map((user: any) => {
          const device = devicesList.find((d: any) => d.userId === user.id && d.isActive)
          return {
            id: user.id,
            name: user.fullName || user.displayName || "",
            email: user.email || "",
            department: user.department || "",
            course: user.course || "",
            year: user.year || "",
            section: user.section || "",
            deviceName: device?.deviceName || "",
            deviceId: device?.deviceId || "",
            deviceFingerprint: device?.deviceFingerprint || "",
            deviceModel: device?.modelName || "",
            brand: device?.brand || "",
            osVersion: device?.osVersion || "",
            appVersion: device?.appVersion || "",
            platform: device?.platform || "",
            registeredAt: device?.registeredAt ? device.registeredAt.toDate() : null,
            lastActive: device?.lastActiveAt ? device.lastActiveAt.toDate() : null,
            isDeviceRegistered: device?.isActive || false,
            deviceDocId: device?.id || null,
            isAccountSet: user.isAccountSet || false,
          }
        })

      setStudents(mergedList)
    } catch (error: any) {
      console.error("Error fetching students and devices:", error)
      setError("Failed to load student data. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const filterAndSortStudents = () => {
    let filtered = students

    // Filter by search query
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase()
      filtered = students.filter(
        (student) =>
          student.name.toLowerCase().includes(query) ||
          student.email.toLowerCase().includes(query) ||
          student.department.toLowerCase().includes(query) ||
          student.course.toLowerCase().includes(query),
      )
    }

    // Sort by department, course, year, section, then by registration date (most recent first)
    filtered.sort((a, b) => {
      if (a.department !== b.department) {
        return a.department.localeCompare(b.department)
      }
      if (a.course !== b.course) {
        return a.course.localeCompare(b.course)
      }
      if (a.year !== b.year) {
        return a.year.localeCompare(b.year)
      }
      if (a.section !== b.section) {
        return a.section.localeCompare(b.section)
      }
      // Most recent first
      return (b.registeredAt?.getTime() || 0) - (a.registeredAt?.getTime() || 0)
    })

    setFilteredStudents(filtered)
  }

  const handleDevicesSnapshot = (snapshot: any) => {
    // On real-time update, refetch users and devices to merge
    fetchStudentsAndDevices()
  }

  const handleError = (error: any) => {
    console.error("Error in real-time device listener:", error)
    setError("Failed to load student data. Please try again.")
  }

  const onRefresh = async () => {
    setRefreshing(true)
    await fetchStudentsAndDevices()
    setRefreshing(false)
  }

  const reRegisterDevice = async (userId: string, userName: string, deviceDocId: string | null) => {
    if (!deviceDocId) {
      Alert.alert("Error", "No active device found to reset for this student.")
      return
    }
    Alert.alert(
      "Reset Device",
      `Are you sure you want to reset the device for ${userName}? This will deactivate their device approval.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reset",
          style: "default",
          onPress: async () => {
            try {
              await updateDoc(doc(db, "userDevices", deviceDocId), {
                isActive: false,
                deviceApprovalStatus: "pending",
                reRegisteredAt: new Date(),
              })
              Alert.alert(
                "Device Reset Successfully",
                `${userName} can still log in with their existing account, but admin approval is required to link their device again. Each account is limited to one device, and access will remain restricted until the device is re-approved.`,
              )
            } catch (error: any) {
              console.error("Error resetting device:", error)
              Alert.alert("Error", "Failed to reset device. Please try again.")
            }
          },
        },
      ],
    )
  }

  const deleteStudent = async (userId: string, userName: string, isAccountSet: boolean) => {
    if (isAccountSet) {
      Alert.alert("Error", "Cannot delete this student account as it has been set.")
      return
    }
    Alert.alert("Delete Student", `Are you sure you want to delete ${userName}? This action cannot be undone.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            // Delete user document from Firestore
            await deleteDoc(doc(db, "users", userId))
            Alert.alert("Success", "Student account has been deleted successfully.")
          } catch (error: any) {
            console.error("Error deleting student:", error)
            Alert.alert("Error", "Failed to delete student account. Please try again.")
          }
        },
      },
    ])
  }

  const renderStudentItem = ({ item }: { item: StudentDevice }) => (
    <View style={styles.studentCard}>
      <View style={styles.studentHeader}>
        <View style={styles.studentInfo}>
          <Text style={styles.studentName}>{item.name || item.email}</Text>
          <Text style={styles.studentEmail}>{item.email}</Text>
        </View>
        <View style={[styles.registrationStatus, item.isDeviceRegistered && styles.registered]}>
          <Text style={[styles.registrationText, item.isDeviceRegistered && styles.registeredText]}>
            {item.isDeviceRegistered ? "Registered" : "Not Registered"}
          </Text>
        </View>
      </View>

      <View style={styles.academicInfo}>
        <View style={styles.academicRow}>
          <Text style={styles.academicLabel}>Department:</Text>
          <Text style={styles.academicValue}>{item.department || "N/A"}</Text>
        </View>
        <View style={styles.academicRow}>
          <Text style={styles.academicLabel}>Course:</Text>
          <Text style={styles.academicValue}>{item.course || "N/A"}</Text>
        </View>
        <View style={styles.academicRow}>
          <Text style={styles.academicLabel}>Year:</Text>
          <Text style={styles.academicValue}>{item.year || "N/A"}</Text>
        </View>
        <View style={styles.academicRow}>
          <Text style={styles.academicLabel}>Section:</Text>
          <Text style={styles.academicValue}>{item.section || "N/A"}</Text>
        </View>
      </View>

      <View style={styles.deviceInfo}>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Device Name:</Text>
          <Text style={styles.infoValue}>{item.deviceName || "Not set"}</Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Device ID:</Text>
          <Text style={styles.infoValue} numberOfLines={1}>
            {item.deviceId || "Not set"}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={styles.infoLabel}>Model:</Text>
          <Text style={styles.infoValue}>{item.deviceModel || "Not set"}</Text>
        </View>
      </View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={[styles.reRegisterButton, !item.isDeviceRegistered && styles.disabledButton]}
          onPress={() => reRegisterDevice(item.id, item.name || item.email, item.deviceDocId)}
          disabled={!item.isDeviceRegistered}
          activeOpacity={0.7}
        >
          <Ionicons name="refresh" size={16} color={item.isDeviceRegistered ? "#FFFFFF" : "#9CA3AF"} />
          <Text style={[styles.buttonText, !item.isDeviceRegistered && styles.disabledButtonText]}>Reset Devices</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.deleteButton, item.isAccountSet && styles.disabledButton]}
          onPress={() => deleteStudent(item.id, item.name || item.email, item.isAccountSet)}
          disabled={item.isAccountSet}
          activeOpacity={0.7}
        >
          <Ionicons name="trash" size={16} color={!item.isAccountSet ? "#FFFFFF" : "#9CA3AF"} />
          <Text style={[styles.buttonText, item.isAccountSet && styles.disabledButtonText]}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="people-outline" size={64} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>No Students Found</Text>
      <Text style={styles.emptySubtitle}>
        {searchQuery ? "No students match your search." : "No student data available."}
      </Text>
    </View>
  )

  const renderErrorState = () => (
    <View style={styles.errorContainer}>
      <Ionicons name="alert-circle-outline" size={64} color="#EF4444" />
      <Text style={styles.errorTitle}>Error Loading Data</Text>
      <Text style={styles.errorSubtitle}>{error}</Text>
      <TouchableOpacity style={styles.retryButton} onPress={fetchStudentsAndDevices} activeOpacity={0.7}>
        <Text style={styles.retryButtonText}>Retry</Text>
      </TouchableOpacity>
    </View>
  )

  if (loading && !refreshing) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
        <ActivityIndicator size="large" color="#3B82F6" />
        <Text style={styles.loadingText}>Loading student data...</Text>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={24} color="#1F2937" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.title}>Student Management</Text>
        </View>
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#9CA3AF" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, email, department, or course..."
          placeholderTextColor="#9CA3AF"
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
        {searchQuery ? (
          <TouchableOpacity onPress={() => setSearchQuery("")} activeOpacity={0.7}>
            <Ionicons name="close" size={20} color="#9CA3AF" />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Content */}
      {error ? (
        renderErrorState()
      ) : (
        <FlatList
          data={filteredStudents}
          keyExtractor={(item) => item.id}
          renderItem={renderStudentItem}
          ListEmptyComponent={renderEmptyState}
          contentContainerStyle={styles.listContainer}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      )}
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
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    flexDirection: "row",
    alignItems: "center",
  },
  backButton: {
    padding: 8,
    marginRight: 12,
    borderRadius: 8,
    backgroundColor: "#F3F4F6",
  },
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
  },
  title: {
    fontSize: 20,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginLeft: 12,
  },
  searchContainer: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 20,
    marginVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 10,
    fontSize: 14,
    color: "#1F2937",
  },
  listContainer: {
    padding: 20,
  },
  studentCard: {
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
  studentHeader: {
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
    marginBottom: 4,
  },
  studentEmail: {
    fontSize: 14,
    color: "#6B7280",
  },
  registrationStatus: {
    backgroundColor: "#FEF2F2",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  registered: {
    backgroundColor: "#F0FDF4",
  },
  registrationText: {
    fontSize: 10,
    fontWeight: isIOS ? "600" : "bold",
    color: "#EF4444",
  },
  registeredText: {
    color: "#10B981",
  },
  academicInfo: {
    backgroundColor: "#F9FAFB",
    borderRadius: 8,
    padding: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#3B82F6",
  },
  academicRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  academicLabel: {
    fontSize: 13,
    fontWeight: isIOS ? "500" : "400",
    color: "#6B7280",
    flex: 1,
  },
  academicValue: {
    fontSize: 13,
    fontWeight: isIOS ? "600" : "500",
    color: "#1F2937",
    flex: 1,
    textAlign: "right",
  },
  deviceInfo: {
    marginBottom: 12,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 4,
  },
  infoLabel: {
    fontSize: 13,
    fontWeight: isIOS ? "500" : "400",
    color: "#6B7280",
    flex: 1,
  },
  infoValue: {
    fontSize: 13,
    color: "#1F2937",
    flex: 2,
    textAlign: "right",
  },
  buttonContainer: {
    flexDirection: "row",
    gap: 8,
  },
  reRegisterButton: {
    flex: 1,
    backgroundColor: "#3B82F6",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  deleteButton: {
    flex: 1,
    backgroundColor: "#EF4444",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    gap: 6,
  },
  disabledButton: {
    backgroundColor: "#F3F4F6",
  },
  buttonText: {
    fontSize: 13,
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
  disabledButtonText: {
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
  },
  errorContainer: {
    alignItems: "center",
    paddingVertical: 60,
    paddingHorizontal: 20,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: isIOS ? "600" : "bold",
    color: "#EF4444",
    marginTop: 16,
    marginBottom: 8,
  },
  errorSubtitle: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    marginBottom: 20,
  },
  retryButton: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 8,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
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

export default DeviceManagementScreen
