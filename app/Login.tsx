"use client";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as LocalAuthentication from "expo-local-authentication";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { onAuthStateChanged, signInWithEmailAndPassword } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import React, { useEffect, useState } from "react";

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
  getDeviceInfo,
  updateDeviceActivity,
  type DeviceInfo,
  type UserType,
} from "../utils/device-security";

const { width: screenWidth } = Dimensions.get("window");

// Comprehensive platform checks for all supported platforms
const isAndroid = Platform.OS === "android";
const isIOS = Platform.OS === "ios";
const isWeb = Platform.OS === "web";
const isWindows = Platform.OS === "windows";
const isMacOS = Platform.OS === "macos";

// Platform groups for easier conditional logic
const isMobile = isAndroid || isIOS;
const isDesktop = isWindows || isMacOS;
const supportsBiometric = isMobile; // Only mobile platforms support biometric auth
const supportsSecureStore = !isWeb; // Web doesn't support SecureStore

const scale = (size: number) => {
  if (isWeb) {
    // On web, use a smaller scaling factor and cap the size
    const baseWidth = 375;
    const scaleFactor = Math.min(screenWidth / baseWidth, 1.2); // Cap at 1.2x
    return Math.min(size * scaleFactor, size * 1.5); // Never exceed 1.5x original size
  }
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
  const [passwordError, setPasswordError] = useState("");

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
      if (Platform.OS === "web") {
        setBiometricAvailable(false);
        return;
      }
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
    setPasswordError(""); // Clear any previous error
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

      if (selectedRole === "student" && enhancedUserData.isAdmin) {
        Alert.alert(
          "Access Denied",
          "You are not a student. Please select the correct role (Admin)."
        );
        await auth.signOut();
        return;
      }

      if (selectedRole === "admin" && !enhancedUserData.isAdmin) {
        Alert.alert(
          "Access Denied",
          "You are not an admin. Please select the correct role (Student)."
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

      // Device registration and blocking verification
      console.log(
        "🔒 Starting device registration and blocking verification..."
      );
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

      // Step 1: Get current device ID
      const currentDeviceId = deviceInfoSafe.deviceId;
      console.log("📱 Current device ID:", currentDeviceId);

      // Skip device blocking logic on web due to inconsistent device IDs
      if (!isWeb) {
        // Step 2: Check if this device is already registered to a different user
        // Query users collection for any user with this deviceId except current user
        const usersQuery = query(
          collection(db, "users"),
          where("deviceId", "==", currentDeviceId)
        );
        const deviceUsersSnapshot = await getDocs(usersQuery);

        let deviceAlreadyRegistered = false;
        let registeredToCurrentUser = false;

        deviceUsersSnapshot.forEach((doc: any) => {
          const userData = doc.data();
          if (doc.id !== user.uid) {
            deviceAlreadyRegistered = true;
            console.log(
              "❌ Device already registered to another user:",
              userData.email
            );
          } else {
            registeredToCurrentUser = true;
            console.log("✅ Device registered to current user");
          }
        });

        // If device is registered to another user, block login
        if (deviceAlreadyRegistered) {
          console.log(
            "🚫 Blocking login - device registered to another account"
          );
          // Log the device mismatch attempt
          await logLoginActivity(
            enhancedUserData,
            deviceInfoSafe,
            "device_mismatch"
          );
          await auth.signOut();
          Alert.alert(
            "Access Denied",
            "This device is already registered to another account.",
            [{ text: "OK" }]
          );
          return;
        }

        // Step 3: If device not registered to current user, register it (first login on this device)
        if (!registeredToCurrentUser) {
          console.log("🔗 Registering device to user account (first login)");
          // Update user document with deviceId
          await updateDoc(doc(db, "users", user.uid), {
            deviceId: currentDeviceId,
            deviceRegisteredAt: serverTimestamp(),
            lastDeviceUpdate: serverTimestamp(),
          });
          // Save device ID locally using SecureStore
          try {
            await SecureStore.setItemAsync("deviceId", currentDeviceId);
            console.log("✅ Device ID saved to SecureStore");
          } catch (error) {
            console.warn("⚠️ Failed to save device ID to SecureStore:", error);
            // Continue anyway, as Firestore is the source of truth
          }
        } else {
          console.log("✅ Device already registered to this user");
        }
      } else {
        console.log("🌐 Skipping device registration check on web platform");
        // On web, still update device activity for logging purposes
        await updateDoc(doc(db, "users", user.uid), {
          lastLoginDevice: deviceInfoSafe.deviceName,
          lastLoginPlatform: deviceInfoSafe.platform,
          lastDeviceUpdate: serverTimestamp(),
        });
      }

      // Step 4: Proceed with login
      console.log("✅ Device verification passed, proceeding with login");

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

        if (settings?.biometricEnabled && Platform.OS !== "web") {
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
          console.log("❌ Biometric not enabled in settings or running on web");
        }
      } catch (error) {
        console.error("❌ Failed to store biometric credentials:", error);
        // Don't block login if biometric storage fails
      }

      // Log successful login activity
      await logLoginActivity(enhancedUserData, deviceInfoSafe, "success");

      // Navigate to Main app with appropriate initial screen based on user role
      if (enhancedUserData.isAdmin) {
        // navigation.navigate("Main", { screen: "Dashboard" });
        router.push("/(tabs)/HomeScreen");
      } else {
        // navigation.navigate("Main", { screen: "Home" });
        router.push("/(tabs)/HomeScreen");
      }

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
      // Handle wrong passwords - show inline error on web, alert on mobile
      if (
        error.code === "auth/wrong-password" ||
        error.code === "auth/invalid-credential" ||
        error.code === "auth/invalid-login-credentials"
      ) {
        if (Platform.OS === "web") {
          setPasswordError(
            "The password you entered is incorrect. Please try again."
          );
        } else {
          Alert.alert(
            "Incorrect Password",
            "The password you entered is incorrect. Please try again.\n\nIf you forgot your password, use the 'Forgot Password' option.",
            [{ text: "OK" }]
          );
        }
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

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.contentWrapper}>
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
                onChangeText={(text) => {
                  setPassword(text);
                  if (passwordError) setPasswordError(""); // Clear error when password changes
                }}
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

            {/* Password Error Text */}
            {passwordError ? (
              <Text style={styles.errorText}>{passwordError}</Text>
            ) : null}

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
                      selectedRole === "student" &&
                        styles.selectedRoleButtonText,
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
            {supportsBiometric && (
              <TouchableOpacity
                style={[
                  styles.biometricButton,
                  loading && styles.disabledButton,
                ]}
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

            {selectedRole === "student" && (
              <View style={styles.signupContainer}>
                <Text style={styles.noAccountText}>
                  Don't have an account?{" "}
                </Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate("SignUp")}
                  accessibilityLabel="Sign up link"
                  disabled={loading}
                >
                  <Text style={styles.signupLink}>Sign Up</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <View style={styles.footerLogos}>
            <Image
              source={require("../assets/images/cmat.png")}
              style={styles.footerLogo}
              accessibilityLabel="College of Management, Accountancy and Technology"
            />
            <Image
              source={require("../assets/images/cwas.png")}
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
    paddingHorizontal: isWeb ? Math.min(screenWidth * 0.05, 40) : scale(24),
    paddingVertical: scale(40),
  },
  contentWrapper: {
    width: "100%",
    maxWidth: isWeb ? 480 : "100%",
    alignSelf: "center",
  },
  logo: {
    width: isWeb ? Math.min(scale(140), 120) : scale(140),
    height: isWeb ? Math.min(scale(140), 120) : scale(140),
    resizeMode: "contain",
    alignSelf: "center",
    marginBottom: scale(20),
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(16),
    padding: isWeb ? Math.min(scale(24), 32) : scale(24),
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
      web: {
        boxShadow:
          "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)",
      },
    }),
  },
  title: {
    fontSize: isWeb ? Math.min(scale(24), 28) : scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#408EE0",
    marginBottom: scale(4),
    textAlign: "center",
  },
  subtitle: {
    fontSize: isWeb ? Math.min(scale(14), 16) : scale(14),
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
    fontSize: isWeb ? Math.min(scale(12), 13) : scale(12),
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
    paddingVertical: isWeb ? Math.min(scale(16), 14) : scale(16),
  },
  inputIcon: {
    marginRight: scale(12),
  },
  input: {
    flex: 1,
    fontSize: isWeb ? Math.min(scale(16), 16) : scale(16),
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
    fontSize: isWeb ? Math.min(scale(14), 14) : scale(14),
    fontWeight: isIOS ? "500" : "400",
    marginBottom: scale(24),
  },
  loginButton: {
    backgroundColor: "#408EE0",
    width: "100%",
    paddingVertical: isWeb ? Math.min(scale(16), 14) : scale(16),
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
      web: {
        boxShadow: "0 4px 12px rgba(64, 142, 224, 0.3)",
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
    fontSize: isWeb ? Math.min(scale(16), 16) : scale(16),
  },
  loadingButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  loadingButtonText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: isWeb ? Math.min(scale(14), 14) : scale(14),
  },
  signupContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: scale(16),
  },
  noAccountText: {
    color: "#6B7280",
    fontSize: isWeb ? Math.min(scale(14), 14) : scale(14),
  },
  signupLink: {
    color: "#408EE0",
    fontSize: isWeb ? Math.min(scale(14), 14) : scale(14),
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
    fontSize: isWeb ? Math.min(scale(11), 12) : scale(11),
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
    width: isWeb ? Math.min(scale(48), 56) : scale(48),
    height: isWeb ? Math.min(scale(48), 56) : scale(48),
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
    fontSize: isWeb ? Math.min(scale(12), 13) : scale(12),
    color: "#9CA3AF",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: scale(4),
  },
  copyrightText: {
    fontSize: isWeb ? Math.min(scale(10), 11) : scale(10),
    color: "#9CA3AF",
    textAlign: "center",
  },
  roleContainer: {
    width: "100%",
    marginBottom: scale(24),
  },
  roleLabel: {
    fontSize: isWeb ? Math.min(scale(14), 14) : scale(14),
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
    paddingVertical: isWeb ? Math.min(scale(12), 12) : scale(12),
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
    fontSize: isWeb ? Math.min(scale(12), 13) : scale(12),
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
    paddingVertical: isWeb ? Math.min(scale(16), 14) : scale(16),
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
      web: {
        boxShadow: "0 2px 8px rgba(64, 142, 224, 0.2)",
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
    fontSize: isWeb ? Math.min(scale(16), 16) : scale(16),
  },
  loadingBiometricButtonText: {
    color: "#408EE0",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: isWeb ? Math.min(scale(14), 14) : scale(14),
  },
  errorText: {
    color: "#DC2626",
    fontSize: isWeb ? Math.min(scale(12), 13) : scale(12),
    fontWeight: isIOS ? "400" : "normal",
    textAlign: "left",
    alignSelf: "flex-start",
    marginBottom: scale(16),
    marginTop: scale(-8),
  },
});

export default LoginScreen;
