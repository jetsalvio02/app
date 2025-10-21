"use client"

import { Ionicons } from "@expo/vector-icons"
import type { DrawerNavigationProp } from "@react-navigation/drawer"
import { useNavigation } from "@react-navigation/native"
import { deleteUser as firebaseDeleteUser } from "firebase/auth"
import { collection, deleteDoc, doc, getDocs, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore"
import type React from "react"
import { useEffect, useState } from "react"

import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { auth, db } from "../../src/firebase/config"
import type { DrawerStackParamList } from "../navigation/types"

const { width } = Dimensions.get("window")

interface Student {
  id: string
  name: string
  department: "CMAT" | "COC" | "CEAS"
  course?: string
  year?: string
  section?: string
  registrationDate: string
  isApproved: boolean
  role: "student" | "admin"
  designation?: "regular" | "working" | "parenting" | "pwd"
  deviceApprovalStatus?: "approved" | "pending" | "rejected" | null
  deviceDocId?: string | null
}

// Added FilterDropdown component for cross-platform filtering
interface FilterDropdownProps {
  label: string
  value: string
  options: string[]
  onSelect: (value: string) => void
  icon: string
}

const FilterDropdown: React.FC<FilterDropdownProps> = ({ label, value, options, onSelect, icon }) => {
  const [modalVisible, setModalVisible] = useState(false)

  return (
    <View style={styles.filterItem}>
      <TouchableOpacity style={styles.filterButton} onPress={() => setModalVisible(true)} activeOpacity={0.7}>
        <Ionicons name={icon as any} size={16} color="#6B7280" />
        <View style={styles.filterTextContainer}>
          <Text style={styles.filterLabel}>{label}</Text>
          <Text style={styles.filterValue} numberOfLines={1}>
            {value || "All"}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={16} color="#6B7280" />
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setModalVisible(false)}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select {label}</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalCloseButton}>
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>
            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              <TouchableOpacity
                style={[styles.modalOption, !value && styles.modalOptionActive]}
                onPress={() => {
                  onSelect("")
                  setModalVisible(false)
                }}
              >
                <Text style={[styles.modalOptionText, !value && styles.modalOptionTextActive]}>All {label}s</Text>
                {!value && <Ionicons name="checkmark" size={20} color="#007AFF" />}
              </TouchableOpacity>
              {options.map((option) => (
                <TouchableOpacity
                  key={option}
                  style={[styles.modalOption, value === option && styles.modalOptionActive]}
                  onPress={() => {
                    onSelect(option)
                    setModalVisible(false)
                  }}
                >
                  <Text style={[styles.modalOptionText, value === option && styles.modalOptionTextActive]}>
                    {option}
                  </Text>
                  {value === option && <Ionicons name="checkmark" size={20} color="#007AFF" />}
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  )
}

const AllStudentsScreen: React.FC = () => {
  const navigation = useNavigation<DrawerNavigationProp<DrawerStackParamList>>()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<"admins" | "students" | "pending">("admins")

  const [admins, setAdmins] = useState<Student[]>([])
  const [approvedStudents, setApprovedStudents] = useState<Student[]>([])
  const [pendingStudents, setPendingStudents] = useState<Student[]>([])

  const [searchText, setSearchText] = useState("")

  // Added filter states for department, course, year, and section
  const [filterDepartment, setFilterDepartment] = useState("")
  const [filterCourse, setFilterCourse] = useState("")
  const [filterYear, setFilterYear] = useState("")
  const [filterSection, setFilterSection] = useState("")

  const [approvedDesignations, setApprovedDesignations] = useState<Record<string, string>>({})

  useEffect(() => {
    const q = query(collection(db, "users"), orderBy("createdAt", "desc"))

    const unsubscribe = onSnapshot(
      q,
      async (querySnapshot) => {
        const allUsers: Student[] = []

        for (const docSnap of querySnapshot.docs) {
          const data = docSnap.data()
          if (data.fullName && !data.deleted) {
            let deviceApprovalStatus: "approved" | "pending" | "rejected" | null = null
            let deviceDocId: string | null = null

            try {
              const devicesQuery = query(collection(db, "userDevices"), where("userId", "==", docSnap.id))
              const devicesSnapshot = await getDocs(devicesQuery)

              if (!devicesSnapshot.empty) {
                const device = devicesSnapshot.docs[0].data()
                deviceDocId = devicesSnapshot.docs[0].id
                deviceApprovalStatus = device.deviceApprovalStatus || (device.isActive ? "approved" : "pending")
              }
            } catch (error) {
              console.error("Error fetching device status:", error)
            }

            allUsers.push({
              id: docSnap.id,
              name: data.fullName || "No Name",
              department: data.department || "CMAT",
              course: data.course || "",
              year: data.year || "",
              section: data.section || "",
              registrationDate: data.registrationDate || new Date(data.createdAt?.toDate()).toLocaleString() || "N/A",
              isApproved: data.approved || false,
              role: data.isAdmin ? "admin" : "student",
              designation: data.designation || "regular",
              deviceApprovalStatus,
              deviceDocId,
            })
          }
        }

        const adminUsers = allUsers.filter((user) => user.role === "admin")
        const approvedStudentUsers = allUsers.filter((user) => user.role === "student" && user.isApproved)
        const pendingStudentUsers = allUsers.filter((user) => user.role === "student" && !user.isApproved)

        const newApprovedDesignations: Record<string, string> = {}
        approvedStudentUsers.forEach((student) => {
          newApprovedDesignations[student.id] = student.designation || "regular"
        })
        setApprovedDesignations(newApprovedDesignations)

        setAdmins(adminUsers)
        setApprovedStudents(approvedStudentUsers)
        setPendingStudents(pendingStudentUsers)
        setLoading(false)
      },
      (error) => {
        console.error("Real-time listener error:", error)
        Alert.alert("Error", "Failed to listen for user updates.")
        setLoading(false)
      },
    )

    return () => unsubscribe()
  }, [])

  const handleApprove = async (id: string) => {
    Alert.alert("Approve Student", "Are you sure you want to approve this student?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Approve",
        onPress: async () => {
          try {
            await updateDoc(doc(db, "users", id), { approved: true })
          } catch (error) {
            Alert.alert("Error", "Failed to approve student.")
          }
        },
      },
    ])
  }

  const handlePromote = async (id: string) => {
    Alert.alert("Promote to Admin", "Are you sure you want to make this user an admin?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Promote",
        onPress: async () => {
          try {
            await updateDoc(doc(db, "users", id), { isAdmin: true })
          } catch (error) {
            Alert.alert("Error", "Failed to promote user.")
          }
        },
      },
    ])
  }

  const handleDemote = async (id: string) => {
    Alert.alert("Demote Admin", "Are you sure you want to make this admin a student?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Demote",
        style: "destructive",
        onPress: async () => {
          try {
            await updateDoc(doc(db, "users", id), { isAdmin: false })
          } catch (error) {
            Alert.alert("Error", "Failed to demote admin.")
          }
        },
      },
    ])
  }

  const handleDelete = async (id: string) => {
    Alert.alert("Delete User", "Are you sure you want to delete this user? This action cannot be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await updateDoc(doc(db, "users", id), { deleted: true })

            const devicesQuery = query(collection(db, "usersDevices"), where("userId", "==", id))
            const devicesSnapshot = await getDocs(devicesQuery)
            const deleteDevicePromises = devicesSnapshot.docs.map((deviceDoc) => deleteDoc(deviceDoc.ref))
            await Promise.all(deleteDevicePromises)

            try {
              const user = auth.currentUser
              if (user && user.uid === id) {
                await firebaseDeleteUser(user)
              } else {
                console.warn("Cannot delete user from Firebase Auth: user not signed in or mismatched UID")
              }
            } catch (authError) {
              console.error("Failed to delete user from Firebase Authentication:", authError)
            }

            navigation.getParent()?.reset({
              index: 0,
              routes: [{ name: "SignUp" }],
            })
          } catch (error) {
            Alert.alert("Error", "Failed to delete user.")
          }
        },
      },
    ])
  }

  const handleEdit = (id: string) => {
    navigation.getParent()?.navigate("Main", { screen: "Profile", params: { userId: id } })
  }

  const handleApproveDevice = async (id: string, deviceDocId: string | null | undefined) => {
    if (!deviceDocId) {
      Alert.alert("Error", "No device found to approve.")
      return
    }
    Alert.alert("Approve Device", "Are you sure you want to approve this device for the student?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Approve",
        onPress: async () => {
          try {
            await updateDoc(doc(db, "userDevices", deviceDocId), {
              deviceApprovalStatus: "approved",
              isActive: true,
              approvedAt: new Date(),
            })
            Alert.alert("Success", "Device has been approved successfully.")
          } catch (error) {
            Alert.alert("Error", "Failed to approve device.")
          }
        },
      },
    ])
  }

  const handleRejectDevice = async (id: string, deviceDocId: string | null | undefined) => {
    if (!deviceDocId) {
      Alert.alert("Error", "No device found to reject.")
      return
    }
    Alert.alert(
      "Reject Device",
      "Are you sure you want to reject this device? The student will need to register a new device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reject",
          style: "destructive",
          onPress: async () => {
            try {
              await updateDoc(doc(db, "userDevices", deviceDocId), {
                deviceApprovalStatus: "rejected",
                isActive: false,
                rejectedAt: new Date(),
              })
              Alert.alert("Success", "Device has been rejected.")
            } catch (error) {
              Alert.alert("Error", "Failed to reject device.")
            }
          },
        },
      ],
    )
  }

  // Enhanced filtering logic to include department, course, year, and section filters
  const filterUsers = (users: Student[]) => {
    return users.filter((user) => {
      // Search text filter
      const matchesSearch =
        !searchText ||
        user.name.toLowerCase().includes(searchText.toLowerCase()) ||
        user.department.toLowerCase().includes(searchText.toLowerCase()) ||
        (user.course && user.course.toLowerCase().includes(searchText.toLowerCase())) ||
        (user.year && user.year.toLowerCase().includes(searchText.toLowerCase())) ||
        (user.section && user.section.toLowerCase().includes(searchText.toLowerCase())) ||
        (user.registrationDate && user.registrationDate.toLowerCase().includes(searchText.toLowerCase()))

      // Department filter
      const matchesDepartment = !filterDepartment || user.department === filterDepartment

      // Course filter
      const matchesCourse = !filterCourse || user.course === filterCourse

      // Year filter
      const matchesYear = !filterYear || user.year === filterYear

      // Section filter
      const matchesSection = !filterSection || user.section === filterSection

      return matchesSearch && matchesDepartment && matchesCourse && matchesYear && matchesSection
    })
  }

  // Added functions to get unique filter options based on current data and filters
  const getAvailableDepartments = () => {
    const currentData = getCurrentRawData()
    const departments = [...new Set(currentData.map((user) => user.department))].filter(Boolean)
    return departments.sort()
  }

  const getAvailableCourses = () => {
    const currentData = getCurrentRawData()
    let filtered = currentData

    if (filterDepartment) {
      filtered = filtered.filter((user) => user.department === filterDepartment)
    }

    const courses = [...new Set(filtered.map((user) => user.course).filter(Boolean))] as string[]
    return courses.sort()
  }

  const getAvailableYears = () => {
    const currentData = getCurrentRawData()
    let filtered = currentData

    if (filterDepartment) {
      filtered = filtered.filter((user) => user.department === filterDepartment)
    }
    if (filterCourse) {
      filtered = filtered.filter((user) => user.course === filterCourse)
    }

    const years = [...new Set(filtered.map((user) => user.year).filter(Boolean))] as string[]
    return years.sort()
  }

  const getAvailableSections = () => {
    const currentData = getCurrentRawData()
    let filtered = currentData

    if (filterDepartment) {
      filtered = filtered.filter((user) => user.department === filterDepartment)
    }
    if (filterCourse) {
      filtered = filtered.filter((user) => user.course === filterCourse)
    }
    if (filterYear) {
      filtered = filtered.filter((user) => user.year === filterYear)
    }

    const sections = [...new Set(filtered.map((user) => user.section).filter(Boolean))] as string[]
    return sections.sort()
  }

  // Added function to get raw data before filtering
  const getCurrentRawData = () => {
    switch (activeTab) {
      case "admins":
        return admins
      case "students":
        return approvedStudents
      case "pending":
        return pendingStudents
      default:
        return []
    }
  }

  const getCurrentData = () => {
    return filterUsers(getCurrentRawData())
  }

  const getCurrentCount = () => {
    switch (activeTab) {
      case "admins":
        return admins.length
      case "students":
        return approvedStudents.length
      case "pending":
        return pendingStudents.length
      default:
        return 0
    }
  }

  // Added function to clear all filters
  const clearAllFilters = () => {
    setFilterDepartment("")
    setFilterCourse("")
    setFilterYear("")
    setFilterSection("")
    setSearchText("")
  }

  // Added function to check if any filters are active
  const hasActiveFilters = () => {
    return !!(filterDepartment || filterCourse || filterYear || filterSection || searchText)
  }

  const renderUserCard = (item: Student) => (
    <View key={item.id} style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.nameContainer}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          {activeTab === "pending" && (
            <TouchableOpacity style={styles.editIcon} onPress={() => handleEdit(item.id)} activeOpacity={0.7}>
              <Ionicons name="pencil" size={18} color="#6B7280" />
            </TouchableOpacity>
          )}
        </View>
        <View
          style={[
            styles.roleBadge,
            item.role === "admin" ? styles.adminBadge : item.isApproved ? styles.approvedBadge : styles.pendingBadge,
          ]}
        >
          <Text style={styles.roleBadgeText}>
            {item.role === "admin" ? "Admin" : item.isApproved ? "Approved" : "Pending"}
          </Text>
        </View>
      </View>

      {item.deviceApprovalStatus && activeTab === "students" && (
        <View style={styles.deviceStatusContainer}>
          <View
            style={[
              styles.deviceStatusBadge,
              item.deviceApprovalStatus === "pending" && styles.devicePendingBadge,
              item.deviceApprovalStatus === "approved" && styles.deviceApprovedBadge,
              item.deviceApprovalStatus === "rejected" && styles.deviceRejectedBadge,
            ]}
          >
            <Ionicons
              name={
                item.deviceApprovalStatus === "pending"
                  ? "time-outline"
                  : item.deviceApprovalStatus === "approved"
                    ? "checkmark-circle"
                    : "close-circle"
              }
              size={14}
              color={
                item.deviceApprovalStatus === "pending"
                  ? "#D97706"
                  : item.deviceApprovalStatus === "approved"
                    ? "#059669"
                    : "#EF4444"
              }
            />
            <Text
              style={[
                styles.deviceStatusText,
                item.deviceApprovalStatus === "pending" && styles.devicePendingText,
                item.deviceApprovalStatus === "approved" && styles.deviceApprovedText,
                item.deviceApprovalStatus === "rejected" && styles.deviceRejectedText,
              ]}
            >
              Device: {item.deviceApprovalStatus.charAt(0).toUpperCase() + item.deviceApprovalStatus.slice(1)}
            </Text>
          </View>
        </View>
      )}

      <View style={styles.detailsContainer}>
        <View style={styles.detailRow}>
          <Ionicons name="business" size={14} color="#6B7280" />
          <Text style={styles.detail}>{item.department}</Text>
        </View>
        {item.course && (
          <View style={styles.detailRow}>
            <Ionicons name="book" size={14} color="#6B7280" />
            <Text style={styles.detail}>{item.course}</Text>
          </View>
        )}
        {item.year && (
          <View style={styles.detailRow}>
            <Ionicons name="calendar" size={14} color="#6B7280" />
            <Text style={styles.detail}>
              {item.year} - {item.section}
            </Text>
          </View>
        )}
        <View style={styles.detailRow}>
          <Ionicons name="time" size={14} color="#6B7280" />
          <Text style={styles.detail}>Registered: {item.registrationDate}</Text>
        </View>
      </View>

      <View style={styles.buttonContainer}>
        {activeTab === "pending" && (
          <TouchableOpacity
            style={[styles.actionButton, styles.approveButton]}
            onPress={() => handleApprove(item.id)}
            activeOpacity={0.8}
          >
            <Ionicons name="checkmark" size={18} color="#fff" />
            <Text style={styles.buttonText}>Approve</Text>
          </TouchableOpacity>
        )}

        {activeTab === "students" && (
          <>
            {item.deviceApprovalStatus === "pending" && item.deviceDocId && (
              <>
                <TouchableOpacity
                  style={[styles.actionButton, styles.approveDeviceButton]}
                  onPress={() => handleApproveDevice(item.id, item.deviceDocId)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="checkmark" size={18} color="#fff" />
                  <Text style={styles.buttonText}>Approve Device</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.actionButton, styles.rejectDeviceButton]}
                  onPress={() => handleRejectDevice(item.id, item.deviceDocId)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="close" size={18} color="#fff" />
                  <Text style={styles.buttonText}>Reject Device</Text>
                </TouchableOpacity>
              </>
            )}

            <TouchableOpacity
              style={[styles.actionButton, styles.promoteButton]}
              onPress={() => handlePromote(item.id)}
              activeOpacity={0.8}
            >
              <Text style={styles.buttonText}>Make Admin</Text>
            </TouchableOpacity>

            <View style={styles.designationSection}>
              <Text style={styles.designationLabel}>Student Designation:</Text>
              <View style={styles.designationButtonsContainer}>
                {["regular", "working", "parenting", "pwd"].map((designation) => (
                  <TouchableOpacity
                    key={designation}
                    style={[
                      styles.designationButton,
                      approvedDesignations[item.id] === designation && styles.designationButtonActive,
                    ]}
                    onPress={async () => {
                      try {
                        await updateDoc(doc(db, "users", item.id), { designation })
                        setApprovedDesignations((prev) => ({ ...prev, [item.id]: designation }))
                      } catch (error) {
                        Alert.alert("Error", "Failed to update designation.")
                      }
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.designationButtonText,
                        approvedDesignations[item.id] === designation && styles.designationButtonTextActive,
                      ]}
                    >
                      {designation.charAt(0).toUpperCase() + designation.slice(1)}
                    </Text>
                    {approvedDesignations[item.id] === designation && (
                      <Ionicons name="checkmark-circle" size={14} color="#fff" style={{ marginLeft: 4 }} />
                    )}
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        )}

        {activeTab === "admins" && (
          <TouchableOpacity
            style={[styles.actionButton, styles.demoteButton]}
            onPress={() => handleDemote(item.id)}
            activeOpacity={0.8}
          >
            <Ionicons name="arrow-down" size={18} color="#fff" />
            <Text style={styles.buttonText}>Make Student</Text>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[styles.actionButton, styles.deleteButton]}
          onPress={() => handleDelete(item.id)}
          activeOpacity={0.8}
        >
          <Ionicons name="trash" size={18} color="#fff" />
          <Text style={styles.buttonText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </View>
  )

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>College Department</Text>
        <Text style={styles.subtitle}>Manage admins, students, and pending approvals</Text>
      </View>

      {/* Added filter section with department, course, year, and section dropdowns */}
      <View style={styles.filtersSection}>
        <View style={styles.filtersGrid}>
          <FilterDropdown
            label="Department"
            value={filterDepartment}
            options={getAvailableDepartments()}
            onSelect={setFilterDepartment}
            icon="business-outline"
          />
          <FilterDropdown
            label="Course"
            value={filterCourse}
            options={getAvailableCourses()}
            onSelect={setFilterCourse}
            icon="book-outline"
          />
          <FilterDropdown
            label="Year"
            value={filterYear}
            options={getAvailableYears()}
            onSelect={setFilterYear}
            icon="calendar-outline"
          />
          <FilterDropdown
            label="Section"
            value={filterSection}
            options={getAvailableSections()}
            onSelect={setFilterSection}
            icon="grid-outline"
          />
        </View>
        {hasActiveFilters() && (
          <TouchableOpacity style={styles.clearFiltersButton} onPress={clearAllFilters} activeOpacity={0.7}>
            <Ionicons name="close-circle" size={18} color="#EF4444" />
            <Text style={styles.clearFiltersText}>Clear All Filters</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#6B7280" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name, department, course..."
          value={searchText}
          onChangeText={setSearchText}
          placeholderTextColor="#9CA3AF"
          returnKeyType="search"
        />
        {searchText.length > 0 && (
          <TouchableOpacity onPress={() => setSearchText("")} style={styles.clearButton} activeOpacity={0.7}>
            <Ionicons name="close-circle" size={20} color="#6B7280" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.tabContainer}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "admins" && styles.activeTab]}
          onPress={() => setActiveTab("admins")}
          activeOpacity={0.8}
        >
          <Ionicons name="shield-checkmark" size={20} color={activeTab === "admins" ? "#fff" : "#6B7280"} />
          <Text style={[styles.tabText, activeTab === "admins" && styles.activeTabText]}>Admins</Text>
          <View style={[styles.tabBadge, activeTab === "admins" && styles.tabBadgeActive]}>
            <Text style={[styles.tabBadgeText, activeTab === "admins" && styles.tabBadgeTextActive]}>
              {admins.length}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === "students" && styles.activeTab]}
          onPress={() => setActiveTab("students")}
          activeOpacity={0.8}
        >
          <Ionicons name="people" size={20} color={activeTab === "students" ? "#fff" : "#6B7280"} />
          <Text style={[styles.tabText, activeTab === "students" && styles.activeTabText]}>Students</Text>
          <View style={[styles.tabBadge, activeTab === "students" && styles.tabBadgeActive]}>
            <Text style={[styles.tabBadgeText, activeTab === "students" && styles.tabBadgeTextActive]}>
              {approvedStudents.length}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === "pending" && styles.activeTab]}
          onPress={() => setActiveTab("pending")}
          activeOpacity={0.8}
        >
          <Ionicons name="time" size={20} color={activeTab === "pending" ? "#fff" : "#6B7280"} />
          <Text style={[styles.tabText, activeTab === "pending" && styles.activeTabText]}>Pending</Text>
          <View style={[styles.tabBadge, activeTab === "pending" && styles.tabBadgeActive]}>
            <Text style={[styles.tabBadgeText, activeTab === "pending" && styles.tabBadgeTextActive]}>
              {pendingStudents.length}
            </Text>
          </View>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Loading users...</Text>
        </View>
      ) : (
        <ScrollView
          style={styles.contentContainer}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={[styles.scrollContent, { flexGrow: 1 }]}
        >
          {/* Added filtered count display */}
          {hasActiveFilters() && getCurrentData().length > 0 && (
            <View style={styles.resultsCountContainer}>
              <Text style={styles.resultsCountText}>
                Showing {getCurrentData().length} of {getCurrentRawData().length} {activeTab}
              </Text>
            </View>
          )}

          {getCurrentData().length === 0 ? (
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconContainer}>
                <Ionicons name="people-outline" size={56} color="#9CA3AF" />
              </View>
              <Text style={styles.emptyTitle}>{hasActiveFilters() ? "No results found" : `No ${activeTab} found`}</Text>
              <Text style={styles.emptySubtitle}>
                {hasActiveFilters()
                  ? "Try adjusting your filters or search terms"
                  : `There are currently no ${activeTab} in the system`}
              </Text>
              {hasActiveFilters() && (
                <TouchableOpacity style={styles.emptyActionButton} onPress={clearAllFilters} activeOpacity={0.8}>
                  <Text style={styles.emptyActionButtonText}>Clear All Filters</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            getCurrentData().map(renderUserCard)
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F9FAFB",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: Platform.OS === "ios" ? 10 : 20,
    paddingBottom: 20,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  title: {
    fontSize: 28,
    fontWeight: "700",
    color: "#111827",
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: "#6B7280",
    fontWeight: "400",
    lineHeight: 20,
  },
  // Added styles for filter section
  filtersSection: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  filtersGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 8,
  },
  filterItem: {
    flex: 1,
    minWidth: width > 600 ? "23%" : "48%",
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
    minHeight: 44,
  },
  filterTextContainer: {
    flex: 1,
  },
  filterLabel: {
    fontSize: 11,
    color: "#6B7280",
    fontWeight: "500",
    marginBottom: 2,
  },
  filterValue: {
    fontSize: 13,
    color: "#111827",
    fontWeight: "600",
  },
  clearFiltersButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    gap: 6,
  },
  clearFiltersText: {
    fontSize: 13,
    color: "#EF4444",
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#fff",
    borderRadius: 16,
    width: "100%",
    maxWidth: 400,
    maxHeight: "80%",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
  },
  modalCloseButton: {
    padding: 4,
  },
  modalScroll: {
    maxHeight: 400,
  },
  modalOption: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  modalOptionActive: {
    backgroundColor: "#F0F9FF",
  },
  modalOptionText: {
    fontSize: 15,
    color: "#374151",
    fontWeight: "500",
  },
  modalOptionTextActive: {
    color: "#007AFF",
    fontWeight: "600",
  },
  resultsCountContainer: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    backgroundColor: "#F0F9FF",
    borderRadius: 10,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#BFDBFE",
  },
  resultsCountText: {
    fontSize: 14,
    color: "#1E40AF",
    fontWeight: "600",
    textAlign: "center",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#fff",
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: "#111827",
    paddingVertical: 0,
  },
  clearButton: {
    marginLeft: 12,
    padding: 4,
  },
  tabContainer: {
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    marginHorizontal: 20,
    borderRadius: 14,
    padding: 4,
    marginBottom: 20,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 6,
  },
  activeTab: {
    backgroundColor: "#007AFF",
    shadowColor: "#007AFF",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  tabText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#6B7280",
  },
  activeTabText: {
    color: "#fff",
  },
  tabBadge: {
    backgroundColor: "#E5E7EB",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    minWidth: 24,
    alignItems: "center",
  },
  tabBadgeActive: {
    backgroundColor: "rgba(255, 255, 255, 0.25)",
  },
  tabBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#374151",
  },
  tabBadgeTextActive: {
    color: "#fff",
  },
  contentContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: 16,
  },
  loadingText: {
    fontSize: 16,
    color: "#6B7280",
    fontWeight: "500",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 80,
    gap: 16,
  },
  emptyIconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#374151",
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 15,
    color: "#6B7280",
    textAlign: "center",
    paddingHorizontal: 40,
    lineHeight: 22,
  },
  emptyActionButton: {
    marginTop: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: "#007AFF",
    borderRadius: 10,
  },
  emptyActionButtonText: {
    fontSize: 15,
    fontWeight: "600",
    color: "#fff",
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 2,
    },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 16,
  },
  nameContainer: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    marginRight: 12,
  },
  name: {
    fontSize: 18,
    fontWeight: "700",
    color: "#111827",
    flex: 1,
  },
  editIcon: {
    marginLeft: 8,
    padding: 6,
    backgroundColor: "#F3F4F6",
    borderRadius: 8,
  },
  roleBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  adminBadge: {
    backgroundColor: "#DC2626",
  },
  approvedBadge: {
    backgroundColor: "#059669",
  },
  pendingBadge: {
    backgroundColor: "#D97706",
  },
  roleBadgeText: {
    fontSize: 12,
    fontWeight: "700",
    color: "#fff",
    letterSpacing: 0.3,
  },
  detailsContainer: {
    marginBottom: 16,
    gap: 8,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  detail: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: "500",
  },
  buttonContainer: {
    gap: 12,
  },
  actionButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 10,
    gap: 8,
    justifyContent: "center",
    minHeight: 44,
  },
  approveButton: {
    backgroundColor: "#059669",
  },
  promoteButton: {
    backgroundColor: "#DC2626",
  },
  demoteButton: {
    backgroundColor: "#7C3AED",
  },
  deleteButton: {
    backgroundColor: "#EF4444",
  },
  buttonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "600",
  },
  designationSection: {
    marginTop: 4,
  },
  designationLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 10,
  },
  designationButtonsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  designationButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: "#D1D5DB",
    backgroundColor: "#F9FAFB",
    minHeight: 36,
  },
  designationButtonActive: {
    backgroundColor: "#007AFF",
    borderColor: "#007AFF",
  },
  designationButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#6B7280",
  },
  designationButtonTextActive: {
    color: "#fff",
  },
  deviceStatusContainer: {
    marginBottom: 12,
  },
  deviceStatusBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 8,
  },
  devicePendingBadge: {
    backgroundColor: "#FEF3C7",
  },
  deviceApprovedBadge: {
    backgroundColor: "#D1FAE5",
  },
  deviceRejectedBadge: {
    backgroundColor: "#FEE2E2",
  },
  deviceStatusText: {
    fontSize: 13,
    fontWeight: "600",
  },
  devicePendingText: {
    color: "#D97706",
  },
  deviceApprovedText: {
    color: "#059669",
  },
  deviceRejectedText: {
    color: "#EF4444",
  },
  approveDeviceButton: {
    backgroundColor: "#10B981",
  },
  rejectDeviceButton: {
    backgroundColor: "#EF4444",
  },
})

export default AllStudentsScreen
