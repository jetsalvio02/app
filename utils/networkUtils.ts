// src/utils/networkUtils.ts
import NetInfo from "@react-native-community/netinfo"

/**
 * Handles network monitoring and retry logic for Firestore and other Firebase operations.
 */
export const NetworkUtils = {
  /**
   * Monitors network connectivity and triggers callbacks when it changes.
   * Works for both web and React Native.
   */
  initializeNetworkMonitoring: (
    callback: (state: { isConnected: boolean }) => void
  ) => {
    if (typeof window !== "undefined" && "addEventListener" in window) {
      // ✅ Web network listener
      const handleOnline = () => callback({ isConnected: true })
      const handleOffline = () => callback({ isConnected: false })

      window.addEventListener("online", handleOnline)
      window.addEventListener("offline", handleOffline)

      return () => {
        window.removeEventListener("online", handleOnline)
        window.removeEventListener("offline", handleOffline)
      }
    } else {
      // ✅ React Native network listener
      const unsubscribe = NetInfo.addEventListener((state) => {
        callback({ isConnected: !!state.isConnected })
      })
      return unsubscribe
    }
  },

  /**
   * Retries an async operation with exponential backoff.
   * Useful for Firestore operations that may fail due to network issues.
   */
  executeWithRetry: async <T>(
    operation: () => Promise<T>,
    operationName: string = "Operation",
    maxRetries: number = 3
  ): Promise<T> => {
    let attempt = 0
    while (attempt < maxRetries) {
      try {
        return await operation()
      } catch (error) {
        attempt++
        console.warn(`[NetworkUtils] ${operationName} failed (attempt ${attempt}):`, error)

        if (attempt >= maxRetries) throw error

        const delay = Math.pow(2, attempt) * 1000 // exponential backoff
        await new Promise((resolve) => setTimeout(resolve, delay))
      }
    }
    throw new Error(`${operationName} failed after ${maxRetries} retries`)
  },
}
