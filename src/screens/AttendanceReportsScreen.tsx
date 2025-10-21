"use client"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import * as FileSystem from "expo-file-system"
import * as Print from "expo-print"
import * as Sharing from "expo-sharing"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  SafeAreaView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import { useAuth } from "../../hooks/useAuth"
import type { DrawerStackParamList } from "../navigation/types"

type NavigationProp = NativeStackNavigationProp<DrawerStackParamList>

interface DepartmentCourseSummary {
  department: string
  course: string
  section: string
  attended: number
  absent: number
  late: number
  total: number
  lateRate: number
}

const AttendanceReportsScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const { user } = useAuth()

  const [loading, setLoading] = useState(true)
  const [summaryData, setSummaryData] = useState<DepartmentCourseSummary[]>([])

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin"

  // Mock summary data
  const mockSummaryData: DepartmentCourseSummary[] = [
    { department: "CMAT", course: "BSIT", section: "A", attended: 120, absent: 10, late: 5, total: 135, lateRate: 3.7 },
    { department: "CMAT", course: "BSBA", section: "B", attended: 100, absent: 15, late: 10, total: 125, lateRate: 8 },
    { department: "COC", course: "BSCRIM", section: "A", attended: 80, absent: 20, late: 5, total: 105, lateRate: 4.8 },
    { department: "CEAS", course: "BPED", section: "A", attended: 90, absent: 5, late: 3, total: 98, lateRate: 3.1 },
    { department: "CEAS", course: "BSP", section: "B", attended: 70, absent: 10, late: 7, total: 87, lateRate: 8.0 },
  ]

  useEffect(() => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to view this screen.")
      navigation.goBack()
      return
    }
    loadSummaryData()
  }, [isAdmin])

  const loadSummaryData = async () => {
    try {
      setLoading(true)
      // Simulate API call
      await new Promise(resolve => setTimeout(resolve, 1000))
      setSummaryData(mockSummaryData)
      setLoading(false)
    } catch (error) {
      console.error("Error loading summary data:", error)
      Alert.alert("Error", "Failed to load attendance summary")
      setLoading(false)
    }
  }

  // 📄 Export Helpers
  const generateHTML = () => `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Attendance Reports Summary</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        h1 { color: #DC2626; text-align: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: center; font-size: 12px; }
        th { background-color: #DC2626; color: white; }
      </style>
    </head>
    <body>
      <h1>Attendance Reports Summary</h1>
      <table>
        <thead>
          <tr>
            <th>Department</th>
            <th>Course</th>
            <th>Attended</th>
            <th>Absent</th>
            <th>Late</th>
            <th>Total</th>
            <th>Late Attendance Rate (%)</th>
          </tr>
        </thead>
        <tbody>
          ${summaryData.map(row => `
            <tr>
              <td>${row.department}</td>
              <td>${row.course}</td>
              <td>${row.attended}</td>
              <td>${row.absent}</td>
              <td>${row.late}</td>
              <td>${row.total}</td>
              <td>${row.lateRate.toFixed(1)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    </body>
    </html>
  `

  const exportToPDF = async () => {
    try {
      const { uri } = await Print.printToFileAsync({ html: generateHTML() })
      await Sharing.shareAsync(uri, {
        mimeType: "application/pdf",
        dialogTitle: "Share Attendance Reports PDF",
      })
    } catch (error) {
      Alert.alert("Error", "Failed to export PDF")
    }
  }

  const exportToExcel = async () => {
    try {
      const csvHeader = "Department,Course,Attended,Absent,Late,Total,Late Attendance Rate (%)\n"
      const csvData = summaryData.map(row =>
        `${row.department},${row.course},${row.attended},${row.absent},${row.late},${row.total},${row.lateRate.toFixed(1)}`
      ).join("\n")

      const csvContent = csvHeader + csvData
      const fileUri = (FileSystem.Paths as any).documentDirectory + "attendance_reports_summary.csv"

      await FileSystem.writeAsStringAsync(fileUri, csvContent, { encoding: 'utf8' })
      await Sharing.shareAsync(fileUri, {
        mimeType: "text/csv",
        dialogTitle: "Share Attendance Reports CSV",
      })
    } catch (error) {
      Alert.alert("Error", "Failed to export Excel file")
    }
  }

  const exportToWord = async () => {
    try {
      const { uri } = await Print.printToFileAsync({ html: generateHTML() })
      await Sharing.shareAsync(uri, {
        mimeType: "application/msword",
        dialogTitle: "Share Attendance Reports Word",
      })
    } catch (error) {
      Alert.alert("Error", "Failed to export Word file")
    }
  }

  const printReport = async () => {
    try {
      await Print.printAsync({ html: generateHTML() })
    } catch (error) {
      Alert.alert("Error", "Failed to print report")
    }
  }

  // 📋 Render Row
  const renderRow = ({ item }: { item: DepartmentCourseSummary }) => (
    <View style={styles.row}>
      <Text style={styles.cell}>{item.department}</Text>
      <Text style={styles.cell}>{item.course}</Text>
      <Text style={styles.cell}>{item.section}</Text>
      <Text style={styles.cell}>{item.attended}</Text>
      <Text style={styles.cell}>{item.absent}</Text>
      <Text style={styles.cell}>{item.late}</Text>
      <Text style={styles.cell}>{item.total}</Text>
      <Text style={styles.cell}>{item.lateRate.toFixed(1)}%</Text>
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading attendance reports...</Text>
        </View>
      </SafeAreaView>
    )
  }

  // Calculate overall summary
  const overallSummary = summaryData.reduce(
    (acc, item) => ({
      totalAttended: acc.totalAttended + item.attended,
      totalAbsent: acc.totalAbsent + item.absent,
      totalLate: acc.totalLate + item.late,
      totalStudents: acc.totalStudents + item.total,
    }),
    { totalAttended: 0, totalAbsent: 0, totalLate: 0, totalStudents: 0 }
  )

  const overallAttendanceRate = overallSummary.totalStudents > 0
    ? ((overallSummary.totalAttended / overallSummary.totalStudents) * 100).toFixed(1)
    : "0.0"

  const overallLateRate = overallSummary.totalStudents > 0
    ? ((overallSummary.totalLate / overallSummary.totalStudents) * 100).toFixed(1)
    : "0.0"

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" translucent={false} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Attendance Reports</Text>
          <Text style={styles.headerSubtitle}>View and export attendance summaries</Text>
        </View>
      </View>

      {/* Overall Summary Section */}
      <View style={styles.summarySection}>
        <Text style={styles.summaryTitle}>Overall Statistics</Text>
        <View style={styles.summaryGrid}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{overallSummary.totalAttended}</Text>
            <Text style={styles.summaryLabel}>Total Attended</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{overallSummary.totalAbsent}</Text>
            <Text style={styles.summaryLabel}>Total Absent</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{overallSummary.totalLate}</Text>
            <Text style={styles.summaryLabel}>Total Late</Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryValue}>{overallSummary.totalStudents}</Text>
            <Text style={styles.summaryLabel}>Total Students</Text>
          </View>
        </View>
        <View style={styles.summaryRates}>
          <Text style={styles.rateText}>Attendance Rate: {overallAttendanceRate}%</Text>
          <Text style={styles.rateText}>Late Rate: {overallLateRate}%</Text>
        </View>
      </View>

      {/* Table Header */}
      <View style={styles.tableHeader}>
        <View style={[styles.row, styles.headerRow]}>
          <Text style={styles.headerCell}>Dept</Text>
          <Text style={styles.headerCell}>Course</Text>
          <Text style={styles.headerCell}>Section</Text>
          <Text style={styles.headerCell}>Attended</Text>
          <Text style={styles.headerCell}>Absent</Text>
          <Text style={styles.headerCell}>Late</Text>
          <Text style={styles.headerCell}>Total</Text>
          <Text style={styles.headerCell}>Late %</Text>
        </View>
      </View>

      {/* Table Data */}
      <FlatList
        data={summaryData}
        keyExtractor={(item, index) => index.toString()}
        renderItem={renderRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />

      {/* Export Buttons */}
      <View style={styles.buttonRow}>
        <TouchableOpacity style={styles.button} onPress={exportToPDF}>
          <Ionicons name="document-text-outline" size={20} color="white" />
          <Text style={styles.buttonText}>PDF</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={exportToWord}>
          <Ionicons name="document-outline" size={20} color="white" />
          <Text style={styles.buttonText}>Word</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={exportToExcel}>
          <Ionicons name="grid-outline" size={20} color="white" />
          <Text style={styles.buttonText}>Excel</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.button} onPress={printReport}>
          <Ionicons name="print-outline" size={20} color="white" />
          <Text style={styles.buttonText}>Print</Text>
        </TouchableOpacity>
      </View>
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
  summarySection: {
    backgroundColor: "#F9FAFB",
    margin: 20,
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
  summaryTitle: {
    fontSize: 20,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    textAlign: "center",
    marginBottom: 16,
  },
  summaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  summaryItem: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  summaryValue: {
    fontSize: 28,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#3B82F6",
    marginBottom: 6,
  },
  summaryLabel: {
    fontSize: 12,
    color: "#6B7280",
    textAlign: "center",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  summaryRates: {
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  rateText: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
  },
  tableHeader: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  row: {
    flexDirection: "row",
    backgroundColor: "#FFFFFF",
    paddingVertical: 12,
    paddingHorizontal: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  headerRow: {
    backgroundColor: "#3B82F6",
    borderBottomWidth: 0,
  },
  cell: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    color: "#374151",
  },
  headerCell: {
    flex: 1,
    textAlign: "center",
    fontSize: 12,
    color: "white",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  listContent: {
    paddingBottom: 20,
  },
  separator: {
    height: 0,
  },
  buttonRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    padding: 20,
    backgroundColor: "#FFFFFF",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#3B82F6",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    minWidth: 80,
    justifyContent: "center",
  },
  buttonText: {
    marginLeft: 6,
    color: "white",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    fontSize: 12,
  },
})

export default AttendanceReportsScreen
