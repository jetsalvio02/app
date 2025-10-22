"use client";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { db } from "../../src/firebase/config";
import type { RootStackParamList } from "../../src/navigation/types";
import {
  getDeviceInfo,
  registerDeviceToUser,
  type DeviceInfo,
} from "../../utils/device-security";

const { width: screenWidth } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";
const isWeb = Platform.OS === "web";

const scale = (size: number) => {
  if (isWeb) {
    const baseWidth = 375;
    const scaleFactor = Math.min(screenWidth / baseWidth, 1.2);
    return Math.min(size * scaleFactor, size * 1.5);
  }
  const baseWidth = 375;
  return (screenWidth / baseWidth) * size;
};

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface RouteParams {
  userId: string;
  userEmail: string;
  userName: string;
  studentId: string;
  deviceInfo: DeviceInfo;
}

const DeviceApprovalScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute();
  const params = route.params as RouteParams;

  const [loading, setLoading] = useState(false);
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);

  useEffect(() => {
    if (params?.deviceInfo) {
      setDeviceInfo(params.deviceInfo);
    } else {
      // Fallback: get device info if not passed
      getDeviceInfo().then(setDeviceInfo).catch(console.error);
    }
  }, [params]);

  const logDeviceApprovalActivity = async (
    userId: string,
    userEmail: string,
    userName: string,
    studentId: string,
    deviceInfo: DeviceInfo,
    approved: boolean
  ) => {
    try {
      const activityData = {
        userId,
        userEmail: userEmail.toLowerCase(),
        userName,
        studentId,
        action: approved ? "device_approved" : "device_rejected",
        details: approved
          ? `Device ${deviceInfo.deviceName} (${deviceInfo.platform}) approved for account access`
          : `Device ${deviceInfo.deviceName} (${deviceInfo.platform}) rejected for account access`,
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
        securityEvent: true,
        approvalEvent: true,
      };

      await addDoc(collection(db, "activityLogs"), activityData);
      console.log("✅ Device approval activity logged successfully");
    } catch (error) {
      console.error("❌ Error logging device approval activity:", error);
    }
  };

  const handleApproveDevice = async () => {
    if (!deviceInfo || !params) return;

    setLoading(true);
    try {
      console.log("🔐 Approving device registration...");

      // Register the device to the user
      await registerDeviceToUser(
        params.userId,
        params.userEmail,
        deviceInfo,
        params.userName,
        params.studentId
      );

      // Log the approval activity
      await logDeviceApprovalActivity(
        params.userId,
        params.userEmail,
        params.userName,
        params.studentId,
        deviceInfo,
        true
      );

      Alert.alert(
        "Device Approved",
        `Your device "${deviceInfo.deviceName}" has been successfully registered to your account.`,
        [
          {
            text: "Continue",
            onPress: () => {
              // Navigate to dashboard
              navigation.navigate("Main", { screen: "Dashboard" });
            },
          },
        ]
      );
    } catch (error: any) {
      console.error("❌ Error approving device:", error);
      Alert.alert(
        "Approval Failed",
        `Failed to approve device: ${error.message}`
      );
    } finally {
      setLoading(false);
    }
  };

  const handleRejectDevice = async () => {
    if (!deviceInfo || !params) return;

    Alert.alert(
      "Reject Device",
      "Are you sure you want to reject this device? You will need to contact an administrator to register a different device.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Reject",
          style: "destructive",
          onPress: async () => {
            try {
              // Log the rejection activity
              await logDeviceApprovalActivity(
                params.userId,
                params.userEmail,
                params.userName,
                params.studentId,
                deviceInfo,
                false
              );

              // Sign out the user
              const { signOut } = await import("firebase/auth");
              const { auth } = await import("../../src/firebase/config");
              await signOut(auth);

              Alert.alert(
                "Device Rejected",
                "This device has been rejected. Please contact an administrator if you need to register a different device.",
                [{ text: "OK", onPress: () => navigation.navigate("Login") }]
              );
            } catch (error) {}
          },
        },
      ]
    );
  };

  if (!deviceInfo) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#408EE0" />
        <Text style={styles.loadingText}>Loading device information...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContainer}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.content}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconContainer}>
              <Ionicons name="phone-portrait" size={48} color="#408EE0" />
            </View>
            <Text style={styles.title}>Device Approval Required</Text>
            <Text style={styles.subtitle}>
              Your device was previously reset by an administrator. Please
              review and approve this device to continue.
            </Text>
          </View>

          {/* Device Information Card */}
          <View style={styles.deviceCard}>
            <Text style={styles.cardTitle}>Device Information</Text>

            <View style={styles.deviceInfo}>
              <View style={styles.infoRow}>
                <Ionicons name="phone-portrait" size={20} color="#6B7280" />
                <Text style={styles.infoLabel}>Device Name:</Text>
                <Text style={styles.infoValue}>{deviceInfo.deviceName}</Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="hardware-chip" size={20} color="#6B7280" />
                <Text style={styles.infoLabel}>Device ID:</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {deviceInfo.deviceId}
                </Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="logo-apple" size={20} color="#6B7280" />
                <Text style={styles.infoLabel}>Platform:</Text>
                <Text style={styles.infoValue}>{deviceInfo.platform}</Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="build" size={20} color="#6B7280" />
                <Text style={styles.infoLabel}>Model:</Text>
                <Text style={styles.infoValue}>{deviceInfo.modelName}</Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="logo-android" size={20} color="#6B7280" />
                <Text style={styles.infoLabel}>Brand:</Text>
                <Text style={styles.infoValue}>{deviceInfo.brand}</Text>
              </View>

              <View style={styles.infoRow}>
                <Ionicons name="information-circle" size={20} color="#6B7280" />
                <Text style={styles.infoLabel}>OS Version:</Text>
                <Text style={styles.infoValue}>{deviceInfo.osVersion}</Text>
              </View>
            </View>
          </View>

          {/* Security Notice */}
          <View style={styles.securityNotice}>
            <Ionicons name="shield-checkmark" size={24} color="#10B981" />
            <Text style={styles.securityText}>
              This device will be linked to your account. Each account can only
              have one active device.
            </Text>
          </View>

          {/* Action Buttons */}
          <View style={styles.buttonContainer}>
            <TouchableOpacity
              style={[styles.rejectButton, loading && styles.disabledButton]}
              onPress={handleRejectDevice}
              disabled={loading}
              activeOpacity={0.8}
            >
              <Ionicons name="close-circle" size={20} color="#DC2626" />
              <Text style={styles.rejectButtonText}>Reject Device</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.approveButton, loading && styles.disabledButton]}
              onPress={handleApproveDevice}
              disabled={loading}
              activeOpacity={0.8}
            >
              {loading ? (
                <View style={styles.loadingButtonContent}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={styles.loadingButtonText}>Approving...</Text>
                </View>
              ) : (
                <View style={styles.approveButtonContent}>
                  <Ionicons name="checkmark-circle" size={20} color="#FFFFFF" />
                  <Text style={styles.approveButtonText}>Approve Device</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>
              If this is not your device or you did not request access, please
              reject it and contact an administrator.
            </Text>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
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
  loadingText: {
    marginTop: scale(16),
    fontSize: scale(16),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
  },
  scrollContainer: {
    flexGrow: 1,
    paddingVertical: scale(20),
  },
  content: {
    flex: 1,
    paddingHorizontal: scale(20),
  },
  header: {
    alignItems: "center",
    marginBottom: scale(32),
  },
  iconContainer: {
    width: scale(80),
    height: scale(80),
    borderRadius: scale(40),
    backgroundColor: "#EBF4FF",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: scale(16),
  },
  title: {
    fontSize: scale(24),
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    textAlign: "center",
    marginBottom: scale(8),
  },
  subtitle: {
    fontSize: scale(16),
    color: "#6B7280",
    textAlign: "center",
    lineHeight: scale(24),
  },
  deviceCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: scale(16),
    padding: scale(20),
    marginBottom: scale(24),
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
      web: {
        boxShadow: "0 2px 4px rgba(0, 0, 0, 0.1)",
      },
    }),
  },
  cardTitle: {
    fontSize: scale(18),
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: scale(16),
  },
  deviceInfo: {
    gap: scale(12),
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: scale(8),
  },
  infoLabel: {
    fontSize: scale(14),
    color: "#6B7280",
    fontWeight: isIOS ? "500" : "400",
    marginLeft: scale(12),
    flex: 1,
  },
  infoValue: {
    fontSize: scale(14),
    color: "#1F2937",
    fontWeight: isIOS ? "600" : "500",
    flex: 2,
    textAlign: "right",
  },
  securityNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFFBEB",
    padding: scale(16),
    borderRadius: scale(12),
    borderWidth: 1,
    borderColor: "#FDE68A",
    marginBottom: scale(32),
  },
  securityText: {
    fontSize: scale(14),
    color: "#D97706",
    fontWeight: isIOS ? "500" : "400",
    marginLeft: scale(12),
    lineHeight: scale(20),
    flex: 1,
  },
  buttonContainer: {
    flexDirection: "row",
    gap: scale(12),
    marginBottom: scale(32),
  },
  rejectButton: {
    flex: 1,
    backgroundColor: "#FEF2F2",
    borderWidth: 1,
    borderColor: "#FECACA",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: scale(16),
    borderRadius: scale(12),
    gap: scale(8),
  },
  rejectButtonText: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#DC2626",
  },
  approveButton: {
    flex: 2,
    backgroundColor: "#408EE0",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: scale(16),
    borderRadius: scale(12),
    gap: scale(8),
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
  approveButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  approveButtonText: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
  disabledButton: {
    opacity: 0.6,
  },
  loadingButtonContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: scale(8),
  },
  loadingButtonText: {
    fontSize: scale(16),
    fontWeight: isIOS ? "600" : "bold",
    color: "#FFFFFF",
  },
  footer: {
    alignItems: "center",
    paddingTop: scale(16),
    borderTopWidth: 1,
    borderTopColor: "#E5E7EB",
  },
  footerText: {
    fontSize: scale(12),
    color: "#9CA3AF",
    textAlign: "center",
    lineHeight: scale(18),
  },
});

export default DeviceApprovalScreen;
