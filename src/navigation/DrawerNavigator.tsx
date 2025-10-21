"use client";

import { Ionicons } from "@expo/vector-icons";
import {
  createDrawerNavigator,
  type DrawerContentComponentProps,
  DrawerContentScrollView,
} from "@react-navigation/drawer";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { BackupService } from "../services/BackupService";

// Screens
import HomeScreen from "../../app/(tabs)/HomeScreen";
import DashboardScreen from "../../app/DashboardScreen";
import ActivityLogScreen from "../screens/ActivityLogScreen";
import AnnouncementsScreen from "../screens/AnnouncementsScreen";
import AttendancesScreen from "../screens/AttendancesScreen";
import CEASAttendanceDetailScreen from "../screens/CEASAttendanceDetailScreen";
import CEASStudentListScreen from "../screens/CEASStudentListScreen";
import CMATAttendanceDetailScreen from "../screens/CMATAttendanceDetailScreen";
import CMATStudentListScreen from "../screens/CMATStudentListScreen";
import COCStudentListScreen from "../screens/COCStudentListScreen";
import CreateAnnouncementScreen from "../screens/CreateAnnouncementScreen";
import CreateEventScreen from "../screens/CreateEventScreen";
import EventsScreen from "../screens/EventsScreen";
import NotificationsScreen from "../screens/NotificationsScreen";
import ProfileScreen from "../screens/ProfileScreen";
import SanctionsListScreen from "../screens/SanctionsListScreen";
import SanctionsScreen from "../screens/SanctionsScreen";
import SettingsScreen from "../screens/SettingsScreen";
import SSAOScreen from "../screens/SSAOScreen";
import StudentAttendanceDetailScreen from "../screens/StudentAttendanceDetailScreen";

import AllStudentsScreen from "../screens/AllStudentsScreen";
import AttendanceListScreen from "../screens/AttendanceListScreen";
import AttendanceReportsScreen from "../screens/AttendanceReportsScreen";
import DeviceManagementScreen from "../screens/DeviceManagementScreen";
import HelpCenterScreen from "../screens/HelpCenterScreen";

// Department-specific Sanctions Screens
import CEASSanctionsScreen from "../screens/CEASSanctionsScreen";
import CMATSanctionsScreen from "../screens/CMATSanctionsScreen";
import COCSanctionsScreen from "../screens/COCSanctionsScreen";

import { auth, db } from "../../src/firebase/config";
import type { DrawerStackParamList, UserType } from "./types";

const Drawer = createDrawerNavigator<DrawerStackParamList>();

const isIOS = Platform.OS === "ios";

interface CustomDrawerProps extends DrawerContentComponentProps {
  user: UserType | null;
  unseenCount: number;
}

const CustomDrawerContent = ({
  user,
  unseenCount,
  ...props
}: CustomDrawerProps) => {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const isAdmin = user?.isAdmin ?? false;
  const department = user?.department ?? "";
  const hasAdminAccess = isAdmin; // Any user with isAdmin: true gets admin access

  const handleLogout = () => {
    const performLogout = async () => {
      try {
        console.log("[Logout] Starting logout process...");
        setIsLoggingOut(true);
        await signOut(auth);
        console.log("[Logout] Successfully signed out from Firebase");
        // Navigation will be handled automatically by auth state change
      } catch (error) {
        console.error("[Logout] Error during logout:", error);
        if (Platform.OS === "web") {
          window.alert("Failed to logout. Please try again.");
        } else {
          Alert.alert("Error", "Failed to logout. Please try again.");
        }
      } finally {
        setIsLoggingOut(false);
      }
    };

    if (Platform.OS === "web") {
      // Use browser confirm for web
      if (window.confirm("Are you sure you want to logout?")) {
        performLogout();
      }
    } else {
      // Use React Native Alert for mobile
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
            onPress: performLogout,
          },
        ],
        { cancelable: true }
      );
    }
  };

  const renderUserSection = () => (
    <View style={styles.userSection}>
      <View style={styles.avatarContainer}>
        <Ionicons name="person-circle" size={60} color="#3B82F6" />
      </View>
      <View style={styles.userInfo}>
        <Text style={styles.userName} numberOfLines={1}>
          {user?.fullName || "Guest User"}
        </Text>
        <Text style={styles.userEmail} numberOfLines={1}>
          {user?.email || "No email"}
        </Text>
        {isAdmin && (
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>Administrator</Text>
          </View>
        )}
      </View>
    </View>
  );

  const renderSectionHeader = (title: string) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionHeaderText}>{title}</Text>
    </View>
  );

  const renderDrawerItem = (
    label: string,
    iconName: string,
    onPress: () => void,
    badge?: number,
    isDestructive?: boolean
  ) => (
    <TouchableOpacity
      style={[styles.drawerItem, isDestructive && styles.destructiveItem]}
      onPress={onPress}
      activeOpacity={0.7}
      disabled={isLoggingOut}
    >
      <View style={styles.drawerItemContent}>
        <Ionicons
          name={iconName as any}
          size={22}
          color={isDestructive ? "#EF4444" : "#6B7280"}
        />
        <Text
          style={[
            styles.drawerItemLabel,
            isDestructive && styles.destructiveLabel,
          ]}
        >
          {label}
        </Text>
        {badge !== undefined && badge > 0 && (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>
              {badge > 99 ? "99+" : String(badge)}
            </Text>
          </View>
        )}
        {isLoggingOut && label === "Logout" && (
          <View style={styles.loadingIndicator}>
            <Text style={styles.loadingText}>{"..."}</Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.drawerContainer}>
      <StatusBar
        barStyle={isIOS ? "dark-content" : "dark-content"}
        backgroundColor={isIOS ? undefined : "#FFFFFF"}
        translucent={false}
      />
      {renderUserSection()}
      <DrawerContentScrollView
        {...props}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Main Navigation */}
        {renderSectionHeader("Navigation")}
        {renderDrawerItem("Home", "home-outline", () =>
          props.navigation.navigate("Home")
        )}
        {renderDrawerItem("Profile", "person-outline", () =>
          props.navigation.navigate("Profile")
        )}
        {renderDrawerItem("Settings", "settings-outline", () =>
          props.navigation.navigate("Settings")
        )}
        {renderDrawerItem("Help Center", "help-circle-outline", () =>
          props.navigation.navigate("HelpCenter")
        )}
        {renderDrawerItem("SSAO Officers", "people-outline", () =>
          props.navigation.navigate("SSAO")
        )}
        {renderDrawerItem("Sanctions", "warning-outline", () =>
          props.navigation.navigate("SanctionList")
        )}

        {/* Admin Section */}
        {hasAdminAccess && (
          <>
            <View style={styles.divider} />
            {renderSectionHeader("Administration")}
            {renderDrawerItem("Dashboard", "speedometer-outline", () =>
              props.navigation.navigate("Dashboard")
            )}
            {/* {renderDrawerItem("Create Event", "calendar-outline", () => props.navigation.navigate("CreateEvent"))} */}
            {/* {renderDrawerItem("Create Announcement", "megaphone-outline", () =>
              props.navigation.navigate("CreateAnnouncement"),
            )} */}
            {/* Activity Log - Admin Only */}
            {renderDrawerItem("Activity Log", "time-outline", () =>
              props.navigation.navigate("ActivityLog")
            )}

            <TouchableOpacity
              onPress={() => setAttendanceOpen(!attendanceOpen)}
              style={[styles.drawerItem, styles.drawerItemContent]}
              activeOpacity={0.7}
            >
              <Ionicons name="list-outline" size={22} color="#6B7280" />
              <Text style={styles.drawerItemLabel}>Attendance Sanctions</Text>
              <Ionicons
                name={
                  attendanceOpen ? "chevron-up-outline" : "chevron-down-outline"
                }
                size={16}
                color="#6B7280"
                style={{ marginLeft: "auto" }}
              />
            </TouchableOpacity>
            {attendanceOpen && (
              <View style={{ marginLeft: 30 }}>
                {renderDrawerItem(
                  "CMAT Attendance",
                  "list-outline",
                  () => props.navigation.navigate("CMATAttendance"),
                  unseenCount
                )}
                {renderDrawerItem("CEAS Attendance", "list-outline", () =>
                  props.navigation.navigate("CEASAttendance")
                )}
                {renderDrawerItem("COC Attendance", "list-outline", () =>
                  props.navigation.navigate("COCAttendance")
                )}
              </View>
            )}
            {renderDrawerItem(
              "Backup Data",
              "cloud-upload-outline",
              async () => {
                Alert.alert(
                  "Create Data Backup",
                  "This will create a backup of all application data. The backup file will be saved to your device and you can share it via email or other apps.\n\nDo you want to proceed?",
                  [
                    {
                      text: "Cancel",
                      style: "cancel",
                    },
                    {
                      text: "Create Backup",
                      style: "default",
                      onPress: async () => {
                        try {
                          Alert.alert(
                            "Backup in Progress",
                            "Creating backup... This may take a few minutes."
                          );

                          const fileUri = await BackupService.createBackup();
                          const backupInfo = await BackupService.getBackupInfo(
                            fileUri
                          );

                          Alert.alert(
                            "Backup Created Successfully",
                            `Backup file created with ${
                              backupInfo.collections.length
                            } data collections.\n\nFile size: ${BackupService.formatFileSize(
                              backupInfo.size
                            )}\n\nDo you want to share the backup file?`,
                            [
                              {
                                text: "Not Now",
                                style: "cancel",
                              },
                              {
                                text: "Share Backup",
                                onPress: async () => {
                                  try {
                                    await BackupService.shareBackup(fileUri);
                                  } catch (shareError) {
                                    console.error(
                                      "[Backup] Share error:",
                                      shareError
                                    );
                                    Alert.alert(
                                      "Share Error",
                                      "Failed to share backup file. The file is saved locally."
                                    );
                                  }
                                },
                              },
                            ]
                          );
                        } catch (error) {
                          console.error("[Backup] Error:", error);
                          Alert.alert(
                            "Backup Failed",
                            "Failed to create backup. Please check your internet connection and try again."
                          );
                        }
                      },
                    },
                  ],
                  { cancelable: true }
                );
              }
            )}
            {/* Reports Parent */}
            <TouchableOpacity
              onPress={() => setReportsOpen(!reportsOpen)}
              style={[styles.drawerItem, styles.drawerItemContent]}
              activeOpacity={0.7}
            >
              <Ionicons name="bar-chart-outline" size={22} color="#6B7280" />
              <Text style={styles.drawerItemLabel}>Reports</Text>
              <Ionicons
                name={
                  reportsOpen ? "chevron-up-outline" : "chevron-down-outline"
                }
                size={16}
                color="#6B7280"
                style={{ marginLeft: "auto" }}
              />
            </TouchableOpacity>

            {/* Submenu when expanded */}
            {reportsOpen && (
              <View style={{ marginLeft: 30 }}>
                {renderDrawerItem(
                  "Attendance Reports",
                  "document-text-outline",
                  () => props.navigation.navigate("AttendanceReports")
                )}
                {renderDrawerItem(
                  "Attendance List",
                  "list-circle-outline",
                  () => props.navigation.navigate("AttendanceList")
                )}
                {renderDrawerItem("Sanctions List", "warning-outline", () =>
                  props.navigation.navigate("SanctionsList")
                )}
              </View>
            )}

            {/* Registered Devices - Admin Only */}
            {renderDrawerItem(
              "Registered Devices",
              "phone-portrait-outline",
              () => props.navigation.navigate("DeviceManagement")
            )}
            {/* All Students - Admin Only */}
            {renderDrawerItem("All students", "school-outline", () =>
              props.navigation.navigate("AllStudents")
            )}
          </>
        )}

        {/* Account Section */}
        <View style={styles.divider} />
        {renderSectionHeader("Account")}
        {renderDrawerItem(
          "Logout",
          "log-out-outline",
          handleLogout,
          undefined,
          true
        )}
      </DrawerContentScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        {/* <Text style={styles.footerText}>SSAO Attendance App</Text>
        <Text style={styles.versionText}>Copyright 2025</Text> */}
      </View>
    </View>
  );
};

const DrawerNavigator = () => {
  const [user, setUser] = useState<UserType | null>(null);
  const [loading, setLoading] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);

  useEffect(() => {
    let userDocUnsubscribe: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const userDocRef = doc(db, "users", currentUser.uid);

          // Set up real-time listener for user document changes
          userDocUnsubscribe = onSnapshot(
            userDocRef,
            (userDoc) => {
              if (userDoc.exists()) {
                const data = userDoc.data();
                setUser({
                  id: currentUser.uid,
                  uid: currentUser.uid,
                  fullName: data.fullName ?? "",
                  studentId: data.studentId ?? "",
                  email: data.email ?? "",
                  isAdmin: data.isAdmin ?? false,
                  department: data.department ?? "",
                  course: data.course ?? "",
                  year: data.year ?? "",
                  section: data.section ?? "",
                  role: data.role ?? "user",
                });
              } else {
                setUser(null);
              }
              setLoading(false);
            },
            (error) => {
              console.error("Error listening to user data:", error);
              setUser(null);
              setLoading(false);
            }
          );
        } catch (error) {
          console.error("Error setting up user listener:", error);
          setUser(null);
          setLoading(false);
        }
      } else {
        setUser(null);
        setLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (userDocUnsubscribe) {
        userDocUnsubscribe();
      }
    };
  }, []);

  useEffect(() => {
    const fetchUnseenCount = async () => {
      try {
        if (user?.isAdmin) {
          const q = query(
            collection(db, "attendances"),
            where("viewedByAdmin", "==", false)
          );
          const snapshot = await getDocs(q);
          setUnseenCount(snapshot.size);
        }
      } catch (error) {
        console.error("Failed to fetch unseen attendance:", error);
      }
    };

    if (user) {
      fetchUnseenCount();
      const interval = setInterval(fetchUnseenCount, 30000); // Check every 30 seconds
      return () => clearInterval(interval);
    }
  }, [user]);

  if (loading) {
    return null; // Or a loading component
  }

  const isAdmin = user?.isAdmin ?? false;
  const department = user?.department ?? "";
  const isRheaLynAdmin =
    user?.fullName?.trim().toLowerCase() === "rhea lyn nobleza benong" &&
    isAdmin;
  const isNormyn = user?.fullName?.trim().toLowerCase() === "normyn mamar";
  const hasAdminAccess = isAdmin; // Any user with isAdmin: true gets admin access

  return (
    <Drawer.Navigator
      initialRouteName={hasAdminAccess ? "Dashboard" : "Home"}
      drawerContent={(props: DrawerContentComponentProps) => (
        <CustomDrawerContent {...props} user={user} unseenCount={unseenCount} />
      )}
      screenOptions={({ navigation }: { navigation: any }) => ({
        headerShown: true,
        headerTitle: "",
        headerTitleAlign: "center",
        headerStyle: {
          backgroundColor: "#FFFFFF",
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: "#E5E7EB",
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
        headerTintColor: "#1F2937",
        headerLeft: ({ tintColor }: { tintColor?: string }) => (
          <TouchableOpacity
            onPress={() => navigation.openDrawer()}
            style={styles.menuButton}
            activeOpacity={0.7}
          >
            <Ionicons name="menu" size={24} color={tintColor ?? "#1F2937"} />
          </TouchableOpacity>
        ),
        drawerStyle: {
          backgroundColor: "#FFFFFF",
          width: Platform.select({ ios: 300, android: 280 }),
        },
      })}
    >
      {/* Public Screens */}
      {hasAdminAccess && (
        <Drawer.Screen name="Dashboard" component={DashboardScreen} />
      )}
      <Drawer.Screen
        name="Home"
        component={HomeScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="Profile"
        component={ProfileScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="SSAO"
        component={SSAOScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="SanctionList"
        component={SanctionsScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />

      {/* Hidden Screens */}
      <Drawer.Screen
        name="Attendances"
        component={AttendancesScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="Events"
        component={EventsScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="Announcements"
        component={AnnouncementsScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="StudentAttendanceDetail"
        component={StudentAttendanceDetailScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="CMATAttendanceDetail"
        component={CMATAttendanceDetailScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="CEASAttendanceDetail"
        component={CEASAttendanceDetailScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="DeviceManagement"
        component={DeviceManagementScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />
      <Drawer.Screen
        name="HelpCenter"
        component={HelpCenterScreen}
        options={{ drawerItemStyle: { display: "none" } }}
      />

      {/* Admin Screens */}
      {hasAdminAccess && (
        <>
          <Drawer.Screen
            name="CreateEvent"
            component={CreateEventScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
          <Drawer.Screen
            name="CreateAnnouncement"
            component={CreateAnnouncementScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
          <Drawer.Screen
            name="ActivityLog"
            component={ActivityLogScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />

          <Drawer.Screen
            name="CMATAttendance"
            component={CMATStudentListScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
          <Drawer.Screen
            name="COCAttendance"
            component={COCStudentListScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
          <Drawer.Screen
            name="CEASAttendance"
            component={CEASStudentListScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />

          <Drawer.Screen
            name="CMATSanctions"
            component={CMATSanctionsScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
          <Drawer.Screen
            name="COCSanctions"
            component={COCSanctionsScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
          <Drawer.Screen
            name="CEASSanctions"
            component={CEASSanctionsScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />

          <Drawer.Screen
            name="AttendanceReports"
            component={AttendanceReportsScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />

          <Drawer.Screen
            name="AttendanceList"
            component={AttendanceListScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />

          <Drawer.Screen
            name="AllStudents"
            component={AllStudentsScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />

          <Drawer.Screen
            name="SanctionsList"
            component={SanctionsListScreen}
            options={{ drawerItemStyle: { display: "none" } }}
          />
        </>
      )}
    </Drawer.Navigator>
  );
};

const styles = StyleSheet.create({
  drawerContainer: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  userSection: {
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        paddingTop: 60, // Account for status bar
      },
      android: {
        paddingTop: 40,
      },
    }),
  },
  avatarContainer: {
    alignItems: "center",
    marginBottom: 16,
  },
  userInfo: {
    alignItems: "center",
  },
  userName: {
    fontSize: 18,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 4,
    textAlign: "center",
  },
  userEmail: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 8,
    textAlign: "center",
  },
  adminBadge: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  adminBadgeText: {
    fontSize: 12,
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
  },
  scrollContent: {
    paddingTop: 8,
  },
  sectionHeader: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: "#F8FAFC",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  sectionHeaderText: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  drawerItem: {
    marginHorizontal: 12,
    marginVertical: 2,
    borderRadius: 8,
  },
  destructiveItem: {
    backgroundColor: "#FEF2F2",
  },
  drawerItemContent: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  drawerItemLabel: {
    fontSize: 16,
    color: "#374151",
    marginLeft: 16,
    flex: 1,
    fontWeight: isIOS ? "400" : "normal",
  },
  destructiveLabel: {
    color: "#EF4444",
    fontWeight: isIOS ? "500" : "bold",
  },
  badge: {
    backgroundColor: "#EF4444",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 2,
    minWidth: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: 12,
    color: "#FFFFFF",
    fontWeight: isIOS ? "600" : "bold",
  },
  loadingIndicator: {
    marginLeft: 8,
  },
  loadingText: {
    fontSize: 16,
    color: "#EF4444",
    fontWeight: isIOS ? "600" : "bold",
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: "#E5E7EB",
    marginVertical: 8,
    marginHorizontal: 20,
  },
  footer: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
    backgroundColor: "#F8FAFC",
  },
  footerText: {
    fontSize: 14,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    textAlign: "center",
  },
  versionText: {
    fontSize: 12,
    color: "#6B7280",
    textAlign: "center",
    marginTop: 4,
  },
  menuButton: {
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 8,
  },
});

export default DrawerNavigator;
