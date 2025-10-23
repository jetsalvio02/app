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

// Screens
import HomeScreen from "../../app/(tabs)/HomeScreen";
import DashboardScreen from "../../app/DashboardScreen";
import ActivityLogScreen from "../screens/ActivityLogScreen";
import AllStudentsScreen from "../screens/AllStudentsScreen";
import AnnouncementsScreen from "../screens/AnnouncementsScreen";
import AttendancesScreen from "../screens/AttendancesScreen";
import CEASAttendanceDetailScreen from "../screens/CEASAttendanceDetailScreen";
import CEASStudentListScreen from "../screens/CEASStudentListScreen";
import CMATAttendanceDetailScreen from "../screens/CMATAttendanceDetailScreen";
import CMATStudentListScreen from "../screens/CMATStudentListScreen";
import COCStudentListScreen from "../screens/COCStudentListScreen";
import CoordinatorScreen from "../screens/CoordinatorScreen";
import CreateAnnouncementScreen from "../screens/CreateAnnouncementScreen";
import CreateEventScreen from "../screens/CreateEventScreen";
import EventsScreen from "../screens/EventsScreen";
import NotificationsScreen from "../screens/NotificationsScreen";
import ProfileScreen from "../screens/ProfileScreen";
import SanctionsScreen from "../screens/SanctionsScreen";
import SSAOScreen from "../screens/SSAOScreen";
import StudentAttendanceDetailScreen from "../screens/StudentAttendanceDetailScreen";

// Department-specific Sanctions Screens
import CEASSanctionsScreen from "../screens/CEASSanctionsScreen";
import CMATSanctionsScreen from "../screens/CMATSanctionsScreen";
import COCSanctionsScreen from "../screens/COCSanctionsScreen";

import { auth, db } from "../firebase/config";
import type { DrawerStackParamList, UserType } from "../navigation/types";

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

  // Role-based access control
  const userRole = user?.role ?? "student";
  const userDepartment = user?.department ?? "";
  const isCoordinator = userRole === "coordinator";
  const isAdmin = userRole === "admin";
  const isStudent = userRole === "student";

  // Access levels
  const hasCoordinatorAccess = isCoordinator;
  const hasAdminAccess = isCoordinator || isAdmin;
  const hasStudentAccess = true; // All users have basic access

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
              setIsLoggingOut(true);
              await signOut(auth);
              // Navigation will be handled automatically by auth state change
            } catch (error) {
              console.error("Logout error:", error);
              Alert.alert("Error", "Failed to logout. Please try again.");
            } finally {
              setIsLoggingOut(false);
            }
          },
        },
      ],
      { cancelable: true }
    );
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
        {(isCoordinator || isAdmin) && (
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>
              {isCoordinator ? "Coordinator" : "Administrator"}
            </Text>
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
        {hasAdminAccess &&
          renderDrawerItem("Dashboard", "speedometer-outline", () =>
            props.navigation.navigate("Dashboard")
          )}

        {renderDrawerItem("Home", "home-outline", () =>
          props.navigation.navigate("Home")
        )}
        {renderDrawerItem("Profile", "person-outline", () =>
          props.navigation.navigate("Profile")
        )}
        {renderDrawerItem("SSAO Officers", "people-outline", () =>
          props.navigation.navigate("SSAO")
        )}
        {renderDrawerItem("Events", "calendar-outline", () =>
          props.navigation.navigate("Events")
        )}
        {renderDrawerItem("Submit Excuse", "document-text-outline", () =>
          props.navigation.navigate("ExcuseSubmission")
        )}
        {renderDrawerItem("Sanctions", "warning-outline", () =>
          props.navigation.navigate("SanctionList")
        )}

        {/* Coordinator Section */}
        {hasCoordinatorAccess && (
          <>
            <View style={styles.divider} />
            {renderSectionHeader("Coordinator")}
            {renderDrawerItem("User Management", "settings-outline", () =>
              props.navigation.navigate("Coordinator")
            )}
          </>
        )}

        {/* Admin Section */}
        {hasAdminAccess && (
          <>
            <View style={styles.divider} />
            {renderSectionHeader("Administration")}
            {renderDrawerItem("Create Event", "calendar-outline", () =>
              props.navigation.navigate("CreateEvent")
            )}
            {renderDrawerItem("Create Announcement", "megaphone-outline", () =>
              props.navigation.navigate("CreateAnnouncement")
            )}
            {renderDrawerItem(
              "Review Excuses",
              "checkmark-circle-outline",
              () => props.navigation.navigate("ExcuseReview")
            )}
            {/* Activity Log - Admin Only */}
            {renderDrawerItem("Activity Log", "time-outline", () =>
              props.navigation.navigate("ActivityLog")
            )}

            {/* Department-specific attendance based on user's department */}
            {(isCoordinator || userDepartment === "CMAT") &&
              renderDrawerItem(
                "CMAT Attendance",
                "list-outline",
                () => props.navigation.navigate("CMATAttendance"),
                unseenCount
              )}
            {(isCoordinator || userDepartment === "CEAS") &&
              renderDrawerItem("CEAS Attendance", "list-outline", () =>
                props.navigation.navigate("CEASAttendance")
              )}
            {(isCoordinator || userDepartment === "COC") &&
              renderDrawerItem("COC Attendance", "list-outline", () =>
                props.navigation.navigate("COCAttendance")
              )}

            {/* All Students - Coordinator Only */}
            {isCoordinator &&
              renderDrawerItem("All Students", "people-outline", () =>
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
        <Text style={styles.footerText}>SSAO Attendance App</Text>
        <Text style={styles.versionText}>Version 1.0.0</Text>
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
                  role: data.role ?? "student",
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
        if (user?.role === "admin" || user?.role === "coordinator") {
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

  // Role-based initial route
  const userRole = user?.role ?? "student";
  const userDepartment = user?.department ?? "";
  const hasAdminAccess = userRole === "coordinator" || userRole === "admin";
  const initialRouteName = hasAdminAccess ? "Dashboard" : "Home";

  return (
    <Drawer.Navigator
      initialRouteName={initialRouteName}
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
        <Drawer.Screen
          name="Dashboard"
          component={DashboardScreen}
          options={{ drawerItemStyle: { display: "none" } }}
        />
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

      {/* Coordinator Screen */}
      {userRole === "coordinator" && (
        <Drawer.Screen
          name="Coordinator"
          component={CoordinatorScreen}
          options={{ drawerItemStyle: { display: "none" } }}
        />
      )}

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

          {/* Department-specific screens based on user role and department */}
          {(userRole === "coordinator" || userDepartment === "CMAT") && (
            <Drawer.Screen
              name="CMATAttendance"
              component={CMATStudentListScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}
          {(userRole === "coordinator" || userDepartment === "COC") && (
            <Drawer.Screen
              name="COCAttendance"
              component={COCStudentListScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}
          {(userRole === "coordinator" || userDepartment === "CEAS") && (
            <Drawer.Screen
              name="CEASAttendance"
              component={CEASStudentListScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}

          {/* Department-specific sanctions screens */}
          {(userRole === "coordinator" || userDepartment === "CMAT") && (
            <Drawer.Screen
              name="CMATSanctions"
              component={CMATSanctionsScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}
          {(userRole === "coordinator" || userDepartment === "COC") && (
            <Drawer.Screen
              name="COCSanctions"
              component={COCSanctionsScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}
          {(userRole === "coordinator" || userDepartment === "CEAS") && (
            <Drawer.Screen
              name="CEASSanctions"
              component={CEASSanctionsScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}

          {/* All Students - Coordinator Only */}
          {userRole === "coordinator" && (
            <Drawer.Screen
              name="AllStudents"
              component={AllStudentsScreen}
              options={{ drawerItemStyle: { display: "none" } }}
            />
          )}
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
