"use client";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  fetchSignInMethodsForEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  enableNetwork,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import type React from "react";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useBiometricAuth } from "../hooks/useBiometricAuth";
import { auth, db } from "../src/firebase/config";
import type { RootStackParamList } from "../src/navigation/types";
import {
  checkDeviceRegistration,
  getDeviceInfo,
  registerDeviceToUser,
} from "../utils/device-security";
import {
  cleanupFirebaseEmail,
  logCleanupAttempt,
} from "../utils/firebase-cleanup";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";

// Enhanced responsive scaling
const scale = (size: number) => {
  const baseWidth = 375;
  const scaleFactor = screenWidth / baseWidth;
  return Math.round(size * scaleFactor);
};

const verticalScale = (size: number) => {
  const baseHeight = 812;
  const scaleFactor = screenHeight / baseHeight;
  return Math.round(size * scaleFactor);
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface DropdownItem {
  label: string;
  value: string;
}

interface CustomDropdownProps {
  label: string;
  value: string | null;
  items: DropdownItem[];
  placeholder: string;
  onSelect: (value: string) => void;
  disabled?: boolean;
  loading?: boolean;
}

const CustomDropdown: React.FC<CustomDropdownProps> = ({
  label,
  value,
  items,
  placeholder,
  onSelect,
  disabled = false,
  loading = false,
}) => {
  const [modalVisible, setModalVisible] = useState(false);
  const selectedItem = items.find((item) => item.value === value);

  const handleSelect = (selectedValue: string) => {
    onSelect(selectedValue);
    setModalVisible(false);
  };

  const renderItem = ({ item }: { item: DropdownItem }) => (
    <TouchableOpacity
      style={[
        styles.modalItem,
        item.value === value && styles.modalItemSelected,
      ]}
      onPress={() => handleSelect(item.value)}
      activeOpacity={0.7}
    >
      <Text
        style={[
          styles.modalItemText,
          item.value === value && styles.modalItemTextSelected,
        ]}
      >
        {item.label}
      </Text>
      {item.value === value && (
        <Ionicons name="checkmark" size={scale(20)} color="#408EE0" />
      )}
    </TouchableOpacity>
  );

  return (
    <View style={styles.inputGroup}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TouchableOpacity
        style={[
          styles.dropdownContainer,
          !disabled && styles.dropdownContainerEnabled,
          disabled && styles.dropdownContainerDisabled,
        ]}
        onPress={() => !disabled && setModalVisible(true)}
        disabled={disabled}
        activeOpacity={0.7}
      >
        <Text
          style={[
            styles.dropdownText,
            !selectedItem && styles.dropdownPlaceholder,
            disabled && styles.dropdownTextDisabled,
          ]}
        >
          {selectedItem ? selectedItem.label : placeholder}
        </Text>
        {loading ? (
          <ActivityIndicator
            size="small"
            color={disabled ? "#9CA3AF" : "#408EE0"}
          />
        ) : (
          <Ionicons
            name="chevron-down-outline"
            size={scale(20)}
            color={disabled ? "#9CA3AF" : "#6B7280"}
          />
        )}
      </TouchableOpacity>

      <Modal
        visible={modalVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setModalVisible(false)}
          />
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select {label}</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons
                  name="close-outline"
                  size={scale(24)}
                  color="#6B7280"
                />
              </TouchableOpacity>
            </View>

            <FlatList
              data={items}
              keyExtractor={(item) => item.value}
              renderItem={renderItem}
              style={styles.modalList}
              showsVerticalScrollIndicator={false}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

type SignUpStep = "role" | "personal" | "academic" | "security" | "review";
type UserRole = "student" | "admin";

const SignUpScreen = () => {
  const navigation = useNavigation<NavigationProp>();

  // Biometric authentication hook
  const biometricAuth = useBiometricAuth();
  const {
    isSupported: biometricSupported,
    availableTypes,
    checkAvailability,
  } = biometricAuth;

  const [currentStep, setCurrentStep] = useState<SignUpStep>("role");
  const [selectedRole, setSelectedRole] = useState<UserRole | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  // Form data - Updated name fields
  const [firstName, setFirstName] = useState("");
  const [middleName, setMiddleName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [studentId, setStudentId] = useState("");
  const [department, setDepartment] = useState<string | null>(null);
  const [course, setCourse] = useState<string | null>(null);
  const [year, setYear] = useState<string | null>(null);
  const [section, setSection] = useState<string | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [deviceCheckLoading, setDeviceCheckLoading] = useState(true);
  const [deviceBlocked, setDeviceBlocked] = useState(false);
  const [networkError, setNetworkError] = useState(false);
  const [departmentsLoading, setDepartmentsLoading] = useState(false);
  const [coursesLoading, setCoursesLoading] = useState(false);
  const [registeredUserInfo, setRegisteredUserInfo] = useState<{
    email: string;
    name: string;
  } | null>(null);

  // Determine biometric type for display
  const biometricType = availableTypes.includes("Face Recognition")
    ? "Face ID"
    : "Fingerprint";

  // Dropdown data
  const [departmentItems, setDepartmentItems] = useState<DropdownItem[]>([]);
  const [courseItems, setCourseItems] = useState<DropdownItem[]>([]);
  const [sectionItems, setSectionItems] = useState<DropdownItem[]>([]);

  const yearItems: DropdownItem[] = [
    { label: "1st Year", value: "1ST YEAR" },
    { label: "2nd Year", value: "2ND YEAR" },
    { label: "3rd Year", value: "3RD YEAR" },
    { label: "4th Year", value: "4TH YEAR" },
  ];

  // Helper function to create full name
  const getFullName = () => {
    const names = [firstName.trim(), middleName.trim(), lastName.trim()].filter(
      (name) => name.length > 0
    );
    return names.join(" ");
  };

  // Enhanced network connectivity check with retry mechanism
  const checkNetworkConnectivity = async (retryCount = 0): Promise<boolean> => {
    const maxRetries = 3;
    const baseDelay = 1000; // 1 second

    try {
      console.log(
        `🔍 Network connectivity check (attempt ${retryCount + 1}/${
          maxRetries + 1
        })`
      );

      // Enable network with timeout
      const networkEnablePromise = enableNetwork(db);
      const networkTimeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Network enable timeout")), 3000);
      });

      await Promise.race([networkEnablePromise, networkTimeoutPromise]);

      // Test connectivity with a lightweight query
      const testQuery = query(collection(db, "departments"), limit(1));
      const connectivityPromise = getDocs(testQuery);
      const connectivityTimeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Connectivity test timeout")), 8000);
      });

      await Promise.race([connectivityPromise, connectivityTimeoutPromise]);

      // console.log("✅ Network connectivity verified")
      setNetworkError(false);
      return true;
    } catch (error: any) {
      console.error(
        `❌ Network connectivity check failed (attempt ${retryCount + 1}):`,
        error
      );

      if (retryCount < maxRetries) {
        const delay = baseDelay * Math.pow(2, retryCount); // Exponential backoff
        console.log(`⏳ Retrying network check in ${delay}ms...`);
        await new Promise((resolve) => setTimeout(resolve, delay));
        return checkNetworkConnectivity(retryCount + 1);
      }

      console.error("❌ Network connectivity check failed after all retries");
      setNetworkError(true);
      return false;
    }
  };

  // ENHANCED: Device security check for sign up with comprehensive validation
  const checkDeviceSecurity = async () => {
    try {
      setDeviceCheckLoading(true);
      setNetworkError(false);

      // Get device information
      const deviceInfo = await getDeviceInfo();

      // Check if device is already registered to another user
      const deviceCheck = await checkDeviceRegistration(deviceInfo.deviceId);

      if (deviceCheck.isRegistered) {
        setDeviceBlocked(true);
        setRegisteredUserInfo({
          email: deviceCheck.registeredUserEmail || "Unknown Email",
          name: deviceCheck.registeredUserName || "Unknown Student",
        });

        return false;
      } else {
        setDeviceBlocked(false);
        return true;
      }
    } catch (error: any) {
      console.error("❌ Device security check failed:", error);

      // On error, be conservative and allow signup but log the issue
      setDeviceBlocked(false);
      return true;
    } finally {
      setDeviceCheckLoading(false);
    }
  };

  useEffect(() => {
    checkDeviceSecurity();
  }, []);

  const fetchDepartments = async () => {
    try {
      setDepartmentsLoading(true);
      const isConnected = await checkNetworkConnectivity();
      if (!isConnected) {
        return;
      }

      const snapshot = await getDocs(collection(db, "departments"));
      const depts: DropdownItem[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        depts.push({ label: data.name || doc.id, value: doc.id });
      });
      setDepartmentItems(depts);
    } catch (error: any) {
      console.error("Error fetching departments:", error);
      if (
        (error as Error)?.message?.includes("backend") ||
        (error as Error)?.message?.includes("timeout")
      ) {
        setNetworkError(true);
      }
    } finally {
      setDepartmentsLoading(false);
    }
  };

  const fetchCourses = useCallback(async (selectedDept: string) => {
    if (!selectedDept) {
      setCourseItems([]);
      return;
    }

    try {
      setCoursesLoading(true);
      const isConnected = await checkNetworkConnectivity();
      if (!isConnected) {
        return;
      }

      const docSnap = await getDoc(doc(db, "departments", selectedDept));
      if (docSnap.exists()) {
        const data = docSnap.data();
        const coursesArray = data.courses || [];
        const formattedCourses = coursesArray.map((course: string) => ({
          label: course,
          value: course,
        }));
        setCourseItems(formattedCourses);
      } else {
        setCourseItems([]);
      }
    } catch (error: any) {
      console.error("Error fetching courses:", error);
      if (
        (error as Error)?.message?.includes("backend") ||
        (error as Error)?.message?.includes("timeout")
      ) {
        setNetworkError(true);
      }
    } finally {
      setCoursesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!deviceBlocked && !networkError) {
      fetchDepartments();
    }
  }, [deviceBlocked, networkError]);

  useEffect(() => {
    if (department && !deviceBlocked && !networkError) {
      fetchCourses(department);
    } else {
      setCourseItems([]);
      setCourse(null);
    }
  }, [department, fetchCourses, deviceBlocked, networkError]);

  const fetchSections = useCallback(
    async (selectedDept: string | null, selectedCourse: string | null) => {
      if (!selectedDept || !selectedCourse) {
        setSectionItems([]);
        return;
      }

      try {
        const isConnected = await checkNetworkConnectivity();
        if (!isConnected) {
          return;
        }

        // Query sections based on department and course
        const sectionsQuery = query(
          collection(db, "sections"),
          where("department", "==", selectedDept),
          where("course", "==", selectedCourse)
        );
        const sectionsSnapshot = await getDocs(sectionsQuery);

        const sections: DropdownItem[] = [];
        sectionsSnapshot.forEach((doc) => {
          const data = doc.data();
          sections.push({ label: data.name || doc.id, value: doc.id });
        });

        // If no sections found in database, use default sections
        if (sections.length === 0) {
          setSectionItems([
            { label: "Section A", value: "A" },
            { label: "Section B", value: "B" },
            { label: "Section C", value: "C" },
            { label: "Section D", value: "D" },
          ]);
        } else {
          setSectionItems(sections);
        }
      } catch (error: any) {
        console.error("Error fetching sections:", error);
        if (
          (error as Error)?.message?.includes("backend") ||
          (error as Error)?.message?.includes("timeout")
        ) {
          setNetworkError(true);
        }
        // Fallback to default sections on error
        setSectionItems([
          { label: "Section A", value: "A" },
          { label: "Section B", value: "B" },
          { label: "Section C", value: "C" },
          { label: "Section D", value: "D" },
        ]);
      }
    },
    []
  );

  useEffect(() => {
    if (department && course && !deviceBlocked && !networkError) {
      fetchSections(department, course);
    } else {
      setSectionItems([]);
      setSection(null);
    }
  }, [department, course, fetchSections, deviceBlocked, networkError]);

  const validateForm = () => {
    if (!firstName.trim()) {
      Alert.alert("Missing Information", "Please enter your first name");
      return false;
    }

    if (!lastName.trim()) {
      Alert.alert("Missing Information", "Please enter your last name");
      return false;
    }

    if (!email.trim()) {
      Alert.alert("Missing Information", "Please enter your email address");
      return false;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      Alert.alert("Invalid Email", "Please enter a valid email address");
      return false;
    }

    if (!studentId.trim()) {
      Alert.alert("Missing Information", "Please enter your student ID");
      return false;
    }

    if (!department) {
      Alert.alert("Missing Information", "Please select your department");
      return false;
    }

    if (!course) {
      Alert.alert("Missing Information", "Please select your course");
      return false;
    }

    if (!year) {
      Alert.alert("Missing Information", "Please select your year level");
      return false;
    }

    if (!section) {
      Alert.alert("Missing Information", "Please select your section");
      return false;
    }

    if (password.length < 6) {
      Alert.alert(
        "Weak Password",
        "Password must be at least 6 characters long"
      );
      return false;
    }

    if (password !== confirmPassword) {
      Alert.alert("Password Mismatch", "Passwords do not match");
      return false;
    }

    return true;
  };

  // Enhanced email validation function with comprehensive checks
  const checkEmailAvailability = async (
    emailToCheck: string
  ): Promise<{
    available: boolean;
    existsInAuth: boolean;
    existsInFirestore: boolean;
    firestoreData?: any;
    networkIssue?: boolean;
    isRecentlyDeleted?: boolean;
  }> => {
    try {
      const normalizedEmail = emailToCheck.trim().toLowerCase();
      console.log("📧 COMPREHENSIVE EMAIL CHECK for:", normalizedEmail);

      // const isConnected = await checkNetworkConnectivity()
      // if (!isConnected) {
      //   console.log("⚠️ Network connectivity issues detected")
      //   return {
      //     available: true,
      //     existsInAuth: false,
      //     existsInFirestore: false,
      //     networkIssue: true,
      //   }
      // }

      // Check Firebase Auth
      console.log("🔍 STEP 1: Checking Firebase Auth...");
      let signInMethods: string[] = [];
      let authCheckAttempts = 0;
      const maxAuthAttempts = 3;

      while (authCheckAttempts < maxAuthAttempts) {
        try {
          authCheckAttempts++;
          console.log(
            `🔍 Auth check attempt ${authCheckAttempts}/${maxAuthAttempts}`
          );
          signInMethods = await fetchSignInMethodsForEmail(
            auth,
            normalizedEmail
          );
          console.log(
            `✅ Auth check successful on attempt ${authCheckAttempts}:`,
            signInMethods
          );
          break;
        } catch (authError: any) {
          console.log(
            `❌ Auth check attempt ${authCheckAttempts} failed:`,
            authError.message
          );
          if (authCheckAttempts === maxAuthAttempts) {
            console.log("❌ All auth check attempts failed");
            signInMethods = [];
          } else {
            await new Promise((resolve) => setTimeout(resolve, 1000));
          }
        }
      }

      const existsInAuth = signInMethods.length > 0;
      console.log("📊 Firebase Auth result:", {
        existsInAuth,
        signInMethods,
        attempts: authCheckAttempts,
      });

      // Check Firestore
      console.log("🔍 STEP 2: Checking Firestore users collection...");
      const emailQuery = query(
        collection(db, "users"),
        where("email", "==", normalizedEmail)
      );
      const firestorePromise = getDocs(emailQuery);
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Firestore timeout")), 8000);
      });

      const emailSnapshot = (await Promise.race([
        firestorePromise,
        timeoutPromise,
      ])) as any;
      const existsInFirestore = !emailSnapshot.empty;

      let firestoreData = null;
      if (existsInFirestore) {
        firestoreData = emailSnapshot.docs[0].data();
        console.log("📄 Found in Firestore:", {
          email: firestoreData.email,
          fullName: firestoreData.fullName,
          studentId: firestoreData.studentId,
          createdAt: firestoreData.createdAt,
        });
      }

      // Check for recently deleted accounts
      console.log("🔍 STEP 3: Checking for recently deleted accounts...");
      let isRecentlyDeleted = false;

      try {
        const deletedAccountsQuery = query(
          collection(db, "deletedAccounts"),
          where("email", "==", normalizedEmail)
        );
        const deletedSnapshot = await getDocs(deletedAccountsQuery);

        if (!deletedSnapshot.empty) {
          const deletedData = deletedSnapshot.docs[0].data();
          const deletedAt = deletedData.deletedAt?.toDate() || new Date(0);
          const hoursSinceDeleted =
            (Date.now() - deletedAt.getTime()) / (1000 * 60 * 60);

          console.log("🗑️ Found deleted account:", {
            email: deletedData.email,
            deletedAt: deletedAt.toISOString(),
            hoursSinceDeleted: hoursSinceDeleted.toFixed(2),
          });

          isRecentlyDeleted = hoursSinceDeleted < 24;
        }
      } catch (deletedCheckError: any) {
        console.log(
          "⚠️ Could not check deleted accounts:",
          deletedCheckError?.message
        );
      }

      console.log("📊 COMPREHENSIVE EMAIL CHECK SUMMARY:", {
        email: normalizedEmail,
        existsInAuth,
        existsInFirestore,
        isRecentlyDeleted,
        available: !existsInAuth && !existsInFirestore && !isRecentlyDeleted,
        authCheckAttempts,
      });

      return {
        available: !existsInAuth && !existsInFirestore && !isRecentlyDeleted,
        existsInAuth,
        existsInFirestore,
        firestoreData,
        networkIssue: false,
        isRecentlyDeleted,
      };
    } catch (error: any) {
      console.error("❌ Error in comprehensive email check:", error);

      if (
        error.message?.includes("timeout") ||
        error.message?.includes("backend") ||
        error.message?.includes("network")
      ) {
        console.log("⚠️ Network timeout during email check");
        return {
          available: true,
          existsInAuth: false,
          existsInFirestore: false,
          networkIssue: true,
        };
      }

      return {
        available: true,
        existsInAuth: false,
        existsInFirestore: false,
        networkIssue: false,
      };
    }
  };

  const handleRecentlyDeletedAccount = async (
    emailToRecover: string
  ): Promise<boolean> => {
    return new Promise((resolve) => {
      Alert.alert(
        "Recently Deleted Account",
        `The email "${emailToRecover}" was recently deleted from our system.\n\nThis can cause registration conflicts due to Firebase caching.\n\nWhat would you like to do?`,
        [
          {
            text: "Wait & Retry Later",
            onPress: () => {
              Alert.alert(
                "Recommended Solution",
                "Please wait 1-2 hours for Firebase to clear the cache, then try registering again.\n\nThis is the most reliable solution for recently deleted accounts.",
                [{ text: "OK", onPress: () => resolve(false) }]
              );
            },
            style: "default",
          },
          {
            text: "Try Different Email",
            onPress: () => {
              setEmail("");
              resolve(false);
            },
            style: "default",
          },
          {
            text: "Force Registration",
            onPress: () => {
              Alert.alert(
                "Force Registration Warning",
                "This will attempt to register despite the conflict. This may fail or cause issues.\n\nAre you sure you want to continue?",
                [
                  {
                    text: "Cancel",
                    onPress: () => resolve(false),
                    style: "cancel",
                  },
                  {
                    text: "Continue",
                    onPress: () => resolve(true),
                    style: "destructive",
                  },
                ]
              );
            },
            style: "destructive",
          },
          { text: "Cancel", onPress: () => resolve(false), style: "cancel" },
        ]
      );
    });
  };

  const attemptAccountCleanupAndRegister = async (
    emailToClean: string,
    passwordToUse: string
  ) => {
    console.log(
      "🧹 Attempting account cleanup and registration for:",
      emailToClean
    );

    try {
      console.log(
        "👻 STEP 1: Attempting to sign in to potential ghost account..."
      );

      try {
        const ghostSignIn = await signInWithEmailAndPassword(
          auth,
          emailToClean,
          passwordToUse
        );
        console.log(
          "👻 Successfully signed into ghost account:",
          ghostSignIn.user.email
        );

        await deleteUser(ghostSignIn.user);
        console.log("🗑️ Ghost account deleted successfully");

        await new Promise((resolve) => setTimeout(resolve, 2000));
        return true;
      } catch (signInError: any) {
        console.log(
          "👻 Ghost account sign-in failed (expected):",
          signInError.code
        );

        if (
          signInError.code === "auth/user-not-found" ||
          signInError.code === "auth/wrong-password"
        ) {
          console.log(
            "👻 No ghost account found, proceeding with normal registration"
          );
          return true;
        }

        return false;
      }
    } catch (cleanupError) {
      console.error("❌ Account cleanup failed:", cleanupError);
      return false;
    }
  };

  const handleSignUp = async () => {
    if (deviceBlocked) {
      Alert.alert(
        "Device Already Registered",
        "This device is already registered to another user. Please use a different device or contact the administrator.",
        [{ text: "OK" }]
      );
      return;
    }

    if (!selectedRole) {
      Alert.alert("Missing Role", "Please select your role to continue");
      return;
    }

    // if (networkError) {
    //   Alert.alert(
    //     "Network Connection Required",
    //     "A stable internet connection is required for registration. Please check your connection and try again.",
    //     [
    //       {
    //         text: "Retry",
    //         onPress: () => {
    //           setNetworkError(false)
    //           checkDeviceSecurity()
    //         },
    //       },
    //       { text: "Cancel", style: "cancel" },
    //     ],
    //   )
    //   return
    // }

    if (!validateForm()) return;

    // ENHANCED: Additional device verification before signup
    console.log("🔐 Performing final device verification before signup...");
    try {
      const deviceInfo = await getDeviceInfo();
      const finalDeviceCheck = await checkDeviceRegistration(
        deviceInfo.deviceId
      );

      if (finalDeviceCheck.isRegistered) {
        console.log(
          "🚨 FINAL SECURITY CHECK: Device blocked during signup attempt"
        );
        Alert.alert(
          "Security Violation",
          `This device is already registered to ${
            finalDeviceCheck.registeredUserName || "another user"
          }.\n\nSecurity Policy: Each device can only be registered to ONE user account.\n\nPlease contact the administrator if you believe this is an error.`,
          [{ text: "OK" }]
        );
        return;
      }

      console.log(
        "✅ Final device verification passed - proceeding with signup"
      );
    } catch (verificationError) {
      console.error("❌ Final device verification failed:", verificationError);
      Alert.alert(
        "Security Check Failed",
        "Unable to verify device security. Please try again or contact support.",
        [{ text: "OK" }]
      );
      return;
    }

    setLoading(true);
    try {
      console.log(
        "📝 STARTING ENHANCED REGISTRATION PROCESS for:",
        email.trim().toLowerCase()
      );

      const emailCheck = await checkEmailAvailability(email);

      // if (emailCheck.networkIssue) {
      //   Alert.alert(
      //     "Network Connection Issues",
      //     "Unable to verify email availability due to network issues. Please ensure you have a stable internet connection and try again.",
      //     [
      //       {
      //         text: "Retry",
      //         onPress: () => {
      //           setLoading(false)
      //           handleSignUp()
      //         },
      //       },
      //       { text: "Cancel", style: "cancel" },
      //     ],
      //   )
      //   return
      // }

      if (emailCheck.isRecentlyDeleted) {
        console.log("🗑️ Recently deleted account detected");
        const shouldContinue = await handleRecentlyDeletedAccount(email.trim());
        if (!shouldContinue) {
          setLoading(false);
          return;
        }

        console.log("🧹 Attempting cleanup for recently deleted account...");
        const cleanupSuccess = await attemptAccountCleanupAndRegister(
          email.trim().toLowerCase(),
          password
        );
        if (!cleanupSuccess) {
          Alert.alert(
            "Cleanup Failed",
            "Unable to clean up the recently deleted account. Please try again later or use a different email.",
            [{ text: "OK" }]
          );
          setLoading(false);
          return;
        }
      }

      if (!emailCheck.available && !emailCheck.isRecentlyDeleted) {
        if (emailCheck.existsInAuth && emailCheck.existsInFirestore) {
          console.log("❌ User exists in both Auth and Firestore");
          Alert.alert(
            "Account Already Exists",
            `The email address "${email.trim()}" is already registered.\n\nPlease sign in to access your account or use the "Forgot Password" option if needed.`,
            [
              {
                text: "Go to Login",
                onPress: () => {
                  // Sign out to return to login screen
                  auth.signOut().catch((error: any) => {
                    console.error("Error signing out:", error);
                  });
                },
                style: "default",
              },
              {
                text: "Forgot Password",
                onPress: () => navigation.navigate("ForgotPassword"),
                style: "default",
              },
              { text: "Cancel", style: "cancel" },
            ]
          );
          return;
        } else if (emailCheck.existsInAuth && !emailCheck.existsInFirestore) {
          console.log(
            "⚠️ Data inconsistency: User exists in Auth but not in Firestore"
          );
          Alert.alert(
            "Incomplete Registration",
            `The email "${email.trim()}" has an account but incomplete profile data.\n\nPlease sign in with your existing password to complete your profile setup.`,
            [
              {
                text: "Go to Login",
                onPress: () => {
                  // Sign out first, then reset navigation to root
                  auth
                    .signOut()
                    .then(() => {
                      navigation.reset({
                        index: 0,
                        routes: [{ name: "Login" }],
                      });
                    })
                    .catch((error: any) => {
                      console.error("Error signing out:", error);
                      navigation.reset({
                        index: 0,
                        routes: [{ name: "Login" }],
                      });
                    });
                },
                style: "default",
              },
              { text: "Cancel", style: "cancel" },
            ]
          );
          return;
        } else if (!emailCheck.existsInAuth && emailCheck.existsInFirestore) {
          console.log(
            "⚠️ Unusual case: User exists in Firestore but not in Auth"
          );
          Alert.alert(
            "Data Inconsistency",
            "There's an issue with your account data. Please contact the administrator for assistance.",
            [{ text: "OK" }]
          );
          return;
        }
      }

      // Device registration check
      const deviceInfo = await getDeviceInfo();
      const deviceCheck = await checkDeviceRegistration(deviceInfo.deviceId);

      if (deviceCheck.isRegistered) {
        console.log("❌ Device check failed during registration");
        Alert.alert(
          "Device Already Registered",
          `This device is already registered to ${
            deviceCheck.registeredUserName || "another user"
          } (${
            deviceCheck.registeredUserEmail
          }).\n\nSecurity Policy: Each device can only be registered to ONE user account.\n\nIf this is your device, please contact the administrator.`,
          [{ text: "OK", style: "default" }]
        );
        return;
      }

      console.log("🆔 Checking student ID availability...");
      const studentIdQuery = query(
        collection(db, "users"),
        where("studentId", "==", studentId.trim())
      );
      const studentIdSnapshot = await getDocs(studentIdQuery);

      if (!studentIdSnapshot.empty) {
        console.log("❌ Student ID already exists");
        Alert.alert(
          "Student ID Already Registered",
          `Student ID "${studentId.trim()}" is already registered with another account.\n\nPlease check your student ID or contact the administrator if this is an error.`,
          [{ text: "OK" }]
        );
        return;
      }

      console.log("👤 CREATING FIREBASE AUTH ACCOUNT WITH CLEANUP UTILITY...");
      const normalizedEmail = email.trim().toLowerCase();

      try {
        const userCredential = await createUserWithEmailAndPassword(
          auth,
          normalizedEmail,
          password
        );
        const user = userCredential.user;
        console.log(
          "✅ Firebase Auth account created successfully:",
          user.email
        );

        const fullName = getFullName();

        const userData = {
          uid: user.uid,
          firstName: firstName.trim(),
          middleName: middleName.trim(),
          lastName: lastName.trim(),
          fullName: fullName,
          displayName: fullName,
          studentId: selectedRole === "student" ? studentId.trim() : "",
          email: user.email,
          isAdmin: selectedRole === "admin",
          isCoordinator: false,
          role: selectedRole,
          department: selectedRole === "student" ? department : null,
          course: selectedRole === "student" ? course : null,
          year: selectedRole === "student" ? year : null,
          section: selectedRole === "student" ? section : null,
          isActive: true,
          approved: false,
          registeredAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          lastLogin: serverTimestamp(),
          updatedAt: serverTimestamp(),
          // ENABLED: Device registration fields
          registeredDeviceId: deviceInfo.deviceId,
          deviceRegisteredAt: serverTimestamp(),
          lastDeviceUpdate: serverTimestamp(),
          lastLoginDevice: deviceInfo.deviceName,
          lastLoginPlatform: deviceInfo.platform,
          biometricEnabled: false, // Will be updated if biometric enrollment succeeds
        };

        await setDoc(doc(db, "users", user.uid), userData);
        console.log("✅ User data saved to Firestore");

        try {
          // ENABLED: Device registration with enhanced logging
          console.log("🔐 Starting device registration for user:", {
            userId: user.uid,
            userEmail: user.email,
            deviceId: deviceInfo.deviceId,
            deviceName: deviceInfo.deviceName,
            fullName: fullName,
            studentId: selectedRole === "student" ? studentId.trim() : "",
          });

          await registerDeviceToUser(
            user.uid,
            user.email!,
            deviceInfo,
            fullName,
            selectedRole === "student" ? studentId.trim() : ""
          );
          console.log("✅ Device registration completed successfully");

          // IMMEDIATE VERIFICATION: Test device ownership after registration
          console.log(
            "🔍 Testing device ownership immediately after registration..."
          );
          const { verifyDeviceOwnership } = await import(
            "../utils/device-security"
          );
          const ownershipVerified = await verifyDeviceOwnership(
            user.uid,
            deviceInfo.deviceId
          );

          if (ownershipVerified) {
            console.log(
              "✅ Device ownership verification successful after registration"
            );
          } else {
            console.warn(
              "⚠️ Device ownership verification failed immediately after registration - this may cause login issues"
            );
          }

          try {
            const deletedAccountsQuery = query(
              collection(db, "deletedAccounts"),
              where("email", "==", normalizedEmail)
            );
            const deletedSnapshot = await getDocs(deletedAccountsQuery);

            for (const docToDelete of deletedSnapshot.docs) {
              await deleteDoc(docToDelete.ref);
              console.log("🧹 Cleaned up deleted account record");
            }
          } catch (cleanupError) {
            console.log(
              "⚠️ Could not clean up deleted account records:",
              cleanupError
            );
          }

          await setDoc(doc(collection(db, "activityLogs")), {
            userId: user.uid,
            userEmail: user.email,
            userName: fullName,
            action: "account_creation",
            details: `New account created with device registration`,
            timestamp: new Date().toISOString(),
            createdAt: serverTimestamp(),
            deviceInfo: {
              deviceId: deviceInfo.deviceId,
              deviceName: deviceInfo.deviceName,
              platform: deviceInfo.platform,
              osVersion: deviceInfo.osVersion,
              brand: deviceInfo.brand,
              modelName: deviceInfo.modelName,
            },
            department: selectedRole === "student" ? department : null,
            studentId: selectedRole === "student" ? studentId.trim() : "",
          });

          // Check if biometric authentication is supported and prompt user to set it up
          let biometricEnabled = false;
          if (biometricSupported) {
            console.log(
              "🔐 Biometric authentication supported, prompting user to set up..."
            );

            const biometricSetup = await new Promise<boolean>((resolve) => {
              Alert.alert(
                "Set Up Biometric Authentication",
                `Would you like to enable ${biometricType} for quick and secure access to the app?\n\nThis will allow you to log in using your ${biometricType.toLowerCase()} instead of entering your password every time.`,
                [
                  {
                    text: "Enable Biometric",
                    onPress: async () => {
                      try {
                        console.log(
                          "🔐 Setting up biometric authentication..."
                        );
                        const biometricResult =
                          await biometricAuth.authenticate(
                            `Set up ${biometricType} for ${firstName}`
                          );

                        if (biometricResult) {
                          console.log(
                            "✅ Biometric authentication set up successfully"
                          );
                          biometricEnabled = true;
                          Alert.alert(
                            "Biometric Authentication Enabled",
                            `${biometricType} has been successfully set up for your account.\n\nYou can now log in using ${biometricType.toLowerCase()} to log in quickly and securely.`,
                            [{ text: "Continue", onPress: () => resolve(true) }]
                          );
                        } else {
                          console.log(
                            "❌ Biometric authentication setup failed or was cancelled"
                          );
                          biometricEnabled = false;
                          Alert.alert(
                            "Biometric Setup Skipped",
                            `You can set up ${biometricType} later from the Settings screen.`,
                            [
                              {
                                text: "Continue",
                                onPress: () => resolve(false),
                              },
                            ]
                          );
                        }
                      } catch (error) {
                        console.error(
                          "❌ Error setting up biometric authentication:",
                          error
                        );
                        biometricEnabled = false;
                        Alert.alert(
                          "Biometric Setup Failed",
                          `Unable to set up ${biometricType} at this time. You can try again later from Settings.`,
                          [{ text: "Continue", onPress: () => resolve(false) }]
                        );
                      }
                    },
                  },
                  {
                    text: "Skip for Now",
                    style: "cancel",
                    onPress: () => {
                      console.log("⏭️ User skipped biometric setup");
                      biometricEnabled = false;
                      resolve(false);
                    },
                  },
                ]
              );
            });
          }

          // Update user data with biometric status
          await updateDoc(doc(db, "users", user.uid), {
            biometricEnabled: biometricEnabled,
            updatedAt: serverTimestamp(),
          });

          Alert.alert(
            "Registration Successful! 🎉",
            `Welcome to SSAO, ${firstName}!\n\n✅ Your account has been created successfully\n🔒 Device registered to your account${
              biometricEnabled
                ? `\n${
                    biometricType === "Face ID" ? "👤" : "👆"
                  } ${biometricType} authentication enabled`
                : ""
            }\n\nYou can now log in securely with this device.`,
            [
              {
                text: "Continue to Home",
                onPress: async () => {
                  console.log(
                    "🚀 Registration completed successfully, navigating to main app"
                  );

                  // ENABLED: Device verification
                  console.log(
                    "✅ Device verification enabled, navigating to main app"
                  );
                  navigation.navigate("WaitingApproval");
                },
              },
            ]
          );
        } catch (deviceRegError) {
          console.error("❌ Device registration failed:", deviceRegError);

          try {
            await user.delete();
            console.log(
              "🗑️ User account deleted due to device registration failure"
            );
          } catch (deleteError) {
            console.error("❌ Failed to delete user account:", deleteError);
          }

          Alert.alert(
            "Registration Failed",
            `Device registration failed: ${
              deviceRegError instanceof Error
                ? deviceRegError.message
                : String(deviceRegError)
            }\n\nYour account was not created. Please try again or contact support.`,
            [{ text: "OK" }]
          );
          return;
        }
      } catch (authError: any) {
        console.error("❌ Firebase Auth account creation failed:", authError);

        if (authError.code === "auth/email-already-in-use") {
          console.log("🧹 Attempting Firebase cleanup...");

          Alert.alert(
            "Resolving Registration Conflict",
            "Attempting to resolve Firebase caching issue. Please wait...",
            [],
            { cancelable: false }
          );

          try {
            const cleanupResult = await cleanupFirebaseEmail(
              normalizedEmail,
              password,
              { waitTime: 8000 }
            );
            await logCleanupAttempt(normalizedEmail, cleanupResult);

            if (cleanupResult.success) {
              console.log("✅ Cleanup successful, retrying registration...");

              // Additional wait after cleanup to ensure Firebase Auth has propagated
              console.log(
                "⏳ Waiting additional 5 seconds for Firebase Auth propagation..."
              );
              await new Promise((resolve) => setTimeout(resolve, 5000));

              // Verify email availability before retrying
              console.log("🔍 Verifying email availability before retry...");
              const availabilityCheck = await fetchSignInMethodsForEmail(
                auth,
                normalizedEmail
              );
              console.log(
                "🔍 Post-cleanup sign-in methods:",
                availabilityCheck
              );

              if (availabilityCheck.length === 0) {
                console.log(
                  "✅ Email confirmed available, proceeding with registration..."
                );

                try {
                  const retryUserCredential =
                    await createUserWithEmailAndPassword(
                      auth,
                      normalizedEmail,
                      password
                    );
                  const retryUser = retryUserCredential.user;
                  console.log(
                    "✅ Registration successful after cleanup:",
                    retryUser.email
                  );

                  Alert.alert(
                    "Registration Successful",
                    "The registration conflict has been resolved successfully!",
                    [
                      {
                        text: "Continue to Login",
                        onPress: async () => {
                          const fullName = getFullName();

                          const userData = {
                            uid: retryUser.uid,
                            firstName: firstName.trim(),
                            middleName: middleName.trim(),
                            lastName: lastName.trim(),
                            fullName: fullName,
                            displayName: fullName,
                            studentId:
                              selectedRole === "student"
                                ? studentId.trim()
                                : "",
                            email: retryUser.email,
                            isAdmin: selectedRole === "admin",
                            isCoordinator: false,
                            role: selectedRole,
                            department:
                              selectedRole === "student" ? department : null,
                            course: selectedRole === "student" ? course : null,
                            year: selectedRole === "student" ? year : null,
                            section:
                              selectedRole === "student" ? section : null,
                            isActive: true,
                            approved: false,
                            registeredAt: serverTimestamp(),
                            createdAt: serverTimestamp(),
                            lastLogin: serverTimestamp(),
                            updatedAt: serverTimestamp(),
                            // ENABLED: Device registration fields (consistent with main path)
                            registeredDeviceId: deviceInfo.deviceId,
                            deviceRegisteredAt: serverTimestamp(),
                            lastDeviceUpdate: serverTimestamp(),
                            lastLoginDevice: deviceInfo.deviceName,
                            lastLoginPlatform: deviceInfo.platform,
                            biometricEnabled: false,
                          };

                          await setDoc(
                            doc(db, "users", retryUser.uid),
                            userData
                          );

                          // ENABLED: Device registration for retry path
                          await registerDeviceToUser(
                            retryUser.uid,
                            retryUser.email!,
                            deviceInfo,
                            fullName,
                            selectedRole === "student" ? studentId.trim() : ""
                          );

                          console.log(
                            "🚀 Registration completed successfully after cleanup, navigating to login"
                          );
                          // Sign out first, then navigate to login
                          auth
                            .signOut()
                            .then(() => {
                              navigation.navigate("Login");
                            })
                            .catch(() => {
                              console.error("Error signing out:");
                              navigation.navigate("Login");
                            });
                        },
                      },
                    ]
                  );
                } catch (retryError: any) {
                  console.error(
                    "❌ Registration still failed after cleanup:",
                    retryError
                  );
                  Alert.alert(
                    "Registration Still Failed",
                    `Even after cleanup, registration failed: ${retryError.message}\n\nPlease try a different email or contact support.`,
                    [
                      {
                        text: "Try Different Email",
                        onPress: () => setEmail(""),
                      },
                      { text: "OK", style: "cancel" },
                    ]
                  );
                }
              } else {
                console.log("❌ Email still not available after cleanup");
                Alert.alert(
                  "Cleanup Incomplete",
                  "The email is still not available after cleanup. Please try a different email or contact support.",
                  [
                    {
                      text: "Try Different Email",
                      onPress: () => setEmail(""),
                    },
                    { text: "OK", style: "cancel" },
                  ]
                );
              }
            } else {
              console.error("❌ Cleanup failed:", cleanupResult.message);

              if (cleanupResult.details?.requiresManualCleanup) {
                Alert.alert(
                  "Manual Cleanup Required",
                  `The email "${email.trim()}" requires manual cleanup.\n\n${
                    cleanupResult.message
                  }\n\nPlease contact support or try a different email.`,
                  [
                    {
                      text: "Try Different Email",
                      onPress: () => setEmail(""),
                    },
                    { text: "Contact Support" },
                    { text: "Cancel", style: "cancel" },
                  ]
                );
              } else {
                Alert.alert(
                  "Cleanup Failed",
                  `Unable to resolve the registration conflict: ${cleanupResult.message}\n\nPlease try again later or use a different email.`,
                  [
                    {
                      text: "Try Different Email",
                      onPress: () => setEmail(""),
                    },
                    { text: "OK", style: "cancel" },
                  ]
                );
              }
            }
          } catch (cleanupError) {
            console.error("❌ Cleanup process error:", cleanupError);
            Alert.alert(
              "Cleanup Process Failed",
              "Unable to resolve the registration conflict. Please try again later or contact support.",
              [{ text: "OK" }]
            );
          }

          return;
        }

        throw authError;
      }
    } catch (error: any) {
      console.error("❌ Registration failed with error:", error);
      console.error("❌ Error code:", error.code);
      console.error("❌ Error message:", error.message);

      if (
        error.message?.includes("backend") ||
        error.message?.includes("timeout") ||
        error.message?.includes("network")
      ) {
        // Alert.alert(
        //   "Network Connection Error",
        //   "Registration failed due to network connectivity issues. Please check your internet connection and try again.",
        //   [
        //     {
        //       text: "Retry",
        //       onPress: () => {
        //         setLoading(false)
        //         handleSignUp()
        //       },
        //     },
        //     { text: "Cancel", style: "cancel" },
        //   ],
        // )
        return;
      }

      let errorTitle = "Registration Failed";
      let errorMessage = "Unable to create your account. Please try again.";

      switch (error.code) {
        case "auth/invalid-email":
          errorTitle = "Invalid Email";
          errorMessage =
            "The email address is not valid. Please enter a valid email address.";
          break;
        case "auth/operation-not-allowed":
          errorTitle = "Service Unavailable";
          errorMessage =
            "Email/password accounts are not enabled. Please contact administrator.";
          break;
        case "auth/weak-password":
          errorTitle = "Weak Password";
          errorMessage =
            "The password is too weak. Please choose a stronger password (at least 6 characters).";
          break;
        case "auth/network-request-failed":
          errorTitle = "Network Error";
          errorMessage =
            "Network error. Please check your internet connection and try again.";
          break;
        case "auth/too-many-requests":
          errorTitle = "Too Many Attempts";
          errorMessage =
            "Too many failed attempts. Please wait a moment and try again.";
          break;
        default:
          if (error.message.includes("Device")) {
            errorTitle = "Device Security Error";
            errorMessage = error.message;
          } else {
            errorMessage =
              error.message ||
              "An unexpected error occurred. Please try again.";
          }
      }

      Alert.alert(errorTitle, errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleRetryDeviceCheck = async () => {
    const isAvailable = await checkDeviceSecurity();
    if (!isAvailable) {
      Alert.alert(
        "Device Still Registered",
        "This device is still registered to another user. Please contact the administrator if you believe this is an error.",
        [{ text: "OK" }]
      );
    }
  };

  // Show device check loading
  if (deviceCheckLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <View style={styles.loadingContainer}>
          {Platform.OS !== "web" && (
            <Image
              source={require("../assets/images/kcc.png")}
              style={styles.loadingLogo}
            />
          )}
          <ActivityIndicator
            size="large"
            color="#408EE0"
            style={styles.loadingSpinner}
          />
          <Text style={styles.loadingTitle}>Checking Device Security</Text>
          <Text style={styles.loadingSubtitle}>
            Verifying device registration status...
          </Text>

          {networkError && (
            <Text style={styles.networkWarning}>
              ⚠️ Network connectivity issues detected
            </Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // ENHANCED: Device blocked screen to prevent multiple registrations per device
  if (deviceBlocked) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <ScrollView contentContainerStyle={styles.blockedContainer}>
          <View style={styles.blockedContent}>
            <Ionicons name="shield-outline" size={scale(80)} color="#EF4444" />
            <Text style={styles.blockedTitle}>Device Already Registered</Text>
            <Text style={styles.blockedMessage}>
              This device is already registered to:
            </Text>
            <View style={styles.registeredUserInfo}>
              <Text style={styles.registeredUserName}>
                {registeredUserInfo?.name}
              </Text>
              <Text style={styles.registeredUserEmail}>
                {registeredUserInfo?.email}
              </Text>
            </View>
            <Text style={styles.blockedDescription}>
              <Text style={styles.boldText}>Security Policy:</Text> Each device
              can only be registered to ONE account to ensure security and
              prevent unauthorized access.
            </Text>
            <Text style={styles.blockedInstructions}>
              <Text style={styles.boldText}>What you can do:</Text>
              {"\n"}• Use a different device to create your account
              {"\n"}• Contact the administrator if this is your device
              {"\n"}• If you already have an account, try logging in instead
            </Text>

            <View style={styles.blockedActions}>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRetryDeviceCheck}
              >
                <Ionicons
                  name="refresh-outline"
                  size={scale(20)}
                  color="#408EE0"
                />
                <Text style={styles.retryButtonText}>Check Again</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.loginButton}
                onPress={() => {
                  // Sign out first, then reset navigation to root
                  auth
                    .signOut()
                    .then(() => {
                      navigation.reset({
                        index: 0,
                        routes: [{ name: "Login" }],
                      });
                    })
                    .catch((error: unknown) => {
                      console.error("Error signing out:", error);
                      navigation.reset({
                        index: 0,
                        routes: [{ name: "Login" }],
                      });
                    });
                }}
              >
                <Ionicons
                  name="log-in-outline"
                  size={scale(20)}
                  color="#FFFFFF"
                />
                <Text style={styles.loginButtonText}>Go to Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const renderFormField = (
    label: string,
    value: string,
    onChangeText: (text: string) => void,
    placeholder: string,
    keyboardType: "default" | "email-address" | "numeric" = "default",
    secureTextEntry?: boolean,
    showPasswordToggle?: boolean,
    onTogglePassword?: () => void,
    style?: any
  ) => (
    <View style={[styles.inputGroup, style]}>
      <Text style={styles.inputLabel}>{label}</Text>
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.textInput}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor="#9CA3AF"
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          editable={!loading}
          autoCapitalize={keyboardType === "email-address" ? "none" : "words"}
        />
        {showPasswordToggle && (
          <TouchableOpacity
            style={styles.eyeButton}
            onPress={onTogglePassword}
            disabled={loading}
          >
            <Ionicons
              name={secureTextEntry ? "eye-off-outline" : "eye-outline"}
              size={scale(20)}
              color="#6B7280"
            />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );

  const handleNextStep = () => {
    if (currentStep === "role") {
      if (!selectedRole) {
        setRoleError("Please select your role to continue");
        return;
      }
      setRoleError(null);
      setCurrentStep("personal");
    } else if (currentStep === "personal") {
      if (!firstName.trim() || !lastName.trim() || !email.trim()) {
        Alert.alert(
          "Missing Information",
          "Please fill in all personal information fields"
        );
        return;
      }
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        Alert.alert("Invalid Email", "Please enter a valid email address");
        return;
      }
      setCurrentStep(selectedRole === "student" ? "academic" : "security");
    } else if (currentStep === "academic") {
      if (!studentId.trim() || !department || !course || !year || !section) {
        Alert.alert(
          "Missing Information",
          "Please fill in all academic information fields"
        );
        return;
      }
      setCurrentStep("security");
    } else if (currentStep === "security") {
      if (password.length < 6 || password !== confirmPassword) {
        Alert.alert(
          "Invalid Password",
          "Password must be at least 6 characters and match confirmation"
        );
        return;
      }
      setCurrentStep("review");
    }
  };

  const handlePreviousStep = () => {
    if (currentStep === "personal") {
      setCurrentStep("role");
    } else if (currentStep === "academic") {
      setCurrentStep("personal");
    } else if (currentStep === "security") {
      setCurrentStep(selectedRole === "student" ? "academic" : "personal");
    } else if (currentStep === "review") {
      setCurrentStep("security");
    }
  };

  const renderRoleSelection = () => (
    <View style={styles.stepContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Select Your Role</Text>
        <Text style={styles.stepSubtitle}>
          Choose your account type to get started
        </Text>
      </View>

      <View style={styles.roleCardsContainer}>
        {/* Student Role Card */}
        <TouchableOpacity
          style={[
            styles.roleCard,
            selectedRole === "student" && styles.roleCardSelected,
          ]}
          onPress={() => {
            setSelectedRole("student");
            setRoleError(null);
          }}
          activeOpacity={0.7}
        >
          <View
            style={[
              styles.roleIconContainer,
              selectedRole === "student" && styles.roleIconContainerSelected,
            ]}
          >
            <Ionicons
              name="school-outline"
              size={scale(40)}
              color={selectedRole === "student" ? "#FFFFFF" : "#408EE0"}
            />
          </View>
          <Text
            style={[
              styles.roleCardTitle,
              selectedRole === "student" && styles.roleCardTitleSelected,
            ]}
          >
            Student
          </Text>
          <Text
            style={[
              styles.roleCardDescription,
              selectedRole === "student" && styles.roleCardDescriptionSelected,
            ]}
          >
            Access student portal and features
          </Text>
          {selectedRole === "student" && (
            <View style={styles.roleCheckmark}>
              <Ionicons
                name="checkmark-circle"
                size={scale(24)}
                color="#10B981"
              />
            </View>
          )}
        </TouchableOpacity>

        {/* Admin Role Card */}
        <TouchableOpacity
          style={[
            styles.roleCard,
            selectedRole === "admin" && styles.roleCardSelected,
          ]}
          onPress={() => {
            setSelectedRole("admin");
            setRoleError(null);
          }}
          activeOpacity={0.7}
        >
          <View
            style={[
              styles.roleIconContainer,
              selectedRole === "admin" && styles.roleIconContainerSelected,
            ]}
          >
            <Ionicons
              name="shield-outline"
              size={scale(40)}
              color={selectedRole === "admin" ? "#FFFFFF" : "#408EE0"}
            />
          </View>
          <Text
            style={[
              styles.roleCardTitle,
              selectedRole === "admin" && styles.roleCardTitleSelected,
            ]}
          >
            Administrator
          </Text>
          <Text
            style={[
              styles.roleCardDescription,
              selectedRole === "admin" && styles.roleCardDescriptionSelected,
            ]}
          >
            Access admin dashboard and controls
          </Text>
          {selectedRole === "admin" && (
            <View style={styles.roleCheckmark}>
              <Ionicons
                name="checkmark-circle"
                size={scale(24)}
                color="#10B981"
              />
            </View>
          )}
        </TouchableOpacity>
      </View>

      {roleError && (
        <View style={styles.errorBanner}>
          <Ionicons
            name="alert-circle-outline"
            size={scale(20)}
            color="#EF4444"
          />
          <Text style={styles.errorText}>{roleError}</Text>
        </View>
      )}

      <View style={styles.roleInfo}>
        <Ionicons
          name="information-circle-outline"
          size={scale(20)}
          color="#408EE0"
        />
        <Text style={styles.roleInfoText}>
          Your role determines which features and data you can access. You
          cannot change this after registration.
        </Text>
      </View>
    </View>
  );

  const renderPersonalInfo = () => (
    <View style={styles.stepContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Personal Information</Text>
        <Text style={styles.stepSubtitle}>Tell us about yourself</Text>
      </View>

      <View style={styles.sectionHeader}>
        <Ionicons name="person-outline" size={scale(20)} color="#408EE0" />
        <Text style={styles.sectionTitle}>Name</Text>
      </View>

      <View style={styles.nameRowContainer}>
        <View style={styles.nameFieldContainer}>
          {renderFormField(
            "First Name",
            firstName,
            setFirstName,
            "First name",
            "default",
            false,
            false,
            undefined,
            styles.nameFieldInput
          )}
        </View>
        <View style={styles.nameFieldContainer}>
          {renderFormField(
            "Middle Name",
            middleName,
            setMiddleName,
            "Middle name",
            "default",
            false,
            false,
            undefined,
            styles.nameFieldInput
          )}
        </View>
        <View style={styles.nameFieldContainer}>
          {renderFormField(
            "Last Name",
            lastName,
            setLastName,
            "Last name",
            "default",
            false,
            false,
            undefined,
            styles.nameFieldInput
          )}
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Ionicons name="mail-outline" size={scale(20)} color="#408EE0" />
        <Text style={styles.sectionTitle}>Contact Information</Text>
      </View>

      {renderFormField(
        "Email Address",
        email,
        setEmail,
        "Enter your email address",
        "email-address"
      )}
    </View>
  );

  const renderAcademicInfo = () => (
    <View style={styles.stepContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Academic Information</Text>
        <Text style={styles.stepSubtitle}>Complete your academic details</Text>
      </View>

      <View style={styles.sectionHeader}>
        <Ionicons name="school-outline" size={scale(20)} color="#408EE0" />
        <Text style={styles.sectionTitle}>Academic Details</Text>
      </View>

      {renderFormField(
        "Student ID",
        studentId,
        setStudentId,
        "Enter your student ID"
      )}

      <CustomDropdown
        label="Department"
        value={department}
        items={departmentItems}
        placeholder="Select your department"
        onSelect={setDepartment}
        disabled={loading || networkError}
      />

      <CustomDropdown
        label="Course"
        value={course}
        items={courseItems}
        placeholder="Select your course"
        onSelect={setCourse}
        disabled={loading || networkError}
      />

      <CustomDropdown
        label="Year Level"
        value={year}
        items={yearItems}
        placeholder="Year"
        onSelect={setYear}
        disabled={loading}
      />

      {renderFormField(
        "Section",
        section ?? "",
        setSection,
        "Enter section (e.g., A, B, C)"
      )}
    </View>
  );

  const renderSecurityInfo = () => (
    <View style={styles.stepContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Account Security</Text>
        <Text style={styles.stepSubtitle}>Create a secure password</Text>
      </View>

      <View style={styles.sectionHeader}>
        <Ionicons name="lock-closed-outline" size={scale(20)} color="#408EE0" />
        <Text style={styles.sectionTitle}>Password</Text>
      </View>

      {renderFormField(
        "Password",
        password,
        setPassword,
        "Enter your password",
        "default",
        !showPassword,
        true,
        () => setShowPassword(!showPassword)
      )}

      {renderFormField(
        "Confirm Password",
        confirmPassword,
        setConfirmPassword,
        "Confirm your password",
        "default",
        !showConfirmPassword,
        true,
        () => setShowConfirmPassword(!showConfirmPassword)
      )}

      <View style={styles.passwordRequirements}>
        <View style={styles.requirementItem}>
          <Ionicons
            name={
              password.length >= 6
                ? "checkmark-circle-outline"
                : "ellipse-outline"
            }
            size={scale(16)}
            color={password.length >= 6 ? "#10B981" : "#D1D5DB"}
          />
          <Text
            style={[
              styles.requirementText,
              password.length >= 6 && styles.requirementTextMet,
            ]}
          >
            At least 6 characters
          </Text>
        </View>
        <View style={styles.requirementItem}>
          <Ionicons
            name={
              password === confirmPassword && password.length > 0
                ? "checkmark-circle-outline"
                : "ellipse-outline"
            }
            size={scale(16)}
            color={
              password === confirmPassword && password.length > 0
                ? "#10B981"
                : "#D1D5DB"
            }
          />
          <Text
            style={[
              styles.requirementText,
              password === confirmPassword &&
                password.length > 0 &&
                styles.requirementTextMet,
            ]}
          >
            Passwords match
          </Text>
        </View>
      </View>

      {biometricSupported && (
        <View style={styles.biometricNotice}>
          <Ionicons
            name={
              biometricType === "Face ID"
                ? "scan-outline"
                : "finger-print-outline"
            }
            size={scale(20)}
            color="#7C3AED"
          />
          <View style={styles.biometricNoticeContent}>
            <Text style={styles.biometricNoticeTitle}>
              Enhanced Security Available
            </Text>
            <Text style={styles.biometricNoticeText}>
              {biometricType} will be set up after registration for secure
              access
            </Text>
          </View>
        </View>
      )}
    </View>
  );

  const renderReview = () => (
    <View style={styles.stepContainer}>
      <View style={styles.stepHeader}>
        <Text style={styles.stepTitle}>Review Your Information</Text>
        <Text style={styles.stepSubtitle}>
          Please verify all details before submitting
        </Text>
      </View>

      <View style={styles.reviewCard}>
        <View style={styles.reviewSection}>
          <Text style={styles.reviewSectionTitle}>Role</Text>
          <Text style={styles.reviewValue}>
            {selectedRole === "student" ? "Student" : "Administrator"}
          </Text>
        </View>

        <View style={styles.reviewDivider} />

        <View style={styles.reviewSection}>
          <Text style={styles.reviewSectionTitle}>Personal Information</Text>
          <Text style={styles.reviewValue}>{getFullName()}</Text>
          <Text style={styles.reviewValue}>{email}</Text>
        </View>

        {selectedRole === "student" && (
          <>
            <View style={styles.reviewDivider} />
            <View style={styles.reviewSection}>
              <Text style={styles.reviewSectionTitle}>
                Academic Information
              </Text>
              <Text style={styles.reviewValue}>Student ID: {studentId}</Text>
              <Text style={styles.reviewValue}>Department: {department}</Text>
              <Text style={styles.reviewValue}>Course: {course}</Text>
              <Text style={styles.reviewValue}>Year: {year}</Text>
              <Text style={styles.reviewValue}>Section: {section}</Text>
            </View>
          </>
        )}

        <View style={styles.reviewDivider} />

        <View style={styles.reviewSection}>
          <Text style={styles.reviewSectionTitle}>Security</Text>
          <Text style={styles.reviewValue}>
            Password: {"•".repeat(password.length)}
          </Text>
          <Text style={styles.reviewNote}>
            This device will be registered to your account
          </Text>
        </View>
      </View>

      <View style={styles.reviewWarning}>
        <Ionicons
          name="alert-circle-outline"
          size={scale(20)}
          color="#F59E0B"
        />
        <Text style={styles.reviewWarningText}>
          Please review all information carefully. You cannot change your role
          after registration.
        </Text>
      </View>
    </View>
  );

  const renderStepIndicator = () => {
    const steps: SignUpStep[] =
      selectedRole === "student"
        ? ["role", "personal", "academic", "security", "review"]
        : ["role", "personal", "security", "review"];

    const currentStepIndex = steps.indexOf(currentStep);
    const totalSteps = steps.length;

    return (
      <View style={styles.stepIndicatorContainer}>
        <View style={styles.stepIndicatorBar}>
          <View
            style={[
              styles.stepIndicatorProgress,
              { width: `${((currentStepIndex + 1) / totalSteps) * 100}%` },
            ]}
          />
        </View>
        <Text style={styles.stepIndicatorText}>
          Step {currentStepIndex + 1} of {totalSteps}
        </Text>
      </View>
    );
  };

  // Show device check loading
  if (deviceCheckLoading) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <View style={styles.loadingContainer}>
          {Platform.OS !== "web" && (
            <Image
              source={require("../assets/images/kcc.png")}
              style={styles.loadingLogo}
            />
          )}
          <ActivityIndicator
            size="large"
            color="#408EE0"
            style={styles.loadingSpinner}
          />
          <Text style={styles.loadingTitle}>Checking Device Security</Text>
          <Text style={styles.loadingSubtitle}>
            Verifying device registration status...
          </Text>

          {networkError && (
            <Text style={styles.networkWarning}>
              ⚠️ Network connectivity issues detected
            </Text>
          )}
        </View>
      </SafeAreaView>
    );
  }

  // ENHANCED: Device blocked screen to prevent multiple registrations per device
  if (deviceBlocked) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />
        <ScrollView contentContainerStyle={styles.blockedContainer}>
          <View style={styles.blockedContent}>
            <Ionicons name="shield-outline" size={scale(80)} color="#EF4444" />
            <Text style={styles.blockedTitle}>Device Already Registered</Text>
            <Text style={styles.blockedMessage}>
              This device is already registered to:
            </Text>
            <View style={styles.registeredUserInfo}>
              <Text style={styles.registeredUserName}>
                {registeredUserInfo?.name}
              </Text>
              <Text style={styles.registeredUserEmail}>
                {registeredUserInfo?.email}
              </Text>
            </View>
            <Text style={styles.blockedDescription}>
              <Text style={styles.boldText}>Security Policy:</Text> Each device
              can only be registered to ONE account to ensure security and
              prevent unauthorized access.
            </Text>
            <Text style={styles.blockedInstructions}>
              <Text style={styles.boldText}>What you can do:</Text>
              {"\n"}• Use a different device to create your account
              {"\n"}• Contact the administrator if this is your device
              {"\n"}• If you already have an account, try logging in instead
            </Text>

            <View style={styles.blockedActions}>
              <TouchableOpacity
                style={styles.retryButton}
                onPress={handleRetryDeviceCheck}
              >
                <Ionicons
                  name="refresh-outline"
                  size={scale(20)}
                  color="#408EE0"
                />
                <Text style={styles.retryButtonText}>Check Again</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.loginButton}
                onPress={() => {
                  auth
                    .signOut()
                    .then(() => {
                      navigation.reset({
                        index: 0,
                        routes: [{ name: "Login" }],
                      });
                    })
                    .catch((error: unknown) => {
                      console.error("Error signing out:", error);
                      navigation.reset({
                        index: 0,
                        routes: [{ name: "Login" }],
                      });
                    });
                }}
              >
                <Ionicons
                  name="log-in-outline"
                  size={scale(20)}
                  color="#FFFFFF"
                />
                <Text style={styles.loginButtonText}>Go to Login</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={isIOS ? "padding" : "height"}
        keyboardVerticalOffset={isIOS ? 0 : 20}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          bounces={false}
        >
          {/* Header Section */}
          <View style={styles.headerSection}>
            <Image
              source={require("../assets/images/kcc.png")}
              style={styles.logo}
              accessibilityLabel="SSAO Logo"
            />
            <Text style={styles.welcomeTitle}>Create Account</Text>
            <Text style={styles.welcomeSubtitle}>Join the SSAO community</Text>
          </View>

          {renderStepIndicator()}

          <View style={styles.mainCard}>
            {currentStep === "role" && renderRoleSelection()}
            {currentStep === "personal" && renderPersonalInfo()}
            {currentStep === "academic" && renderAcademicInfo()}
            {currentStep === "security" && renderSecurityInfo()}
            {currentStep === "review" && renderReview()}
          </View>

          <View style={styles.navigationContainer}>
            {currentStep !== "role" && (
              <TouchableOpacity
                style={styles.secondaryButton}
                onPress={handlePreviousStep}
                disabled={loading}
              >
                <Ionicons
                  name="chevron-back-outline"
                  size={scale(20)}
                  color="#408EE0"
                />
                <Text style={styles.secondaryButtonText}>Back</Text>
              </TouchableOpacity>
            )}

            {currentStep !== "review" ? (
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  (loading || networkError) && styles.primaryButtonDisabled,
                ]}
                onPress={handleNextStep}
                disabled={loading || networkError}
              >
                <Text style={styles.primaryButtonText}>Next</Text>
                <Ionicons
                  name="chevron-forward-outline"
                  size={scale(20)}
                  color="#FFFFFF"
                />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[
                  styles.primaryButton,
                  (loading || networkError) && styles.primaryButtonDisabled,
                ]}
                onPress={handleSignUp}
                disabled={loading || networkError}
              >
                {loading ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>
                      Creating Account...
                    </Text>
                  </>
                ) : (
                  <>
                    <Ionicons
                      name="person-add-outline"
                      size={scale(20)}
                      color="#FFFFFF"
                    />
                    <Text style={styles.primaryButtonText}>Create Account</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>

          {/* Sign In Link */}
          <View style={styles.signInContainer}>
            <Text style={styles.signInPrompt}>Already have an account? </Text>
            <TouchableOpacity
              onPress={() => {
                auth
                  .signOut()
                  .then(() => {
                    navigation.navigate("Login");
                  })
                  .catch(() => {
                    console.error("Error signing out:");
                    navigation.navigate("Login");
                  });
              }}
              disabled={loading}
            >
              <Text style={styles.signInLink}>Sign In</Text>
            </TouchableOpacity>
          </View>

          {/* Footer Section */}
          <View style={styles.footerSection}>
            <View style={styles.footerLogos}>
              <Image
                source={require("../assets/images/cba.png")}
                style={styles.footerLogo}
                accessibilityLabel="College of Business Administration"
              />
              <Image
                source={require("../assets/images/ceas.png")}
                style={styles.footerLogo}
                accessibilityLabel="College of Education, Arts and Sciences"
              />
              <Image
                source={require("../assets/images/ccj.png")}
                style={styles.footerLogo}
                accessibilityLabel="College of Criminal Justice"
              />
            </View>

            <View style={styles.versionInfo}>
              <Text style={styles.versionText}>
                Supreme Students Affairs Organizations
              </Text>
              <Text style={styles.copyrightText}>
                © 2025 Kabankalan Catholic College Inc.
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: verticalScale(40),
    ...Platform.select({
      web: {
        minHeight: "100vh" as any,
      },
    }),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: scale(20),
  },
  loadingLogo: {
    width: scale(100),
    height: scale(100),
    resizeMode: "contain",
    marginBottom: verticalScale(20),
  },
  loadingSpinner: {
    marginVertical: verticalScale(20),
  },
  loadingTitle: {
    fontSize: scale(20),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: verticalScale(8),
    textAlign: "center",
  },
  loadingSubtitle: {
    fontSize: scale(14),
    color: "#6B7280",
    textAlign: "center",
  },
  biometricIndicator: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: verticalScale(12),
    backgroundColor: "#F0FDF4",
    paddingHorizontal: scale(12),
    paddingVertical: verticalScale(8),
    borderRadius: scale(8),
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  biometricText: {
    fontSize: scale(12),
    color: "#059669",
    marginLeft: scale(6),
    fontWeight: isIOS ? "500" : "500",
  },
  networkWarning: {
    fontSize: scale(12),
    color: "#F59E0B",
    textAlign: "center",
    marginTop: verticalScale(8),
  },
  networkWarningBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF3C7",
    marginHorizontal: scale(20),
    marginBottom: verticalScale(16),
    paddingHorizontal: scale(16),
    paddingVertical: verticalScale(12),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#FCD34D",
  },
  networkWarningText: {
    fontSize: scale(14),
    color: "#92400E",
    marginLeft: scale(8),
    flex: 1,
  },
  blockedContainer: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: scale(20),
  },
  blockedContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(20),
    padding: scale(24),
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#FEE2E2",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.1,
        shadowRadius: 24,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  blockedTitle: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#EF4444",
    marginTop: verticalScale(16),
    marginBottom: verticalScale(8),
    textAlign: "center",
  },
  blockedMessage: {
    fontSize: scale(16),
    color: "#6B7280",
    textAlign: "center",
    marginBottom: verticalScale(16),
  },
  registeredUserInfo: {
    backgroundColor: "#FEF2F2",
    borderRadius: scale(12),
    padding: scale(16),
    marginBottom: verticalScale(20),
    borderWidth: 1,
    borderColor: "#FECACA",
    width: "100%",
  },
  registeredUserName: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#DC2626",
    textAlign: "center",
    marginBottom: verticalScale(4),
  },
  registeredUserEmail: {
    fontSize: scale(14),
    color: "#7F1D1D",
    textAlign: "center",
  },
  blockedDescription: {
    fontSize: scale(14),
    color: "#374151",
    textAlign: "center",
    lineHeight: scale(20),
    marginBottom: verticalScale(16),
  },
  blockedInstructions: {
    fontSize: scale(14),
    color: "#374151",
    textAlign: "left",
    lineHeight: scale(20),
    marginBottom: verticalScale(24),
  },
  boldText: {
    fontWeight: isIOS ? "600" : "bold",
  },
  blockedActions: {
    flexDirection: "row",
    gap: scale(12),
    width: "100%",
  },
  retryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: verticalScale(12),
    paddingHorizontal: scale(16),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#408EE0",
    backgroundColor: "#FFFFFF",
    gap: scale(8),
  },
  retryButtonText: {
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#408EE0",
  },
  loginButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: verticalScale(12),
    paddingHorizontal: scale(16),
    borderRadius: scale(12),
    backgroundColor: "#408EE0",
    gap: scale(8),
  },
  loginButtonText: {
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
  headerSection: {
    alignItems: "center",
    marginBottom: verticalScale(24),
    paddingTop: verticalScale(20),
    paddingHorizontal: scale(20),
  },
  logo: {
    width: scale(100),
    height: scale(100),
    resizeMode: "contain",
    marginBottom: verticalScale(20),
  },
  welcomeTitle: {
    fontSize: scale(28),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: verticalScale(8),
    textAlign: "center",
  },
  welcomeSubtitle: {
    fontSize: scale(16),
    color: "#6B7280",
    textAlign: "center",
    marginBottom: verticalScale(20),
    lineHeight: scale(22),
  },
  securityBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    paddingHorizontal: scale(16),
    paddingVertical: verticalScale(10),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#BBF7D0",
    marginBottom: verticalScale(8),
  },
  securityBadgeError: {
    backgroundColor: "#FEF2F2",
    borderColor: "#FECACA",
  },
  securityBadgeWarning: {
    backgroundColor: "#FEF3C7",
    borderColor: "#FCD34D",
  },
  securityText: {
    fontSize: scale(13),
    color: "#D97706",
    fontWeight: isIOS ? "500" : "500",
    marginLeft: scale(8),
  },
  securityTextError: {
    color: "#DC2626",
  },
  securityTextWarning: {
    color: "#92400E",
  },
  biometricBadge: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FAF5FF",
    paddingHorizontal: scale(16),
    paddingVertical: verticalScale(10),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#DDD6FE",
  },
  biometricBadgeText: {
    fontSize: scale(13),
    color: "#7C3AED",
    fontWeight: isIOS ? "500" : "500",
    marginLeft: scale(8),
  },
  biometricNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FAF5FF",
    padding: scale(16),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#DDD6FE",
    marginTop: verticalScale(12),
  },
  biometricNoticeContent: {
    flex: 1,
    marginLeft: scale(12),
  },
  biometricNoticeTitle: {
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#7C3AED",
    marginBottom: verticalScale(4),
  },
  biometricNoticeText: {
    fontSize: scale(12),
    color: "#5B21B6",
    lineHeight: scale(16),
  },
  mainCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: scale(20),
    borderRadius: scale(20),
    padding: scale(24),
    marginBottom: verticalScale(24),
    borderWidth: 1,
    borderColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.1,
        shadowRadius: 24,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: verticalScale(16),
    paddingBottom: verticalScale(8),
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  sectionTitle: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginLeft: scale(8),
  },
  sectionSpacer: {
    marginTop: verticalScale(24),
  },
  nameRowContainer: {
    flexDirection: "row",
    gap: scale(12),
    marginBottom: verticalScale(8),
  },
  nameFieldContainer: {
    flex: 1,
  },
  nameFieldInput: {
    marginBottom: 0,
  },
  academicRowContainer: {
    flexDirection: "row",
    gap: scale(12),
  },
  academicFieldContainer: {
    flex: 1,
  },
  inputGroup: {
    marginBottom: verticalScale(20),
  },
  inputLabel: {
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginBottom: verticalScale(8),
  },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: "#D1D5DB",
    borderRadius: scale(12),
    backgroundColor: "#FAFAFA",
    paddingHorizontal: scale(16),
    paddingVertical: verticalScale(16),
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  textInput: {
    flex: 1,
    fontSize: scale(16),
    color: "#1F2937",
    fontWeight: isIOS ? "400" : "normal",
  },
  eyeButton: {
    padding: scale(4),
    marginLeft: scale(8),
  },
  dropdownContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1.5,
    borderRadius: scale(12),
    paddingHorizontal: scale(16),
    paddingVertical: verticalScale(16),
    backgroundColor: "#FAFAFA",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  dropdownContainerEnabled: {
    borderColor: "#D1D5DB",
  },
  dropdownContainerDisabled: {
    borderColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  dropdownText: {
    fontSize: scale(16),
    color: "#1F2937",
    flex: 1,
  },
  dropdownPlaceholder: {
    color: "#9CA3AF",
  },
  dropdownTextDisabled: {
    color: "#6B7280",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    flex: 1,
  },
  modalContainer: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: scale(20),
    borderTopRightRadius: scale(20),
    maxHeight: "70%",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: scale(20),
    paddingVertical: verticalScale(16),
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
  },
  modalTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
  },
  modalCloseButton: {
    padding: scale(4),
  },
  modalList: {
    maxHeight: verticalScale(300),
  },
  modalItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: scale(20),
    paddingVertical: verticalScale(16),
    borderBottomWidth: 1,
    borderBottomColor: "#F3F4F6",
  },
  modalItemSelected: {
    backgroundColor: "#EBF8FF",
  },
  modalItemText: {
    fontSize: scale(16),
    color: "#374151",
    flex: 1,
  },
  modalItemTextSelected: {
    color: "#408EE0",
    fontWeight: isIOS ? "600" : "bold",
  },
  signUpButton: {
    backgroundColor: "#408EE0",
    paddingVertical: verticalScale(18),
    borderRadius: scale(12),
    alignItems: "center",
    marginTop: verticalScale(16),
    marginBottom: verticalScale(20),
    ...Platform.select({
      ios: {
        shadowColor: "#408EE0",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  signUpButtonDisabled: {
    backgroundColor: "#9CA3AF",
    ...Platform.select({
      ios: {
        shadowOpacity: 0.1,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  signUpButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  signUpButtonText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(16),
  },
  loadingButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  loadingButtonText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(15),
  },
  signInContainer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: verticalScale(16),
  },
  signInPrompt: {
    color: "#6B7280",
    fontSize: scale(14),
  },
  signInLink: {
    color: "#408EE0",
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
  },
  footerSection: {
    alignItems: "center",
    paddingHorizontal: scale(20),
  },
  footerLogos: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    marginBottom: verticalScale(20),
  },
  footerLogo: {
    width: scale(48),
    height: scale(48),
    resizeMode: "contain",
  },
  versionInfo: {
    alignItems: "center",
    paddingTop: verticalScale(16),
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  versionText: {
    fontSize: scale(12),
    color: "#9CA3AF",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: verticalScale(4),
    textAlign: "center",
  },
  copyrightText: {
    fontSize: scale(10),
    color: "#9CA3AF",
    textAlign: "center",
  },

  stepContainer: {
    paddingVertical: verticalScale(8),
  },
  stepHeader: {
    marginBottom: verticalScale(24),
  },
  stepTitle: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: verticalScale(8),
  },
  stepSubtitle: {
    fontSize: scale(14),
    color: "#6B7280",
    lineHeight: scale(20),
  },
  stepIndicatorContainer: {
    paddingHorizontal: scale(20),
    marginBottom: verticalScale(24),
  },
  stepIndicatorBar: {
    height: scale(4),
    backgroundColor: "#E5E7EB",
    borderRadius: scale(2),
    overflow: "hidden",
    marginBottom: verticalScale(8),
  },
  stepIndicatorProgress: {
    height: "100%",
    backgroundColor: "#408EE0",
    borderRadius: scale(2),
  },
  stepIndicatorText: {
    fontSize: scale(12),
    color: "#6B7280",
    textAlign: "center",
  },
  roleCardsContainer: {
    flexDirection: "row",
    gap: scale(16),
    marginBottom: verticalScale(24),
  },
  roleCard: {
    flex: 1,
    backgroundColor: "#FFFFFF",
    borderRadius: scale(16),
    padding: scale(20),
    borderWidth: 2,
    borderColor: "#E5E7EB",
    alignItems: "center",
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
  roleCardSelected: {
    borderColor: "#408EE0",
    backgroundColor: "#F0F9FF",
  },
  roleIconContainer: {
    width: scale(60),
    height: scale(60),
    borderRadius: scale(30),
    backgroundColor: "#F3F4F6",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: verticalScale(12),
  },
  roleIconContainerSelected: {
    backgroundColor: "#408EE0",
  },
  roleCardTitle: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: verticalScale(8),
  },
  roleCardTitleSelected: {
    color: "#408EE0",
  },
  roleCardDescription: {
    fontSize: scale(12),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: scale(16),
  },
  roleCardDescriptionSelected: {
    color: "#408EE0",
  },
  roleCheckmark: {
    position: "absolute",
    top: scale(8),
    right: scale(8),
  },
  roleInfo: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#F0F9FF",
    padding: scale(16),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#BAE6FD",
    gap: scale(12),
  },
  roleInfoText: {
    fontSize: scale(12),
    color: "#0369A1",
    flex: 1,
    lineHeight: scale(16),
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FEF2F2",
    padding: scale(16),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#FECACA",
    gap: scale(12),
    marginBottom: verticalScale(16),
  },
  errorText: {
    fontSize: scale(14),
    color: "#DC2626",
    flex: 1,
  },
  passwordRequirements: {
    backgroundColor: "#F9FAFB",
    padding: scale(16),
    borderRadius: scale(12),
    marginTop: verticalScale(16),
    gap: verticalScale(12),
  },
  requirementItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  requirementText: {
    fontSize: scale(13),
    color: "#6B7280",
  },
  requirementTextMet: {
    color: "#10B981",
    fontWeight: isIOS ? "500" : "500",
  },
  reviewCard: {
    backgroundColor: "#F9FAFB",
    borderRadius: scale(16),
    padding: scale(20),
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: verticalScale(20),
  },
  reviewSection: {
    marginBottom: verticalScale(12),
  },
  reviewSectionTitle: {
    fontSize: scale(12),
    fontWeight: isIOS ? "600" : "bold",
    color: "#6B7280",
    textTransform: "uppercase",
    marginBottom: verticalScale(8),
    letterSpacing: 0.5,
  },
  reviewValue: {
    fontSize: scale(14),
    color: "#1F2937",
    marginBottom: verticalScale(4),
    fontWeight: isIOS ? "500" : "500",
  },
  reviewNote: {
    fontSize: scale(12),
    color: "#9CA3AF",
    marginTop: verticalScale(4),
    fontStyle: "italic",
  },
  reviewDivider: {
    height: 1,
    backgroundColor: "#E5E7EB",
    marginVertical: verticalScale(16),
  },
  reviewWarning: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFFBEB",
    padding: scale(16),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#FCD34D",
    gap: scale(12),
    marginBottom: verticalScale(20),
  },
  reviewWarningText: {
    fontSize: scale(13),
    color: "#92400E",
    flex: 1,
    lineHeight: scale(18),
  },
  navigationContainer: {
    flexDirection: "row",
    gap: scale(12),
    paddingHorizontal: scale(20),
    marginBottom: verticalScale(20),
  },
  primaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#408EE0",
    paddingVertical: verticalScale(16),
    borderRadius: scale(12),
    gap: scale(8),
    ...Platform.select({
      ios: {
        shadowColor: "#408EE0",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  primaryButtonDisabled: {
    backgroundColor: "#9CA3AF",
    ...Platform.select({
      ios: {
        shadowOpacity: 0.1,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(16),
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#FFFFFF",
    paddingVertical: verticalScale(16),
    paddingHorizontal: scale(20),
    borderRadius: scale(12),
    borderWidth: 1.5,
    borderColor: "#408EE0",
    gap: scale(8),
  },
  secondaryButtonText: {
    color: "#408EE0",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(16),
  },
});

export default SignUpScreen;
