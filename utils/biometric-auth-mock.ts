import * as LocalAuthentication from "expo-local-authentication"

// Mock biometric authentication for development/testing in web environment
export interface BiometricAuthResult {
  success: boolean
  deviceInfo?: any
  error?: string
  biometricType?: string[]
}

// Mock implementation for web development
export const authenticateWithBiometrics = async (
  promptMessage = "Authenticate to access your account",
  maxRetries = 3,
  retryDelay = 1000,
): Promise<BiometricAuthResult> => {
  console.log(`🔐 Mock biometric authentication attempt`)

  // In web environment, simulate biometric prompt
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    const result = window.confirm(`${promptMessage}\n\nSimulate successful biometric authentication?`)

    if (result) {
      console.log(`✅ Mock biometric authentication successful`)
      return {
        success: true,
        deviceInfo: {
          platform: 'web',
          model: 'Development Device',
          osVersion: 'Web Browser',
        },
        biometricType: ['Mock Biometric'],
      }
    } else {
      console.log(`❌ Mock biometric authentication cancelled`)
      return {
        success: false,
        error: "Biometric authentication was cancelled",
      }
    }
  }

  // Fallback for non-web environments (should use real biometric)
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync()
    if (!hasHardware) {
      return {
        success: false,
        error: "Biometric authentication hardware not available on this device",
      }
    }

    const isEnrolled = await LocalAuthentication.isEnrolledAsync()
    if (!isEnrolled) {
      return {
        success: false,
        error: "No biometric authentication methods are enrolled. Please set up fingerprint or face recognition in your device settings.",
      }
    }

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      cancelLabel: "Cancel",
      fallbackLabel: "Use Passcode", // iOS fallback
      disableDeviceFallback: false, // allows PIN/Pattern/Password on Android
      requireConfirmation: false,
    })

    if (result.success) {
      const deviceInfo = {
        platform: 'native',
        hasHardware,
        isEnrolled,
      }
      console.log(`✅ Native biometric authentication successful`)
      return {
        success: true,
        deviceInfo,
        biometricType: ['Face ID', 'Fingerprint'], // Mock types
      }
    } else {
      console.log(`❌ Native biometric authentication failed`)
      return {
        success: false,
        error: result.error || "Biometric authentication failed",
      }
    }
  } catch (error: any) {
    console.error(`❌ Biometric authentication error:`, error)
    return {
      success: false,
      error: error?.message || "An error occurred during biometric authentication",
    }
  }
}

// Mock biometric availability check
export const checkBiometricAvailability = async (): Promise<{
  isAvailable: boolean
  hasHardware: boolean
  isEnrolled: boolean
  supportedTypes: string[]
  securityLevel?: LocalAuthentication.SecurityLevel
}> => {
  if (typeof window !== 'undefined') {
    // Web environment mock
    return {
      isAvailable: true,
      hasHardware: true,
      isEnrolled: true,
      supportedTypes: ['Mock Biometric'],
    }
  }

  // Native environment
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync()
    const isEnrolled = await LocalAuthentication.isEnrolledAsync()
    const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync()

    return {
      isAvailable: hasHardware && isEnrolled,
      hasHardware,
      isEnrolled,
      supportedTypes: supportedTypes.map(type => {
        switch (type) {
          case LocalAuthentication.AuthenticationType.FINGERPRINT:
            return "Fingerprint"
          case LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION:
            return "Face Recognition"
          case LocalAuthentication.AuthenticationType.IRIS:
            return "Iris"
          default:
            return "Unknown"
        }
      }),
    }
  } catch (error) {
    console.error("Error checking biometric availability:", error)
    return {
      isAvailable: false,
      hasHardware: false,
      isEnrolled: false,
      supportedTypes: [],
    }
  }
}

// Mock quick biometric auth
export const quickBiometricAuth = async (): Promise<boolean> => {
  if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
    // Web environment mock
    return window.confirm("Quick biometric unlock?\n\nSimulate successful authentication?")
  }

  // Native environment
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
