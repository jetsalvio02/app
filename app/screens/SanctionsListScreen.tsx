import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Asset } from "expo-asset";
import * as FileSystem from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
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

interface SanctionRecord {
  studentId: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  department: string;
  course: string;
  year: string;
  section: string;
  totalAbsences: number;
  penaltyType: string;
  penaltyDetais: string;
  remarks: string;
  createdAt: any;
}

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
  statusLabel: string;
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

interface StudentSanction {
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
  totalAbsences: number;
  penaltyType: string;
  penaltyDetails: string;
  remarks: string;
  eventId?: string;
}

interface DropdownItem {
  label: string;
  value: string;
}

const SanctionsListScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const { user } = useAuth();

  // Function to get department-specific sanction collection
  const getSanctionCollectionName = (department: string) => {
    const collectionMap: { [key: string]: string } = {
      CMAT: "cmat_sanctions",
      CEAS: "ceas_sanctions",
      COC: "coc_sanctions",
    };
    return collectionMap[department] || "sanctions";
  };

  // Function to calculate total absences for a student
  const calculateTotalAbsences = async (studentId: string): Promise<number> => {
    try {
      const attendancesQuery = query(
        collection(db, "attendances"),
        where("studentId", "==", studentId),
        where("status", "==", "absent")
      );
      const attendancesSnapshot = await getDocs(attendancesQuery);
      return attendancesSnapshot.size;
    } catch (error) {
      console.error(
        "Error calculating absences for student:",
        studentId,
        error
      );
      return 0;
    }
  };

  // Helper function to get display name components
  const getDisplayName = (item: StudentSanction) => {
    if (item.firstName && item.lastName) {
      return {
        firstName: item.firstName,
        middleName: item.middleName || "-",
        lastName: item.lastName,
      };
    } else if (item.fullName) {
      return splitFullName(item.fullName);
    } else {
      return { firstName: "-", middleName: "-", lastName: "-" };
    }
  };

  const renderPenaltyBadge = (penaltyType: string) => {
    const baseBadgeStyle = styles.penaltyBadge;
    const baseTextStyle = styles.penaltyText;
    let additionalBadgeStyle = styles.penaltyDefault;
    let additionalTextStyle = styles.penaltyTextDefault;

    switch (penaltyType.toLowerCase()) {
      case "community service":
        additionalBadgeStyle = styles.penaltyCommunity;
        additionalTextStyle = styles.penaltyTextCommunity;
        break;
      case "warning":
        additionalBadgeStyle = styles.penaltyWarning;
        additionalTextStyle = styles.penaltyTextWarning;
        break;
      case "suspension":
        additionalBadgeStyle = styles.penaltySuspension;
        additionalTextStyle = styles.penaltyTextSuspension;
        break;
      case "fine":
        additionalBadgeStyle = styles.penaltyFine;
        additionalTextStyle = styles.penaltyTextFine;
        break;
      default:
        additionalBadgeStyle = styles.penaltyDefault;
        additionalTextStyle = styles.penaltyTextDefault;
    }

    const badgeStyle = StyleSheet.flatten([
      baseBadgeStyle,
      additionalBadgeStyle,
    ]);
    const textStyle = StyleSheet.flatten([baseTextStyle, additionalTextStyle]);

    return (
      <View style={badgeStyle}>
        <Text style={textStyle}>{penaltyType}</Text>
      </View>
    );
  };

  const renderRemarksBadge = (remarks: string) => {
    const baseBadgeStyle = styles.remarksBadge;
    const baseTextStyle = styles.remarksText;
    let additionalBadgeStyle = styles.remarksDefault;
    let additionalTextStyle = styles.remarksTextDefault;

    switch (remarks.toLowerCase()) {
      case "completed":
      case "resolved":
        additionalBadgeStyle = styles.remarksCompleted;
        additionalTextStyle = styles.remarksTextCompleted;
        break;
      case "pending":
        additionalBadgeStyle = styles.remarksPending;
        additionalTextStyle = styles.remarksTextPending;
        break;
      case "in progress":
        additionalBadgeStyle = styles.remarksInProgress;
        additionalTextStyle = styles.remarksTextInProgress;
        break;
      default:
        additionalBadgeStyle = styles.remarksDefault;
        additionalTextStyle = styles.remarksTextDefault;
    }

    const badgeStyle = StyleSheet.flatten([
      baseBadgeStyle,
      additionalBadgeStyle,
    ]);
    const textStyle = StyleSheet.flatten([baseTextStyle, additionalTextStyle]);

    return (
      <View style={badgeStyle}>
        <Text style={textStyle}>{remarks}</Text>
      </View>
    );
  };

  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);

  const [events, setEvents] = useState<Event[]>([]);
  const [sanctionRecords, setSanctionRecords] = useState<StudentSanction[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [mergedSanction, setMergedSanction] = useState<StudentSanction[]>([]);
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
  const [selectedPenaltyType, setSelectedPenaltyType] = useState("All");
  const [showPenaltyTypePicker, setShowPenaltyTypePicker] = useState(false);

  const [departmentItems, setDepartmentItems] = useState<DropdownItem[]>([]);
  const [courseItems, setCourseItems] = useState<DropdownItem[]>([]);
  const [yearItems, setYearItems] = useState<DropdownItem[]>([]);
  const [sectionItems, setSectionItems] = useState<DropdownItem[]>([]);
  const [penaltyTypeItems, setPenaltyTypeItems] = useState<DropdownItem[]>([]);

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

  const [absencesMap, setAbsencesMap] = useState<Map<string, number>>(
    new Map()
  );

  const academicYears = ["2024-2025", "2025-2026", "2026-2027", "2027-2028"];

  // Filter events by current academic year (to match EventsScreen)
  const filteredEvents = filterEventsByCurrentAcademicYear(events);

  // Remove static departments, courses, years, sections arrays

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin";

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);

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

        // Fetch events
        const eventsQuery = query(collection(db, "events"));
        const eventsSnapshot = await getDocs(eventsQuery);
        const eventsData = eventsSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as Event[];
        setEvents(eventsData);

        // Fetch all students
        const studentsQuery = query(collection(db, "students"));
        const studentsSnapshot = await getDocs(studentsQuery);
        const studentsData = studentsSnapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        })) as User[];
        setAllUsers(studentsData);

        // Fetch sanction data from department-specific collections
        const allSanctions: StudentSanction[] = [];

        // Define department collections
        const departmentCollections = [
          "cmat_sanctions",
          "ceas_sanctions",
          "coc_sanctions",
        ];

        for (const deptCollection of departmentCollections) {
          let sanctionQuery = query(collection(db, deptCollection));

          // If an event is selected, filter by event
          if (selectedEvent) {
            sanctionQuery = query(
              collection(db, deptCollection),
              where("eventId", "==", selectedEvent.id)
            );
          }

          const sanctionSnapshot = await getDocs(sanctionQuery);
          const deptSanctions = sanctionSnapshot.docs.map((doc) => ({
            id: doc.id,
            ...doc.data(),
          })) as StudentSanction[];
          allSanctions.push(...deptSanctions);
        }

        setSanctionRecords(allSanctions);

        // Calculate dynamic total absences for all students with sanctions
        const uniqueStudentIds = [
          ...new Set(allSanctions.map((record) => record.studentId)),
        ];
        const absencesMapTemp = new Map<string, number>();
        for (const studentId of uniqueStudentIds) {
          const absences = await calculateTotalAbsences(studentId);
          absencesMapTemp.set(studentId, absences);
        }
        setAbsencesMap(absencesMapTemp);

        // Update sanction records with calculated absences and ensure proper structure
        const updatedSanctions = allSanctions.map((record) => ({
          ...record,
          totalAbsences:
            absencesMapTemp.get(record.studentId) ?? record.totalAbsences ?? 0,
          penaltyType: record.penaltyType || "Community Service",
          penaltyDetails: record.penaltyDetails || "",
          remarks: record.remarks || "Pending",
        }));
        setSanctionRecords(updatedSanctions);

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

        // Populate penalty type items
        const uniquePenaltyTypes = [
          ...new Set(
            allSanctions.map((record) => record.penaltyType).filter(Boolean)
          ),
        ];
        setPenaltyTypeItems([
          { label: "All Penalties", value: "All" },
          ...uniquePenaltyTypes.map((type) => ({ label: type, value: type })),
        ]);
      } catch (error) {
        console.error("Error fetching data:", error);
        Alert.alert("Error", "Failed to load sanction data");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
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

  // Merge all users with sanctionrecords for selected event
  useEffect(() => {
    if (!selectedEvent) {
      setMergedSanction([]);
      return;
    }
    const merged = allUsers
      .map((user) => {
        const sanction = sanctionRecords.find(
          (a) =>
            a.studentId === user.studentId && a.eventId === selectedEvent.id
        );
        if (sanction) {
          return { ...user, ...sanction };
        }
        return undefined;
      })
      .filter(Boolean) as StudentSanction[];
    setMergedSanction(merged);
  }, [allUsers, sanctionRecords, selectedEvent]);

  const dataToFilter = selectedEvent ? mergedSanction : sanctionRecords;
  const filteredSanctionData = dataToFilter.filter((item: StudentSanction) => {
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
        const displayName = getDisplayName(item);
        // Search each name part separately, excluding "-" middle names, and trim whitespace
        const nameParts = [
          displayName.firstName.trim(),
          displayName.lastName.trim(),
        ];
        if (displayName.middleName !== "-") {
          nameParts.push(displayName.middleName.trim());
        }
        const fullName = `${displayName.firstName} ${
          displayName.middleName !== "-" ? displayName.middleName + " " : ""
        }${displayName.lastName}`
          .trim()
          .toLowerCase();
        const nameMatch = fullName.includes(searchLower);
        return (
          item.studentId.trim().toLowerCase().includes(searchLower) ||
          nameMatch ||
          item.department.trim().toLowerCase().includes(searchLower) ||
          item.course.trim().toLowerCase().includes(searchLower) ||
          item.year.trim().toLowerCase().includes(searchLower) ||
          item.section.trim().toLowerCase().includes(searchLower) ||
          item.totalAbsences.toString().includes(searchLower) ||
          item.penaltyType.trim().toLowerCase().includes(searchLower) ||
          item.penaltyDetails.trim().toLowerCase().includes(searchLower) ||
          item.remarks.trim().toLowerCase().includes(searchLower)
        );
      })();
    return (
      matchesDepartment &&
      matchesCourse &&
      matchesSection &&
      matchesYear &&
      matchesSearch
    );
  });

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
      if (Platform.OS === "web") {
        // Skip logo loading on web to avoid require() errors
        setLogo1Base64(null);
        setLogo2Base64(null);
        return;
      }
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

  const generateHTML = () => `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>Sanctions List Report</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 20px; }
        .header { text-align: center; margin-bottom: 20px; }
        .logos { display: flex; justify-content: center; gap: 20px; margin-bottom: 20px; }
        .logo { width: 80px; height: 80px; }
        h1 { color: #DC2626; margin: 0; }
        h2 { color: #6B7280; margin: 5px 0; font-size: 14px; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid #ddd; padding: 8px; text-align: left; font-size: 12px; }
        th { background-color: #DC2626; color: white; }
        .center { text-align: center; }
      </style>
    </head>
    <body>
      <div class="header">
        ${
          logo1Base64 && logo2Base64
            ? `
          <div class="logos">
            <img src="${logo1Base64}" alt="KCC Logo" class="logo" />
            <img src="${logo2Base64}" alt="SSAO Logo" class="logo" />
          </div>
        `
            : ""
        }
        <h1>Sanctions List Report</h1>
        <h2>Academic Year: ${selectedAcademicYear} | Semester: ${selectedSemester}</h2>
        ${selectedEvent ? `<h2>Event: ${selectedEvent.title}</h2>` : ""}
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
            <th class="center">Total Absences</th>
            <th>Penalty Type</th>
            <th>Penalty Details</th>
            <th>Remarks</th>
          </tr>
        </thead>
        <tbody>
          ${filteredSanctionData
            .map((item: StudentSanction) => {
              const { firstName, middleName, lastName } = getDisplayName(item);
              return `
              <tr>
                <td>${item.studentId}</td>
                <td>${firstName}</td>
                <td>${middleName}</td>
                <td>${lastName}</td>
                <td>${item.department}</td>
                <td>${item.course}</td>
                <td>${item.year}</td>
                <td>${item.section}</td>
                <td class="center">${item.totalAbsences}</td>
                <td>${item.penaltyType}</td>
                <td>${item.penaltyDetails}</td>
                <td>${item.remarks}</td>
              </tr>
            `;
            })
            .join("")}
        </tbody>
      </table>
    </body>
    </html>
  `;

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
          dialogTitle: "Share Sanction Report",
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
        a.download = `sanction_${selectedAcademicYear}_${selectedSemester}.doc`;
        a.click();
        window.URL.revokeObjectURL(url);
      } else {
        const uri =
          (FileSystem.Paths as any).documentDirectory +
          `sanction_${selectedAcademicYear}_${selectedSemester}.doc`;
        await FileSystem.writeAsStringAsync(uri, htmlContent, {
          encoding: "utf8",
        });
        await Sharing.shareAsync(uri, {
          mimeType: "application/msword",
          dialogTitle: "Share Sanction Report",
        });
      }
      Alert.alert("Success", "Word document exported successfully!");
    } catch (error) {
      Alert.alert("Error", "Failed to export Word document");
      console.error(error);
    }
  };

  const exportAsExcel = async () => {
    try {
      setShowExportModal(false);
      const excelData = filteredSanctionData.map((item: StudentSanction) => {
        const { firstName, middleName, lastName } = getDisplayName(item);
        const baseData: any = {
          "Student ID": item.studentId,
          "First Name": firstName,
          "Middle Name": middleName,
          "Last Name": lastName,
          Department: item.department,
          Course: item.course,
          Year: item.year,
          Section: item.section,
          "Total Absences": item.totalAbsences,
          "Penalty Type": item.penaltyType,
          "Penalty Details": item.penaltyDetails,
          Remarks: item.remarks,
        };
        return baseData;
      });

      // Generate CSV content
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
        a.download = `sanctions_${selectedAcademicYear}_${selectedSemester}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
      } else {
        const uri =
          (FileSystem.Paths as any).cacheDirectory +
          `sanctions_${selectedAcademicYear}_${selectedSemester}.csv`;

        await FileSystem.writeAsStringAsync(uri, csvContent, {
          encoding: "utf8",
        });
        await Sharing.shareAsync(uri, {
          mimeType: "text/csv",
          dialogTitle: "Share Sanctions Report",
        });
      }
      Alert.alert("Success", "Excel file exported successfully!");
    } catch (error) {
      Alert.alert("Error", "Failed to export Excel file");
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
          <Text style={styles.loadingText}>Loading sanction list...</Text>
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
              <Text style={styles.headerTitle}>Sanction List</Text>
              <Text style={styles.headerSubtitle}>
                View and export sanctions records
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
                        Show all sanction records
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

          <ScrollView
            style={styles.contentScrollView}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.cardsContainer}>
              {filteredSanctionData.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={64}
                    color="#D1D5DB"
                  />
                  <Text style={styles.emptyStateTitle}>No Sanctions Found</Text>
                  <Text style={styles.emptyStateText}>
                    {selectedEvent
                      ? "No sanction records for this event"
                      : "No sanction records match your filters"}
                  </Text>
                </View>
              ) : (
                filteredSanctionData.map((item: StudentSanction, index) => {
                  const { firstName, middleName, lastName } =
                    getDisplayName(item);

                  return (
                    <View
                      key={`${item.studentId}-${index}`}
                      style={styles.sanctionCard}
                    >
                      <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                          <View style={styles.avatarCircle}>
                            <Text style={styles.avatarText}>
                              {firstName.charAt(0).toUpperCase()}
                              {lastName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View style={styles.cardHeaderInfo}>
                            <Text style={styles.studentName}>
                              {firstName}{" "}
                              {middleName !== "-" ? middleName + " " : ""}
                              {lastName}
                            </Text>
                            <Text style={styles.studentId}>
                              {item.studentId}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.absenceBadge}>
                          <Ionicons
                            name="alert-circle"
                            size={16}
                            color="#DC2626"
                          />
                          <Text style={styles.absenceText}>
                            {item.totalAbsences} Absences
                          </Text>
                        </View>
                      </View>

                      <View style={styles.cardDivider} />

                      <View style={styles.cardBody}>
                        <View style={styles.infoRow}>
                          <View style={styles.infoItem}>
                            <Ionicons
                              name="business-outline"
                              size={16}
                              color="#6B7280"
                            />
                            <Text style={styles.infoLabel}>Department</Text>
                          </View>
                          <Text style={styles.infoValue}>
                            {item.department}
                          </Text>
                        </View>

                        <View style={styles.infoRow}>
                          <View style={styles.infoItem}>
                            <Ionicons
                              name="school-outline"
                              size={16}
                              color="#6B7280"
                            />
                            <Text style={styles.infoLabel}>Course</Text>
                          </View>
                          <Text style={styles.infoValue}>{item.course}</Text>
                        </View>

                        <View style={styles.infoRow}>
                          <View style={styles.infoItem}>
                            <Ionicons
                              name="ribbon-outline"
                              size={16}
                              color="#6B7280"
                            />
                            <Text style={styles.infoLabel}>Year & Section</Text>
                          </View>
                          <Text style={styles.infoValue}>
                            {item.year}
                            {item.year === "1"
                              ? "st"
                              : item.year === "2"
                              ? "nd"
                              : item.year === "3"
                              ? "rd"
                              : "th"}{" "}
                            Year - Section {item.section}
                          </Text>
                        </View>

                        <View style={styles.penaltySection}>
                          <View style={styles.penaltySectionHeader}>
                            <Ionicons
                              name="warning-outline"
                              size={18}
                              color="#DC2626"
                            />
                            <Text style={styles.penaltySectionTitle}>
                              Penalty Information
                            </Text>
                          </View>

                          <View style={styles.penaltyDetails}>
                            <View style={styles.penaltyRow}>
                              <Text style={styles.penaltyLabel}>Type:</Text>
                              {renderPenaltyBadge(item.penaltyType)}
                            </View>

                            {item.penaltyDetails && (
                              <View style={styles.penaltyDetailsBox}>
                                <Text style={styles.penaltyDetailsLabel}>
                                  Details:
                                </Text>
                                <Text style={styles.penaltyDetailsText}>
                                  {item.penaltyDetails}
                                </Text>
                              </View>
                            )}

                            <View style={styles.penaltyRow}>
                              <Text style={styles.penaltyLabel}>Status:</Text>
                              {renderRemarksBadge(item.remarks)}
                            </View>
                          </View>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>
        </View>
      ) : (
        <SafeAreaView style={styles.safeArea}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.headerContent}>
              <Text style={styles.headerTitle}>Sanction List</Text>
              <Text style={styles.headerSubtitle}>
                View and export sanction records
              </Text>
            </View>
            <View style={styles.headerButtons}>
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
                        Show all sanction records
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

          <ScrollView
            style={styles.contentScrollView}
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.cardsContainer}>
              {filteredSanctionData.length === 0 ? (
                <View style={styles.emptyState}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={64}
                    color="#D1D5DB"
                  />
                  <Text style={styles.emptyStateTitle}>No Sanctions Found</Text>
                  <Text style={styles.emptyStateText}>
                    {selectedEvent
                      ? "No sanction records for this event"
                      : "No sanction records match your filters"}
                  </Text>
                </View>
              ) : (
                filteredSanctionData.map((item: StudentSanction, index) => {
                  const { firstName, middleName, lastName } =
                    getDisplayName(item);

                  return (
                    <View
                      key={`${item.studentId}-${index}`}
                      style={styles.sanctionCard}
                    >
                      <View style={styles.cardHeader}>
                        <View style={styles.cardHeaderLeft}>
                          <View style={styles.avatarCircle}>
                            <Text style={styles.avatarText}>
                              {firstName.charAt(0).toUpperCase()}
                              {lastName.charAt(0).toUpperCase()}
                            </Text>
                          </View>
                          <View style={styles.cardHeaderInfo}>
                            <Text style={styles.studentName}>
                              {firstName}{" "}
                              {middleName !== "-" ? middleName + " " : ""}
                              {lastName}
                            </Text>
                            <Text style={styles.studentId}>
                              {item.studentId}
                            </Text>
                          </View>
                        </View>
                        <View style={styles.absenceBadge}>
                          <Ionicons
                            name="alert-circle"
                            size={16}
                            color="#DC2626"
                          />
                          <Text style={styles.absenceText}>
                            {item.totalAbsences} Absences
                          </Text>
                        </View>
                      </View>

                      <View style={styles.cardDivider} />

                      <View style={styles.cardBody}>
                        <View style={styles.infoRow}>
                          <View style={styles.infoItem}>
                            <Ionicons
                              name="business-outline"
                              size={16}
                              color="#6B7280"
                            />
                            <Text style={styles.infoLabel}>Department</Text>
                          </View>
                          <Text style={styles.infoValue}>
                            {item.department}
                          </Text>
                        </View>

                        <View style={styles.infoRow}>
                          <View style={styles.infoItem}>
                            <Ionicons
                              name="school-outline"
                              size={16}
                              color="#6B7280"
                            />
                            <Text style={styles.infoLabel}>Course</Text>
                          </View>
                          <Text style={styles.infoValue}>{item.course}</Text>
                        </View>

                        <View style={styles.infoRow}>
                          <View style={styles.infoItem}>
                            <Ionicons
                              name="ribbon-outline"
                              size={16}
                              color="#6B7280"
                            />
                            <Text style={styles.infoLabel}>Year & Section</Text>
                          </View>
                          <Text style={styles.infoValue}>
                            {item.year}
                            {item.year === "1"
                              ? "st"
                              : item.year === "2"
                              ? "nd"
                              : item.year === "3"
                              ? "rd"
                              : "th"}{" "}
                            Year - Section {item.section}
                          </Text>
                        </View>

                        <View style={styles.penaltySection}>
                          <View style={styles.penaltySectionHeader}>
                            <Ionicons
                              name="warning-outline"
                              size={18}
                              color="#DC2626"
                            />
                            <Text style={styles.penaltySectionTitle}>
                              Penalty Information
                            </Text>
                          </View>

                          <View style={styles.penaltyDetails}>
                            <View style={styles.penaltyRow}>
                              <Text style={styles.penaltyLabel}>Type:</Text>
                              {renderPenaltyBadge(item.penaltyType)}
                            </View>

                            {item.penaltyDetails && (
                              <View style={styles.penaltyDetailsBox}>
                                <Text style={styles.penaltyDetailsLabel}>
                                  Details:
                                </Text>
                                <Text style={styles.penaltyDetailsText}>
                                  {item.penaltyDetails}
                                </Text>
                              </View>
                            )}

                            <View style={styles.penaltyRow}>
                              <Text style={styles.penaltyLabel}>Status:</Text>
                              {renderRemarksBadge(item.remarks)}
                            </View>
                          </View>
                        </View>
                      </View>
                    </View>
                  );
                })
              )}
            </View>
          </ScrollView>
        </SafeAreaView>
      )}
    </>
  );
};

export default SanctionsListScreen;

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
  contentScrollView: {
    flex: 1,
  },
  cardsContainer: {
    padding: 16,
    gap: 12,
  },
  sanctionCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    marginBottom: 12,
    borderLeftWidth: 4,
    borderLeftColor: "#DC2626",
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
      web: {
        boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
      },
    }),
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  cardHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    gap: 12,
  },
  avatarCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#DC2626",
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontSize: 18,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#FFFFFF",
  },
  cardHeaderInfo: {
    flex: 1,
  },
  studentName: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 2,
  },
  studentId: {
    fontSize: 13,
    color: "#6B7280",
  },
  absenceBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#FEE2E2",
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  absenceText: {
    fontSize: 12,
    color: "#DC2626",
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
  },
  cardDivider: {
    height: 1,
    backgroundColor: "#F3F4F6",
    marginHorizontal: 16,
  },
  cardBody: {
    padding: 16,
    gap: 12,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 8,
  },
  infoItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  infoLabel: {
    fontSize: 14,
    color: "#6B7280",
    fontWeight: Platform.OS === "ios" ? "500" : "normal",
  },
  infoValue: {
    fontSize: 14,
    color: "#1F2937",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    textAlign: "right",
    flex: 1,
    marginLeft: 12,
  },
  penaltySection: {
    backgroundColor: "#FEF2F2",
    borderRadius: 8,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: "#FEE2E2",
  },
  penaltySectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },
  penaltySectionTitle: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#991B1B",
  },
  penaltyDetails: {
    gap: 10,
  },
  penaltyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  penaltyLabel: {
    fontSize: 13,
    color: "#6B7280",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  penaltyDetailsBox: {
    backgroundColor: "#FFFFFF",
    borderRadius: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: "#FEE2E2",
  },
  penaltyDetailsLabel: {
    fontSize: 12,
    color: "#6B7280",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    marginBottom: 4,
  },
  penaltyDetailsText: {
    fontSize: 13,
    color: "#374151",
    lineHeight: 18,
  },
  penaltyBadge: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    alignSelf: "flex-start",
  },
  penaltyCommunity: {
    backgroundColor: "#DBEAFE",
  },
  penaltyWarning: {
    backgroundColor: "#FEF3C7",
  },
  penaltySuspension: {
    backgroundColor: "#FEE2E2",
  },
  penaltyFine: {
    backgroundColor: "#FCE7F3",
  },
  penaltyDefault: {
    backgroundColor: "#F3F4F6",
  },
  penaltyText: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
  },
  penaltyTextCommunity: {
    color: "#1E40AF",
  },
  penaltyTextWarning: {
    color: "#D97706",
  },
  penaltyTextSuspension: {
    color: "#DC2626",
  },
  penaltyTextFine: {
    color: "#BE185D",
  },
  penaltyTextDefault: {
    color: "#6B7280",
  },
  remarksBadge: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 16,
    alignSelf: "flex-start",
  },
  remarksCompleted: {
    backgroundColor: "#D1FAE5",
  },
  remarksPending: {
    backgroundColor: "#FEF3C7",
  },
  remarksInProgress: {
    backgroundColor: "#DBEAFE",
  },
  remarksDefault: {
    backgroundColor: "#F3F4F6",
  },
  remarksText: {
    fontSize: 12,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
  },
  remarksTextCompleted: {
    color: "#059669",
  },
  remarksTextPending: {
    color: "#D97706",
  },
  remarksTextInProgress: {
    color: "#2563EB",
  },
  remarksTextDefault: {
    color: "#6B7280",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 64,
    paddingHorizontal: 32,
  },
  emptyStateTitle: {
    fontSize: 20,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#374151",
    marginTop: 16,
    marginBottom: 8,
  },
  emptyStateText: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    lineHeight: 20,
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
