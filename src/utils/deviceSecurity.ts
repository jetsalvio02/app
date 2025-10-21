import { collection, doc, getDoc, getDocs, query, updateDoc, where } from "firebase/firestore"
import { db } from "../firebase/config"

/**
 * Device Security Utilities
 * Enforces one device per account and one account per device rules
 */

export interface DeviceCheckResult {
  allowed: boolean
  reason?: string
  existingUserId?: string
}

/**
 * Check if a device can be registered for a new account
 * @param deviceId - The device ID attempting registration
 * @param email - The email of the user registering
 * @returns Promise<DeviceCheckResult>
 */
export const checkDeviceForRegistration = async (
  deviceId: string,
  email: string
): Promise<DeviceCheckResult> => {
  try {
    // Check if deviceId is already registered to another account
    const deviceQuery = query(
      collection(db, "users"),
      where("deviceId", "==", deviceId),
      where("isDeviceRegistered", "==", true)
    )
    const deviceSnapshot = await getDocs(deviceQuery)

    if (!deviceSnapshot.empty) {
      const existingUser = deviceSnapshot.docs[0].data()
      return {
        allowed: false,
        reason: `This device is already registered to another account (${existingUser.email}). Please reset the device first or use a different device.`,
        existingUserId: deviceSnapshot.docs[0].id,
      }
    }

    // Check if the email already has a registered device
    const userDoc = await getDoc(doc(db, "users", email))
    if (userDoc.exists()) {
      const userData = userDoc.data()
      if (userData.isDeviceRegistered && userData.deviceId && userData.deviceId !== deviceId) {
        return {
          allowed: false,
          reason: "This account is already linked to another device. Please reset the device from the admin panel or contact support.",
        }
      }
    }

    return { allowed: true }
  } catch (error) {
    console.error("Error checking device for registration:", error)
    return {
      allowed: false,
      reason: "Unable to verify device registration. Please try again.",
    }
  }
}

/**
 * Check if a device can login to an existing account
 * @param deviceId - The device ID attempting login
 * @param email - The email of the user logging in
 * @returns Promise<DeviceCheckResult>
 */
export const checkDeviceForLogin = async (
  deviceId: string,
  email: string
): Promise<DeviceCheckResult> => {
  try {
    // Get user document
    const userDoc = await getDoc(doc(db, "users", email))
    if (!userDoc.exists()) {
      return {
        allowed: false,
        reason: "User account not found.",
      }
    }

    const userData = userDoc.data()

    // If user has no registered device, allow login and register this device
    if (!userData.isDeviceRegistered) {
      return { allowed: true }
    }

    // If device matches the registered device, allow login
    if (userData.deviceId === deviceId) {
      return { allowed: true }
    }

    // If device doesn't match, deny login
    return {
      allowed: false,
      reason: "This account is registered to a different device. Please use the registered device or contact an administrator to reset the device.",
    }
  } catch (error) {
    console.error("Error checking device for login:", error)
    return {
      allowed: false,
      reason: "Unable to verify device access. Please try again.",
    }
  }
}

/**
 * Register a device for a user account
 * @param email - User email
 * @param deviceInfo - Device information
 * @returns Promise<boolean>
 */
export const registerDevice = async (
  email: string,
  deviceInfo: {
    deviceId: string
    deviceName: string
    deviceFingerprint: string
    deviceModel: string
  }
): Promise<boolean> => {
  try {
    await updateDoc(doc(db, "users", email), {
      deviceId: deviceInfo.deviceId,
      deviceName: deviceInfo.deviceName,
      deviceFingerprint: deviceInfo.deviceFingerprint,
      deviceModel: deviceInfo.deviceModel,
      isDeviceRegistered: true,
    })
    return true
  } catch (error) {
    console.error("Error registering device:", error)
    return false
  }
}

/**
 * Reset device registration for a user
 * @param userId - User document ID
 * @returns Promise<boolean>
 */
export const resetDeviceRegistration = async (userId: string): Promise<boolean> => {
  try {
    await updateDoc(doc(db, "users", userId), {
      isDeviceRegistered: false,
      deviceId: "",
      deviceFingerprint: "",
      deviceName: "",
      deviceModel: "",
    })
    return true
  } catch (error) {
    console.error("Error resetting device registration:", error)
    return false
  }
}

/**
 * Get device information for a user
 * @param email - User email
 * @returns Promise<any>
 */
export const getUserDeviceInfo = async (email: string) => {
  try {
    const userDoc = await getDoc(doc(db, "users", email))
    if (userDoc.exists()) {
      const data = userDoc.data()
      return {
        deviceId: data.deviceId || "",
        deviceName: data.deviceName || "",
        deviceFingerprint: data.deviceFingerprint || "",
        deviceModel: data.deviceModel || "",
        isDeviceRegistered: data.isDeviceRegistered || false,
      }
    }
    return null
  } catch (error) {
    console.error("Error getting user device info:", error)
    return null
  }
}

/**
 * Check device registration status for login
 * @param deviceId - The device ID
 * @param userId - The user ID
 * @returns Promise<{registered: boolean, owned: boolean, reason?: string}>
 */
export const checkDeviceRegistration = async (deviceId: string, userId: string) => {
  try {
    const userDoc = await getDoc(doc(db, "users", userId))
    if (!userDoc.exists()) {
      return { registered: false, owned: false, reason: "User not found" }
    }

    const userData = userDoc.data()
    const isRegistered = userData.isDeviceRegistered || false
    const owned = userData.deviceId === deviceId

    if (!isRegistered) {
      return { registered: false, owned: false }
    }

    return { registered: true, owned }
  } catch (error) {
    console.error("Error checking device registration:", error)
    return { registered: false, owned: false, reason: "Error checking registration" }
  }
}

/**
 * Verify device ownership
 * @param deviceId - The device ID
 * @param userId - The user ID
 * @returns Promise<boolean>
 */
export const verifyDeviceOwnership = async (deviceId: string, userId: string): Promise<boolean> => {
  try {
    const userDoc = await getDoc(doc(db, "users", userId))
    if (!userDoc.exists()) {
      return false
    }

    const userData = userDoc.data()
    return userData.deviceId === deviceId && userData.isDeviceRegistered
  } catch (error) {
    console.error("Error verifying device ownership:", error)
    return false
  }
}

/**
 * Register device to user
 * @param userId - The user ID
 * @param deviceInfo - Device information
 * @returns Promise<boolean>
 */
export const registerDeviceToUser = async (
  userId: string,
  deviceInfo: {
    deviceId: string
    deviceName: string
    platform: string
    osVersion: string
    brand: string
    modelName: string
  }
): Promise<boolean> => {
  try {
    await updateDoc(doc(db, "users", userId), {
      deviceId: deviceInfo.deviceId,
      deviceName: deviceInfo.deviceName,
      platform: deviceInfo.platform,
      osVersion: deviceInfo.osVersion,
      brand: deviceInfo.brand,
      modelName: deviceInfo.modelName,
      isDeviceRegistered: true,
      deviceRegisteredAt: new Date(),
    })
    return true
  } catch (error) {
    console.error("Error registering device to user:", error)
    return false
  }
}

/**
 * Transfer device ownership to another user
 * @param fromUserId - Current owner user ID
 * @param toUserId - New owner user ID
 * @param deviceId - Device ID
 * @returns Promise<boolean>
 */
export const transferDeviceOwnership = async (fromUserId: string, toUserId: string, deviceId: string): Promise<boolean> => {
  try {
    // Reset device for fromUser
    await updateDoc(doc(db, "users", fromUserId), {
      isDeviceRegistered: false,
      deviceId: "",
      deviceName: "",
      platform: "",
      osVersion: "",
      brand: "",
      modelName: "",
      deviceRegisteredAt: null,
    })

    // Register device to toUser
    const deviceInfo = { deviceId, deviceName: "Transferred Device", platform: "", osVersion: "", brand: "", modelName: "" } // Placeholder, should get actual info
    await registerDeviceToUser(toUserId, deviceInfo)
    return true
  } catch (error) {
    console.error("Error transferring device ownership:", error)
    return false
  }
}
