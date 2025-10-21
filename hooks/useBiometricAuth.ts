import { useCallback, useState } from "react"
import { Platform } from "react-native"
import { authenticateWithBiometrics, checkBiometricAvailability } from "../utils/biometric-auth"

interface BiometricState {
  isSupported: boolean
  isEnrolled: boolean
  availableTypes: string[]
  isLoading: boolean
  error: string | null
}

interface UseBiometricAuthReturn extends BiometricState {
  authenticate: (promptMessage?: string) => Promise<boolean>
  checkAvailability: () => Promise<void>
  resetError: () => void
}

export const useBiometricAuth = (): UseBiometricAuthReturn => {
  const [state, setState] = useState<BiometricState>({
    isSupported: false,
    isEnrolled: false,
    availableTypes: [],
    isLoading: false,
    error: null,
  })

  const checkAvailability = useCallback(async () => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }))

      // Biometric authentication is not supported on web
      if (Platform.OS === 'web') {
        setState(prev => ({
          ...prev,
          isSupported: false,
          isEnrolled: false,
          availableTypes: [],
          isLoading: false,
        }))
        return
      }

      const availability = await checkBiometricAvailability()

      setState(prev => ({
        ...prev,
        isSupported: availability.hasHardware,
        isEnrolled: availability.isEnrolled,
        availableTypes: availability.supportedTypes,
        isLoading: false,
      }))
    } catch (error) {
      console.error("Error checking biometric availability:", error)
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : "Failed to check biometric availability",
      }))
    }
  }, [])

  const authenticate = useCallback(async (promptMessage?: string): Promise<boolean> => {
    try {
      setState(prev => ({ ...prev, isLoading: true, error: null }))

      // Biometric authentication is not supported on web
      if (Platform.OS === 'web') {
        setState(prev => ({
          ...prev,
          isLoading: false,
          error: "Biometric authentication is not supported on web",
        }))
        return false
      }

      const result = await authenticateWithBiometrics(promptMessage)

      setState(prev => ({ ...prev, isLoading: false }))

      if (!result.success) {
        setState(prev => ({
          ...prev,
          error: result.error || "Biometric authentication failed",
        }))
        return false
      }

      return true
    } catch (error) {
      console.error("Biometric authentication error:", error)
      setState(prev => ({
        ...prev,
        isLoading: false,
        error: error instanceof Error ? error.message : "Biometric authentication failed",
      }))
      return false
    }
  }, [])

  const resetError = useCallback(() => {
    setState(prev => ({ ...prev, error: null }))
  }, [])

  return {
    ...state,
    authenticate,
    checkAvailability,
    resetError,
  }
}
