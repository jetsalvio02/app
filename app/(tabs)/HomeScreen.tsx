"use client";

import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Image,
  Platform,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useDeviceVerification } from "../../hooks/useDeviceVerification";
import { useAuth } from "../../src/context/AuthContext";
import { auth, db } from "../../src/firebase/config";

import type { DrawerNavigationProp } from "@react-navigation/drawer";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  updateDoc,
  where,
} from "firebase/firestore";
import type {
  DrawerStackParamList,
  RootStackParamList,
} from "../../src/navigation/types";

const { width: screenWidth, height: screenHeight } = Dimensions.get("window");
const isIOS = Platform.OS === "ios";

const HomeScreen = () => {
  // const navigation =
  //   useNavigation<DrawerNavigationProp<DrawerStackParamList>>();
  const stackNav =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const drawerNav = useNavigation<DrawerNavigationProp<DrawerStackParamList>>();
  const { user } = useAuth();
  const { isVerifying, isVerified, error } = useDeviceVerification();
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notifCount, setNotifCount] = useState(0);
  const [currentUser, setCurrentUser] = useState<any>(null);

  // Set up auth state listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const docRef = doc(db, "users", user.uid);
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            const userData = docSnap.data();
            const rawFirstName = userData.fullName?.split(" ")[0] || "";
            const capitalizedFirstName =
              rawFirstName.charAt(0).toUpperCase() +
              rawFirstName.slice(1).toLowerCase();
            setFullName(capitalizedFirstName);
          }
        } catch (err) {
          console.log("Error fetching user data:", err);
        }
      } else {
        setCurrentUser(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // Set up real-time notification count listener
  useEffect(() => {
    if (!currentUser?.uid) return;

    console.log(
      "🔔 Setting up notification count listener for user:",
      currentUser.uid
    );

    const notificationsQuery = query(
      collection(db, "notifications"),
      where("userId", "==", currentUser.uid),
      where("isRead", "==", false),
      orderBy("createdAt", "desc")
    );

    const unsubscribe = onSnapshot(
      notificationsQuery,
      (snapshot) => {
        const unreadCount = snapshot.docs.length;
        console.log("🔔 Unread notifications count updated:", unreadCount);
        setNotifCount(unreadCount);
      },
      (error) => {
        console.error("❌ Error listening to notifications:", error);
        // Fallback: try to get count from events and announcements
        fetchFallbackNotificationCount();
      }
    );

    return () => {
      console.log("🔌 Disconnecting notification count listener");
      unsubscribe();
    };
  }, [currentUser?.uid]);

  // Fallback method to count notifications from events and announcements
  const fetchFallbackNotificationCount = async () => {
    if (!currentUser?.uid) return;

    try {
      // Count recent events (last 7 days) as potential notifications
      const eventsQuery = query(
        collection(db, "events"),
        orderBy("date", "desc")
      );
      const announcementsQuery = query(
        collection(db, "announcements"),
        orderBy("date", "desc")
      );

      const [eventsSnapshot, announcementsSnapshot] = await Promise.all([
        getDocs(eventsQuery),
        getDocs(announcementsQuery),
      ]);

      const now = new Date();
      const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

      let fallbackCount = 0;

      // Count recent events
      eventsSnapshot.docs.forEach((doc) => {
        const data = doc.data();
        const eventDate = new Date(data.date);
        if (eventDate >= sevenDaysAgo) {
          fallbackCount++;
        }
      });

      // Count recent announcements
      announcementsSnapshot.docs.forEach((doc) => {
        const data = doc.data();
        const announcementDate = data.date
          ? new Date(data.date)
          : new Date(data.createdAt?.toDate?.() || now);
        if (announcementDate >= sevenDaysAgo) {
          fallbackCount++;
        }
      });

      console.log("📊 Fallback notification count:", fallbackCount);
      setNotifCount(Math.min(fallbackCount, 99)); // Cap at 99
    } catch (error) {
      console.error("❌ Error fetching fallback notification count:", error);
      // Set a default count of 2 as requested
      setNotifCount(2);
    }
  };

  // Refresh notification count when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      if (currentUser?.uid) {
        console.log("🔄 Screen focused, refreshing notification count");
        // The real-time listener will automatically update the count
        // But we can also trigger a manual refresh if needed
      }
    }, [currentUser?.uid])
  );

  const onRefresh = async () => {
    setRefreshing(true);

    // Refresh user data
    if (currentUser) {
      try {
        const docRef = doc(db, "users", currentUser.uid);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const userData = docSnap.data();
          const rawFirstName = userData.fullName?.split(" ")[0] || "";
          const capitalizedFirstName =
            rawFirstName.charAt(0).toUpperCase() +
            rawFirstName.slice(1).toLowerCase();
          setFullName(capitalizedFirstName);
        }
      } catch (err) {
        console.log("Error refreshing user data:", err);
      }
    }

    // The notification count will be automatically updated by the real-time listener
    setTimeout(() => {
      setRefreshing(false);
    }, 1000);
  };

  const goToAuthScreen = (type: "checkin" | "checkout") => {
    stackNav.navigate("TimeInOut", { type, fullName });
  };

  const handleNotificationPress = async () => {
    console.log("🔔 Navigating to notifications, current count:", notifCount);

    // Mark all unread notifications as read
    if (currentUser?.uid) {
      try {
        const notificationsQuery = query(
          collection(db, "notifications"),
          where("userId", "==", currentUser.uid),
          where("isRead", "==", false)
        );
        const snapshot = await getDocs(notificationsQuery);
        const updatePromises = snapshot.docs.map((docSnap) =>
          updateDoc(doc(db, "notifications", docSnap.id), { isRead: true })
        );
        await Promise.all(updatePromises);
        console.log("✅ All notifications marked as read");
        // Reset count immediately
        setNotifCount(0);
      } catch (error) {
        console.error("❌ Error marking notifications as read:", error);
      }
    }

    drawerNav.navigate("Notifications");
  };

  const quickActions = [
    {
      id: "checkin",
      title: "Time In",
      icon: "log-in-outline",
      color: "#10B981",
      backgroundColor: "#ECFDF5",
      onPress: () => goToAuthScreen("checkin"),
    },
    {
      id: "checkout",
      title: "Time Out",
      icon: "log-out-outline",
      color: "#EF4444",
      backgroundColor: "#FEF2F2",
      onPress: () => goToAuthScreen("checkout"),
    },
  ];

  const navigationItems = [
    {
      id: "attendance",
      title: "Attendances",
      icon: "time-outline",
      onPress: () => drawerNav.navigate("Attendances"),
    },
    {
      id: "announcements",
      title: "Announcements",
      icon: "megaphone-outline",
      onPress: () => drawerNav.navigate("Announcements"),
    },
    {
      id: "events",
      title: "Events",
      icon: "calendar-outline",
      onPress: () => drawerNav.navigate("Events"),
    },
  ];

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.menuButton}
        onPress={() => drawerNav.dispatch(DrawerActions.openDrawer())}
        activeOpacity={0.7}
      >
        <Ionicons name="menu" size={24} color="#12233bff" />
      </TouchableOpacity>
      <View style={styles.headerContent}>
        <Text style={styles.headerGreeting}>Good day!</Text>
        <Text style={styles.headerName}>
          {loading ? "Loading..." : fullName ? `${fullName}` : "Student"}
        </Text>
      </View>
      <TouchableOpacity
        style={styles.notificationButton}
        onPress={handleNotificationPress}
        activeOpacity={0.7}
      >
        <Ionicons name="notifications-outline" size={24} color="#1F2937" />
        {notifCount > 0 && (
          <View style={styles.notificationBadge}>
            <Text style={styles.badgeText}>
              {notifCount > 99 ? "99+" : notifCount.toString()}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    </View>
  );

  const renderBanner = () => (
    <View style={styles.bannerContainer}>
      <Image
        source={require("../../assets/images/banner.png")}
        style={styles.bannerImage}
        resizeMode="cover"
      />
      <View style={styles.bannerOverlay}>
        <Text style={styles.bannerTitle}>SSAO Attendance</Text>
        <Text style={styles.bannerSubtitle}>
          Quick & Secure Attendance Application
        </Text>
      </View>
    </View>
  );

  const renderDescription = () => (
    <View style={styles.descriptionContainer}>
      <Text style={styles.sectionTitle}>About the App</Text>
      <View style={styles.featureList}>
        <View style={styles.featureItem}>
          <Ionicons name="finger-print" size={20} color="#3B82F6" />
          <Text style={styles.featureText}>
            Secure fingerprint authentication for quick attendance marking
          </Text>
        </View>
        <View style={styles.featureItem}>
          <Ionicons name="location" size={20} color="#3B82F6" />
          <Text style={styles.featureText}>
            Automatic location verification to ensure fair attendance
          </Text>
        </View>
        <View style={styles.featureItem}>
          <Ionicons name="time" size={20} color="#3B82F6" />
          <Text style={styles.featureText}>
            Real-time attendance tracking for all KCCians events
          </Text>
        </View>
      </View>
    </View>
  );

  const renderQuickActions = () => (
    <View style={styles.quickActionsContainer}>
      <Text style={styles.sectionTitle}>Quick Actions</Text>
      <Text style={styles.reminderText}>
        Have events today? Time in or Time out now!
      </Text>
      <View style={styles.actionButtons}>
        {quickActions.map((action) => (
          <TouchableOpacity
            key={action.id}
            style={[
              styles.actionButton,
              { backgroundColor: action.backgroundColor },
            ]}
            onPress={action.onPress}
            activeOpacity={0.8}
          >
            <View
              style={[
                styles.actionIconContainer,
                { backgroundColor: action.color },
              ]}
            >
              <Ionicons name={action.icon as any} size={24} color="#FFFFFF" />
            </View>
            <Text style={[styles.actionTitle, { color: action.color }]}>
              {action.title}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const renderRoleBasedActions = () => {
    if (!user) return null;

    const roleActions = [];

    if (user.role === "admin") {
      roleActions.push(
        {
          id: "manage-students",
          title: "Manage Students",
          icon: "people-outline",
          color: "#7C3AED",
          backgroundColor: "#F3E8FF",
          onPress: () => drawerNav.navigate("AllStudents"),
        },
        {
          id: "view-activity",
          title: "Activity Log",
          icon: "list-outline",
          color: "#059669",
          backgroundColor: "#ECFDF5",
          onPress: () => drawerNav.navigate("ActivityLog"),
        }
      );
    } else if (user.role === "coordinator") {
      roleActions.push(
        {
          id: "manage-students",
          title: "Manage Students",
          icon: "people-outline",
          color: "#DC2626",
          backgroundColor: "#FEF2F2",
          onPress: () => drawerNav.navigate("AllStudents"),
        },
        {
          id: "create-events",
          title: "Create Events",
          icon: "calendar-plus-outline",
          color: "#2563EB",
          backgroundColor: "#EFF6FF",
          onPress: () => drawerNav.navigate("CreateEvent", { isEdit: false }),
        }
      );
    } else if (user.role === "student") {
      roleActions.push(
        {
          id: "check-in-out",
          title: "Check In/Out",
          icon: "finger-print",
          color: "#10B981",
          backgroundColor: "#ECFDF5",
          onPress: () => goToAuthScreen("checkin"),
        },
        {
          id: "view-attendance",
          title: "My Attendance",
          icon: "time-outline",
          color: "#F59E0B",
          backgroundColor: "#FFFBEB",
          onPress: () => drawerNav.navigate("Attendances"),
        }
      );
    }

    if (roleActions.length === 0) return null;

    return (
      <View style={styles.quickActionsContainer}>
        <Text style={styles.sectionTitle}>
          {user.role === "admin"
            ? "Admin Actions"
            : user.role === "coordinator"
            ? "Coordinator Actions"
            : "Student Actions"}
        </Text>
        <View style={styles.actionButtons}>
          {roleActions.map((action) => (
            <TouchableOpacity
              key={action.id}
              style={[
                styles.actionButton,
                { backgroundColor: action.backgroundColor },
              ]}
              onPress={action.onPress}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.actionIconContainer,
                  { backgroundColor: action.color },
                ]}
              >
                <Ionicons name={action.icon as any} size={24} color="#FFFFFF" />
              </View>
              <Text style={[styles.actionTitle, { color: action.color }]}>
                {action.title}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  };

  const renderBottomNavigation = () => (
    <View style={styles.bottomNavigation}>
      <TouchableOpacity
        style={styles.navItem}
        onPress={() => goToAuthScreen("checkin")}
        activeOpacity={0.7}
      >
        <MaterialCommunityIcons name="fingerprint" size={24} color="#3B82F6" />
        <Text style={styles.navText}>Time In/Out</Text>
      </TouchableOpacity>
      {navigationItems.map((item) => (
        <TouchableOpacity
          key={item.id}
          style={styles.navItem}
          onPress={item.onPress}
          activeOpacity={0.7}
        >
          <Ionicons name={item.icon as any} size={24} color="#6B7280" />
          <Text style={styles.navText}>{item.title}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );

  // Show loading screen during device verification
  if (isVerifying) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle={isIOS ? "dark-content" : "dark-content"}
          backgroundColor={isIOS ? undefined : "#FFFFFF"}
          translucent={false}
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#3B82F6" />
          <Text style={styles.loadingText}>Registering device...</Text>
          <Text style={styles.loadingSubtext}>
            Please wait while we register your device for secure access
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // Show error screen if device verification failed
  if (error && !isVerified) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle={isIOS ? "dark-content" : "dark-content"}
          backgroundColor={isIOS ? undefined : "#FFFFFF"}
          translucent={false}
        />
        <View style={styles.errorContainer}>
          <Ionicons name="shield-checkmark-outline" size={64} color="#EF4444" />
          <Text style={styles.errorTitle}>Device Registration Failed</Text>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => {
              // The hook will automatically retry registration
              console.log("🔄 Retrying device registration...");
            }}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { flex: 1 }]}>
      <StatusBar
        barStyle={isIOS ? "dark-content" : "dark-content"}
        backgroundColor={isIOS ? undefined : "#FFFFFF"}
        translucent={false}
      />

      {renderHeader()}

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={["#3B82F6"]}
            tintColor="#3B82F6"
          />
        }
      >
        {renderBanner()}
        {renderDescription()}
        {renderQuickActions()}
        {renderRoleBasedActions()}

        {/* Bottom padding to account for bottom navigation */}
        <View style={{ height: 100 }} />
      </ScrollView>

      {renderBottomNavigation()}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  menuButton: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    marginRight: 12,
  },
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: isIOS ? 16 : 20,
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
  headerContent: {
    flex: 1,
  },
  headerGreeting: {
    fontSize: 16,
    color: "#6B7280",
    fontWeight: isIOS ? "400" : "normal",
  },
  headerName: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginTop: 2,
  },
  notificationButton: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: "#F3F4F6",
    position: "relative",
  },
  notificationBadge: {
    position: "absolute",
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#EF4444",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: isIOS ? "600" : "bold",
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 20,
    flexGrow: 1,
  },
  bannerContainer: {
    width: "105%",
    height: 180,
    borderRadius: 16,
    overflow: "hidden",
    marginBottom: 32,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 12,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  bannerImage: {
    width: "100%",
    height: "100%",
  },
  bannerOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    padding: 20,
  },
  bannerTitle: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#FFFFFF",
  },
  bannerSubtitle: {
    fontSize: 16,
    color: "#FFFFFF",
    marginTop: 4,
    opacity: 0.9,
  },
  descriptionContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    marginBottom: 24,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 16,
  },
  featureList: {
    gap: 16,
  },
  featureItem: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  featureText: {
    fontSize: 16,
    color: "#374151",
    marginLeft: 12,
    flex: 1,
    lineHeight: 24,
    fontWeight: isIOS ? "400" : "normal",
  },
  quickActionsContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 24,
    marginBottom: 24,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  reminderText: {
    fontSize: 16,
    color: "#EF4444",
    fontWeight: isIOS ? "500" : "400",
    marginBottom: 20,
    textAlign: "center",
  },
  actionButtons: {
    flexDirection: "row",
    gap: 16,
  },
  actionButton: {
    flex: 1,
    borderRadius: 16,
    padding: 20,
    alignItems: "center",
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
    }),
  },
  actionIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  actionTitle: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    marginBottom: 4,
  },
  actionSubtitle: {
    fontSize: 14,
    color: "#6B7280",
    textAlign: "center",
    fontWeight: isIOS ? "400" : "normal",
  },
  bottomNavigation: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "#FFFFFF",
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: isIOS ? 34 : 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
      },
      android: {
        elevation: 8,
      },
    }),
  },
  navItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
  },
  navText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    fontWeight: isIOS ? "500" : "400",
    textAlign: "center",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 40,
  },
  loadingText: {
    fontSize: 18,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginTop: 20,
    textAlign: "center",
  },
  loadingSubtext: {
    fontSize: 14,
    color: "#6B7280",
    marginTop: 8,
    textAlign: "center",
    lineHeight: 20,
  },
  errorContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    paddingHorizontal: 40,
  },
  errorTitle: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginTop: 20,
    textAlign: "center",
  },
  errorText: {
    fontSize: 16,
    color: "#6B7280",
    marginTop: 12,
    textAlign: "center",
    lineHeight: 24,
  },
  retryButton: {
    backgroundColor: "#3B82F6",
    paddingHorizontal: 32,
    paddingVertical: 12,
    borderRadius: 8,
    marginTop: 24,
  },
  retryButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    textAlign: "center",
  },
});

export default HomeScreen;
