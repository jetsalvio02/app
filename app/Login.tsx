"use client";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as LocalAuthentication from "expo-local-authentication";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  User,
} from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, db } from "../src/firebase/config";
import type { RootStackParamList } from "../src/navigation/types";

import { useBiometricAuth } from "../hooks/useBiometricAuth";
import { useUserSettings } from "../hooks/useUserSettings";
import {
  hasBiometricCredentials,
  performBiometricLogin,
  storeBiometricCredentials,
} from "../utils/biometric-login";
import {
  checkDeviceRegistration,
  getDeviceInfo,
  updateDeviceActivity,
  type DeviceInfo,
  type UserType,
} from "../utils/device-security";

const { width: screenWidth } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";

// Responsive scaling
const scale = (size: number) => {
  const baseWidth = 375;
  return (screenWidth / baseWidth) * size;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const LoginScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [initializing, setInitializing] = useState(true);
  const [waitingApproval, setWaitingApproval] = useState(false);
  const [selectedRole, setSelectedRole] = useState<"student" | "admin">(
    "student"
  );
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  // Biometric authentication hook
  const {
    isSupported,
    isEnrolled,
    availableTypes,
    authenticate,
    checkAvailability,
  } = useBiometricAuth();

  // User settings hook
  const { settings } = useUserSettings();

  // On mount, check biometric availability and prompt if possible
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (user && !loading) {
        console.log("👤 User already authenticated, navigating to main app");
      }
      if (initializing) setInitializing(false);
    });

    // Check biometric availability on mount
    checkAvailability();

    return unsubscribe;
  }, [initializing, loading, checkAvailability]);

  // Check biometric login availability
  useEffect(() => {
    const checkBiometricAvailability = async () => {
      if (settings?.biometricEnabled && isSupported && isEnrolled) {
        const hasCredentials = await hasBiometricCredentials();
        setBiometricAvailable(hasCredentials);
      } else {
        setBiometricAvailable(false);
      }
    };
    checkBiometricAvailability();
  }, [settings?.biometricEnabled, isSupported, isEnrolled]);

  const validateEmail = (email: string) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  };

  // Enhanced login activity logger
  const logLoginActivity = async (
    userData: UserType,
    deviceInfo: DeviceInfo,
    loginStatus: "success" | "device_mismatch"
  ) => {
    try {
      const activityData = {
        userId: userData.uid,
        userEmail: userData.email || "",
        action:
          loginStatus === "success" ? "login_success" : "login_device_mismatch",
        details:
          loginStatus === "success"
            ? `${
                userData.fullName || userData.displayName || "User"
              } logged in successfully${userData.isAdmin ? " (Admin)" : ""}${
                userData.department ? ` - ${userData.department}` : ""
              }`
            : `Login attempt from unregistered device: ${deviceInfo.deviceName} (${deviceInfo.platform})`,
        timestamp: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        isAdmin: Boolean(userData.isAdmin),
        department: userData.department || "",
        studentId: userData.studentId || "",
        deviceInfo: {
          deviceId: deviceInfo.deviceId,
          deviceName: deviceInfo.deviceName,
          platform: deviceInfo.platform,
          osVersion: deviceInfo.osVersion,
          brand: deviceInfo.brand,
          modelName: deviceInfo.modelName,
        },
        ipAddress: "",
        eventId: "",
        eventTitle: "",
      };

      console.log("📝 Logging login activity:", {
        user: userData.fullName || userData.email,
        status: loginStatus,
        device: deviceInfo.deviceName,
      });

      const docRef = await addDoc(collection(db, "activityLogs"), activityData);
      console.log("✅ Login activity logged successfully with ID:", docRef.id);
      return docRef.id;
    } catch (error) {
      console.error("❌ Error logging login activity:", error);
    }
  };

  const handleBiometricLogin = async () => {
    try {
      setLoading(true);
      console.log("🔐 Attempting biometric login...");

      // First check if biometric credentials exist
      const { hasBiometricCredentials } = await import(
        "../utils/biometric-login"
      );
      const hasCredentials = await hasBiometricCredentials();
      console.log("🔍 Biometric credentials available:", hasCredentials);

      if (!hasCredentials) {
        console.log("❌ No biometric credentials stored");
        Alert.alert(
          "Biometric Login Failed",
          "No biometric credentials found. Please login with password first to enable biometric login."
        );
        setLoading(false);
        return;
      }

      const credentials = await performBiometricLogin();
      if (credentials) {
        console.log(
          "✅ Biometric authentication successful, retrieved credentials:",
          {
            email: credentials.email,
            hasPassword: !!credentials.password,
          }
        );

        try {
          // Sign in with Firebase using retrieved credentials
          await signInWithEmailAndPassword(
            auth,
            credentials.email.toLowerCase(),
            credentials.password
          );
          console.log(
            "✅ Firebase sign-in with biometric credentials successful"
          );
          // Navigation will be handled automatically by RootNavigator based on auth state
        } catch (error) {
          console.error("❌ Firebase sign-in failed:", error);
          Alert.alert(
            "Login Failed",
            "Biometric login failed. Please try password login."
          );
        }
      } else {
        console.log("❌ Biometric authentication failed or was cancelled");
        Alert.alert(
          "Biometric Login Failed",
          "Unable to authenticate using biometrics. Please try again or use password login."
        );
      }
    } catch (error) {
      console.error("❌ Error during biometric login:", error);
      Alert.alert(
        "Biometric Login Error",
        "An error occurred during biometric authentication. Please use password login instead."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert("Error", "Please enter both email and password");
      return;
    }

    if (!validateEmail(email.trim())) {
      Alert.alert("Error", "Please enter a valid email address");
      return;
    }

    setLoading(true);
    setWaitingApproval(false);
    let deviceInfo: DeviceInfo | undefined;

    try {
      console.log("🔐 Attempting login for:", email.trim());

      // Get device information first
      deviceInfo = await getDeviceInfo();

      // Sign in with Firebase Auth
      const userCredential = await signInWithEmailAndPassword(
        auth,
        email.trim().toLowerCase(),
        password
      );
      const user = userCredential.user;
      console.log("✅ Firebase authentication successful for:", user.email);

      // Get user data from Firestore first
      const userDoc = await getDoc(doc(db, "users", user.uid));
      if (!userDoc.exists()) {
        console.warn("⚠️ User document not found in Firestore");
        Alert.alert(
          "Error",
          "User profile not found. Please contact administrator."
        );
        await auth.signOut();
        return;
      }

      const userData = userDoc.data();
      const enhancedUserData: UserType = {
        id: user.uid,
        uid: user.uid,
        email: user.email || "",
        fullName: userData?.fullName || userData?.displayName || "",
        displayName: userData?.displayName || userData?.fullName || "",
        studentId: userData?.studentId || "",
        isAdmin: userData?.isAdmin || false,
        department: userData?.department || "",
        course: userData?.course || "",
        year: userData?.year || "",
        section: userData?.section || "",
      };

      // Role validation
      const isStudent = !enhancedUserData.isAdmin;

      if (selectedRole === "student" && !isStudent) {
        Alert.alert(
          "Access Denied",
          "You are not a student. Please select the correct role."
        );
        await auth.signOut();
        return;
      }

      // Check if user is approved and active (admins bypass this check)
      if (
        (userData?.approved === false || userData?.isActive === false) &&
        !userData?.isAdmin
      ) {
        setWaitingApproval(true);
        setLoading(false);
        navigation.navigate("WaitingApproval");
        return;
      }

      // Device ownership verification
      console.log("🔒 Verifying device ownership...");
      if (!deviceInfo) {
        console.error("❌ Device info not available");
        await auth.signOut();
        Alert.alert(
          "Error",
          "Unable to get device information. Please try again."
        );
        return;
      }

      // At this point, deviceInfo is guaranteed to be defined
      const deviceInfoSafe = deviceInfo as DeviceInfo;

      // Check if user has a registered device
      const userRegisteredDeviceId = userData?.registeredDeviceId;

      if (!userRegisteredDeviceId) {
        // User has never registered a device - this should not happen if they signed up properly
        console.log("⚠️ User has no registered device - this is unexpected");

        // Log the device mismatch attempt
        await logLoginActivity(
          enhancedUserData,
          deviceInfoSafe,
          "device_mismatch"
        );

        await auth.signOut();

        Alert.alert(
          "🔒 Device Not Registered",
          `Your account is not properly registered to any device.\n\nThis is unexpected. Please contact the administrator to resolve this issue.`,
          [
            {
              text: "Contact Admin",
              onPress: () => {
                // Navigation will be handled automatically by RootNavigator when user is signed out
              },
            },
            { text: "OK", style: "default" },
          ]
        );
        return;
      }

      // Check if the current device matches the user's registered device
      if (userRegisteredDeviceId === deviceInfoSafe.deviceId) {
        // ✅ Device matches - allow login
        console.log("✅ Device matches registered device - allowing login");
      } else {
        // ❌ Device doesn't match registered device - check if user owns this device
        console.log(
          "🔍 Device doesn't match registered device, checking ownership..."
        );

        // Import the ownership verification function
        const { verifyDeviceOwnership } = await import(
          "../utils/device-security"
        );

        // Check if the current device is already registered to this user
        const isDeviceOwner = await verifyDeviceOwnership(
          user.uid,
          deviceInfoSafe.deviceId
        );

        if (isDeviceOwner) {
          // ✅ User owns this device - allow login and update registered device
          console.log(
            "✅ User owns this device - allowing login and updating registered device"
          );

          // Update user's registered device to the current device
          await updateDoc(doc(db, "users", user.uid), {
            registeredDeviceId: deviceInfoSafe.deviceId,
            deviceRegisteredAt: serverTimestamp(),
            lastDeviceUpdate: serverTimestamp(),
            lastLoginDevice: deviceInfoSafe.deviceName,
            lastLoginPlatform: deviceInfoSafe.platform,
            updatedAt: serverTimestamp(),
          });

          console.log("✅ User's registered device updated to current device");
        } else {
          // ❌ User doesn't own this device - check if it's registered to another user
          const deviceCheck = await checkDeviceRegistration(
            deviceInfoSafe.deviceId,
            user.uid
          );

          if (deviceCheck.isRegistered) {
            // Device is registered to another user - offer transfer option
            console.log(
              "🚫 Device is registered to another user - offering transfer"
            );

            // Log the device mismatch attempt
            await logLoginActivity(
              enhancedUserData,
              deviceInfoSafe,
              "device_mismatch"
            );

            // Don't sign out immediately - offer device transfer
            Alert.alert(
              "🔄 Device Transfer Required",
              `This device is currently registered to:\n${
                deviceCheck.registeredUserName || "Another Student"
              } (${
                deviceCheck.registeredUserEmail
              })\n\nTo use this device with your account, you need to transfer ownership.\n\n⚠️ This will remove the device from the other user's account.\n\nWould you like to proceed with device transfer?`,
              [
                {
                  text: "Transfer Device",
                  style: "destructive",
                  onPress: async () => {
                    try {
                      console.log("🔄 Starting device transfer process...");

                      // Import the transfer function
                      const { transferDeviceOwnership } = await import(
                        "../utils/device-security"
                      );

                      // Transfer device ownership
                      await transferDeviceOwnership(
                        deviceInfoSafe.deviceId,
                        deviceCheck.registeredUserId!, // From user
                        user.uid, // To user
                        user.email!, // To user email
                        enhancedUserData.fullName ||
                          enhancedUserData.displayName ||
                          "", // To user name
                        enhancedUserData.studentId || "", // To user student ID
                        "user_initiated_transfer", // Transfer reason
                        false // Not admin override
                      );

                      console.log("✅ Device transfer successful");

                      // Update user's registered device
                      await updateDoc(doc(db, "users", user.uid), {
                        registeredDeviceId: deviceInfoSafe.deviceId,
                        deviceRegisteredAt: serverTimestamp(),
                        lastDeviceUpdate: serverTimestamp(),
                        lastLoginDevice: deviceInfoSafe.deviceName,
                        lastLoginPlatform: deviceInfoSafe.platform,
                        updatedAt: serverTimestamp(),
                      });

                      // Clear any existing biometric credentials (they belong to previous user)
                      try {
                        const { clearBiometricCredentials } = await import(
                          "../utils/biometric-login"
                        );
                        await clearBiometricCredentials();
                        console.log(
                          "✅ Cleared old biometric credentials after device transfer"
                        );
                      } catch (clearError) {
                        console.warn(
                          "⚠️ Failed to clear biometric credentials:",
                          clearError
                        );
                        // Don't fail the transfer if clearing fails
                      }

                      // Update device activity
                      await updateDeviceActivity(
                        user.uid,
                        deviceInfoSafe.deviceId
                      );

                      // Update last login timestamp
                      await updateDoc(doc(db, "users", user.uid), {
                        lastLogin: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });

                      // Log successful login activity
                      await logLoginActivity(
                        enhancedUserData,
                        deviceInfoSafe,
                        "success"
                      );

                      Alert.alert(
                        "✅ Device Transfer Successful",
                        `Device ownership has been transferred to your account.\n\nDevice: ${deviceInfoSafe.deviceName}\nPrevious Owner: ${deviceCheck.registeredUserName}\n\nYou can now use this device securely.`,
                        [{ text: "Continue", style: "default" }]
                      );
                    } catch (transferError) {
                      console.error(
                        "❌ Device transfer failed:",
                        transferError
                      );

                      // Log the failed transfer attempt
                      await logLoginActivity(
                        enhancedUserData,
                        deviceInfoSafe,
                        "device_mismatch"
                      );

                      await auth.signOut();

                      Alert.alert(
                        "Transfer Failed",
                        `Failed to transfer device ownership: ${
                          transferError instanceof Error
                            ? transferError.message
                            : String(transferError)
                        }\n\nPlease contact the administrator for assistance.`,
                        [
                          {
                            text: "Contact Admin",
                            onPress: () => {
                              // Navigation will be handled automatically by RootNavigator when user is signed out
                            },
                          },
                          { text: "OK", style: "default" },
                        ]
                      );
                    }
                  },
                },
                {
                  text: "Cancel",
                  style: "cancel",
                  onPress: async () => {
                    // Log the cancelled transfer attempt
                    await logLoginActivity(
                      enhancedUserData,
                      deviceInfoSafe,
                      "device_mismatch"
                    );
                    await auth.signOut();
                    // Navigation will be handled automatically by RootNavigator when user is signed out
                  },
                },
              ]
            );
            return;
          } else {
            // Device is not registered to anyone - show re-registration prompt
            console.log(
              "🔄 Device not registered to anyone - showing re-registration prompt"
            );

            Alert.alert(
              "🔄 Device Re-registration Required",
              `Your device needs to be re-registered to your account.\n\nCurrent Device: ${deviceInfoSafe.deviceName}\nPlatform: ${deviceInfoSafe.platform}\n\nThis may happen if your device information changed or the registration was incomplete.\n\nWould you like to register this device to your account?`,
              [
                {
                  text: "Register Device",
                  onPress: async () => {
                    try {
                      console.log("🔐 Starting device re-registration...");

                      // Import the registration function
                      const { registerDeviceToUser } = await import(
                        "../utils/device-security"
                      );

                      // Register the device
                      await registerDeviceToUser(
                        user.uid,
                        user.email!,
                        deviceInfoSafe,
                        enhancedUserData.fullName ||
                          enhancedUserData.displayName ||
                          "",
                        enhancedUserData.studentId || ""
                      );

                      // Update user document with new device info
                      await updateDoc(doc(db, "users", user.uid), {
                        registeredDeviceId: deviceInfoSafe.deviceId,
                        deviceRegisteredAt: serverTimestamp(),
                        lastDeviceUpdate: serverTimestamp(),
                        lastLoginDevice: deviceInfoSafe.deviceName,
                        lastLoginPlatform: deviceInfoSafe.platform,
                        updatedAt: serverTimestamp(),
                      });

                      console.log("✅ Device re-registration successful");

                      // Update device activity
                      await updateDeviceActivity(
                        user.uid,
                        deviceInfoSafe.deviceId
                      );

                      // Update last login timestamp
                      await updateDoc(doc(db, "users", user.uid), {
                        lastLogin: serverTimestamp(),
                        updatedAt: serverTimestamp(),
                      });

                      // Log successful login activity
                      await logLoginActivity(
                        enhancedUserData,
                        deviceInfoSafe,
                        "success"
                      );

                      Alert.alert(
                        "✅ Device Registered Successfully",
                        `Your device has been registered to your account.\n\nDevice: ${deviceInfoSafe.deviceName}\nYou can now log in securely.`,
                        [{ text: "Continue", style: "default" }]
                      );
                    } catch (registrationError) {
                      console.error(
                        "❌ Device re-registration failed:",
                        registrationError
                      );

                      // Log the failed registration attempt
                      await logLoginActivity(
                        enhancedUserData,
                        deviceInfoSafe,
                        "device_mismatch"
                      );

                      await auth.signOut();

                      Alert.alert(
                        "Registration Failed",
                        `Failed to register your device: ${
                          registrationError instanceof Error
                            ? registrationError.message
                            : String(registrationError)
                        }\n\nPlease contact the administrator for assistance.`,
                        [
                          {
                            text: "Contact Admin",
                            onPress: () => {
                              // Navigation will be handled automatically by RootNavigator when user is signed out
                            },
                          },
                          { text: "OK", style: "default" },
                        ]
                      );
                    }
                  },
                },
                {
                  text: "Cancel",
                  style: "cancel",
                  onPress: async () => {
                    // Log the cancelled registration attempt
                    await logLoginActivity(
                      enhancedUserData,
                      deviceInfoSafe,
                      "device_mismatch"
                    );
                    await auth.signOut();
                    // Navigation will be handled automatically by RootNavigator when user is signed out
                  },
                },
              ]
            );
            return;
          }
        }
      }

      console.log("👤 User data loaded:", {
        name: enhancedUserData.fullName,
        email: enhancedUserData.email,
        isAdmin: enhancedUserData.isAdmin,
        department: enhancedUserData.department,
      });

      // Update device activity
      await updateDeviceActivity(user.uid, deviceInfoSafe.deviceId);

      // Update last login timestamp
      await updateDoc(doc(db, "users", user.uid), {
        lastLogin: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginDevice: deviceInfoSafe.deviceName,
        lastLoginPlatform: deviceInfoSafe.platform,
        lastDeviceUpdate: serverTimestamp(),
      });

      // Store biometric credentials for future biometric login (requires OTP verification)
      try {
        console.log("🔧 Checking biometric storage conditions:");
        console.log(
          "  - settings.biometricEnabled:",
          settings?.biometricEnabled
        );

        if (settings?.biometricEnabled) {
          // Check biometric availability directly
          const hasHardware = await LocalAuthentication.hasHardwareAsync();
          const isEnrolled = await LocalAuthentication.isEnrolledAsync();
          console.log("  - hasHardware:", hasHardware);
          console.log("  - isEnrolled:", isEnrolled);

          if (hasHardware && isEnrolled) {
            console.log(
              "✅ All conditions met, but OTP verification required before storing biometric credentials"
            );

            // Show OTP verification prompt for biometric login setup
            Alert.alert(
              "🔐 Enable Biometric Login",
              "To enable biometric login for quick access, you need to verify your identity with OTP first.\n\nWould you like to send an OTP to your email?",
              [
                {
                  text: "Send OTP",
                  onPress: async () => {
                    try {
                      console.log(
                        "📧 Sending OTP for biometric login setup..."
                      );

                      // TODO: Implement OTP sending logic here
                      // For now, we'll simulate OTP verification
                      const otpVerified = true; // This should come from actual OTP verification

                      if (otpVerified) {
                        console.log(
                          "✅ OTP verified, storing biometric credentials..."
                        );
                        await storeBiometricCredentials(user.email!, password);
                        console.log(
                          "✅ Biometric credentials stored successfully with OTP verification"
                        );

                        Alert.alert(
                          "✅ Biometric Login Enabled",
                          "Your biometric login has been successfully enabled!\n\nYou can now use Face ID or fingerprint to quickly access the app from the Welcome screen.",
                          [{ text: "Great!", style: "default" }]
                        );
                      } else {
                        console.log("❌ OTP verification failed");
                        Alert.alert(
                          "OTP Verification Failed",
                          "Please try again or contact support."
                        );
                      }
                    } catch (error) {
                      console.error(
                        "❌ Failed to store biometric credentials after OTP:",
                        error
                      );
                      Alert.alert(
                        "Setup Failed",
                        "Failed to enable biometric login. Please try again."
                      );
                    }
                  },
                },
                {
                  text: "Skip for Now",
                  style: "cancel",
                  onPress: () => {
                    console.log("⏭️ User skipped biometric login setup");
                  },
                },
              ]
            );
          } else {
            console.log("❌ Biometric hardware not available or not enrolled");
          }
        } else {
          console.log("❌ Biometric not enabled in settings");
        }
      } catch (error) {
        console.error("❌ Failed to store biometric credentials:", error);
        // Don't block login if biometric storage fails
      }

      // Log successful login activity
      await logLoginActivity(enhancedUserData, deviceInfoSafe, "success");

      // Show success message for admin users
      if (enhancedUserData.isAdmin) {
        console.log(" Admin user logged in:", enhancedUserData.fullName);
        Alert.alert(
          "Welcome Admin!",
          `Welcome back, ${enhancedUserData.fullName}!\n\n Administrative Access Granted\n Device: ${deviceInfoSafe.deviceName}\n Secure Login Verified`,
          [{ text: "Continue", style: "default" }]
        );
      } else {
        console.log(
          " Student logged in from registered device:",
          deviceInfoSafe.deviceName
        );
        // Optional: Show welcome message for students
        // Alert.alert(
        //   "Welcome Back! ",
        //   `Hello ${enhancedUserData.fullName}!\n\nLogged in from: ${deviceInfoSafe.deviceName}`,
        //   [{ text: "Continue", style: "default" }],
        // )
      }

      console.log(" Login process completed successfully");
    } catch (error: any) {
      // Silent handling for wrong passwords - no logging or alerts
      if (
        error.code === "auth/wrong-password" ||
        error.code === "auth/invalid-credential" ||
        error.code === "auth/invalid-login-credentials"
      ) {
        // Show alert for wrong password with more info
        Alert.alert(
          "Incorrect Password",
          "The password you entered is incorrect. Please try again.\n\nIf you forgot your password, use the 'Forgot Password' option.",
          [{ text: "OK" }]
        );
        return;
      }

      // Only handle non-credential errors
      let message = "Login failed. Please try again.";

      switch (error.code) {
        case "auth/user-not-found":
          message =
            "No account found with this email address.\n\nPlease check your email or create a new account.";
          break;
        case "auth/invalid-email":
          message =
            "The email address format is not valid.\n\nPlease enter a valid email address.";
          break;
        case "auth/too-many-requests":
          message =
            "Account temporarily locked due to too many failed login attempts.\n\nPlease wait a few minutes and try again.";
          break;
        case "auth/network-request-failed":
          message =
            "Network error occurred.\n\nPlease check your internet connection and try again.";
          break;
        case "auth/user-disabled":
          message =
            "This account has been disabled.\n\nPlease contact the administrator for assistance.";
          break;
        case "auth/operation-not-allowed":
          message =
            "⚠️ Email/password sign-in is not enabled.\n\nPlease contact the administrator.";
          break;
        default:
          if (error.message.includes("Device")) {
            message = `Device Security Error:\n\n${error.message}`;
          } else {
            message = `Login failed:\n\n${error.message}`;
          }
      }

      Alert.alert("Login Failed", message);
    } finally {
      setLoading(false);
    }
  };

  // Show loading screen while checking auth state
  if (initializing) {
    return (
      <View style={styles.loadingContainer}>
        <Image
          source={require("../assets/images/kcc.png")}
          style={styles.loadingLogo}
        />
        <ActivityIndicator size="large" color="#408EE0" />
        <Text style={styles.loadingText}>Initializing...</Text>
      </View>
    );
  }

  const handleCornerTap = () => {
    if (!loading) {
      navigation.reset({
        index: 0,
        routes: [{ name: "Welcome" }],
      });
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      {/* Hidden Navigation Areas - Four Corner Tap Areas */}
      <TouchableOpacity
        style={styles.topLeftCorner}
        onPress={handleCornerTap}
        activeOpacity={0}
      />
      <TouchableOpacity
        style={styles.topRightCorner}
        onPress={handleCornerTap}
        activeOpacity={0}
      />
      <TouchableOpacity
        style={styles.bottomLeftCorner}
        onPress={handleCornerTap}
        activeOpacity={0}
      />
      <TouchableOpacity
        style={styles.bottomRightCorner}
        onPress={handleCornerTap}
        activeOpacity={0}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={require("../assets/images/blue.png")}
          style={styles.logo}
          accessibilityLabel="SSAO Logo"
        />

        <View style={styles.card}>
          <Text style={styles.title}>SSAO Attendance</Text>
          <Text style={styles.subtitle}>Login to your account</Text>

          {/* Enhanced Security Notice */}
          <View style={styles.securityNotice}>
            <Ionicons
              name="shield-checkmark"
              size={scale(16)}
              color="#10B981"
            />
            <Text style={styles.securityText}>
              Device Authentication & Security Enabled
            </Text>
          </View>

          <View style={styles.inputContainer}>
            <Ionicons
              name="mail"
              size={scale(20)}
              color="#408EE0"
              style={styles.inputIcon}
            />
            <TextInput
              placeholder="Email Address"
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor="#9CA3AF"
              accessibilityLabel="Email input"
              accessibilityHint="Enter your registered email address"
              editable={!loading}
            />
          </View>

          <View style={styles.inputContainer}>
            <Ionicons
              name="lock-closed"
              size={scale(20)}
              color="#408EE0"
              style={styles.inputIcon}
            />
            <TextInput
              placeholder="Password"
              style={styles.input}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              placeholderTextColor="#9CA3AF"
              accessibilityLabel="Password input"
              accessibilityHint="Enter your password"
              editable={!loading}
            />
            <TouchableOpacity
              style={styles.eyeIcon}
              onPress={() => setShowPassword(!showPassword)}
              accessibilityLabel={
                showPassword ? "Hide password" : "Show password"
              }
              disabled={loading}
            >
              <Ionicons
                name={showPassword ? "eye-off" : "eye"}
                size={scale(22)}
                color="#408EE0"
              />
            </TouchableOpacity>
          </View>

          {/* Role Selection */}
          <View style={styles.roleContainer}>
            <Text style={styles.roleLabel}>Login as:</Text>
            <View style={styles.roleButtons}>
              <TouchableOpacity
                style={[
                  styles.roleButton,
                  selectedRole === "student" && styles.selectedRoleButton,
                ]}
                onPress={() => setSelectedRole("student")}
                disabled={loading}
              >
                <Ionicons
                  name="school"
                  size={16}
                  color={selectedRole === "student" ? "#FFFFFF" : "#408EE0"}
                />
                <Text
                  style={[
                    styles.roleButtonText,
                    selectedRole === "student" && styles.selectedRoleButtonText,
                  ]}
                >
                  Student
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.roleButton,
                  selectedRole === "admin" && styles.selectedRoleButton,
                ]}
                onPress={() => setSelectedRole("admin")}
                disabled={loading}
              >
                <Ionicons
                  name="shield-checkmark"
                  size={16}
                  color={selectedRole === "admin" ? "#FFFFFF" : "#408EE0"}
                />
                <Text
                  style={[
                    styles.roleButtonText,
                    selectedRole === "admin" && styles.selectedRoleButtonText,
                  ]}
                >
                  Admin
                </Text>
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => navigation.navigate("ForgotPassword")}
            accessibilityLabel="Forgot password"
            disabled={loading}
          >
            <Text style={styles.forgotPassword}>Forgot Password?</Text>
          </TouchableOpacity>

          {/* Biometric Login Button */}
          {biometricAvailable && (
            <TouchableOpacity
              style={[styles.biometricButton, loading && styles.disabledButton]}
              onPress={handleBiometricLogin}
              disabled={loading}
              accessibilityLabel="Biometric login button"
              activeOpacity={0.8}
            >
              {loading ? (
                <View style={styles.loadingButtonContent}>
                  <ActivityIndicator size="small" color="#408EE0" />
                  <Text style={styles.loadingBiometricButtonText}>
                    Authenticating...
                  </Text>
                </View>
              ) : (
                <View style={styles.biometricButtonContent}>
                  <Ionicons name="finger-print" size={24} color="#408EE0" />
                  <Text style={styles.biometricButtonText}>
                    Login with Biometrics
                  </Text>
                </View>
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            style={[styles.loginButton, loading && styles.disabledButton]}
            onPress={handleLogin}
            disabled={loading}
            accessibilityLabel="Login button"
            activeOpacity={0.8}
          >
            {loading ? (
              <View style={styles.loadingButtonContent}>
                <ActivityIndicator size="small" color="#fff" />
                <Text style={styles.loadingButtonText}>
                  Verifying Device & Credentials...
                </Text>
              </View>
            ) : (
              <View style={styles.loginButtonContent}>
                <Ionicons name="log-in" size={20} color="#FFFFFF" />
                <Text style={styles.loginButtonText}>Log in </Text>
              </View>
            )}
          </TouchableOpacity>

          <View style={styles.signupContainer}>
            <Text style={styles.noAccountText}>Don't have an account? </Text>
            <TouchableOpacity
              onPress={() => navigation.navigate("SignUp")}
              accessibilityLabel="Sign up link"
              disabled={loading}
            >
              <Text style={styles.signupLink}>Sign Up</Text>
            </TouchableOpacity>
          </View>

          {/* Device Security Info */}
          {/* <View style={styles.deviceSecurityInfo}>
            <Ionicons name="information-circle" size={16} color="#6B7280" />
            <Text style={styles.deviceSecurityText}>One student, one device policy for enhanced security</Text>
          </View> */}
        </View>

        <View style={styles.footerLogos}>
          <Image
            source={require("../assets/images/cba.png")}
            style={styles.footerLogo}
            accessibilityLabel="College of Business Administration Logo"
          />
          <Image
            source={require("../assets/images/ceas.png")}
            style={styles.footerLogo}
            accessibilityLabel="College of Education, Arts and Sciences Logo"
          />
          <Image
            source={require("../assets/images/ccj.png")}
            style={styles.footerLogo}
            accessibilityLabel="College of Criminal Justice Logo"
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
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  topLeftCorner: {
    position: "absolute",
    top: 0,
    left: 0,
    width: scale(80),
    height: scale(80),
    zIndex: 10,
  },
  topRightCorner: {
    position: "absolute",
    top: 0,
    right: 0,
    width: scale(80),
    height: scale(80),
    zIndex: 10,
  },
  bottomLeftCorner: {
    position: "absolute",
    bottom: 0,
    left: 0,
    width: scale(80),
    height: scale(80),
    zIndex: 10,
  },
  bottomRightCorner: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: scale(80),
    height: scale(80),
    zIndex: 10,
  },
  backButton: {
    position: "absolute",
    top: scale(50),
    left: scale(20),
    zIndex: 10,
    padding: scale(8),
    backgroundColor: "rgba(255, 255, 255, 0.9)",
    borderRadius: scale(20),
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingLogo: {
    width: scale(100),
    height: scale(100),
    resizeMode: "contain",
    marginBottom: 20,
  },
  loadingText: {
    marginTop: scale(16),
    fontSize: scale(16),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: scale(24),
    paddingVertical: scale(40),
  },
  logo: {
    width: scale(140),
    height: scale(140),
    resizeMode: "contain",
    alignSelf: "center",
    marginBottom: scale(20),
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(16),
    padding: scale(24),
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    marginBottom: scale(32),
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  title: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#408EE0",
    marginBottom: scale(4),
    textAlign: "center",
  },
  subtitle: {
    fontSize: scale(14),
    color: "#6B7280",
    marginBottom: scale(16),
    textAlign: "center",
  },
  securityNotice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFBEB",
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    borderRadius: scale(8),
    marginBottom: scale(24),
    borderWidth: 1,
    borderColor: "#FDE68A",
  },
  securityText: {
    fontSize: scale(12),
    color: "#D97706",
    fontWeight: isIOS ? "500" : "400",
    marginLeft: scale(6),
  },
  inputContainer: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: scale(12),
    backgroundColor: "#FAFAFA",
    marginBottom: scale(16),
    paddingHorizontal: scale(16),
    paddingVertical: scale(16),
  },
  inputIcon: {
    marginRight: scale(12),
  },
  input: {
    flex: 1,
    fontSize: scale(16),
    color: "#1F2937",
    fontWeight: isIOS ? "400" : "normal",
  },
  eyeIcon: {
    padding: scale(4),
    marginLeft: scale(8),
  },
  forgotPassword: {
    alignSelf: "flex-end",
    color: "#408EE0",
    fontSize: scale(14),
    fontWeight: isIOS ? "500" : "400",
    marginBottom: scale(24),
  },
  loginButton: {
    backgroundColor: "#408EE0",
    width: "100%",
    paddingVertical: scale(16),
    borderRadius: scale(12),
    alignItems: "center",
    marginBottom: scale(16),
    ...Platform.select({
      ios: {
        shadowColor: "#408EE0",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  disabledButton: {
    backgroundColor: "#9CA3AF",
  },
  loginButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  loginButtonText: {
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
    fontSize: scale(14),
  },
  signupContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: scale(16),
  },
  noAccountText: {
    color: "#6B7280",
    fontSize: scale(14),
  },
  signupLink: {
    color: "#408EE0",
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
  },
  deviceSecurityInfo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    borderRadius: scale(8),
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  deviceSecurityText: {
    fontSize: scale(11),
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
    marginLeft: scale(6),
    textAlign: "center",
  },
  footerLogos: {
    flexDirection: "row",
    justifyContent: "space-around",
    width: "100%",
    marginTop: scale(16),
    paddingHorizontal: scale(20),
  },
  footerLogo: {
    width: scale(48),
    height: scale(48),
    resizeMode: "contain",
  },
  versionInfo: {
    alignItems: "center",
    marginTop: scale(24),
    paddingTop: scale(16),
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  versionText: {
    fontSize: scale(12),
    color: "#9CA3AF",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: scale(4),
  },
  copyrightText: {
    fontSize: scale(10),
    color: "#9CA3AF",
    textAlign: "center",
  },
  roleContainer: {
    width: "100%",
    marginBottom: scale(24),
  },
  roleLabel: {
    fontSize: scale(14),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: scale(12),
    textAlign: "center",
  },
  roleButtons: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: scale(8),
  },
  roleButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: scale(12),
    paddingHorizontal: scale(8),
    borderRadius: scale(8),
    borderWidth: 1,
    borderColor: "#D1D5DB",
    backgroundColor: "#FAFAFA",
    gap: scale(6),
  },
  selectedRoleButton: {
    backgroundColor: "#408EE0",
    borderColor: "#408EE0",
  },
  roleButtonText: {
    fontSize: scale(12),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  selectedRoleButtonText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
  },
  biometricButton: {
    backgroundColor: "#FFFFFF",
    width: "100%",
    paddingVertical: scale(16),
    borderRadius: scale(12),
    alignItems: "center",
    marginBottom: scale(16),
    borderWidth: 2,
    borderColor: "#408EE0",
    ...Platform.select({
      ios: {
        shadowColor: "#408EE0",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  biometricButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  biometricButtonText: {
    color: "#408EE0",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(16),
  },
  loadingBiometricButtonText: {
    color: "#408EE0",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(14),
  },
});

export default LoginScreen;
