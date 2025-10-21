// ✅ Firebase configuration and initialization
import {
  getApp,
  getApps,
  initializeApp,
} from "firebase/app";
import {
  getAuth,
  initializeAuth,
} from "firebase/auth";
import {
  clearIndexedDbPersistence,
  getFirestore,
  initializeFirestore,
} from "firebase/firestore";
import { getStorage } from "firebase/storage";
import { Alert, Platform } from "react-native";
import { LocationUtils } from "../../utils/locationUtils"; // ✅ Correct import for named export
import { NetworkUtils } from "../utils/networkUtils";

// ✅ Firebase Config
const firebaseConfig = {
  apiKey: "AIzaSyB_XPE8avkN3q37eSMgnASnn7q6rb7DXLc",
  authDomain: "fingerprint-sensor-fafdb.firebaseapp.com",
  projectId: "fingerprint-sensor-fafdb",
  storageBucket: "fingerprint-sensor-fafdb.appspot.com",
  messagingSenderId: "695753240515",
  appId: "1:695753240515:web:a094f0aef2d2673f7dd776",
  measurementId: "G-ENY3DWQLS0",
};

// ✅ Ensure a single Firebase app instance
const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// ✅ Initialize Firestore safely
let db: ReturnType<typeof getFirestore>;
try {
  db = getFirestore(app);
} catch (error) {
  db = initializeFirestore(app, {
    experimentalForceLongPolling: true,
  });
}

// ✅ Initialize Auth
let auth: ReturnType<typeof getAuth>;
try {
  auth = getAuth(app);
} catch (error) {
  auth = initializeAuth(app);
}

// ✅ Initialize Storage
const storage = getStorage(app);

// ✅ Export core Firebase services
export { auth, db, storage };

// ✅ Firebase availability check
export const isFirebaseAvailable = !!auth;

// ✅ Network monitoring setup
let networkMonitoringCleanup: (() => void) | null = null;

if (typeof window !== "undefined") {
  networkMonitoringCleanup = NetworkUtils.initializeNetworkMonitoring((state) => {
    if (!state.isConnected) {
      console.warn("[Firebase] ⚠️ Network connectivity lost — Firestore operations may fail");
    } else {
      console.log("[Firebase] ✅ Network connectivity restored");
    }
  });
}

// ✅ Cleanup function for network monitoring
export const cleanupNetworkMonitoring = (): void => {
  if (networkMonitoringCleanup) {
    networkMonitoringCleanup();
    networkMonitoringCleanup = null;
  }
};

// ✅ Firestore cache management
export const clearFirestoreCache = async (): Promise<void> => {
  try {
    await clearIndexedDbPersistence(db);
    console.log("[Firebase] 🧹 Firestore cache cleared successfully");
  } catch (error) {
    console.warn("[Firebase] Failed to clear Firestore cache:", error);
  }
};

// ✅ Safe Firestore reinitialization
export const initializeFirestoreSafely = async (): Promise<void> => {
  try {
    await clearFirestoreCache();
    console.log("[Firebase] Firestore initialized safely");
  } catch (error) {
    console.warn("[Firebase] Failed to initialize Firestore safely:", error);
  }
};

// Run cache cleanup on startup (browser only)
if (typeof window !== "undefined") {
  initializeFirestoreSafely();
}

// ✅ Firestore operation with retry logic
export const executeFirestoreOperation = async <T>(
  operation: () => Promise<T>,
  operationName: string = "Firestore operation"
): Promise<T> => {
  try {
    return await NetworkUtils.executeWithRetry(operation, operationName);
  } catch (error: any) {
    if (
      error.message?.includes("INTERNAL ASSERTION FAILED") ||
      error.code === "firestore/internal"
    ) {
      console.warn(`[Firebase] ${operationName} failed with assertion error, retrying...`);
      try {
        await clearFirestoreCache();
        return await operation();
      } catch (retryError) {
        console.error(`[Firebase] ${operationName} failed even after cache clear:`, retryError);
        throw retryError;
      }
    }
    throw error;
  }
};

// ✅ Integrated Location + Biometric readiness flow
export const ensureLocationReady = async (): Promise<boolean> => {
  console.log("[Firebase] 🔍 Checking location readiness...");

  if (Platform.OS === 'web') {
    // On web, use browser geolocation API
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        if (!navigator.geolocation) {
          reject(new Error("Geolocation not supported"));
          return;
        }
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 10000 });
      });

      console.log(
        `[Firebase] 📍 Location ready at (${position.coords.latitude}, ${position.coords.longitude}) — accuracy: ${position.coords.accuracy}m`
      );

      // Skip biometrics on web
      console.log("[Firebase] ✅ Location verification passed (web).");
      return true;
    } catch (error: any) {
      console.error("[Firebase] ❌ Error during web location readiness:", error);
      if (typeof window !== 'undefined' && window.alert) {
        window.alert("Location Error: Unable to fetch your current location. Please try again.");
      }
      return false;
    }
  }

  try {
    // Step 1: Check current permission & GPS state
    const { granted, servicesEnabled } = await LocationUtils.checkLocationStatus();

    if (!servicesEnabled) {
      console.warn("[Firebase] ⚠️ Location services disabled.");
      Alert.alert(
        "Location Disabled",
        "Please enable your device GPS before proceeding."
      );
      return false;
    }

    if (!granted) {
      console.warn("[Firebase] ⚠️ Location permission not granted.");
      Alert.alert(
        "Permission Required",
        "Please grant location permission to continue."
      );
      return false;
    }

    // Step 2: Acquire current coordinates
    const coords = await LocationUtils.getFastLocation();
    if (!coords) {
      Alert.alert(
        "Location Error",
        "Unable to fetch your current location. Please try again."
      );
      return false;
    }

    console.log(
      `[Firebase] 📍 Location ready at (${coords.latitude}, ${coords.longitude}) — accuracy: ${coords.accuracy}m`
    );

    // Step 3: Ask biometric confirmation before proceeding
    const authSuccess = await LocationUtils.startBiometricAuth();
    if (!authSuccess) {
      Alert.alert("Authentication Failed", "Please try again.");
      return false;
    }

    console.log("[Firebase] ✅ Location and biometric verification passed.");
    return true;
  } catch (error: any) {
    console.error("[Firebase] ❌ Error during location readiness:", error);
    Alert.alert("Error", "An unexpected error occurred. Please try again.");
    return false;
  }
};

export default app;
