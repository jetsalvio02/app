import Constants from "expo-constants"
import * as Device from "expo-device"
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore"
import { Platform } from "react-native"
import { db } from "../src/firebase/config"

export interface DeviceInfo {
  deviceId: string
  deviceName: string
  platform: string
  osVersion: string
  appVersion: string
  brand: string
  modelName: string
  registeredAt: Date
  lastActiveAt: Date
}

export interface UserType {
  id: string
  uid: string
  fullName: string
  displayName?: string
  studentId: string
  email: string
  department?: string
  course?: string
  year?: string
  section?: string
  role?: "admin" | "user" | "student"
  isAdmin?: boolean
  registeredDeviceId?: string
  deviceRegisteredAt?: any
  lastDeviceUpdate?: any
  lastLoginDevice?: string
  lastLoginPlatform?: string
}

export interface DeviceSecurityResult {
  isRegistered: boolean
  registeredUserId?: string
  registeredUserEmail?: string
  registeredUserName?: string
  registeredStudentId?: string
}

// Generate a CONSISTENT device ID based on device characteristics with improved hashing
export const generateDeviceId = async (): Promise<string> => {
  try {
    // Validate device information
    const deviceName = (Device.deviceName || "Unknown").trim()
    const brand = (Device.brand || "Unknown").trim()
    const modelName = (Device.modelName || "Unknown").trim()
    const osVersion = (Device.osVersion || "Unknown").trim()
    const platform = Platform.OS

    // Create a more robust device fingerprint with additional entropy
    const deviceFingerprint = `${platform}_${brand}_${modelName}_${osVersion}_${deviceName}_${Device.deviceType || "unknown"}`

    // Use a more robust hash function (djb2 algorithm)
    let hash = 5381
    for (let i = 0; i < deviceFingerprint.length; i++) {
      hash = (hash * 33) ^ deviceFingerprint.charCodeAt(i)
    }

    // Convert to positive 32-bit integer and create device ID
    const hashValue = Math.abs(hash >>> 0)
    const deviceId = `device_${hashValue}_${platform}`

    console.log("📱 Generated consistent device ID:", {
      deviceId,
      fingerprint: deviceFingerprint,
      platform,
      brand,
      model: modelName,
      hashValue,
    })

    return deviceId
  } catch (error) {
    console.error("❌ Error generating device ID:", error)
    // Fallback to more robust timestamp-based ID with random component
    const randomComponent = Math.random().toString(36).substring(2, 15)
    return `device_fallback_${Date.now()}_${randomComponent}_${Platform.OS}`
  }
}

// Get comprehensive device information
export const getDeviceInfo = async (): Promise<DeviceInfo> => {
  try {
    const deviceId = await generateDeviceId()

    // For web platform, use fallback values since expo-device may not work
    if (Platform.OS === 'web') {
      const deviceInfo: DeviceInfo = {
        deviceId,
        deviceName: "Web Browser",
        platform: Platform.OS,
        osVersion: navigator.userAgent || "Unknown",
        appVersion: Constants.expoConfig?.version || "1.0.0",
        brand: "Web",
        modelName: "Browser",
        registeredAt: new Date(),
        lastActiveAt: new Date(),
      }
      return deviceInfo
    }

    const deviceInfo: DeviceInfo = {
      deviceId,
      deviceName: Device.deviceName || `${Platform.OS} Device`,
      platform: Platform.OS,
      osVersion: Device.osVersion || "Unknown",
      appVersion: Constants.expoConfig?.version || "1.0.0",
      brand: Device.brand || "Unknown",
      modelName: Device.modelName || "Unknown",
      registeredAt: new Date(),
      lastActiveAt: new Date(),
    }

    console.log("📱 Device Info Generated:", {
      deviceId: deviceInfo.deviceId,
      deviceName: deviceInfo.deviceName,
      platform: deviceInfo.platform,
      brand: deviceInfo.brand,
      model: deviceInfo.modelName,
    })

    return deviceInfo
  } catch (error) {
    console.error("❌ Error getting device info:", error)

    // Fallback device info
    const fallbackDeviceId = `device_${Date.now()}_${Platform.OS}`
    return {
      deviceId: fallbackDeviceId,
      deviceName: `${Platform.OS} Device`,
      platform: Platform.OS,
      osVersion: "Unknown",
      appVersion: "1.0.0",
      brand: "Unknown",
      modelName: "Unknown",
      registeredAt: new Date(),
      lastActiveAt: new Date(),
    }
  }
}

// ENHANCED: Check if device is already registered to another user
export const checkDeviceRegistration = async (
  deviceId: string,
  currentUserId?: string,
): Promise<DeviceSecurityResult> => {
  try {
    console.log("🔍 Checking device registration for device:", deviceId)
    console.log("🔍 Current user ID (if any):", currentUserId)

    // Query userDevices collection for this specific device
    const userDevicesQuery = query(
      collection(db, "userDevices"),
      where("deviceId", "==", deviceId),
      where("isActive", "==", true),
    )

    const querySnapshot = await getDocs(userDevicesQuery)

    console.log("📊 Device registration query results:", {
      deviceId,
      foundDocuments: querySnapshot.size,
      isEmpty: querySnapshot.empty,
    })

    if (querySnapshot.empty) {
      console.log("✅ Device is available - not registered to any user")
      return { isRegistered: false }
    }

    // Device is registered - check if it's to the current user
    const deviceDoc = querySnapshot.docs[0]
    const deviceData = deviceDoc.data()

    console.log("📱 Found device registration:", {
      registeredUserId: deviceData.userId,
      registeredUserEmail: deviceData.userEmail,
      registeredUserName: deviceData.userName,
      registeredStudentId: deviceData.studentId,
      currentUserId: currentUserId,
      isCurrentUser: currentUserId === deviceData.userId,
    })

    // If checking for current user and device belongs to them, it's available
    if (currentUserId && deviceData.userId === currentUserId) {
      console.log("✅ Device belongs to current user - allowing access")
      return { isRegistered: false } // Not registered to another user
    }

    // Device is registered to a different user - BLOCK
    console.log("❌ DEVICE BLOCKED - Already registered to another user")
    return {
      isRegistered: true,
      registeredUserId: deviceData.userId,
      registeredUserEmail: deviceData.userEmail || "Unknown Email",
      registeredUserName: deviceData.userName || "Unknown Student",
      registeredStudentId: deviceData.studentId || "Unknown ID",
    }
  } catch (error) {
    console.error("❌ Error checking device registration:", error)
    // On error, be conservative and block registration
    return {
      isRegistered: true,
      registeredUserEmail: "Error checking device",
      registeredUserName: "System Error",
    }
  }
}

// ENHANCED: Verify device ownership for login
export const verifyDeviceOwnership = async (userId: string, deviceId: string): Promise<boolean> => {
  try {
    console.log("🔐 Verifying device ownership:", {
      userId,
      deviceId,
    })

    // First, try the compound query approach
    const userDevicesQuery = query(
      collection(db, "userDevices"),
      where("userId", "==", userId),
      where("deviceId", "==", deviceId),
      where("isActive", "==", true),
    )

    const querySnapshot = await getDocs(userDevicesQuery)
    let isOwner = !querySnapshot.empty

    console.log("🔐 Compound query result:", {
      userId,
      deviceId,
      isOwner,
      foundDocuments: querySnapshot.size,
    })

    // If compound query fails, try alternative approaches
    if (!isOwner) {
      console.log("🔍 Compound query failed, trying alternative verification methods...")

      // Method 1: Check by predictable document ID
      const predictableDocId = `${userId}_${deviceId}`
      try {
        const deviceDoc = await getDoc(doc(db, "userDevices", predictableDocId))
        if (deviceDoc.exists()) {
          const deviceData = deviceDoc.data()
          if (deviceData.isActive === true && deviceData.userId === userId && deviceData.deviceId === deviceId) {
            console.log("✅ Device ownership confirmed via document ID:", predictableDocId)
            isOwner = true
          }
        }
      } catch (docError) {
        console.log("⚠️ Document ID check failed:", docError)
      }

      // Method 2: If still not found, check all user devices
      if (!isOwner) {
        try {
          const allUserDevicesQuery = query(
            collection(db, "userDevices"),
            where("userId", "==", userId),
            where("isActive", "==", true),
          )
          const allDevicesSnapshot = await getDocs(allUserDevicesQuery)

          console.log("🔍 Checking all user devices:", {
            userId,
            totalDevices: allDevicesSnapshot.size,
          })

          for (const deviceDoc of allDevicesSnapshot.docs) {
            const deviceData = deviceDoc.data()
            console.log("📱 Found device:", {
              docId: deviceDoc.id,
              deviceId: deviceData.deviceId,
              isActive: deviceData.isActive,
              matches: deviceData.deviceId === deviceId,
            })

            if (deviceData.deviceId === deviceId) {
              console.log("✅ Device ownership confirmed via user devices scan")
              isOwner = true
              break
            }
          }
        } catch (scanError) {
          console.log("⚠️ User devices scan failed:", scanError)
        }
      }
    }

    if (isOwner && querySnapshot.size > 0) {
      const deviceDoc = querySnapshot.docs[0]
      const deviceData = deviceDoc.data()
      console.log("✅ Device ownership confirmed:", {
        userEmail: deviceData.userEmail,
        userName: deviceData.userName,
        registeredAt: deviceData.registeredAt,
        docId: deviceDoc.id,
      })
    } else if (isOwner) {
      console.log("✅ Device ownership confirmed via alternative method")
    } else {
      console.log("❌ Device ownership failed - user does not own this device")
    }

    return isOwner
  } catch (error) {
    console.error("❌ Error verifying device ownership:", error)
    return false
  }
}

// Helper function to validate inputs
const validateRegistrationInputs = (
  userId: string,
  userEmail: string,
  deviceInfo: DeviceInfo,
): void => {
  if (!userId || typeof userId !== "string" || userId.trim().length === 0) {
    throw new Error("Invalid user ID provided")
  }

  if (!userEmail || typeof userEmail !== "string" || !userEmail.includes("@")) {
    throw new Error("Invalid user email provided")
  }

  if (!deviceInfo || !deviceInfo.deviceId || !deviceInfo.deviceName) {
    throw new Error("Invalid device information provided")
  }
}

// Helper function to fetch user information
const fetchUserInfo = async (userId: string, userEmail: string): Promise<{ userName: string; studentId: string }> => {
  try {
    const userDoc = await getDoc(doc(db, "users", userId))
    if (userDoc.exists()) {
      const userData = userDoc.data()
      return {
        userName: userData.fullName || userData.displayName || userEmail.split("@")[0],
        studentId: userData.studentId || "Unknown",
      }
    }
  } catch (error) {
    console.warn("⚠️ Could not fetch additional user info:", error)
  }

  // Fallback values
  return {
    userName: userEmail.split("@")[0],
    studentId: "Unknown",
  }
}

// Helper function to create device registration data
const createDeviceRegistrationData = (
  userId: string,
  userEmail: string,
  deviceInfo: DeviceInfo,
  userName: string,
  studentId: string,
) => ({
  userId,
  userEmail: userEmail.toLowerCase(),
  userName,
  studentId,
  deviceId: deviceInfo.deviceId,
  deviceName: deviceInfo.deviceName,
  platform: deviceInfo.platform,
  osVersion: deviceInfo.osVersion,
  appVersion: deviceInfo.appVersion,
  brand: deviceInfo.brand,
  modelName: deviceInfo.modelName,
  registeredAt: serverTimestamp(),
  lastActiveAt: serverTimestamp(),
  isActive: true,
  createdAt: serverTimestamp(),
  updatedAt: serverTimestamp(),
  // Security metadata
  registrationMethod: "signup",
  securityLevel: "standard",
  deviceFingerprint: `${deviceInfo.platform}_${deviceInfo.brand}_${deviceInfo.modelName}`,
})

// Helper function to log device registration activity
const logDeviceRegistrationActivity = async (
  userId: string,
  userEmail: string,
  userName: string,
  studentId: string,
  deviceInfo: DeviceInfo,
): Promise<void> => {
  try {
    const activityData = {
      userId,
      userEmail: userEmail.toLowerCase(),
      userName,
      studentId,
      action: "device_registered",
      details: `Device ${deviceInfo.deviceName} (${deviceInfo.platform}) registered during account creation`,
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
      deviceInfo: {
        deviceId: deviceInfo.deviceId,
        deviceName: deviceInfo.deviceName,
        platform: deviceInfo.platform,
        osVersion: deviceInfo.osVersion,
        brand: deviceInfo.brand,
        modelName: deviceInfo.modelName,
      },
      securityEvent: true,
      registrationMethod: "signup",
    }

    await addDoc(collection(db, "deviceActivity"), activityData)
    console.log("✅ Device registration activity logged successfully")
  } catch (logError) {
    console.warn("⚠️ Failed to log device registration activity:", logError)
    // Don't fail the registration if logging fails
  }
}

// ENHANCED: Register device to user with comprehensive validation
export const registerDeviceToUser = async (
  userId: string,
  userEmail: string,
  deviceInfo: DeviceInfo,
  userName?: string,
  studentId?: string,
): Promise<void> => {
  try {
    console.log("📝 Starting device registration process:", {
      userId,
      userEmail,
      userName,
      studentId,
      deviceId: deviceInfo.deviceId,
      deviceName: deviceInfo.deviceName,
    })

    // Validate inputs
    validateRegistrationInputs(userId, userEmail, deviceInfo)

    // Double-check device availability before registration
    const deviceCheck = await checkDeviceRegistration(deviceInfo.deviceId, userId)

    if (deviceCheck.isRegistered) {
      console.error("❌ Device registration blocked - device already registered")
      throw new Error(
        `Device already registered to ${deviceCheck.registeredUserName} (${deviceCheck.registeredUserEmail})`,
      )
    }

    // Get user information
    const { userName: finalUserName, studentId: finalStudentId } = await fetchUserInfo(userId, userEmail)

    // Override with provided values if available
    const resolvedUserName = userName || finalUserName
    const resolvedStudentId = studentId || finalStudentId

    // Create device registration data
    const userDeviceData = createDeviceRegistrationData(
      userId,
      userEmail,
      deviceInfo,
      resolvedUserName,
      resolvedStudentId,
    )

    // Use a predictable document ID for consistency
    const deviceDocId = `${userId}_${deviceInfo.deviceId}`

    console.log("💾 Saving device registration with ID:", deviceDocId)

    await setDoc(doc(db, "userDevices", deviceDocId), userDeviceData)

    console.log("✅ Device registered successfully:", {
      deviceDocId,
      userId,
      userEmail,
      userName: resolvedUserName,
      studentId: resolvedStudentId,
      deviceId: deviceInfo.deviceId,
      deviceName: deviceInfo.deviceName,
    })

    // IMMEDIATE VERIFICATION: Verify the registration was successful
    console.log("🔍 Verifying device registration was saved correctly...")
    try {
      const verificationDoc = await getDoc(doc(db, "userDevices", deviceDocId))
      if (verificationDoc.exists()) {
        const verificationData = verificationDoc.data()
        console.log("✅ Device registration verification successful:", {
          docId: deviceDocId,
          isActive: verificationData.isActive,
          userId: verificationData.userId,
          deviceId: verificationData.deviceId,
        })

        // Test ownership verification immediately
        const ownershipVerified = await verifyDeviceOwnership(userId, deviceInfo.deviceId)
        if (ownershipVerified) {
          console.log("✅ Device ownership verification successful after registration")
        } else {
          console.warn("⚠️ Device ownership verification failed immediately after registration")
        }
      } else {
        console.error("❌ Device registration verification failed - document not found")
        throw new Error("Device registration verification failed")
      }
    } catch (verificationError) {
      console.error("❌ Error during device registration verification:", verificationError)
      // Don't fail the registration if verification fails, but log it
    }

    // Log device registration activity (non-blocking)
    await logDeviceRegistrationActivity(userId, userEmail, resolvedUserName, resolvedStudentId, deviceInfo)

  } catch (error) {
    console.error("❌ Error registering device:", error)
    throw new Error(`Failed to register device: ${error instanceof Error ? error.message : String(error)}`)
  }
}

// ENHANCED: Update device activity with validation
export const updateDeviceActivity = async (userId: string, deviceId: string): Promise<void> => {
  try {
    console.log("🔄 Updating device activity:", { userId, deviceId })

    const userDevicesQuery = query(
      collection(db, "userDevices"),
      where("userId", "==", userId),
      where("deviceId", "==", deviceId),
      where("isActive", "==", true),
    )

    const querySnapshot = await getDocs(userDevicesQuery)

    if (!querySnapshot.empty) {
      const deviceDoc = querySnapshot.docs[0]
      await updateDoc(deviceDoc.ref, {
        lastActiveAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
      console.log("✅ Device activity updated successfully")
    } else {
      console.warn("⚠️ No active device found for activity update")
    }
  } catch (error) {
    console.warn("⚠️ Failed to update device activity:", error)
  }
}

// NEW: Get device registration info for display
export const getDeviceRegistrationInfo = async (deviceId: string): Promise<DeviceSecurityResult> => {
  try {
    const userDevicesQuery = query(
      collection(db, "userDevices"),
      where("deviceId", "==", deviceId),
      where("isActive", "==", true),
    )

    const querySnapshot = await getDocs(userDevicesQuery)

    if (querySnapshot.empty) {
      return { isRegistered: false }
    }

    const deviceData = querySnapshot.docs[0].data()
    return {
      isRegistered: true,
      registeredUserId: deviceData.userId,
      registeredUserEmail: deviceData.userEmail,
      registeredUserName: deviceData.userName,
      registeredStudentId: deviceData.studentId,
    }
  } catch (error) {
    console.error("❌ Error getting device registration info:", error)
    return { isRegistered: false }
  }
}

// NEW: Transfer device ownership from one user to another
export const transferDeviceOwnership = async (
  deviceId: string,
  fromUserId: string,
  toUserId: string,
  toUserEmail: string,
  toUserName: string,
  toStudentId: string,
  transferReason: string = "user_initiated",
  adminOverride: boolean = false,
): Promise<void> => {
  try {
    console.log("🔄 Starting device ownership transfer:", {
      deviceId,
      fromUserId,
      toUserId,
      toUserEmail,
      transferReason,
      adminOverride,
    })

    // Find the current device registration
    const currentDeviceQuery = query(
      collection(db, "userDevices"),
      where("deviceId", "==", deviceId),
      where("isActive", "==", true),
    )

    const currentSnapshot = await getDocs(currentDeviceQuery)

    if (currentSnapshot.empty) {
      throw new Error("Device not found or not currently registered")
    }

    const currentDeviceDoc = currentSnapshot.docs[0]
    const currentDeviceData = currentDeviceDoc.data()

    // Verify the device belongs to the 'from' user
    if (currentDeviceData.userId !== fromUserId) {
      throw new Error("Device does not belong to the specified user")
    }

    // Get new user information
    const newUserDoc = await getDoc(doc(db, "users", toUserId))
    if (!newUserDoc.exists()) {
      throw new Error("Target user not found")
    }

    const newUserData = newUserDoc.data()
    const finalUserName = toUserName || newUserData.fullName || newUserData.displayName || toUserEmail.split("@")[0]
    const finalStudentId = toStudentId || newUserData.studentId || "Unknown"

    // Deactivate current registration
    await updateDoc(currentDeviceDoc.ref, {
      isActive: false,
      transferredAt: serverTimestamp(),
      transferredTo: toUserId,
      transferReason,
      adminOverride,
      updatedAt: serverTimestamp(),
    })

    console.log("✅ Current device registration deactivated")

    // Create new registration for target user
    const newDeviceData = {
      userId: toUserId,
      userEmail: toUserEmail.toLowerCase(),
      userName: finalUserName,
      studentId: finalStudentId,
      deviceId: deviceId,
      deviceName: currentDeviceData.deviceName,
      platform: currentDeviceData.platform,
      osVersion: currentDeviceData.osVersion,
      appVersion: currentDeviceData.appVersion,
      brand: currentDeviceData.brand,
      modelName: currentDeviceData.modelName,
      registeredAt: serverTimestamp(),
      lastActiveAt: serverTimestamp(),
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      // Transfer metadata
      transferReason,
      transferredFrom: fromUserId,
      previousOwner: currentDeviceData.userName,
      adminOverride,
      registrationMethod: "transfer",
      securityLevel: "standard",
      deviceFingerprint: currentDeviceData.deviceFingerprint,
    }

    // Use predictable document ID
    const newDeviceDocId = `${toUserId}_${deviceId}`
    await setDoc(doc(db, "userDevices", newDeviceDocId), newDeviceData)

    console.log("✅ New device registration created for target user")

    // Update user documents
    await updateDoc(doc(db, "users", fromUserId), {
      registeredDeviceId: null, // Remove device from old user
      lastDeviceUpdate: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    await updateDoc(doc(db, "users", toUserId), {
      registeredDeviceId: deviceId, // Assign device to new user
      deviceRegisteredAt: serverTimestamp(),
      lastDeviceUpdate: serverTimestamp(),
      lastLoginDevice: currentDeviceData.deviceName,
      lastLoginPlatform: currentDeviceData.platform,
      updatedAt: serverTimestamp(),
    })

    console.log("✅ User documents updated")

    // Log transfer activity
    const transferActivityData = {
      deviceId,
      fromUserId,
      toUserId,
      fromUserEmail: currentDeviceData.userEmail,
      toUserEmail: toUserEmail.toLowerCase(),
      fromUserName: currentDeviceData.userName,
      toUserName: finalUserName,
      transferReason,
      adminOverride,
      action: "device_transfer",
      details: `Device ${currentDeviceData.deviceName} transferred from ${currentDeviceData.userName} to ${finalUserName}`,
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
      deviceInfo: {
        deviceId,
        deviceName: currentDeviceData.deviceName,
        platform: currentDeviceData.platform,
        osVersion: currentDeviceData.osVersion,
        brand: currentDeviceData.brand,
        modelName: currentDeviceData.modelName,
      },
      securityEvent: true,
      transferMethod: adminOverride ? "admin_override" : "user_initiated",
    }

    await addDoc(collection(db, "deviceActivity"), transferActivityData)
    console.log("✅ Device transfer activity logged")

    console.log("🎉 Device ownership transfer completed successfully:", {
      deviceId,
      fromUser: currentDeviceData.userName,
      toUser: finalUserName,
      transferReason,
    })

  } catch (error) {
    console.error("❌ Error transferring device ownership:", error)
    throw new Error(`Failed to transfer device ownership: ${error instanceof Error ? error.message : String(error)}`)
  }
}

// NEW: Deactivate device registration (for admin use)
export const deactivateDeviceRegistration = async (deviceId: string, adminUserId: string): Promise<void> => {
  try {
    const userDevicesQuery = query(collection(db, "userDevices"), where("deviceId", "==", deviceId))

    const querySnapshot = await getDocs(userDevicesQuery)

    for (const deviceDoc of querySnapshot.docs) {
      await updateDoc(deviceDoc.ref, {
        isActive: false,
        deactivatedAt: serverTimestamp(),
        deactivatedBy: adminUserId,
        updatedAt: serverTimestamp(),
      })
    }

    console.log("✅ Device registration deactivated")
  } catch (error) {
    console.error("❌ Error deactivating device registration:", error)
    throw error
  }
}

// NEW: Reset device registration for a user (admin function)
export const resetDeviceRegistration = async (userId: string): Promise<boolean> => {
  try {
    console.log("🔄 Starting device registration reset for user:", userId)

    // Find the current device registration for this user
    const userDevicesQuery = query(
      collection(db, "userDevices"),
      where("userId", "==", userId),
      where("isActive", "==", true),
    )

    const querySnapshot = await getDocs(userDevicesQuery)

    if (querySnapshot.empty) {
      console.log("⚠️ No active device registration found for user:", userId)
      return true // Consider it successful since there's nothing to reset
    }

    // Deactivate the current registration
    const deviceDoc = querySnapshot.docs[0]
    await updateDoc(deviceDoc.ref, {
      isActive: false,
      resetAt: serverTimestamp(),
      resetBy: "admin",
      updatedAt: serverTimestamp(),
    })

    console.log("✅ Device registration reset successfully for user:", userId)

    // Update user document to remove device registration info
    await updateDoc(doc(db, "users", userId), {
      registeredDeviceId: null,
      deviceRegisteredAt: null,
      lastDeviceUpdate: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })

    console.log("✅ User document updated after device reset")

    // Log the reset activity
    const resetActivityData = {
      userId,
      action: "device_reset",
      details: `Device registration reset by admin`,
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
      securityEvent: true,
      adminAction: true,
    }

    await addDoc(collection(db, "deviceActivity"), resetActivityData)
    console.log("✅ Device reset activity logged")

    return true
  } catch (error) {
    console.error("❌ Error resetting device registration:", error)
    return false
  }
}
