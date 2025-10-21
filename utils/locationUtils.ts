import * as LocalAuthentication from "expo-local-authentication";
import * as Location from "expo-location";
import { Alert } from "react-native";

/**
 * Requests permission and checks if location services are active.
 * Tries repeatedly until accuracy < 20m or timeout reached.
 */
export const getAccurateLocation = async (
  maxRetries = 5,
  requiredAccuracy = 20
): Promise<{ latitude: number; longitude: number } | null> => {
  console.log("🔍 Requesting location permission...")

  // 1️⃣ Ask permission first
  const { status } = await Location.requestForegroundPermissionsAsync()
  if (status !== "granted") {
    Alert.alert(
      "Location Required",
      "Please allow location access to continue with Time In."
    )
    return null
  }

  // 2️⃣ Check if GPS is active
  const servicesEnabled = await Location.hasServicesEnabledAsync()
  console.log("📍 Location services enabled:", servicesEnabled)
  if (!servicesEnabled) {
    Alert.alert(
      "Location Disabled",
      "Please enable your device GPS before continuing."
    )
    return null
  }

  // 3️⃣ Attempt to get accurate location (retry)
  let attempt = 0
  const timeoutMs = 10000 // stop after 10s total
  const startTime = Date.now()

  while (attempt < maxRetries && Date.now() - startTime < timeoutMs) {
    attempt++
    console.log(`📍 Getting current location (attempt ${attempt})...`)

    try {
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Highest,
      })

      const { latitude, longitude, accuracy } = location.coords
      console.log(
        `📍 Location: lat=${latitude}, lon=${longitude}, accuracy=${accuracy}m`
      )

      if (accuracy && accuracy <= requiredAccuracy) {
        console.log("✅ Location accurate enough!")
        return { latitude, longitude }
      }

      console.warn(
        `⚠️ Low GPS accuracy: ${accuracy}m (need <${requiredAccuracy}m)`
      )
      await new Promise((res) => setTimeout(res, 2000)) // short wait
    } catch (error) {
      console.error("❌ Error getting location:", error)
      await new Promise((res) => setTimeout(res, 2000))
    }
  }

  Alert.alert(
    "Unable to Verify Location",
    "Your GPS accuracy is too low or took too long. Try moving outdoors and retry."
  )
  return null
}

/**
 * Prompts the user for biometric authentication.
 */
export const startBiometricAuth = async (): Promise<boolean> => {
  try {
    const compatible = await LocalAuthentication.hasHardwareAsync()
    if (!compatible) {
      Alert.alert("Biometric Not Supported", "Your device doesn’t support biometrics.")
      return false
    }

    const enrolled = await LocalAuthentication.isEnrolledAsync()
    if (!enrolled) {
      Alert.alert("No Biometrics Found", "Please set up fingerprint or face ID first.")
      return false
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Confirm your biometric to Time In",
      fallbackLabel: "Use passcode",
    })

    if (result.success) {
      console.log("✅ Biometric authentication successful!")
      return true
    } else {
      console.warn("❌ Biometric authentication failed:", result)
      Alert.alert("Authentication Failed", "Please try again.")
      return false
    }
  } catch (error) {
    console.error("❌ Biometric error:", error)
    Alert.alert("Biometric Error", "Unable to perform biometric authentication.")
    return false
  }
}

/**
 * One-click flow: ask permission → get location → biometric → proceed.
 */
export const handleTimeInFlow = async (): Promise<void> => {
  console.log("🔹 Starting Time-In Flow...")

  // Ask for location first
  const coords = await getAccurateLocation()
  if (!coords) return

  console.log("📍 Final location accepted:", coords)

  // Proceed to biometric
  const biometricOk = await startBiometricAuth()
  if (!biometricOk) return

  console.log("✅ Ready to record attendance in Firebase!")
  // 👉 Call your Firestore record function here
}

/**
 * Check if location services and permission are ready.
 */
export const checkLocationStatus = async (): Promise<{
  granted: boolean
  servicesEnabled: boolean
}> => {
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync()
    const { status } = await Location.getForegroundPermissionsAsync()
    const granted = status === "granted"
    return { granted, servicesEnabled }
  } catch (error) {
    console.error("Error checking location status:", error)
    return { granted: false, servicesEnabled: false }
  }
}

/**
 * Fast location (for quick preview, lower accuracy).
 */
export const getFastLocation = async (): Promise<{
  latitude: number
  longitude: number
  accuracy: number
} | null> => {
  try {
    const { status } = await Location.getForegroundPermissionsAsync()
    if (status !== "granted") return null

    const servicesEnabled = await Location.hasServicesEnabledAsync()
    if (!servicesEnabled) return null

    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    })

    return {
      latitude: location.coords.latitude,
      longitude: location.coords.longitude,
      accuracy: location.coords.accuracy || 0,
    }
  } catch (error) {
    console.error("Error getting fast location:", error)
    return null
  }
}

/**
 * Exported object for cleaner imports.
 */
export const LocationUtils = {
  getAccurateLocation,
  startBiometricAuth,
  handleTimeInFlow,
  checkLocationStatus,
  getFastLocation,
}
