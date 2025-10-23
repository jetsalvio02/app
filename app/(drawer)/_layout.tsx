import { Ionicons } from "@expo/vector-icons";
import { createDrawerNavigator } from "@react-navigation/drawer";
import { onAuthStateChanged, signOut } from "firebase/auth";
import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  Alert,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { auth, db } from "../../src/firebase/config";
import type {
  DrawerStackParamList,
  UserType,
} from "../../src/navigation/types";

// Import screens
import HomeScreen from "../(tabs)/HomeScreen";
import ActivityLogScreen from "../../src/screens/ActivityLogScreen";
import AllStudentsScreen from "../../src/screens/AllStudentsScreen";
import AnnouncementsScreen from "../../src/screens/AnnouncementsScreen";
import AttendanceListScreen from "../../src/screens/AttendanceListScreen";
import AttendanceReportsScreen from "../../src/screens/AttendanceReportsScreen";
import AttendancesScreen from "../../src/screens/AttendancesScreen";
import CEASAttendanceDetailScreen from "../../src/screens/CEASAttendanceDetailScreen";
import CEASSanctionsScreen from "../../src/screens/CEASSanctionsScreen";
import CEASStudentListScreen from "../../src/screens/CEASStudentListScreen";
import CMATAttendanceDetailScreen from "../../src/screens/CMATAttendanceDetailScreen";
import CMATSanctionsScreen from "../../src/screens/CMATSanctionsScreen";
import CMATStudentListScreen from "../../src/screens/CMATStudentListScreen";
import COCSanctionsScreen from "../../src/screens/COCSanctionsScreen";
import COCStudentListScreen from "../../src/screens/COCStudentListScreen";
import CreateAnnouncementScreen from "../../src/screens/CreateAnnouncementScreen";
import CreateEventScreen from "../../src/screens/CreateEventScreen";
import DeviceManagementScreen from "../../src/screens/DeviceManagementScreen";
import EventsScreen from "../../src/screens/EventsScreen";
import HelpCenterScreen from "../../src/screens/HelpCenterScreen";
import NotificationsScreen from "../../src/screens/NotificationsScreen";
import ProfileScreen from "../../src/screens/ProfileScreen";
import SanctionsListScreen from "../../src/screens/SanctionsListScreen";
import SanctionsScreen from "../../src/screens/SanctionsScreen";
import SettingsScreen from "../../src/screens/SettingsScreen";
import SSAOScreen from "../../src/screens/SSAOScreen";
import StudentAttendanceDetailScreen from "../../src/screens/StudentAttendanceDetailScreen";
import DashboardScreen from "../DashboardScreen";

const Drawer = createDrawerNavigator<DrawerStackParamList>();

const isIOS = Platform.OS === "ios";

interface CustomDrawerProps {
  user: UserType | null;
  unseenCount: number;
  navigation: any;
}

interface MenuItem {
  id: string;
  label: string;
  iconName: string;
  onPress: () => void;
  badge?: number;
  isDestructive?: boolean;
  requiresAdmin?: boolean;
  expandable?: boolean;
  children?: MenuItem[];
}

interface MenuSection {
  id: string;
  title: string;
  items: MenuItem[];
}

const CustomDrawerContent = ({
  user,
  unseenCount,
  navigation,
}: CustomDrawerProps) => {
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [attendanceOpen, setAttendanceOpen] = useState(false);
  const isAdmin = user?.isAdmin ?? false;
  const department = user?.department ?? "";
  const hasAdminAccess = isAdmin;

  const handleLogout = () => {
    const performLogout = async () => {
      try {
        console.log("[Logout] Starting logout process...");
        setIsLoggingOut(true);
        await signOut(auth);
        console.log("[Logout] Successfully signed out from Firebase");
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
      if (window.confirm("Are you sure you want to logout?")) {
        performLogout();
      }
    } else {
      Alert.alert(
        "Confirm Logout",
        "Are you sure you want to logout?",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Logout", style: "destructive", onPress: performLogout },
        ],
        { cancelable: true }
      );
    }
  };

  const menuSections: MenuSection[] = [
    {
      id: "navigation",
      title: "Navigation",
      items: [
        {
          id: "home",
          label: "Home",
          iconName: "home-outline",
          onPress: () => navigation.navigate("Home"),
        },
        {
          id: "profile",
          label: "Profile",
          iconName: "person-outline",
          onPress: () => navigation.navigate("Profile"),
        },
        {
          id: "settings",
          label: "Settings",
          iconName: "settings-outline",
          onPress: () => navigation.navigate("Settings"),
        },
        {
          id: "help-center",
          label: "Help Center",
          iconName: "help-circle-outline",
          onPress: () => navigation.navigate("HelpCenter"),
        },
        {
          id: "ssao",
          label: "SSAO Officers",
          iconName: "people-outline",
          onPress: () => navigation.navigate("SSAO"),
        },
        {
          id: "sanctions",
          label: "Sanctions",
          iconName: "warning-outline",
          onPress: () => navigation.navigate("SanctionList"),
        },
        {
          id: "attendances",
          label: "Attendances",
          iconName: "time-outline",
          onPress: () => navigation.navigate("Attendances"),
        },
        {
          id: "events",
          label: "Events",
          iconName: "calendar-outline",
          onPress: () => navigation.navigate("Events"),
        },
        {
          id: "announcements",
          label: "Announcements",
          iconName: "megaphone-outline",
          onPress: () => navigation.navigate("Announcements"),
        },
      ],
    },
    ...(hasAdminAccess
      ? [
          {
            id: "administration",
            title: "Administration",
            items: [
              {
                id: "dashboard",
                label: "Dashboard",
                iconName: "speedometer-outline",
                onPress: () => navigation.navigate("Dashboard"),
                requiresAdmin: true,
              },
              {
                id: "activity-log",
                label: "Activity Log",
                iconName: "time-outline",
                onPress: () => navigation.navigate("ActivityLog"),
                requiresAdmin: true,
              },
              {
                id: "attendance-sanctions",
                label: "Attendance Sanctions",
                iconName: "list-outline",
                onPress: () => setAttendanceOpen(!attendanceOpen),
                expandable: true,
                requiresAdmin: true,
                children: [
                  {
                    id: "cmat-attendance",
                    label: "CMAT Attendance",
                    iconName: "list-outline",
                    onPress: () => navigation.navigate("CMATAttendance"),
                    badge: unseenCount,
                    requiresAdmin: true,
                  },
                  {
                    id: "ceas-attendance",
                    label: "CEAS Attendance",
                    iconName: "list-outline",
                    onPress: () => navigation.navigate("CEASAttendance"),
                    requiresAdmin: true,
                  },
                  {
                    id: "coc-attendance",
                    label: "COC Attendance",
                    iconName: "list-outline",
                    onPress: () => navigation.navigate("COCAttendance"),
                    requiresAdmin: true,
                  },
                ],
              },
              {
                id: "reports",
                label: "Reports",
                iconName: "bar-chart-outline",
                onPress: () => setReportsOpen(!reportsOpen),
                expandable: true,
                requiresAdmin: true,
                children: [
                  {
                    id: "attendance-reports",
                    label: "Attendance Reports",
                    iconName: "document-text-outline",
                    onPress: () => navigation.navigate("AttendanceReports"),
                    requiresAdmin: true,
                  },
                  {
                    id: "attendance-list",
                    label: "Attendance List",
                    iconName: "list-circle-outline",
                    onPress: () => navigation.navigate("AttendanceList"),
                    requiresAdmin: true,
                  },
                  {
                    id: "sanctions-list",
                    label: "Sanctions List",
                    iconName: "warning-outline",
                    onPress: () => navigation.navigate("SanctionsList"),
                    requiresAdmin: true,
                  },
                ],
              },
              {
                id: "registered-devices",
                label: "Registered Devices",
                iconName: "phone-portrait-outline",
                onPress: () => navigation.navigate("DeviceManagement"),
                requiresAdmin: true,
              },
              {
                id: "all-students",
                label: "All students",
                iconName: "school-outline",
                onPress: () => navigation.navigate("AllStudents"),
                requiresAdmin: true,
              },
            ],
          } as MenuSection,
        ]
      : []),
    {
      id: "account",
      title: "Account",
      items: [
        {
          id: "logout",
          label: "Logout",
          iconName: "log-out-outline",
          onPress: handleLogout,
          isDestructive: true,
        },
      ],
    },
  ];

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

  const renderMenuItem = (item: MenuItem, isChild = false) => {
    if (item.expandable && item.children) {
      const isOpen =
        item.id === "attendance-sanctions" ? attendanceOpen : reportsOpen;
      return (
        <View key={item.id}>
          <TouchableOpacity
            style={[styles.drawerItem, styles.drawerItemContent]}
            onPress={item.onPress}
            activeOpacity={0.7}
          >
            <Ionicons name={item.iconName as any} size={22} color="#6B7280" />
            <Text style={styles.drawerItemLabel}>{item.label}</Text>
            <Ionicons
              name={isOpen ? "chevron-up-outline" : "chevron-down-outline"}
              size={16}
              color="#6B7280"
              style={{ marginLeft: "auto" }}
            />
          </TouchableOpacity>
          {isOpen && (
            <View style={{ marginLeft: 30 }}>
              {item.children.map((child) => renderMenuItem(child, true))}
            </View>
          )}
        </View>
      );
    }

    return (
      <TouchableOpacity
        key={item.id}
        style={[
          styles.drawerItem,
          item.isDestructive && styles.destructiveItem,
        ]}
        onPress={item.onPress}
        activeOpacity={0.7}
        disabled={isLoggingOut && item.id === "logout"}
      >
        <View style={styles.drawerItemContent}>
          <Ionicons
            name={item.iconName as any}
            size={22}
            color={item.isDestructive ? "#EF4444" : "#6B7280"}
          />
          <Text
            style={[
              styles.drawerItemLabel,
              item.isDestructive && styles.destructiveLabel,
            ]}
          >
            {item.label}
          </Text>
          {item.badge !== undefined && item.badge > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>
                {item.badge > 99 ? "99+" : String(item.badge)}
              </Text>
            </View>
          )}
          {isLoggingOut && item.id === "logout" && (
            <View style={styles.loadingIndicator}>
              <Text style={styles.loadingText}>{"..."}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.drawerContainer}>
      <StatusBar
        barStyle={isIOS ? "dark-content" : "dark-content"}
        backgroundColor={isIOS ? undefined : "#FFFFFF"}
        translucent={false}
      />
      {renderUserSection()}
      <ScrollView style={styles.scrollContent}>
        {menuSections.map((section) => (
          <View key={section.id}>
            {renderSectionHeader(section.title)}
            {section.items.map((item) => renderMenuItem(item))}
            {section.id !== "account" && <View style={styles.divider} />}
          </View>
        ))}
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        {/* Footer content can be added here */}
      </View>
    </View>
  );
};

const DrawerLayout = () => {
  const [user, setUser] = useState<UserType | null>(null);
  const [loading, setLoading] = useState(true);
  const [unseenCount, setUnseenCount] = useState(0);

  useEffect(() => {
    let userDocUnsubscribe: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const userDocRef = doc(db, "users", currentUser.uid);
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
      const interval = setInterval(fetchUnseenCount, 30000);
      return () => clearInterval(interval);
    }
  }, [user]);

  if (loading) {
    return null;
  }

  const isAdmin = user?.isAdmin ?? false;
  const hasAdminAccess = isAdmin;

  return (
    <Drawer.Navigator
      initialRouteName={hasAdminAccess ? "Dashboard" : "Home"}
      drawerContent={(props) => (
        <CustomDrawerContent {...props} user={user} unseenCount={unseenCount} />
      )}
      screenOptions={{
        headerShown: true,
        headerTitle: "",
        headerTitleAlign: "center",
        headerStyle: {
          backgroundColor: "#FFFFFF",
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: "#E5E7EB",
        },
        headerTintColor: "#1F2937",
        headerLeft: ({ tintColor }) => (
          <TouchableOpacity
            onPress={() => {}}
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
      }}
    >
      {/* Public Screens */}
      {hasAdminAccess && (
        <Drawer.Screen name="Dashboard" component={DashboardScreen} />
      )}
      <Drawer.Screen name="Home" component={HomeScreen} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
      <Drawer.Screen name="Settings" component={SettingsScreen} />
      <Drawer.Screen name="SSAO" component={SSAOScreen} />
      <Drawer.Screen name="SanctionList" component={SanctionsScreen} />

      {/* Hidden Screens */}
      <Drawer.Screen name="Attendances" component={AttendancesScreen} />
      <Drawer.Screen name="Events" component={EventsScreen} />
      <Drawer.Screen name="Announcements" component={AnnouncementsScreen} />
      <Drawer.Screen
        name="StudentAttendanceDetail"
        component={StudentAttendanceDetailScreen}
      />
      <Drawer.Screen
        name="CMATAttendanceDetail"
        component={CMATAttendanceDetailScreen}
      />
      <Drawer.Screen
        name="CEASAttendanceDetail"
        component={CEASAttendanceDetailScreen}
      />
      <Drawer.Screen name="Notifications" component={NotificationsScreen} />
      <Drawer.Screen
        name="DeviceManagement"
        component={DeviceManagementScreen}
      />
      <Drawer.Screen name="HelpCenter" component={HelpCenterScreen} />

      {/* Admin Screens */}
      {hasAdminAccess && (
        <>
          <Drawer.Screen name="CreateEvent" component={CreateEventScreen} />
          <Drawer.Screen
            name="CreateAnnouncement"
            component={CreateAnnouncementScreen}
          />
          <Drawer.Screen name="ActivityLog" component={ActivityLogScreen} />

          <Drawer.Screen
            name="CMATAttendance"
            component={CMATStudentListScreen}
          />
          <Drawer.Screen
            name="COCAttendance"
            component={COCStudentListScreen}
          />
          <Drawer.Screen
            name="CEASAttendance"
            component={CEASStudentListScreen}
          />

          <Drawer.Screen name="CMATSanctions" component={CMATSanctionsScreen} />
          <Drawer.Screen name="COCSanctions" component={COCSanctionsScreen} />
          <Drawer.Screen name="CEASSanctions" component={CEASSanctionsScreen} />

          <Drawer.Screen
            name="AttendanceReports"
            component={AttendanceReportsScreen}
          />

          <Drawer.Screen
            name="AttendanceList"
            component={AttendanceListScreen}
          />

          <Drawer.Screen name="AllStudents" component={AllStudentsScreen} />

          <Drawer.Screen name="SanctionsList" component={SanctionsListScreen} />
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
        paddingTop: 60,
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
    borderWidth: 2,
    borderColor: "#FFFFFF",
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
  menuButton: {
    paddingLeft: 20,
    paddingRight: 8,
    paddingVertical: 8,
  },
});

export default DrawerLayout;
