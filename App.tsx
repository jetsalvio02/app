import { StatusBar } from "expo-status-bar";
import React, { useEffect, useState } from "react";
import { LogBox, Platform, StyleSheet, Text, View } from "react-native";
import "react-native-gesture-handler";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaView } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import io, { Socket } from "socket.io-client";
import RootNavigator from "./src/navigation/RootNavigator";
import { toastConfig } from "./utils/toastConfig";

if (Platform.OS === "web") {
  // web-specific logic
}

// ✅ Firebase configuration

// ✅ NetInfo only on native
let NetInfo: any;
if (Platform.OS !== "web") {
  NetInfo = require("@react-native-community/netinfo").default;
}

// 🧠 Keep socket global to avoid duplicates
let socket: Socket | null = null;

export default function App() {
  const [message, setMessage] = useState("Connecting...");
  const [isOnline, setIsOnline] = useState(true);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    // 🧩 Ignore common log noise
    LogBox.ignoreLogs([
      "Network request failed",
      "@firebase/firestore",
      "WebChannelConnection",
      "transport errored",
      "RPC 'Listen'",
      "[Network] Connectivity check failed",
      "[Firebase]",
    ]);

    // ✅ Setup network listener (native only)
    let unsubscribeNetInfo: (() => void) | undefined;
    if (Platform.OS !== "web" && NetInfo) {
      unsubscribeNetInfo = NetInfo.addEventListener((state: any) => {
        if (!state.isConnected && isOnline) {
          setIsOnline(false);
          Toast.show({
            type: "error",
            text1: "No Internet Connection",
            text2: "Some features may not work offline.",
          });
        } else if (state.isConnected && !isOnline) {
          setIsOnline(true);
          Toast.show({
            type: "success",
            text1: "Back Online",
            text2: "Internet connection restored.",
          });
        }
      });
    }

    // ✅ WebSocket setup (auto-adapt to web/native)
    const socketUrl =
      Platform.OS === "web"
        ? "http://localhost:3000"
        : "http://172.20.10.6:3000";

    socket = io(socketUrl, {
      transports: ["websocket"],
      reconnectionAttempts: 5,
      reconnectionDelay: 2000,
    });

    socket.on("connect", () => {
      console.log("✅ Connected to WebSocket server");
      setMessage("✅ Connected to WebSocket server");
      Toast.show({
        type: "success",
        text1: "Connected",
        text2: "Connected to WebSocket server",
      });
    });

    socket.on("notification", (data: string) => {
      console.log("📩 New notification:", data);
      setMessage(data);
      Toast.show({
        type: "info",
        text1: "🔔 New Notification",
        text2: data,
      });
    });

    socket.on("disconnect", () => {
      console.log("❌ Disconnected from WebSocket server");
      setMessage("❌ Disconnected from WebSocket server");
      if (isOnline) {
        Toast.show({
          type: "error",
          text1: "Disconnected",
          text2: "Lost connection to WebSocket server",
        });
      }
    });

    socket.on("reconnect_attempt", (attempt) => {
      console.log(`🔄 Reconnecting... (Attempt ${attempt})`);
      setMessage(`🔄 Reconnecting... (Attempt ${attempt})`);
    });

    // ✅ Simulate initialization before showing web UI
    setTimeout(() => setInitialized(true), 800);

    return () => {
      if (unsubscribeNetInfo) unsubscribeNetInfo();
      if (socket) {
        socket.disconnect();
        socket = null;
      }
    };
  }, []);

  // ✅ Web loading screen fallback (avoid blank screen)
  if (Platform.OS === "web" && !initialized) {
    return (
      <View style={styles.loadingScreen}>
        <Text style={styles.loadingText}>Loading SSAO Attendance App...</Text>
      </View>
    );
  }

  // ✅ Unified layout for both mobile & web — full screen, no footer
  const renderContent = () => {
    if (Platform.OS === "web") {
      return (
        <View style={styles.container}>
          <StatusBar style="dark" />
          <RootNavigator />
        </View>
      );
    }

    return (
      <SafeAreaView style={styles.container}>
        <StatusBar style={Platform.OS === "ios" ? "dark" : "light"} />
        <RootNavigator />
      </SafeAreaView>
    );
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {renderContent()}
      <Toast config={toastConfig} />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  loadingScreen: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#fff",
  },
  loadingText: {
    fontSize: 16,
    color: "#333",
  },
});
