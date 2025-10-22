import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useNavigation } from "@react-navigation/native";
import * as LocalAuthentication from "expo-local-authentication";
import { signOut } from "firebase/auth";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useUserSettings } from "../../hooks/useUserSettings";
import { useAuth } from "../../src/context/AuthContext";
import { auth } from "../../src/firebase/config";
import { clearBiometricCredentials } from "../../utils/biometric-login";

const isIOS = Platform.OS === "ios";

const SettingsScreen = () => {
  const navigation = useNavigation();
  const { settings, loading, updateSetting } = useUserSettings();
  const { user } = useAuth();
  const [biometricAvailable, setBiometricAvailable] = useState(false);

  useEffect(() => {
    const checkBiometricAvailability = async () => {
      try {
        if (Platform.OS === "web") {
          setBiometricAvailable(false);
          return;
        }
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        setBiometricAvailable(hasHardware && isEnrolled);
      } catch (error) {
        console.error("Error checking biometric availability:", error);
        setBiometricAvailable(false);
      }
    };
    checkBiometricAvailability();
  }, []);

  const handleBiometricToggle = async (value: boolean) => {
    if (value) {
      Alert.alert(
        "Enable Biometric Authentication",
        "Biometric authentication will be enabled. Your credentials will be securely stored and used for quick access on future logins.",
        [
          {
            text: "Cancel",
            style: "cancel",
            onPress: () => {
              // Revert toggle
              updateSetting("biometricEnabled", false);
            },
          },
          {
            text: "Enable",
            onPress: async () => {
              // Store in AsyncStorage for non-authenticated access
              try {
                await AsyncStorage.setItem(
                  "biometricEnabled",
                  JSON.stringify(true)
                );
                console.log("✅ Biometric setting stored in AsyncStorage");
              } catch (error) {
                console.error("❌ Failed to store biometric setting:", error);
              }
              updateSetting("biometricEnabled", true);
            },
          },
        ],
        { cancelable: false }
      );
    } else {
      // Clear stored biometric credentials when disabling
      try {
        await clearBiometricCredentials();
        console.log("✅ Biometric credentials cleared on disable");
      } catch (error) {
        console.error("❌ Failed to clear biometric credentials:", error);
      }

      // Clear from AsyncStorage
      try {
        await AsyncStorage.setItem("biometricEnabled", JSON.stringify(false));
        console.log("✅ Biometric setting cleared from AsyncStorage");
      } catch (error) {
        console.error("❌ Failed to clear biometric setting:", error);
      }

      updateSetting("biometricEnabled", false);
    }
  };

  const handleLogout = () => {
    Alert.alert(
      "Confirm Logout",
      "Are you sure you want to logout?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: async () => {
            try {
              await signOut(auth);
              // Navigation will be handled automatically by auth state change
            } catch (error) {
              console.error("Logout error:", error);
              Alert.alert("Error", "Failed to logout. Please try again.");
            }
          },
        },
      ],
      { cancelable: true }
    );
  };

  const renderSettingItem = (
    title: string,
    iconName: string,
    subtitle: string = "",
    rightComponent?: any,
    onPress?: () => void,
    isDestructive: boolean = false
  ) => (
    <TouchableOpacity
      style={[styles.settingItem, isDestructive && styles.destructiveItem]}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={!onPress}
    >
      <View style={styles.settingItemContent}>
        <Ionicons
          name={iconName as any}
          size={24}
          color={isDestructive ? "#EF4444" : "#6B7280"}
          style={styles.settingIcon}
        />
        <View style={styles.settingTextContainer}>
          <Text
            style={[
              styles.settingTitle,
              isDestructive && styles.destructiveText,
            ]}
          >
            {title}
          </Text>
          {subtitle && <Text style={styles.settingSubtitle}>{subtitle}</Text>}
        </View>
        {rightComponent}
      </View>
    </TouchableOpacity>
  );

  const renderSectionHeader = (title: string) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderText}>{title}</Text>
    </View>
  );

  // const handleDeleteAccount = async () => {
  //   if (!user) {
  //     Alert.alert("Error", "No user logged in.")
  //     return
  //   }

  //   Alert.alert(
  //     "Delete Account",
  //     "Are you sure you want to delete your account? This action cannot be undone and will:\n\n• Delete your account from Firebase Auth\n• Remove all your data from the database\n• Unregister your device\n• Log you out immediately",
  //     [
  //       {
  //         text: "Cancel",
  //         style: "cancel",
  //       },
  //       {
  //         text: "Delete Account",
  //         style: "destructive",
  //         onPress: async () => {
  //           try {
  //             console.log("🗑️ Starting account deletion process for user:", user.uid)

  //             // Step 1: Log the deletion attempt
  //             await setDoc(doc(collection(db, "deletedAccounts")), {
  //               userId: user.uid,
  //               email: user.email,
  //               fullName: user.fullName,
  //               studentId: user.studentId,
  //               deletionTimestamp: serverTimestamp(),
  //               deletionReason: "user_initiated",
  //               deviceInfo: {
  //                 platform: Platform.OS,
  //                 deletedFromDevice: true,
  //               },
  //             })

  //             // Step 2: Clean up Firestore data
  //             console.log("🧹 Cleaning up Firestore data...")

  //             const batch = writeBatch(db)

  //             // Delete user document
  //             const userDocRef = doc(db, "users", user.uid)
  //             batch.delete(userDocRef)

  //             // Delete user settings
  //             const settingsQuery = query(collection(db, "userSettings"), where("userId", "==", user.uid))
  //             const settingsSnapshot = await getDocs(settingsQuery)
  //             settingsSnapshot.docs.forEach((doc) => {
  //               batch.delete(doc.ref)
  //             })

  //             // Delete attendance records
  //             const attendanceQuery = query(collection(db, "attendance"), where("userId", "==", user.uid))
  //             const attendanceSnapshot = await getDocs(attendanceQuery)
  //             attendanceSnapshot.docs.forEach((doc) => {
  //               batch.delete(doc.ref)
  //             })

  //             // Delete activity logs
  //             const activityQuery = query(collection(db, "activityLogs"), where("userId", "==", user.uid))
  //             const activitySnapshot = await getDocs(activityQuery)
  //             activitySnapshot.docs.forEach((doc) => {
  //               batch.delete(doc.ref)
  //             })

  //             // Delete sanctions
  //             const sanctionsQuery = query(collection(db, "sanctions"), where("studentId", "==", user.studentId))
  //             const sanctionsSnapshot = await getDocs(sanctionsQuery)
  //             sanctionsSnapshot.docs.forEach((doc) => {
  //               batch.delete(doc.ref)
  //             })

  //             // Commit batch deletion
  //             await batch.commit()
  //             console.log("✅ Firestore data cleanup completed")

  //             // Step 3: Reset device registration
  //             console.log("📱 Resetting device registration...")
  //             await resetDeviceRegistration(user.uid)
  //             console.log("✅ Device registration reset completed")

  //             // Step 4: Clear biometric credentials
  //             console.log("🔐 Clearing biometric credentials...")
  //             try {
  //               await clearBiometricCredentials()
  //               console.log("✅ Biometric credentials cleared")
  //             } catch (bioError) {
  //               console.warn("⚠️ Failed to clear biometric credentials:", bioError)
  //             }

  //             // Step 5: Clear AsyncStorage
  //             console.log("💾 Clearing local storage...")
  //             try {
  //               await AsyncStorage.clear()
  //               console.log("✅ Local storage cleared")
  //             } catch (storageError) {
  //               console.warn("⚠️ Failed to clear local storage:", storageError)
  //             }

  //             // Step 6: Delete Firebase Auth user
  //             console.log("🔥 Deleting Firebase Auth user...")
  //             const currentUser = auth.currentUser
  //             if (currentUser) {
  //               await deleteUser(currentUser)
  //               console.log("✅ Firebase Auth user deleted")
  //             } else {
  //               throw new Error("No current user found for deletion")
  //             }

  //             // Step 7: Log successful deletion
  //             await setDoc(doc(collection(db, "accountDeletionLogs")), {
  //               userId: user.uid,
  //               email: user.email,
  //               deletionTimestamp: serverTimestamp(),
  //               success: true,
  //               cleanupSteps: [
  //                 "logged_deletion_attempt",
  //                 "deleted_user_document",
  //                 "deleted_user_settings",
  //                 "deleted_attendance_records",
  //                 "deleted_activity_logs",
  //                 "deleted_sanctions",
  //                 "reset_device_registration",
  //                 "cleared_biometric_credentials",
  //                 "cleared_local_storage",
  //                 "deleted_auth_user",
  //               ],
  //             })

  //             Alert.alert(
  //               "Account Deleted",
  //               "Your account has been successfully deleted. You will now be logged out.",
  //               [
  //                 {
  //                   text: "OK",
  //                   onPress: () => {
  //                     // Force logout (though auth state change should handle this)
  //                     signOut(auth).catch(console.error)
  //                   },
  //                 },
  //               ]
  //             )

  //           } catch (error: any) {
  //             console.error("❌ Account deletion failed:", error)

  //             // Log failed deletion attempt
  //             try {
  //               await setDoc(doc(collection(db, "accountDeletionLogs")), {
  //                 userId: user?.uid || "unknown",
  //                 email: user?.email || "unknown",
  //                 deletionTimestamp: serverTimestamp(),
  //                 success: false,
  //                 error: error.message,
  //                 errorCode: error.code,
  //               })
  //             } catch (logError) {
  //               console.error("❌ Failed to log deletion error:", logError)
  //             }

  //             Alert.alert(
  //               "Deletion Failed",
  //               `Failed to delete account: ${error.message}. Please contact support if this persists.`,
  //               [{ text: "OK" }]
  //             )
  //           }
  //         },
  //       },
  //     ],
  //     { cancelable: true },
  //   )
  // }

  const biometricLabel = isIOS ? "Face ID" : "Fingerprint";

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Account Settings */}
      {/* {renderSectionHeader("Account")}
      {renderSettingItem(
        "Change Password",
        "key-outline",
        "Update your account password",
        <Ionicons name="chevron-forward" size={20} color="#6B7280" />,
        () => {
          Alert.alert("Change Password", "Change password feature not implemented yet.")
        },
      )} */}
      {/* {renderSettingItem(
        "Registered Devices",
        "phone-portrait-outline",
        "Manage registered devices",
        <Ionicons name="chevron-forward" size={20} color="#6B7280" />,
        () => {
          // Fix: Check user role from AuthContext with correct property 'role'
          if (user && user.role === "admin") {
            navigation.navigate("DeviceManagement" as never)
          } else {
            Alert.alert("Access Denied", "Only administrators can access device management.")
          }
        },
      )} */}
      {renderSettingItem(
        "OTP Generator",
        "shield-checkmark-outline",
        "Enable OTP generation for security",
        <Switch
          value={settings.otpEnabled || false}
          onValueChange={(value: boolean) => updateSetting("otpEnabled", value)}
          trackColor={{ false: "#D1D5DB", true: "#3B82F6" }}
          thumbColor={settings.otpEnabled || false ? "#FFFFFF" : "#F3F4F6"}
        />
      )}
      {renderSettingItem(
        "Contact Us",
        "mail-outline",
        "Get in touch with us",
        <Ionicons name="chevron-forward" size={20} color="#6B7280" />,
        () => {
          Linking.openURL("mailto:contact@gmail.com");
        }
      )}
      {renderSettingItem(
        `${biometricLabel} Enabled`,
        isIOS ? "eye" : "finger-print-outline",
        `Use ${biometricLabel.toLowerCase()} for authentication`,
        <Switch
          value={settings.biometricEnabled}
          onValueChange={handleBiometricToggle}
          trackColor={{ false: "#D1D5DB", true: "#3B82F6" }}
          thumbColor={settings.biometricEnabled ? "#FFFFFF" : "#F3F4F6"}
          disabled={!biometricAvailable}
        />
      )}

      {/* Account Actions */}
      {/* {renderSectionHeader("Account Actions")} */}
      {/* {renderSettingItem(
        "Delete My User Account",
        "trash-outline",
        "Permanently delete your account",
        undefined,
        handleDeleteAccount,
        true,
      )} */}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  sectionHeader: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    marginTop: 8,
  },
  sectionHeaderText: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  settingItem: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginVertical: 2,
    borderRadius: 8,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  destructiveItem: {
    backgroundColor: "#FEF2F2",
  },
  settingItemContent: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  settingIcon: {
    marginRight: 16,
  },
  settingTextContainer: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    color: "#374151",
    fontWeight: isIOS ? "500" : "normal",
  },
  destructiveText: {
    color: "#EF4444",
    fontWeight: isIOS ? "600" : "bold",
  },
  settingSubtitle: {
    fontSize: 14,
    color: "#6B7280",
    marginTop: 2,
  },
});

export default SettingsScreen;
