import * as LocalAuthentication from "expo-local-authentication"
import { Platform } from "react-native"
import { getDeviceInfo, type DeviceInfo } from "./device-security"

const USE_MOCK = process.env.NODE_ENV === "development" || typeof window !== "undefined"

const mockQuickAuth = async (): Promise<boolean> => {
  // Mock implementation for development/web environment
  console.log("🔧 Mock biometric authentication - returning true for development")
  return new Promise((resolve) => {
    setTimeout(() => resolve(true), 1000)
  })
}

export interface BiometricAuthResult {
  success: boolean
  deviceInfo?: DeviceInfo
  error?: string
  biometricType?: string[]
}

// Enhanced biometric authentication with retry mechanism - Always uses physical devices
export const authenticateWithBiometrics = async (
  promptMessage = "Authenticate to access your account",
  maxRetries = 3,
  retryDelay = 1000,
): Promise<BiometricAuthResult> => {
  // Check if running on web platform
  if (Platform.OS === 'web') {
    console.log("🌐 Biometric authentication not supported on web platform")
    return {
      success: false,
      error: "Biometric authentication is not supported on web platform",
    }
  }

  let lastError = ""

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`🔐 Physical biometric authentication attempt ${attempt}/${maxRetries}`)

      // Check if biometric authentication hardware is available
      const hasHardware = await LocalAuthentication.hasHardwareAsync()
      if (!hasHardware) {
        return {
          success: false,
          error:
            "Biometric authentication hardware not available on this device. Please ensure your device has fingerprint or face recognition capabilities.",
        }
      }

      const isEnrolled = await LocalAuthentication.isEnrolledAsync()
      if (!isEnrolled) {
        return {
          success: false,
          error:
            "No biometric authentication methods are enrolled. Please set up fingerprint or face recognition in your device settings.",
        }
      }

      // Get supported biometric types
      const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync()
      const biometricTypeNames = getSupportedBiometricTypeNames(supportedTypes)

      // Validate prompt message
      if (!promptMessage || typeof promptMessage !== "string") {
        promptMessage = "Authenticate to access your account"
      }

      // Perform physical biometric authentication with timeout
      const result = await Promise.race([
        LocalAuthentication.authenticateAsync({
          promptMessage,
          cancelLabel: "Cancel",
          fallbackLabel: "Use Passcode", // iOS fallback
          disableDeviceFallback: false, // allows PIN/Pattern/Password on Android
          requireConfirmation: false,
        }),
        // Timeout after 30 seconds
        new Promise<LocalAuthentication.LocalAuthenticationResult>((_, reject) =>
          setTimeout(() => reject(new Error("Authentication timeout")), 30000),
        ),
      ])

      if (result.success) {
        // Get device info after successful authentication
        const deviceInfo = await getDeviceInfo()
        console.log(`✅ Physical biometric authentication successful on attempt ${attempt}`)
        console.log(`📱 Biometric types used: ${biometricTypeNames.join(", ")}`)
        return {
          success: true,
          deviceInfo,
          biometricType: biometricTypeNames,
        }
      } else {
        const errorMessage = result.error || "Biometric authentication was cancelled or failed"
        console.log(`❌ Physical biometric authentication failed on attempt ${attempt}: ${errorMessage}`)

        // Don't retry for user cancellation
        if (result.error === "user_cancel" || result.error === "app_cancel" || result.error === "system_cancel") {
          return {
            success: false,
            error: errorMessage,
          }
        }

        lastError = errorMessage

        // If this is not the last attempt, wait before retrying
        if (attempt < maxRetries) {
          console.log(`⏳ Retrying physical biometric authentication in ${retryDelay}ms...`)
          await new Promise((resolve) => setTimeout(resolve, retryDelay))
          continue
        }
      }
    } catch (error: any) {
      const errorMessage = error?.message || "An error occurred during physical biometric authentication"
      console.error(`❌ Physical biometric authentication error on attempt ${attempt}:`, error)

      // Don't retry for certain errors
      if (error?.message?.includes("timeout") || error?.message?.includes("cancel")) {
        return {
          success: false,
          error: errorMessage,
        }
      }

      lastError = errorMessage

      // If this is not the last attempt, wait before retrying
      if (attempt < maxRetries) {
        console.log(`⏳ Retrying physical biometric authentication in ${retryDelay}ms...`)
        await new Promise((resolve) => setTimeout(resolve, retryDelay))
        continue
      }
    }
  }

  // All attempts failed
  console.error(`❌ Physical biometric authentication failed after ${maxRetries} attempts`)
  return {
    success: false,
    error:
      lastError ||
      `Physical biometric authentication failed after ${maxRetries} attempts. Please ensure your biometric data is properly enrolled.`,
  }
}

// Get human-readable biometric type names
export const getSupportedBiometricTypeNames = (types: LocalAuthentication.AuthenticationType[]): string[] => {
  const typeNames: string[] = []

  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    typeNames.push("Fingerprint")
  }
  if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    typeNames.push("Face Recognition")
  }
  if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
    typeNames.push("Iris")
  }

  return typeNames
}

// Check physical biometric availability
export const checkBiometricAvailability = async (): Promise<{
  isAvailable: boolean
  hasHardware: boolean
  isEnrolled: boolean
  supportedTypes: string[]
  securityLevel?: LocalAuthentication.SecurityLevel
}> => {
  // Check if running on web platform
  if (Platform.OS === 'web') {
    console.log("🌐 Biometric hardware check skipped on web platform")
    return {
      isAvailable: false,
      hasHardware: false,
      isEnrolled: false,
      supportedTypes: [],
    }
  }

  try {
    console.log("🔍 Checking physical biometric hardware availability...")
    const hasHardware = await LocalAuthentication.hasHardwareAsync()
    const isEnrolled = await LocalAuthentication.isEnrolledAsync()
    const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync()
    const securityLevel = await LocalAuthentication.getEnrolledLevelAsync()

    const biometricTypes = getSupportedBiometricTypeNames(supportedTypes)
    console.log(`📱 Physical biometric hardware: ${hasHardware ? "Available" : "Not Available"}`)
    console.log(`👤 Biometric enrolled: ${isEnrolled ? "Yes" : "No"}`)
    console.log(`🔐 Supported types: ${biometricTypes.join(", ") || "None"}`)

    return {
      isAvailable: hasHardware && isEnrolled,
      hasHardware,
      isEnrolled,
      supportedTypes: biometricTypes,
      securityLevel,
    }
  } catch (error) {
    console.error("Error checking physical biometric availability:", error)
    return {
      isAvailable: false,
      hasHardware: false,
      isEnrolled: false,
      supportedTypes: [],
    }
  }
}

// Quick biometric check for app unlock
export const quickBiometricAuth = async (): Promise<boolean> => {
  // Check if running on web platform
  if (Platform.OS === 'web') {
    console.log("🌐 Quick biometric auth not supported on web platform")
    return false
  }

  // Use mock in development/web environment
  if (USE_MOCK) {
    console.log("🔧 Using mock quick biometric auth for development")
    return await mockQuickAuth()
  }

  try {
    const availability = await checkBiometricAvailability()

    if (!availability.isAvailable) {
      return false
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Unlock SSAO Attendance",
      cancelLabel: "Cancel",
      fallbackLabel: "Use Passcode", // iOS fallback
      disableDeviceFallback: false, // allows PIN/Pattern/Password on Android
      requireConfirmation: false,
    })

    return result.success
  } catch (error) {
    console.error("Quick biometric auth error:", error)
    return false
  }
}
