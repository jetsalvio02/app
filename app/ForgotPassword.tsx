"use client";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { sendPasswordResetEmail } from "firebase/auth";
import { collection, getDocs, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Image,
  KeyboardAvoidingView,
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
// import kccLogo from "../../assets/images/kcc.png"
import { auth, db } from "../src/firebase/config";
import type { RootStackParamList } from "../src/navigation/types";
import { getDeviceInfo } from "../utils/device-security";

const { width: screenWidth } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";
const isWeb = Platform.OS === "web";

const scale = (size: number) => {
  const baseWidth = 375;
  const scaledSize = (screenWidth / baseWidth) * size;

  // Cap scaling on web to prevent oversized elements
  if (isWeb) {
    return Math.min(scaledSize, size * 1.2);
  }

  return scaledSize;
};

type NavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  "ForgotPassword"
>;

const ForgotPasswordScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<any>(null);

  useEffect(() => {
    // Get device info for security logging
    const initDeviceInfo = async () => {
      try {
        const info = await getDeviceInfo();
        setDeviceInfo(info);
      } catch (error) {
        console.error("Error getting device info:", error);
      }
    };
    initDeviceInfo();
  }, []);

  const validateEmail = (email: string) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  };

  const checkUserExists = async (email: string) => {
    try {
      const usersQuery = query(
        collection(db, "users"),
        where("email", "==", email.toLowerCase())
      );
      const querySnapshot = await getDocs(usersQuery);
      return !querySnapshot.empty;
    } catch (error) {
      console.error("Error checking user existence:", error);
      return true; // Assume user exists to proceed with reset
    }
  };

  const handleReset = async () => {
    if (!email.trim()) {
      Alert.alert("Validation Error", "Please enter your email address.");
      return;
    }

    if (!validateEmail(email.trim())) {
      Alert.alert("Validation Error", "Please enter a valid email address.");
      return;
    }

    setLoading(true);
    try {
      console.log("🔄 Processing password reset for:", email.trim());

      // Check if user exists in our database first
      const userExists = await checkUserExists(email.trim());

      if (!userExists) {
        console.log("⚠️ User not found in database:", email.trim());
        Alert.alert(
          "Account Not Found",
          "No account found with this email address. Please check your email or create a new account.",
          [{ text: "OK" }]
        );
        return;
      }

      console.log("✅ User found in database, sending password reset email...");

      // Send password reset email using Firebase Auth
      await sendPasswordResetEmail(auth, email.trim().toLowerCase());

      console.log(
        "✅ Password reset email sent successfully to:",
        email.trim()
      );

      Alert.alert(
        "Reset Link Sent! 📧",
        `A password reset link has been sent to:\n\n📧 ${email.trim()}\n\n📱 Important: You can only login from your registered device after resetting your password.\n\n⚠️ If you don't receive the email within a few minutes:\n• Check your spam/junk folder\n• Verify the email address is correct\n• Contact administrator if issues persist`,
        [
          {
            text: "Back to Login",
            onPress: () => navigation.navigate("Login"),
          },
        ]
      );
    } catch (error: any) {
      console.error("❌ Password reset failed:", error);
      console.error("Error code:", error.code);
      console.error("Error message:", error.message);

      let message = "Failed to send reset email. Please try again.";
      let title = "Reset Failed";

      switch (error.code) {
        case "auth/user-not-found":
          title = "Account Not Found";
          message =
            "No account found with this email address. Please check your email or create a new account.";
          break;
        case "auth/invalid-email":
          title = "Invalid Email";
          message =
            "The email address format is not valid. Please enter a valid email address.";
          break;
        case "auth/too-many-requests":
          title = "Too Many Attempts";
          message =
            "Too many reset attempts. Please wait a few minutes before trying again.";
          break;
        case "auth/network-request-failed":
          title = "Network Error";
          message =
            "Network error occurred. Please check your internet connection and try again.";
          break;
        case "auth/operation-not-allowed":
          title = "Service Unavailable";
          message =
            "Password reset is currently not available. Please contact the administrator.";
          break;
        default:
          if (error.message) {
            message = `Reset failed: ${error.message}`;
          }
      }

      Alert.alert(title, message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle={isIOS ? "dark-content" : "dark-content"}
        backgroundColor={isIOS ? undefined : "#F8FAFC"}
        translucent={false}
      />

      <KeyboardAvoidingView
        style={styles.keyboardAvoid}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContainer}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentWrapper}>
            <Image
              source={require("../assets/images/kcc.png")}
              style={styles.logo}
              accessibilityLabel="SSAO Logo"
            />

            <View style={styles.card}>
              <View style={styles.header}>
                <Ionicons name="key" size={scale(48)} color="#408EE0" />
                <Text style={styles.title}>Reset Password</Text>
                <Text style={styles.subtitle}>
                  Enter your email address and we'll send you a link to reset
                  your password
                </Text>
              </View>

              {/* Security Notice */}
              <View style={styles.securityNotice}>
                <Ionicons
                  name="shield-checkmark"
                  size={scale(16)}
                  color="#10B981"
                />
                <Text style={styles.securityText}>
                  🔒 You can only login from your registered device after reset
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
                  placeholder="Enter your email address"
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

              <TouchableOpacity
                style={[styles.resetButton, loading && styles.disabledButton]}
                onPress={handleReset}
                disabled={loading}
                accessibilityLabel="Send reset link button"
                activeOpacity={0.8}
              >
                {loading ? (
                  <View style={styles.loadingContent}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.loadingText}>
                      Sending Reset Link...
                    </Text>
                  </View>
                ) : (
                  <View style={styles.buttonContent}>
                    <Ionicons name="mail" size={20} color="#FFFFFF" />
                    <Text style={styles.resetButtonText}>Send Reset Link</Text>
                  </View>
                )}
              </TouchableOpacity>

              <View style={styles.backToLoginContainer}>
                <Text style={styles.rememberText}>
                  Remember your password?{" "}
                </Text>
                <TouchableOpacity
                  onPress={() => navigation.navigate("Login")}
                  accessibilityLabel="Back to login"
                  disabled={loading}
                >
                  <Text style={styles.loginLink}>Sign In</Text>
                </TouchableOpacity>
              </View>

              {/* Device Security Info */}
              <View style={styles.deviceInfo}>
                <Ionicons name="information-circle" size={16} color="#6B7280" />
                <Text style={styles.deviceInfoText}>
                  Device security policies remain active after password reset
                </Text>
              </View>
            </View>

            <View style={styles.footerLogos}>
              <Image
                source={require("../assets/images/cba.png")}
                style={styles.footerLogo}
              />
              <Image
                source={require("../assets/images/cwas.png")}
                style={styles.footerLogo}
              />
              <Image
                source={require("../assets/images/ccj.png")}
                style={styles.footerLogo}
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
  keyboardAvoid: {
    flex: 1,
  },
  scrollContainer: {
    flexGrow: 1,
    justifyContent: "center",
    paddingHorizontal: scale(24),
    paddingVertical: scale(40),
    ...Platform.select({
      web: {
        minHeight: "100vh" as any,
        alignItems: "center",
      },
    }),
  },
  contentWrapper: {
    width: "100%",
    ...Platform.select({
      web: {
        maxWidth: 480,
        alignSelf: "center",
      },
    }),
  },
  logo: {
    width: scale(120),
    height: scale(120),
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
      web: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
    }),
  },
  header: {
    alignItems: "center",
    marginBottom: scale(24),
  },
  title: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#408EE0",
    marginTop: scale(16),
    marginBottom: scale(8),
    textAlign: "center",
  },
  subtitle: {
    fontSize: scale(14),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: scale(20),
  },
  securityNotice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F0FDF4",
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    borderRadius: scale(8),
    marginBottom: scale(24),
    borderWidth: 1,
    borderColor: "#BBF7D0",
    width: "100%",
  },
  securityText: {
    fontSize: scale(12),
    color: "#059669",
    fontWeight: isIOS ? "500" : "400",
    marginLeft: scale(6),
    flex: 1,
  },
  inputContainer: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: scale(12),
    backgroundColor: "#FAFAFA",
    marginBottom: scale(24),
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
  resetButton: {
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
      web: {
        shadowColor: "#408EE0",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
    }),
  },
  disabledButton: {
    backgroundColor: "#9CA3AF",
  },
  buttonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  resetButtonText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(16),
  },
  loadingContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  loadingText: {
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
    fontSize: scale(14),
  },
  backToLoginContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: scale(16),
  },
  rememberText: {
    color: "#6B7280",
    fontSize: scale(14),
  },
  loginLink: {
    color: "#408EE0",
    fontSize: scale(14),
    fontWeight: isIOS ? "600" : "bold",
  },
  deviceInfo: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F9FAFB",
    paddingHorizontal: scale(12),
    paddingVertical: scale(8),
    borderRadius: scale(8),
    borderWidth: 1,
    borderColor: "#E5E7EB",
    width: "100%",
  },
  deviceInfoText: {
    fontSize: scale(11),
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
    marginLeft: scale(6),
    flex: 1,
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
});

export default ForgotPasswordScreen;
