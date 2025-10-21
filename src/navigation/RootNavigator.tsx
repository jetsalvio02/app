// src/navigation/RootNavigator.tsx
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createStackNavigator } from "@react-navigation/stack";
import { onAuthStateChanged, User } from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";

// import LoginScreen from '../../app/LoginScreen';
import LoginScreen from "../../app/Login";
import { auth, db, isFirebaseAvailable } from "../firebase/config";
import CheckInOutScreen from "../screens/CheckInOutScreen";
import ForgotPasswordScreen from "../screens/ForgotPasswordScreen";
import SignUpScreen from "../screens/SignUpScreen";
import WaitingApprovalScreen from "../screens/WaitingApprovalScreen";
import WelcomeScreen from "../screens/WelcomeScreen";
import DrawerNavigator from "./DrawerNavigator";

import { RootStackParamList } from "./types";

const Stack =
  Platform.OS === "web"
    ? createStackNavigator<RootStackParamList>()
    : createNativeStackNavigator<RootStackParamList>();

const screenOptions = {
  headerShown: false,
} as const;

// 👤 Enhanced loading screen component
const LoadingScreen: React.FC = () => (
  <View style={styles.loadingContainer}>
    <ActivityIndicator size="large" color="#408EE0" />
    <Text style={styles.loadingText}>Loading SSAO System...</Text>
  </View>
);

// 🌐 Root navigator component
const RootNavigator: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [userData, setUserData] = useState<any>(null);

  // Set up auth state listener
  useEffect(() => {
    if (!isFirebaseAvailable || !auth) {
      console.warn("[AuthState] Firebase not available, skipping auth setup");
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      console.log(
        "[AuthState] Auth state changed:",
        currentUser ? "User logged in" : "User logged out"
      );
      if (currentUser) {
        console.log("[AuthState] User ID:", currentUser.uid);
        setUser(currentUser);

        // Set up real-time listener for user document
        const userDocRef = doc(db, "users", currentUser.uid);
        const unsubscribeUser = onSnapshot(
          userDocRef,
          (doc) => {
            if (doc.exists()) {
              console.log("[AuthState] User data loaded:", doc.data());
              setUserData(doc.data());
            } else {
              console.warn("[AuthState] No user document found in Firestore");
              setUserData(null);
            }
            setLoading(false);
          },
          (error) => {
            console.error("[AuthState] Error listening to user data:", error);
            setUserData(null);
            setLoading(false);
          }
        );

        return unsubscribeUser;
      } else {
        console.log("[AuthState] No user, navigating to auth flow");
        setUser(null);
        setUserData(null);
        setLoading(false);
      }
    });

    return unsubscribe;
  }, []);

  // Show loading screen while checking auth state
  if (loading) {
    return <LoadingScreen />;
  }

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={screenOptions}>
        {/* Authentication Flow */}
        {!user ? (
          <>
            <Stack.Screen name="Welcome" component={WelcomeScreen} />
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="SignUp" component={SignUpScreen} />
            <Stack.Screen
              name="ForgotPassword"
              component={ForgotPasswordScreen}
            />
          </>
        ) : userData?.approved === false ? (
          <Stack.Screen
            name="WaitingApproval"
            component={WaitingApprovalScreen}
          />
        ) : (
          <>
            <Stack.Screen name="Main" component={DrawerNavigator} />
            <Stack.Screen name="TimeInOut" component={CheckInOutScreen} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#6B7280",
    fontWeight: Platform.OS === "ios" ? "500" : "normal",
  },
});

export default RootNavigator;
