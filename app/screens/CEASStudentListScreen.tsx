"use client"

import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import { collection, getDocs, orderBy, query, where } from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  FlatList,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from 'react-native-safe-area-context'
import { db } from "../../src/firebase/config"
import type { DrawerStackParamList } from "../navigation/types"

const isIOS = Platform.OS === "ios"

// Update the navigation type to use the correct screen name
type NavigationProp = NativeStackNavigationProp<DrawerStackParamList>

interface Student {
  id: string
  fullName: string
  studentId: string
  course: string
  year: string
  section: string
  department: string
  isCheckedIn: boolean
  checkInStatus: string | null
  createdAt: any
}

const CEASStudentListScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const [students, setStudents] = useState<Student[]>([])
  const [filteredStudents, setFilteredStudents] = useState<Student[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [yearFilter, setYearFilter] = useState<string>("ALL")
  const [courseFilter, setCourseFilter] = useState<string>("ALL")

  const years = ["ALL", "1ST YEAR", "2ND YEAR", "3RD YEAR", "4TH YEAR"]
  const courses = ["ALL", "BSED English", "BSED Filipino", "BSED Mathematics", "BSED Science", "BSED Values Education", "BEED", "BECED", "BPED", "AB Philoshophy", "BS Psychology"]

  useEffect(() => {
    fetchStudentsWithAttendance()
  }, [])

  useEffect(() => {
    filterStudents()
  }, [searchQuery, yearFilter, courseFilter, students])

  const fetchStudentsWithAttendance = async () => {
    try {
      setLoading(true)
      // Fetch CEAS students
      const userSnapshot = await getDocs(
        query(collection(db, "users"), where("department", "==", "CEAS"), orderBy("createdAt", "desc")),
      )

      const userList: Student[] = userSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Student[]

      // Get today's attendance
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const attendanceSnapshot = await getDocs(query(collection(db, "attendances"), where("department", "==", "CEAS")))

      const attendanceMap = new Map()
      attendanceSnapshot.forEach((doc) => {
        const data = doc.data()
        const ts = data.timestamp?.toDate?.()
        if (!ts) return

        const isToday = ts >= today
        if (isToday && data.studentId) {
          attendanceMap.set(data.studentId, data.status || "Checked In")
        }
      })

      // Merge student data with attendance
      const mergedData = userList.map((user) => ({
        ...user,
        isCheckedIn: attendanceMap.has(user.studentId),
        checkInStatus: attendanceMap.get(user.studentId) || null,
      }))

      setStudents(mergedData)
      setFilteredStudents(mergedData)
    } catch (error) {
      console.error("Error fetching students:", error)
    } finally {
      setLoading(false)
    }
  }

  const filterStudents = () => {
    const query = searchQuery.toLowerCase()
    const filtered = students.filter((student) => {
      const matchesSearch =
        student.fullName?.toLowerCase().includes(query) ||
        student.course?.toLowerCase().includes(query) ||
        student.year?.toLowerCase().includes(query) ||
        student.section?.toLowerCase().includes(query) ||
        student.studentId?.toLowerCase().includes(query)

      const matchesYear = yearFilter === "ALL" || student.year === yearFilter
      const matchesCourse = courseFilter === "ALL" || student.course === courseFilter

      return matchesSearch && matchesYear && matchesCourse
    })

    setFilteredStudents(filtered)
  }

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.headerContent}>
        <Ionicons name="school" size={32} color="#3B82F6" />
        <View style={styles.headerText}>
          <Text style={styles.title}>CEAS Students</Text>
          <Text style={styles.subtitle}>College of Education, Arts and Sciences</Text>
        </View>
      </View>
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{filteredStudents.length}</Text>
          <Text style={styles.statLabel}>Total Students</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statNumber}>{filteredStudents.filter((s) => s.isCheckedIn).length}</Text>
          <Text style={styles.statLabel}>Present Today</Text>
        </View>
      </View>
    </View>
  )

  const renderSearchAndFilters = () => (
    <View style={styles.filtersContainer}>
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color="#6B7280" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search students..."
          placeholderTextColor="#9CA3AF"
          value={searchQuery}
          onChangeText={setSearchQuery}
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Text style={styles.filterLabel}>Year:</Text>
        {years.map((year) => (
          <TouchableOpacity
            key={year}
            style={[styles.filterButton, yearFilter === year && styles.filterButtonActive]}
            onPress={() => setYearFilter(year)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterText, yearFilter === year && styles.filterTextActive]}>{year}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
        <Text style={styles.filterLabel}>Course:</Text>
        {courses.map((course) => (
          <TouchableOpacity
            key={course}
            style={[styles.filterButton, courseFilter === course && styles.filterButtonActive]}
            onPress={() => setCourseFilter(course)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterText, courseFilter === course && styles.filterTextActive]}>{course}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </View>
  )

  const renderStudentCard = ({ item }: { item: Student }) => (
    <TouchableOpacity
      style={styles.studentCard}
      activeOpacity={0.7}
      onPress={() =>
        navigation.navigate("CEASAttendanceDetail", {
          fullName: item.fullName,
          studentId: item.studentId,
        })
      }
    >
      <View style={styles.cardHeader}>
        <View style={styles.avatarContainer}>
          <Ionicons name="person-circle" size={40} color="#3B82F6" />
        </View>
        <View style={styles.studentInfo}>
          <Text style={styles.studentName} numberOfLines={1}>
            {item.fullName}
          </Text>
          <Text style={styles.studentId}>ID: {item.studentId}</Text>
        </View>
        <View style={styles.cardActions}>
          <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
        </View>
      </View>

      <View style={styles.cardBody}>
        <View style={styles.academicInfo}>
          <View style={styles.infoItem}>
            <Ionicons name="book" size={16} color="#6B7280" />
            <Text style={styles.infoText}>{item.course}</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="calendar" size={16} color="#6B7280" />
            <Text style={styles.infoText}>{item.year}</Text>
          </View>
          <View style={styles.infoItem}>
            <Ionicons name="people" size={16} color="#6B7280" />
            <Text style={styles.infoText}>Section {item.section}</Text>
          </View>
        </View>

        {item.isCheckedIn && (
          <View style={styles.attendanceStatus}>
            <View style={styles.statusIndicator}>
              <Ionicons name="checkmark-circle" size={16} color="#10B981" />
              <Text style={styles.statusText}>{item.checkInStatus}</Text>
            </View>
          </View>
        )}
      </View>
    </TouchableOpacity>
  )

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="people" size={64} color="#9CA3AF" />
      <Text style={styles.emptyTitle}>No Students Found</Text>
      <Text style={styles.emptySubtitle}>Try adjusting your search or filter criteria</Text>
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
        <Text style={styles.loadingText}>Loading students...</Text>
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
        data={filteredStudents}
        keyExtractor={(item) => item.id}
        renderItem={renderStudentCard}
        ListHeaderComponent={
          <View>
            {renderHeader()}
            {renderSearchAndFilters()}
          </View>
        }
        ListEmptyComponent={renderEmptyState}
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
  headerContent: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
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
    paddingBottom: 16,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 16,
  },
  searchIcon: {
    marginRight: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#1F2937",
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
  },
  filterLabel: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginRight: 12,
  },
  filterButton: {
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    marginRight: 8,
  },
  filterButtonActive: {
    backgroundColor: "#3B82F6",
  },
  filterText: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 40,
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
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
  },
  avatarContainer: {
    marginRight: 12,
  },
  studentInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 18,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 2,
  },
  studentId: {
    fontSize: 14,
    color: "#6B7280",
  },
  cardActions: {
    marginLeft: 12,
  },
  cardBody: {
    gap: 12,
  },
  academicInfo: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoText: {
    fontSize: 14,
    color: "#374151",
    fontWeight: isIOS ? "500" : "400",
  },
  attendanceStatus: {
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  statusIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusText: {
    fontSize: 14,
    color: "#10B981",
    fontWeight: isIOS ? "600" : "bold",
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

export default CEASStudentListScreen
