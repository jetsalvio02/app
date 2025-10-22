import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Asset } from "expo-asset";
import * as FileSystem from "expo-file-system/legacy";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import {
  addDoc,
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
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "../../hooks/useAuth";
import { db } from "../../src/firebase/config";
import type { DrawerStackParamList } from "../../src/navigation/types";
import { filterEventsByCurrentAcademicYear } from "../../utils/academicYear";

const { width: screenWidth } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";

// Responsive scaling
const scale = (size: number) => {
  const baseWidth = 375;
  return (screenWidth / baseWidth) * size;
};

type NavigationProp = NativeStackNavigationProp<DrawerStackParamList>;

interface Event {
  id: string;
  title: string;
  date: string;
  time: string;
  place: string;
  description: string;
  status: string;
  statusLabel: string;
  morningAttendanceInStart: string;
  morningAttendanceInEnd: string;
  morningAttendanceOutStart: string;
  morningAttendanceOutEnd: string;
  afternoonAttendanceInStart: string;
  afternoonAttendanceInEnd: string;
  afternoonAttendanceOutStart: string;
  afternoonAttendanceOutEnd: string;
}

interface User {
  id: string;
  studentId: string;
  firstName: string;
  middleName: string;
  lastName: string;
  department: string;
  course: string;
  year: string;
  section: string;
}

interface StudentAttendance {
  id: string;
  studentId: string;
  fullName?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  department: string;
  course: string;
  year: string;
  section: string;
  status: "On Time" | "Absent" | "Late" | "Exempted" | "Partially Present";
  timeIn?: string;
  timeOut?: string;
  morningTimeIn?: string;
  morningTimeOut?: string;
  afternoonTimeIn?: string;
  afternoonTimeOut?: string;
  eventName?: string;
  locationVerified?: boolean;
  locationInfo?: any;
  eventId?: string;
  eventSchedule?: {
    morningAttendanceInStart?: string;
    morningAttendanceInEnd?: string;
    morningAttendanceOutStart?: string;
    morningAttendanceOutEnd?: string;
    afternoonAttendanceInStart?: string;
    afternoonAttendanceInEnd?: string;
    afternoonAttendanceOutStart?: string;
    afternoonAttendanceOutEnd?: string;
  };
}

interface DropdownItem {
  label: string;
  value: string;
}

const AttendanceListScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();

  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const getAttendanceType = (): "wholeday" | "morning" | "afternoon" => {
    if (!selectedEvent) return "wholeday";

    const hasMorning = !!(
      selectedEvent.morningAttendanceInStart ||
      selectedEvent.morningAttendanceOutStart
    );
    const hasAfternoon = !!(
      selectedEvent.afternoonAttendanceInStart ||
      selectedEvent.afternoonAttendanceOutStart
    );

    if (hasMorning && hasAfternoon) return "wholeday";
    if (hasMorning) return "morning";
    if (hasAfternoon) return "afternoon";

    return "wholeday";
  };

  const attendanceType = getAttendanceType();

  const [events, setEvents] = useState<Event[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<
    StudentAttendance[]
  >([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [mergedAttendance, setMergedAttendance] = useState<StudentAttendance[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [showEventPicker, setShowEventPicker] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [selectedAcademicYear, setSelectedAcademicYear] = useState("2024-2025");
  const [selectedSemester, setSelectedSemester] = useState<"1st" | "2nd">(
    "1st"
  );
  const [showAcademicYearPicker, setShowAcademicYearPicker] = useState(false);

  const [selectedDepartment, setSelectedDepartment] = useState("All");
  const [selectedCourse, setSelectedCourse] = useState("All");
  const [selectedSection, setSelectedSection] = useState("All");
  const [selectedYear, setSelectedYear] = useState("All");
  const [showDepartmentPicker, setShowDepartmentPicker] = useState(false);
  const [showCoursePicker, setShowCoursePicker] = useState(false);
  const [showSectionPicker, setShowSectionPicker] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);
  const [showAddStudentModal, setShowAddStudentModal] = useState(false);
  const [searchText, setSearchText] = useState("");

  const [departmentItems, setDepartmentItems] = useState<DropdownItem[]>([]);
  const [courseItems, setCourseItems] = useState<DropdownItem[]>([]);
  const [yearItems, setYearItems] = useState<DropdownItem[]>([]);
  const [sectionItems, setSectionItems] = useState<DropdownItem[]>([]);

  // Add student form state
  const [newStudentId, setNewStudentId] = useState("");
  const [newStudentName, setNewStudentName] = useState("");
  const [newStudentDepartment, setNewStudentDepartment] = useState("");
  const [newStudentCourse, setNewStudentCourse] = useState("");
  const [newStudentYear, setNewStudentYear] = useState("");
  const [newStudentSection, setNewStudentSection] = useState("");

  // Separate state for modal pickers
  const [showModalDepartmentPicker, setShowModalDepartmentPicker] =
    useState(false);
  const [showModalCoursePicker, setShowModalCoursePicker] = useState(false);
  const [showModalYearPicker, setShowModalYearPicker] = useState(false);
  const [showModalSectionPicker, setShowModalSectionPicker] = useState(false);

  const academicYears = ["2023-2024", "2024-2025", "2025-2026", "2026-2027"];

  // Filter events by current academic year (to match EventsScreen)
  const filteredEvents = filterEventsByCurrentAcademicYear(events);

  // Remove static departments, courses, years, sections arrays

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin";

  const fetchEvents = async () => {
    try {
      const eventsQuery = query(
        collection(db, "events"),
        orderBy("date", "desc")
      );
      const eventsSnapshot = await getDocs(eventsQuery);
      const eventsData = eventsSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as Event[];
      setEvents(eventsData);
    } catch (error) {
      console.error("Error fetching events:", error);
    }
  };

  const fetchUsers = async () => {
    try {
      const usersQuery = query(
        collection(db, "students"),
        orderBy("firstName", "asc")
      );
      const usersSnapshot = await getDocs(usersQuery);
      const usersData = usersSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as User[];
      setAllUsers(usersData);
    } catch (error) {
      console.error("Error fetching users:", error);
    }
  };

  const fetchAttendanceRecords = async (eventId: string) => {
    try {
      const attendanceQuery = query(
        collection(db, "attendances"),
        where("eventId", "==", eventId)
      );
      const attendanceSnapshot = await getDocs(attendanceQuery);
      const attendanceData = attendanceSnapshot.docs.map((doc) => ({
        id: doc.id,
        ...doc.data(),
      })) as StudentAttendance[];
      setAttendanceRecords(attendanceData);
    } catch (error) {
      console.error("Error fetching attendance records:", error);
    }
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);

        // Fetch events, users, and departments data
        await Promise.all([fetchEvents(), fetchUsers()]);

        // Fetch departments from Firestore collection "departments"
        const departmentsQuery = query(collection(db, "departments"));
        const departmentsSnapshot = await getDocs(departmentsQuery);
        const departmentsData = departmentsSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }));
        // Map to dropdown items with "All" option
        setDepartmentItems([
          { label: "All", value: "All" },
          ...departmentsData.map((dept) => ({
            label: dept.id,
            value: dept.id,
          })),
        ]);

        // Set yearItems to fixed options
        setYearItems([
          { label: "All Years", value: "All" },
          { label: "1st Year", value: "1" },
          { label: "2nd Year", value: "2" },
          { label: "3rd Year", value: "3" },
          { label: "4th Year", value: "4" },
        ]);

        // Set sectionItems to fixed options
        setSectionItems([
          { label: "All Sections", value: "All" },
          { label: "A", value: "A" },
          { label: "B", value: "B" },
          { label: "C", value: "C" },
          { label: "D", value: "D" },
        ]);

        // Initialize courseItems to just "All" initially
        setCourseItems([{ label: "All", value: "All" }]);
      } catch (error) {
        console.error("Error fetching data:", error);
        Alert.alert("Error", "Failed to load attendance data");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, []);

  // Fetch attendance records when selectedEvent changes
  useEffect(() => {
    if (selectedEvent) {
      fetchAttendanceRecords(selectedEvent.id);
    } else {
      setAttendanceRecords([]);
    }
  }, [selectedEvent]);

  // Add useEffect to fetch courses dynamically when selectedDepartment changes
  useEffect(() => {
    const fetchCourses = async () => {
      if (selectedDepartment === "All") {
        setCourseItems([{ label: "All", value: "All" }]);
        setSelectedCourse("All");
        return;
      }
      try {
        setLoading(true);
        const deptDocRef = doc(db, "departments", selectedDepartment);
        const deptDocSnap = await getDoc(deptDocRef);
        if (deptDocSnap.exists()) {
          const deptData = deptDocSnap.data();
          const coursesArray: string[] = deptData.courses || [];
          const courseDropdownItems = [
            { label: "All", value: "All" },
            ...coursesArray.map((course) => ({ label: course, value: course })),
          ];
          setCourseItems(courseDropdownItems);
          // Reset selected course to "All" or first course
          setSelectedCourse("All");
        } else {
          setCourseItems([{ label: "All", value: "All" }]);
          setSelectedCourse("All");
        }
      } catch (error) {
        console.error("Error fetching courses:", error);
        Alert.alert("Error", "Failed to load courses for selected department");
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, [selectedDepartment]);

  // Merge all users with attendance records for selected event
  useEffect(() => {
    if (!selectedEvent) {
      setMergedAttendance([]);
      return;
    }
    const merged = allUsers.map((user) => {
      const attendance = attendanceRecords.find(
        (a) => a.studentId === user.studentId && a.eventId === selectedEvent.id
      );
      if (attendance) {
        // Normalize names for attendance records that may have fullName instead of separate fields
        const normalizedAttendance = {
          ...attendance,
          firstName:
            attendance.firstName ||
            (attendance.fullName
              ? splitFullName(attendance.fullName).firstName
              : user.firstName),
          middleName:
            attendance.middleName ||
            (attendance.fullName
              ? splitFullName(attendance.fullName).middleName
              : user.middleName),
          lastName:
            attendance.lastName ||
            (attendance.fullName
              ? splitFullName(attendance.fullName).lastName
              : user.lastName),
        };
        return { ...user, ...normalizedAttendance };
      } else {
        return {
          ...user,
          status: "Absent" as const,
          timeIn: undefined,
          timeOut: undefined,
          morningTimeIn: undefined,
          morningTimeOut: undefined,
          afternoonTimeIn: undefined,
          afternoonTimeOut: undefined,
          eventName: selectedEvent.title,
          locationVerified: false,
          eventId: selectedEvent.id,
          eventSchedule: {
            morningAttendanceInStart: selectedEvent.morningAttendanceInStart,
            morningAttendanceInEnd: selectedEvent.morningAttendanceInEnd,
            morningAttendanceOutStart: selectedEvent.morningAttendanceOutStart,
            morningAttendanceOutEnd: selectedEvent.morningAttendanceOutEnd,
            afternoonAttendanceInStart:
              selectedEvent.afternoonAttendanceInStart,
            afternoonAttendanceInEnd: selectedEvent.afternoonAttendanceInEnd,
            afternoonAttendanceOutStart:
              selectedEvent.afternoonAttendanceOutStart,
            afternoonAttendanceOutEnd: selectedEvent.afternoonAttendanceOutEnd,
          },
        };
      }
    });
    setMergedAttendance(merged);
  }, [allUsers, attendanceRecords, selectedEvent]);

  const dataToFilter = selectedEvent ? mergedAttendance : attendanceRecords;
  const filteredAttendanceData = dataToFilter.filter(
    (item: StudentAttendance) => {
      const matchesDepartment =
        selectedDepartment === "All" || item.department == selectedDepartment;
      const matchesCourse =
        selectedCourse === "All" || item.course == selectedCourse;
      const matchesSection =
        selectedSection === "All" || item.section == selectedSection;
      const matchesYear = selectedYear === "All" || item.year == selectedYear;
      const matchesSearch =
        !searchText.trim() ||
        (() => {
          const searchLower = searchText.toLowerCase().trim();
          const {
            firstName: splitFirst,
            middleName: splitMiddle,
            lastName: splitLast,
          } = splitFullName(item.fullName || "");
          const firstName = (item.firstName || splitFirst || "").toLowerCase();
          const middleName = (
            item.middleName ||
            splitMiddle ||
            ""
          ).toLowerCase();
          const lastName = (item.lastName || splitLast || "").toLowerCase();
          const fullName = `${firstName} ${middleName} ${lastName}`.trim();
          return (
            item.studentId.toLowerCase().includes(searchLower) ||
            firstName.includes(searchLower) ||
            middleName.includes(searchLower) ||
            lastName.includes(searchLower) ||
            fullName.includes(searchLower) ||
            item.department.toLowerCase().includes(searchLower) ||
            item.course.toLowerCase().includes(searchLower) ||
            item.year.toLowerCase().includes(searchLower) ||
            item.section.toLowerCase().includes(searchLower) ||
            item.status.toLowerCase().includes(searchLower)
          );
        })();
      return (
        matchesDepartment &&
        matchesCourse &&
        matchesSection &&
        matchesYear &&
        matchesSearch
      );
    }
  );

  const splitFullName = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/);
    if (parts.length === 1) {
      return { firstName: parts[0], middleName: "-", lastName: "-" };
    } else if (parts.length === 2) {
      return { firstName: parts[0], middleName: "-", lastName: parts[1] };
    } else {
      return {
        firstName: parts[0],
        middleName: parts.slice(1, -1).join(" "),
        lastName: parts[parts.length - 1],
      };
    }
  };

  const calculateTotalHours = (item: StudentAttendance) => {
    let totalMinutes = 0;
    if (item.morningTimeIn && item.morningTimeOut) {
      const morningIn = new Date(`1970-01-01T${item.morningTimeIn}:00`);
      const morningOut = new Date(`1970-01-01T${item.morningTimeOut}:00`);
      totalMinutes +=
        (morningOut.getTime() - morningIn.getTime()) / (1000 * 60);
    }
    if (item.afternoonTimeIn && item.afternoonTimeOut) {
      const afternoonIn = new Date(`1970-01-01T${item.afternoonTimeIn}:00`);
      const afternoonOut = new Date(`1970-01-01T${item.afternoonTimeOut}:00`);
      totalMinutes +=
        (afternoonOut.getTime() - afternoonIn.getTime()) / (1000 * 60);
    }
    return (totalMinutes / 60).toFixed(2);
  };

  const formatTimeIn = (item: StudentAttendance) => {
    const times = [];
    if (item.morningTimeIn) times.push(`Morning: ${item.morningTimeIn}`);
    if (item.afternoonTimeIn) times.push(`Afternoon: ${item.afternoonTimeIn}`);
    if (item.timeIn && times.length === 0) times.push(item.timeIn);
    return times.join(", ") || "-";
  };

  const formatTimeOut = (item: StudentAttendance) => {
    const times = [];
    if (item.morningTimeOut) times.push(`Morning: ${item.morningTimeOut}`);
    if (item.afternoonTimeOut)
      times.push(`Afternoon: ${item.afternoonTimeOut}`);
    if (item.timeOut && times.length === 0) times.push(item.timeOut);
    return times.join(", ") || "-";
  };

  // Convert local assets to Base64
  const getBase64Image = async (module: any, mimeType: string) => {
    const asset = Asset.fromModule(module);
    const fileUri = asset.uri;
    const base64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: "base64",
    });
    return `data:${mimeType};base64,${base64}`;
  };

  const [logo1Base64, setLogo1Base64] = useState<string | null>(null);
  const [logo2Base64, setLogo2Base64] = useState<string | null>(null);

  useEffect(() => {
    const loadLogos = async () => {
      try {
        const logo1 = await getBase64Image(
          require("../../assets/images/kcc.png"),
          "image/png"
        );
        const logo2 = await getBase64Image(
          require("../../assets/images/ssaologo.jpg"),
          "image/jpeg"
        );
        setLogo1Base64(logo1);
        setLogo2Base64(logo2);
      } catch (err) {
        console.error("Error loading logos:", err);
      }
    };
    loadLogos();
  }, []);

  const generateHTML = () => {
    let timeColumns = "";
    let mapTimeData = (s: StudentAttendance) => "";

    if (attendanceType === "wholeday") {
      timeColumns = `
        <th>Morning Time In</th>
        <th>Morning Time Out</th>
        <th>Afternoon Time In</th>
        <th>Afternoon Time Out</th>
      `;
      mapTimeData = (s: StudentAttendance) => `
        <td>${s.morningTimeIn || "-"}</td>
        <td>${s.morningTimeOut || "-"}</td>
        <td>${s.afternoonTimeIn || "-"}</td>
        <td>${s.afternoonTimeOut || "-"}</td>
      `;
    } else if (attendanceType === "morning") {
      timeColumns = `
        <th>Morning Time In</th>
        <th>Morning Time Out</th>
      `;
      mapTimeData = (s: StudentAttendance) => `
        <td>${s.morningTimeIn || "-"}</td>
        <td>${s.morningTimeOut || "-"}</td>
      `;
    } else {
      timeColumns = `
        <th>Afternoon Time In</th>
        <th>Afternoon Time Out</th>
      `;
      mapTimeData = (s: StudentAttendance) => `
        <td>${s.afternoonTimeIn || "-"}</td>
        <td>${s.afternoonTimeOut || "-"}</td>
      `;
    }

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8">
          <style>
            body {
              font-family: Arial, sans-serif;
              padding: 40px;
              color: #1F2937;
            }
            .header {
              text-align: center;
              margin-bottom: 30px;
              border-bottom: 3px solid #3B82F6;
              padding-bottom: 20px;
            }
            .logo-container {
              display: flex;
              justify-content: center;
              align-items: center;
              gap: 40px;
              margin-bottom: 15px;
            }
            .logo-container img {
              width: 80px;
              height: 80px;
              object-fit: contain;
            }
            .header h1 {
              color: #1F2937;
              margin: 0 0 10px 0;
              font-size: 28px;
            }
            .header p {
              color: #6B7280;
              margin: 5px 0;
              font-size: 14px;
            }
            .info-section {
              margin-bottom: 20px;
              display: flex;
              justify-content: space-between;
              background: #F3F4F6;
              padding: 15px;
              border-radius: 8px;
            }
            .info-item {
              font-size: 14px;
            }
            .info-label {
              font-weight: bold;
              color: #374151;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 20px;
              box-shadow: 0 1px 3px rgba(0,0,0,0.1);
            }
            th {
              background-color: #3B82F6;
              color: white;
              padding: 12px;
              text-align: left;
              font-weight: 600;
              font-size: 13px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            td {
              padding: 12px;
              border-bottom: 1px solid #E5E7EB;
              font-size: 13px;
            }
            tr:nth-child(even) {
              background-color: #F9FAFB;
            }
            tr:hover {
              background-color: #F3F4F6;
            }
            .status-present {
              color: #059669;
              font-weight: 600;
            }
            .status-absent {
              color: #DC2626;
              font-weight: 600;
            }
            .footer {
              margin-top: 40px;
              text-align: center;
              color: #6B7280;
              font-size: 12px;
              border-top: 1px solid #E5E7EB;
              padding-top: 20px;
            }
          </style>
        </head>
        <body>
          <div class="header">
          <div class="logo-container">
              <img src="${logo1Base64}" alt="Logo 1" />
              <img src="${logo2Base64}" alt="Logo 2" />
          </div>
            <h1>Attendance List Report</h1>
            <p>${selectedEvent?.title || "All Events"}</p>
            <p>${new Date().toLocaleDateString("en-US", {
              year: "numeric",
              month: "long",
              day: "numeric",
            })}</p>
          </div>
          
          <div class="info-section">
            <div class="info-item">
              <span class="info-label">Academic Year:</span> ${selectedAcademicYear}
            </div>
            <div class="info-item">
              <span class="info-label">Semester:</span> ${selectedSemester} Semester
            </div>
            <div class="info-item">
              <span class="info-label">Department:</span> ${selectedDepartment}
            </div>
            <div class="info-item">
              <span class="info-label">Course:</span> ${selectedCourse}
            </div>
            <div class="info-item">
              <span class="info-label">Year:</span> ${
                selectedYear === "All"
                  ? "All"
                  : `${selectedYear}${
                      selectedYear === "1"
                        ? "st"
                        : selectedYear === "2"
                        ? "nd"
                        : selectedYear === "3"
                        ? "rd"
                        : "th"
                    } Year`
              }
            </div>
            <div class="info-item">
              <span class="info-label">Section:</span> ${selectedSection}
            </div>
            <div class="info-item">
              <span class="info-label">Total Students:</span> ${
                filteredAttendanceData.length
              }
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Student ID</th>
                <th>First Name</th>
                <th>Middle Name</th>
                <th>Last Name</th>
                <th>Department</th>
                <th>Course</th>
                <th>Year</th>
                <th>Section</th>
                <th>Status</th>
                ${timeColumns}
                <th>Location Verified</th>
              </tr>
            </thead>
            <tbody>
              ${filteredAttendanceData
                .map((s: StudentAttendance) => {
                  const { firstName, middleName, lastName } = splitFullName(
                    s.fullName || ""
                  );
                  return `
                <tr>
        
                  <td>${s.studentId}</td>
                  <td>${firstName}</td>
                  <td>${middleName}</td>
                  <td>${lastName}</td>
                  <td>${s.department}</td>
                  <td>${s.course}</td>
                  <td>${s.year}</td>
                  <td>${s.section}</td>
                  <td>${s.status}</td>
                  ${mapTimeData(s)}
                  <td>${s.locationVerified ? "Yes" : "No"}</td>
                </tr>
              `;
                })
                .join("")}
            </tbody>
          </table>
        </body>
      </html>
    `;
  };

  const exportAsPDF = async () => {
    try {
      setShowExportModal(false);
      if (Platform.OS === "web") {
        const printWindow = window.open("", "_blank");
        if (printWindow) {
          printWindow.document.write(generateHTML());
          printWindow.document.close();
          printWindow.focus();
          printWindow.print();
          // printWindow.close()
        }
      } else {
        const { uri } = await Print.printToFileAsync({ html: generateHTML() });
        await Sharing.shareAsync(uri, {
          mimeType: "application/pdf",
          dialogTitle: "Share Attendance Report",
        });
      }
      Alert.alert("Success", "PDF exported successfully!");
    } catch (error) {
      Alert.alert("Error", "Failed to export PDF");
      console.error(error);
    }
  };

  const exportAsWord = async () => {
    try {
      setShowExportModal(false);
      const htmlContent = generateHTML();

      if (Platform.OS === "web") {
        const blob = new Blob([htmlContent], {
          type: "application/msword",
        });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `attendance_${selectedAcademicYear}_${selectedSemester}.doc`;
        a.click();
        window.URL.revokeObjectURL(url);
        Alert.alert("Success", "Word document exported successfully!");
      } else {
        const uri =
          FileSystem.documentDirectory +
          `attendance_${selectedAcademicYear}_${selectedSemester}.doc`;
        await FileSystem.writeAsStringAsync(uri, htmlContent, {
          encoding: "utf8",
        });
        await Sharing.shareAsync(uri, {
          mimeType: "application/msword",
          dialogTitle: "Share Attendance Report",
        });
        Alert.alert("Success", "Word document exported successfully!");
      }
    } catch (error) {
      Alert.alert("Error", "Failed to export Word document");
      console.error(error);
    }
  };

  const exportAsExcel = async () => {
    try {
      setShowExportModal(false);

      const excelData = filteredAttendanceData.map(
        (item: StudentAttendance) => {
          const { firstName, middleName, lastName } = splitFullName(
            item.fullName || ""
          );
          const baseData: any = {
            "Student ID": item.studentId,
            "First Name": firstName,
            "Middle Name": middleName,
            "Last Name": lastName,
            Department: item.department,
            Course: item.course,
            Year: item.year,
            Section: item.section,
            Status: item.status,
          };

          if (attendanceType === "wholeday") {
            baseData["Morning Time In"] = item.morningTimeIn || "-";
            baseData["Morning Time Out"] = item.morningTimeOut || "-";
            baseData["Afternoon Time In"] = item.afternoonTimeIn || "-";
            baseData["Afternoon Time Out"] = item.afternoonTimeOut || "-";
          } else if (attendanceType === "morning") {
            baseData["Morning Time In"] = item.morningTimeIn || "-";
            baseData["Morning Time Out"] = item.morningTimeOut || "-";
          } else {
            baseData["Afternoon Time In"] = item.afternoonTimeIn || "-";
            baseData["Afternoon Time Out"] = item.afternoonTimeOut || "-";
          }

          baseData["Location Verified"] = item.locationVerified ? "Yes" : "No";
          return baseData;
        }
      );

      const csvHeaders = Object.keys(excelData[0] || {}).join(",");
      const csvRows = excelData
        .map((row) =>
          Object.values(row)
            .map((val) => `"${val}"`)
            .join(",")
        )
        .join("\n");
      const csvContent = `${csvHeaders}\n${csvRows}`;

      if (Platform.OS === "web") {
        const blob = new Blob([csvContent], { type: "text/csv" });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `attendance_${selectedAcademicYear}_${selectedSemester}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      } else {
        const uri =
          (FileSystem as any).documentDirectory +
          `attendance_${selectedAcademicYear}_${selectedSemester}.csv`;
        await FileSystem.writeAsStringAsync(uri, csvContent, {
          encoding: "utf8",
        });
        await Sharing.shareAsync(uri, {
          mimeType: "text/csv",
          dialogTitle: "Share Attendance CSV",
        });
      }
      Alert.alert("Success", "CSV file exported successfully!");
    } catch (error) {
      Alert.alert("Error", "Failed to export CSV file");
      console.error(error);
    }
  };

  const handleAddStudent = async () => {
    if (
      !newStudentId ||
      !newStudentName ||
      !newStudentDepartment ||
      !newStudentCourse ||
      !newStudentYear ||
      !newStudentSection
    ) {
      Alert.alert("Error", "All fields are required");
      return;
    }
    try {
      const studentQuery = query(
        collection(db, "students"),
        where("studentId", "==", newStudentId)
      );
      const snapshot = await getDocs(studentQuery);
      if (!snapshot.empty) {
        Alert.alert("Error", "Student ID already exists");
        return;
      }
      const { firstName, middleName, lastName } = splitFullName(newStudentName);
      await addDoc(collection(db, "students"), {
        studentId: newStudentId,
        firstName,
        middleName,
        lastName,
        department: newStudentDepartment,
        course: newStudentCourse,
        year: newStudentYear,
        section: newStudentSection,
      });
      Alert.alert("Success", "Student added successfully");
      setNewStudentId("");
      setNewStudentName("");
      setNewStudentDepartment("");
      setNewStudentCourse("");
      setNewStudentYear("");
      setNewStudentSection("");
      setShowAddStudentModal(false);
    } catch (error) {
      console.error("Error adding student:", error);
      Alert.alert("Error", "Failed to add student");
    }
  };

  const handlePrint = async () => {
    try {
      setShowExportModal(false);
      if (Platform.OS === "web") {
        const printWindow = window.open(
          "",
          "",
          `width=${window.screen.availWidth},height=${window.screen.availHeight},left=0,top=0`
        );
        if (printWindow) {
          printWindow.document.write(generateHTML());
          printWindow.document.close();
          printWindow.focus();
          printWindow.print();
        }
      } else {
        await Print.printAsync({ html: generateHTML() });
      }
    } catch (error) {
      Alert.alert("Error", "Failed to print");
      console.error(error);
    } finally {
      // ✅ Always close your modal
      setShowExportModal(false);
    }
  };

  if (loading) {
    return (
      <>
        <StatusBar
          barStyle="dark-content"
          backgroundColor="#FFFFFF"
          translucent={false}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Loading attendance list...</Text>
        </View>
      </>
    );
  }

  return (
    <>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
        translucent={false}
      />
      {Platform.OS === "web" ? (
        <View style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              {logo1Base64 && logo2Base64 && (
                <View style={styles.logoContainer}>
                  <Image
                    source={{ uri: logo1Base64 }}
                    style={styles.logoImage}
                  />
                  <Image
                    source={{ uri: logo2Base64 }}
                    style={styles.logoImage}
                  />
                </View>
              )}
              <Text style={styles.headerTitle}>Attendance List</Text>
              <Text style={styles.headerSubtitle}>
                View and export attendance records
              </Text>
            </View>
            <View style={styles.headerButtons}>
              {isAdmin && (
                <TouchableOpacity
                  style={styles.addStudentButton}
                  onPress={() => setShowAddStudentModal(true)}
                >
                  <Ionicons name="person-add-outline" size={20} color="white" />
                  <Text style={styles.addStudentButtonText}>Add Student</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.exportButton}
                onPress={() => setShowExportModal(true)}
              >
                <Ionicons name="download-outline" size={20} color="white" />
                <Text style={styles.exportButtonText}>Export</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.filtersContainer}>
            <TouchableOpacity
              style={styles.filterButton}
              onPress={() => setShowAcademicYearPicker(true)}
            >
              <Ionicons name="calendar-outline" size={18} color="#3B82F6" />
              <View style={styles.filterTextContainer}>
                <Text style={styles.filterLabel}>Academic Year</Text>
                <Text style={styles.filterValue}>{selectedAcademicYear}</Text>
              </View>
              <Ionicons name="chevron-down" size={18} color="#6B7280" />
            </TouchableOpacity>

            <View style={styles.semesterToggle}>
              <Text style={styles.filterLabel}>Semester</Text>
              <View style={styles.toggleButtons}>
                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    selectedSemester === "1st" && styles.toggleButtonActive,
                  ]}
                  onPress={() => setSelectedSemester("1st")}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      selectedSemester === "1st" &&
                        styles.toggleButtonTextActive,
                    ]}
                  >
                    1st Semester
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    selectedSemester === "2nd" && styles.toggleButtonActive,
                  ]}
                  onPress={() => setSelectedSemester("2nd")}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      selectedSemester === "2nd" &&
                        styles.toggleButtonTextActive,
                    ]}
                  >
                    2nd Semester
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.additionalFiltersContainer}>
            <View style={styles.searchFilterContainer}>
              <Ionicons name="search" size={16} color="#6B7280" />
              <TextInput
                style={styles.searchFilterInput}
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Search students..."
                placeholderTextColor="#9CA3AF"
              />
            </View>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowDepartmentPicker(true)}
            >
              <Ionicons name="business-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>{selectedDepartment}</Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowCoursePicker(true)}
            >
              <Ionicons name="school-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>{selectedCourse}</Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowYearPicker(true)}
            >
              <Ionicons name="ribbon-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>
                {selectedYear === "All"
                  ? "All Years"
                  : `${selectedYear}${
                      selectedYear === "1"
                        ? "st"
                        : selectedYear === "2"
                        ? "nd"
                        : selectedYear === "3"
                        ? "rd"
                        : "th"
                    }`}
              </Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowSectionPicker(true)}
            >
              <Ionicons name="people-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>
                Sec {selectedSection}
              </Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>
          </View>

          {/* Event Picker */}
          <TouchableOpacity
            style={styles.eventPicker}
            onPress={() => setShowEventPicker(true)}
          >
            <Ionicons name="list-outline" size={20} color="#3B82F6" />
            <Text style={styles.eventPickerText}>
              {selectedEvent ? selectedEvent.title : "All Events"}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#6B7280" />
          </TouchableOpacity>

          {/* Search Input */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#6B7280" />
            <TextInput
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search students..."
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <Modal
            visible={showAcademicYearPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Academic Year</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowAcademicYearPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {academicYears.map((year) => (
                    <Pressable
                      key={year}
                      style={[
                        styles.modalItem,
                        selectedAcademicYear === year &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedAcademicYear(year);
                        setShowAcademicYearPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedAcademicYear === year &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {year}
                      </Text>
                      {selectedAcademicYear === year && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal
            visible={showDepartmentPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Department</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowDepartmentPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {departmentItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedDepartment === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedDepartment(item.value);
                        setShowDepartmentPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedDepartment === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selectedDepartment === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showCoursePicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Course</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowCoursePicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {courseItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedCourse === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedCourse(item.value);
                        setShowCoursePicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedCourse === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selectedCourse === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showYearPicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Year Level</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowYearPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {yearItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedYear === item.value && styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedYear(item.value);
                        setShowYearPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedYear === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label === "All"
                          ? "All Years"
                          : `${item.label}${
                              item.label === "1"
                                ? "st"
                                : item.label === "2"
                                ? "nd"
                                : item.label === "3"
                                ? "rd"
                                : "th"
                            } Year`}
                      </Text>
                      {selectedYear === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showSectionPicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Section</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowSectionPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {sectionItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedSection === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedSection(item.value);
                        setShowSectionPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedSection === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label === "All"
                          ? "All Sections"
                          : `Section ${item.label}`}
                      </Text>
                      {selectedSection === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Event Picker Modal */}
          <Modal visible={showEventPicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Event</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowEventPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  <Pressable
                    style={[
                      styles.modalItem,
                      !selectedEvent && styles.modalItemSelected,
                    ]}
                    onPress={() => {
                      setSelectedEvent(null);
                      setShowEventPicker(false);
                    }}
                  >
                    <View>
                      <Text
                        style={[
                          styles.modalItemText,
                          !selectedEvent && styles.modalItemTextSelected,
                        ]}
                      >
                        All Events
                      </Text>
                      <Text style={styles.modalItemSubtitle}>
                        Show all attendance records
                      </Text>
                    </View>
                    {!selectedEvent && (
                      <Ionicons name="checkmark" size={24} color="#3B82F6" />
                    )}
                  </Pressable>
                  {filteredEvents.map((event) => (
                    <Pressable
                      key={event.id}
                      style={[
                        styles.modalItem,
                        selectedEvent?.id === event.id &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedEvent(event);
                        setShowEventPicker(false);
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.modalItemText,
                            selectedEvent?.id === event.id &&
                              styles.modalItemTextSelected,
                          ]}
                        >
                          {event.title}
                        </Text>
                        <Text style={styles.modalItemSubtitle}>
                          {event.date} • {event.time} • {event.place}
                        </Text>
                      </View>
                      {selectedEvent?.id === event.id && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showExportModal} animationType="fade" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.exportModalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Export Options</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowExportModal(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <View style={styles.exportOptionsGrid}>
                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={exportAsPDF}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#FEE2E2" },
                      ]}
                    >
                      <Ionicons
                        name="document-text"
                        size={28}
                        color="#DC2626"
                      />
                    </View>
                    <Text style={styles.exportOptionText}>PDF</Text>
                    <Text style={styles.exportOptionSubtext}>
                      Portable Document
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={exportAsWord}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#DBEAFE" },
                      ]}
                    >
                      <Ionicons name="document" size={28} color="#2563EB" />
                    </View>
                    <Text style={styles.exportOptionText}>Word</Text>
                    <Text style={styles.exportOptionSubtext}>
                      MS Word Document
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={exportAsExcel}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#D1FAE5" },
                      ]}
                    >
                      <Ionicons name="grid" size={28} color="#059669" />
                    </View>
                    <Text style={styles.exportOptionText}>Excel</Text>
                    <Text style={styles.exportOptionSubtext}>Spreadsheet</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={handlePrint}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#F3E8FF" },
                      ]}
                    >
                      <Ionicons name="print" size={28} color="#9333EA" />
                    </View>
                    <Text style={styles.exportOptionText}>Print</Text>
                    <Text style={styles.exportOptionSubtext}>Direct Print</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* Add Student Modal */}
          <Modal
            visible={showAddStudentModal}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.addStudentModalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Add Student</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowAddStudentModal(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalBody}>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Student ID</Text>
                    <TextInput
                      style={styles.textInput}
                      value={newStudentId}
                      onChangeText={setNewStudentId}
                      placeholder="Enter student ID"
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Full Name</Text>
                    <TextInput
                      style={styles.textInput}
                      value={newStudentName}
                      onChangeText={setNewStudentName}
                      placeholder="Enter full name"
                      placeholderTextColor="#9CA3AF"
                    />
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Department</Text>
                    <TouchableOpacity
                      style={styles.pickerButton}
                      onPress={() => setShowModalDepartmentPicker(true)}
                    >
                      <Text style={styles.pickerButtonText}>
                        {newStudentDepartment || "Select Department"}
                      </Text>
                      <Ionicons name="chevron-down" size={20} color="#6B7280" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Course</Text>
                    <TouchableOpacity
                      style={styles.pickerButton}
                      onPress={() => setShowModalCoursePicker(true)}
                    >
                      <Text style={styles.pickerButtonText}>
                        {newStudentCourse || "Select Course"}
                      </Text>
                      <Ionicons name="chevron-down" size={20} color="#6B7280" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Year</Text>
                    <TouchableOpacity
                      style={styles.pickerButton}
                      onPress={() => setShowModalYearPicker(true)}
                    >
                      <Text style={styles.pickerButtonText}>
                        {newStudentYear || "Select Year"}
                      </Text>
                      <Ionicons name="chevron-down" size={20} color="#6B7280" />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.inputGroup}>
                    <Text style={styles.inputLabel}>Section</Text>
                    <TouchableOpacity
                      style={styles.pickerButton}
                      onPress={() => setShowModalSectionPicker(true)}
                    >
                      <Text style={styles.pickerButtonText}>
                        {newStudentSection || "Select Section"}
                      </Text>
                      <Ionicons name="chevron-down" size={20} color="#6B7280" />
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Modal Department Picker for Add Student */}
          <Modal
            visible={showModalDepartmentPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Department</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowModalDepartmentPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {departmentItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        newStudentDepartment === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setNewStudentDepartment(item.value);
                        setShowModalDepartmentPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          newStudentDepartment === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {newStudentDepartment === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Modal Course Picker for Add Student */}
          <Modal
            visible={showModalCoursePicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Course</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowModalCoursePicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {courseItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        newStudentCourse === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setNewStudentCourse(item.value);
                        setShowModalCoursePicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          newStudentCourse === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {newStudentCourse === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Modal Year Picker for Add Student */}
          <Modal
            visible={showModalYearPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Year Level</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowModalYearPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {yearItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        newStudentYear === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setNewStudentYear(item.value);
                        setShowModalYearPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          newStudentYear === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label === "All"
                          ? "All Years"
                          : `${item.label}${
                              item.label === "1"
                                ? "st"
                                : item.label === "2"
                                ? "nd"
                                : item.label === "3"
                                ? "rd"
                                : "th"
                            } Year`}
                      </Text>
                      {newStudentYear === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Modal Section Picker for Add Student */}
          <Modal
            visible={showModalSectionPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Section</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowModalSectionPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {sectionItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        newStudentSection === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setNewStudentSection(item.value);
                        setShowModalSectionPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          newStudentSection === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label === "All"
                          ? "All Sections"
                          : `Section ${item.label}`}
                      </Text>
                      {newStudentSection === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Table Container */}
          <View style={styles.tableContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Student ID
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                    First Name
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                    Middle Name
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                    Last Name
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Department
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Course
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 80 }]}>
                    Year
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 80 }]}>
                    Section
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Status
                  </Text>
                  {attendanceType === "wholeday" && (
                    <>
                      <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                        Morning Time In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                        Morning Time Out
                      </Text>
                    </>
                  )}
                  {attendanceType === "morning" && (
                    <>
                      <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                        Morning Time In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                        Morning Time Out
                      </Text>
                    </>
                  )}
                  {attendanceType === "afternoon" && (
                    <>
                      <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                        Afternoon Time In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                        Afternoon Time Out
                      </Text>
                    </>
                  )}
                  <Text style={[styles.tableHeaderCell, { width: 120 }]}>
                    Location Verified
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Total Hours
                  </Text>
                </View>

                <View>
                  {filteredAttendanceData.map(
                    (item: StudentAttendance, index) => {
                      const { firstName, middleName, lastName } = splitFullName(
                        item.fullName || ""
                      );
                      return (
                        <View
                          key={item.id || item.studentId}
                          style={styles.tableRow}
                        >
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {item.studentId}
                          </Text>
                          <Text style={[styles.tableCell, { width: 120 }]}>
                            {firstName}
                          </Text>
                          <Text style={[styles.tableCell, { width: 120 }]}>
                            {middleName}
                          </Text>
                          <Text style={[styles.tableCell, { width: 120 }]}>
                            {lastName}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {item.department}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {item.course}
                          </Text>
                          <Text style={[styles.tableCell, { width: 80 }]}>
                            {item.year}
                          </Text>
                          <Text style={[styles.tableCell, { width: 80 }]}>
                            {item.section}
                          </Text>
                          <View style={[styles.tableCell, { width: 100 }]}>
                            <View
                              style={[
                                styles.statusBadge,
                                item.status === "On Time" &&
                                  styles.statusPresent,
                                item.status === "Absent" && styles.statusAbsent,
                                item.status === "Late" && styles.statusLate,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusText,
                                  item.status === "On Time" &&
                                    styles.statusTextPresent,
                                  item.status === "Absent" &&
                                    styles.statusTextAbsent,
                                  item.status === "Late" &&
                                    styles.statusTextLate,
                                ]}
                              >
                                {item.status}
                              </Text>
                            </View>
                          </View>
                          {attendanceType === "wholeday" && (
                            <>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.morningTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.morningTimeOut || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.afternoonTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.afternoonTimeOut || "-"}
                              </Text>
                            </>
                          )}
                          {attendanceType === "morning" && (
                            <>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.morningTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.morningTimeOut || "-"}
                              </Text>
                            </>
                          )}
                          {attendanceType === "afternoon" && (
                            <>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.afternoonTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 120 }]}>
                                {item.afternoonTimeOut || "-"}
                              </Text>
                            </>
                          )}
                          <Text style={[styles.tableCell, { width: 120 }]}>
                            {item.locationVerified ? "Yes" : "No"}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {calculateTotalHours(item)}
                          </Text>
                        </View>
                      );
                    }
                  )}
                </View>
              </View>
            </ScrollView>
          </View>
        </View>
      ) : (
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <Text style={styles.headerTitle}>Attendance List</Text>
              <Text style={styles.headerSubtitle}>
                View and export attendance records
              </Text>
            </View>
            <View style={styles.headerButtons}>
              {isAdmin && (
                <TouchableOpacity
                  style={styles.addStudentButton}
                  onPress={() => setShowAddStudentModal(true)}
                >
                  <Ionicons name="person-add-outline" size={20} color="white" />
                  <Text style={styles.addStudentButtonText}>Add Student</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.exportButton}
                onPress={() => setShowExportModal(true)}
              >
                <Ionicons name="download-outline" size={20} color="white" />
                <Text style={styles.exportButtonText}>Export</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.filtersContainer}>
            <TouchableOpacity
              style={styles.filterButton}
              onPress={() => setShowAcademicYearPicker(true)}
            >
              <Ionicons name="calendar-outline" size={18} color="#3B82F6" />
              <View style={styles.filterTextContainer}>
                <Text style={styles.filterLabel}>Academic Year</Text>
                <Text style={styles.filterValue}>{selectedAcademicYear}</Text>
              </View>
              <Ionicons name="chevron-down" size={18} color="#6B7280" />
            </TouchableOpacity>

            <View style={styles.semesterToggle}>
              <Text style={styles.filterLabel}>Semester</Text>
              <View style={styles.toggleButtons}>
                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    selectedSemester === "1st" && styles.toggleButtonActive,
                  ]}
                  onPress={() => setSelectedSemester("1st")}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      selectedSemester === "1st" &&
                        styles.toggleButtonTextActive,
                    ]}
                  >
                    1st
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.toggleButton,
                    selectedSemester === "2nd" && styles.toggleButtonActive,
                  ]}
                  onPress={() => setSelectedSemester("2nd")}
                >
                  <Text
                    style={[
                      styles.toggleButtonText,
                      selectedSemester === "2nd" &&
                        styles.toggleButtonTextActive,
                    ]}
                  >
                    2nd
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>

          <View style={styles.additionalFiltersContainer}>
            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowDepartmentPicker(true)}
            >
              <Ionicons name="business-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>{selectedDepartment}</Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowCoursePicker(true)}
            >
              <Ionicons name="school-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>{selectedCourse}</Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowYearPicker(true)}
            >
              <Ionicons name="ribbon-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>
                {selectedYear === "All"
                  ? "All"
                  : `${selectedYear}${
                      selectedYear === "1"
                        ? "st"
                        : selectedYear === "2"
                        ? "nd"
                        : selectedYear === "3"
                        ? "rd"
                        : "th"
                    }`}
              </Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.compactFilterButton}
              onPress={() => setShowSectionPicker(true)}
            >
              <Ionicons name="people-outline" size={16} color="#3B82F6" />
              <Text style={styles.compactFilterText}>
                Sec {selectedSection}
              </Text>
              <Ionicons name="chevron-down" size={16} color="#6B7280" />
            </TouchableOpacity>
          </View>

          {/* Event Picker */}
          <TouchableOpacity
            style={styles.eventPicker}
            onPress={() => setShowEventPicker(true)}
          >
            <Ionicons name="list-outline" size={20} color="#3B82F6" />
            <Text style={styles.eventPickerText}>
              {selectedEvent ? selectedEvent.title : "All Events"}
            </Text>
            <Ionicons name="chevron-down" size={20} color="#6B7280" />
          </TouchableOpacity>

          {/* Search Input */}
          <View style={styles.searchContainer}>
            <Ionicons name="search" size={20} color="#6B7280" />
            <TextInput
              style={styles.searchInput}
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Search students..."
              placeholderTextColor="#9CA3AF"
            />
          </View>

          <Modal
            visible={showAcademicYearPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Academic Year</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowAcademicYearPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {academicYears.map((year) => (
                    <Pressable
                      key={year}
                      style={[
                        styles.modalItem,
                        selectedAcademicYear === year &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedAcademicYear(year);
                        setShowAcademicYearPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedAcademicYear === year &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {year}
                      </Text>
                      {selectedAcademicYear === year && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal
            visible={showDepartmentPicker}
            animationType="slide"
            transparent
          >
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Department</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowDepartmentPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {departmentItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedDepartment === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedDepartment(item.value);
                        setShowDepartmentPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedDepartment === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selectedDepartment === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showCoursePicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Course</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowCoursePicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {courseItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedCourse === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedCourse(item.value);
                        setShowCoursePicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedCourse === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label}
                      </Text>
                      {selectedCourse === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showYearPicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Year Level</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowYearPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {yearItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedYear === item.value && styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedYear(item.value);
                        setShowYearPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedYear === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label === "All"
                          ? "All Years"
                          : `${item.label}${
                              item.label === "1"
                                ? "st"
                                : item.label === "2"
                                ? "nd"
                                : item.label === "3"
                                ? "rd"
                                : "th"
                            } Year`}
                      </Text>
                      {selectedYear === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showSectionPicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Section</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowSectionPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  {sectionItems.map((item) => (
                    <Pressable
                      key={item.value}
                      style={[
                        styles.modalItem,
                        selectedSection === item.value &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedSection(item.value);
                        setShowSectionPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.modalItemText,
                          selectedSection === item.value &&
                            styles.modalItemTextSelected,
                        ]}
                      >
                        {item.label === "All"
                          ? "All Sections"
                          : `Section ${item.label}`}
                      </Text>
                      {selectedSection === item.value && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          {/* Event Picker Modal */}
          <Modal visible={showEventPicker} animationType="slide" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.modalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Select Event</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowEventPicker(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <ScrollView style={styles.modalList}>
                  <Pressable
                    style={[
                      styles.modalItem,
                      !selectedEvent && styles.modalItemSelected,
                    ]}
                    onPress={() => {
                      setSelectedEvent(null);
                      setShowEventPicker(false);
                    }}
                  >
                    <View>
                      <Text
                        style={[
                          styles.modalItemText,
                          !selectedEvent && styles.modalItemTextSelected,
                        ]}
                      >
                        All Events
                      </Text>
                      <Text style={styles.modalItemSubtitle}>
                        Show all attendance records
                      </Text>
                    </View>
                    {!selectedEvent && (
                      <Ionicons name="checkmark" size={24} color="#3B82F6" />
                    )}
                  </Pressable>
                  {filteredEvents.map((event) => (
                    <Pressable
                      key={event.id}
                      style={[
                        styles.modalItem,
                        selectedEvent?.id === event.id &&
                          styles.modalItemSelected,
                      ]}
                      onPress={() => {
                        setSelectedEvent(event);
                        setShowEventPicker(false);
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.modalItemText,
                            selectedEvent?.id === event.id &&
                              styles.modalItemTextSelected,
                          ]}
                        >
                          {event.title}
                        </Text>
                        <Text style={styles.modalItemSubtitle}>
                          {event.date} • {event.time} • {event.place}
                        </Text>
                      </View>
                      {selectedEvent?.id === event.id && (
                        <Ionicons name="checkmark" size={24} color="#3B82F6" />
                      )}
                    </Pressable>
                  ))}
                </ScrollView>
              </View>
            </View>
          </Modal>

          <Modal visible={showExportModal} animationType="fade" transparent>
            <View style={styles.modalOverlay}>
              <View style={styles.exportModalContent}>
                <View style={styles.modalHeader}>
                  <Text style={styles.modalTitle}>Export Options</Text>
                  <TouchableOpacity
                    style={styles.modalCloseButton}
                    onPress={() => setShowExportModal(false)}
                  >
                    <Ionicons name="close" size={24} color="#6B7280" />
                  </TouchableOpacity>
                </View>
                <View style={styles.exportOptionsGrid}>
                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={exportAsPDF}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#FEE2E2" },
                      ]}
                    >
                      <Ionicons
                        name="document-text"
                        size={28}
                        color="#DC2626"
                      />
                    </View>
                    <Text style={styles.exportOptionText}>PDF</Text>
                    <Text style={styles.exportOptionSubtext}>
                      Portable Document
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={exportAsWord}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#DBEAFE" },
                      ]}
                    >
                      <Ionicons name="document" size={28} color="#2563EB" />
                    </View>
                    <Text style={styles.exportOptionText}>Word</Text>
                    <Text style={styles.exportOptionSubtext}>
                      MS Word Document
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={exportAsExcel}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#D1FAE5" },
                      ]}
                    >
                      <Ionicons name="grid" size={28} color="#059669" />
                    </View>
                    <Text style={styles.exportOptionText}>Excel</Text>
                    <Text style={styles.exportOptionSubtext}>Spreadsheet</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.exportOption}
                    onPress={handlePrint}
                  >
                    <View
                      style={[
                        styles.exportIconContainer,
                        { backgroundColor: "#F3E8FF" },
                      ]}
                    >
                      <Ionicons name="print" size={28} color="#9333EA" />
                    </View>
                    <Text style={styles.exportOptionText}>Print</Text>
                    <Text style={styles.exportOptionSubtext}>Direct Print</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>

          {/* Table Container */}
          <View style={styles.tableContainer}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Student ID
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    First Name
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Middle Name
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Last Name
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 80 }]}>
                    Dept
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 80 }]}>
                    Course
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 60 }]}>
                    Year
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 70 }]}>
                    Section
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 90 }]}>
                    Status
                  </Text>
                  {attendanceType === "wholeday" && (
                    <>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Morning In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Morning Out
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Afternoon In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Afternoon Out
                      </Text>
                    </>
                  )}
                  {attendanceType === "morning" && (
                    <>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Morning In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Morning Out
                      </Text>
                    </>
                  )}
                  {attendanceType === "afternoon" && (
                    <>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Afternoon In
                      </Text>
                      <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                        Afternoon Out
                      </Text>
                    </>
                  )}
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Location Verified
                  </Text>
                  <Text style={[styles.tableHeaderCell, { width: 100 }]}>
                    Total Hours
                  </Text>
                </View>

                <View>
                  {filteredAttendanceData.map(
                    (item: StudentAttendance, index) => {
                      const { firstName, middleName, lastName } = splitFullName(
                        item.fullName || ""
                      );
                      return (
                        <View
                          key={item.id || item.studentId}
                          style={styles.tableRow}
                        >
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {item.studentId}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {firstName}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {middleName}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {lastName}
                          </Text>
                          <Text style={[styles.tableCell, { width: 80 }]}>
                            {item.department}
                          </Text>
                          <Text style={[styles.tableCell, { width: 80 }]}>
                            {item.course}
                          </Text>
                          <Text style={[styles.tableCell, { width: 60 }]}>
                            {item.year}
                          </Text>
                          <Text style={[styles.tableCell, { width: 70 }]}>
                            {item.section}
                          </Text>
                          <View style={[styles.tableCell, { width: 90 }]}>
                            <View
                              style={[
                                styles.statusBadge,
                                item.status === "On Time" &&
                                  styles.statusPresent,
                                item.status === "Absent" && styles.statusAbsent,
                                item.status === "Late" && styles.statusLate,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.statusText,
                                  item.status === "On Time" &&
                                    styles.statusTextPresent,
                                  item.status === "Absent" &&
                                    styles.statusTextAbsent,
                                  item.status === "Late" &&
                                    styles.statusTextLate,
                                ]}
                              >
                                {item.status}
                              </Text>
                            </View>
                          </View>
                          {attendanceType === "wholeday" && (
                            <>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.morningTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.morningTimeOut || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.afternoonTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.afternoonTimeOut || "-"}
                              </Text>
                            </>
                          )}
                          {attendanceType === "morning" && (
                            <>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.morningTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.morningTimeOut || "-"}
                              </Text>
                            </>
                          )}
                          {attendanceType === "afternoon" && (
                            <>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.afternoonTimeIn || "-"}
                              </Text>
                              <Text style={[styles.tableCell, { width: 100 }]}>
                                {item.afternoonTimeOut || "-"}
                              </Text>
                            </>
                          )}
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {item.locationVerified ? "Yes" : "No"}
                          </Text>
                          <Text style={[styles.tableCell, { width: 100 }]}>
                            {calculateTotalHours(item)}
                          </Text>
                        </View>
                      );
                    }
                  )}
                </View>
              </View>
            </ScrollView>
          </View>
        </SafeAreaView>
      )}
    </>
  );
};

export default AttendanceListScreen;

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F9FAFB",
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
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
      web: {
        boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
      },
    }),
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 18,
  },
  headerButtons: {
    flexDirection: "row",
    gap: 12,
  },
  addStudentButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#10B981",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 6,
  },
  addStudentButtonText: {
    color: "white",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    fontSize: 14,
  },
  exportButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#3B82F6",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    gap: 6,
  },
  exportButtonText: {
    color: "white",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    fontSize: 14,
  },
  filtersContainer: {
    flexDirection: Platform.OS === "web" ? "row" : "column",
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  filterButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
    flex: Platform.OS === "web" ? 1 : undefined,
  },
  filterTextContainer: {
    flex: 1,
  },
  filterLabel: {
    fontSize: 12,
    color: "#6B7280",
    marginBottom: 2,
    fontWeight: Platform.OS === "ios" ? "500" : "normal",
  },
  filterValue: {
    fontSize: 14,
    color: "#1F2937",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  semesterToggle: {
    flex: Platform.OS === "web" ? 1 : undefined,
  },
  toggleButtons: {
    flexDirection: "row",
    backgroundColor: "#F3F4F6",
    borderRadius: 8,
    padding: 4,
    marginTop: 8,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: "center",
  },
  toggleButtonActive: {
    backgroundColor: "#3B82F6",
  },
  toggleButtonText: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  toggleButtonTextActive: {
    color: "#FFFFFF",
  },
  eventPicker: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 20,
    marginVertical: 12,
    padding: 14,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  eventPickerText: {
    flex: 1,
    fontSize: 15,
    color: "#374151",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    width: "100%",
    maxWidth: 500,
    maxHeight: "80%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
      },
    }),
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
  },
  modalCloseButton: {
    padding: 4,
  },
  modalList: {
    flex: 1,
  },
  modalItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  modalItemSelected: {
    backgroundColor: "#EFF6FF",
  },
  modalItemText: {
    fontSize: 15,
    color: "#374151",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  modalItemTextSelected: {
    color: "#3B82F6",
  },
  modalItemSubtitle: {
    fontSize: 13,
    color: "#6B7280",
    marginTop: 2,
  },
  exportModalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    width: "100%",
    maxWidth: 400,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
      },
    }),
  },
  exportOptionsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 16,
    gap: 12,
  },
  exportOption: {
    width: "48%",
    alignItems: "center",
    padding: 20,
    backgroundColor: "#F9FAFB",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  exportIconContainer: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  exportOptionText: {
    fontSize: 15,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  exportOptionSubtext: {
    fontSize: 12,
    color: "#6B7280",
    textAlign: "center",
  },
  tableContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    marginHorizontal: 20,
    marginVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    overflow: "hidden",
  },
  tableHeaderRow: {
    flexDirection: "row",
    backgroundColor: "#3B82F6",
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  tableHeaderCell: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#FFFFFF",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
    backgroundColor: "#FFFFFF",
  },
  tableCell: {
    fontSize: 13,
    color: "#374151",
    justifyContent: "center",
  },
  statusBadge: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 12,
    alignSelf: "flex-start",
  },
  statusPresent: {
    backgroundColor: "#D1FAE5",
  },
  statusAbsent: {
    backgroundColor: "#FEE2E2",
  },
  statusLate: {
    backgroundColor: "#FEF3C7",
  },
  statusText: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  statusTextPresent: {
    color: "#059669",
  },
  statusTextAbsent: {
    color: "#DC2626",
  },
  statusTextLate: {
    color: "#D97706",
  },
  additionalFiltersContainer: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  searchFilterContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 6,
  },
  searchFilterInput: {
    flex: 1,
    fontSize: 13,
    color: "#374151",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  compactFilterButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F9FAFB",
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 6,
  },
  compactFilterText: {
    fontSize: 13,
    color: "#374151",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    flex: 1,
    textAlign: "center",
  },
  addStudentModalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    width: "100%",
    maxWidth: 500,
    maxHeight: "80%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.2,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
      web: {
        boxShadow: "0 4px 20px rgba(0,0,0,0.2)",
      },
    }),
  },
  modalBody: {
    flex: 1,
    padding: 20,
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    color: "#1F2937",
    backgroundColor: "#FFFFFF",
  },
  pickerButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    padding: 12,
    backgroundColor: "#FFFFFF",
  },
  pickerButtonText: {
    fontSize: 16,
    color: "#374151",
  },
  modalFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
    gap: 12,
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    marginBottom: 10,
  },
  logoImage: {
    width: 60,
    height: 60,
    resizeMode: "contain",
  },
  cancelButton: {
    flex: 1,
    backgroundColor: "#F3F4F6",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
  },
  saveButton: {
    flex: 1,
    backgroundColor: "#3B82F6",
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 8,
    alignItems: "center",
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    marginHorizontal: 20,
    marginVertical: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    gap: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: "#1F2937",
  },
});
