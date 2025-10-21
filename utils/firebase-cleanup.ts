import {
  signInWithEmailAndPassword,
  deleteUser,
  createUserWithEmailAndPassword,
  fetchSignInMethodsForEmail,
} from "firebase/auth"
import { collection, query, where, getDocs, deleteDoc, doc, setDoc, serverTimestamp, addDoc } from "firebase/firestore"
import { auth, db } from "../src/firebase/config"

export interface CleanupResult {
  success: boolean
  message: string
  details?: {
    hadCachedAccount?: boolean
    cleanedFirestore?: boolean
    cleanedDeletedRecords?: boolean
    cleanedDeviceRecords?: boolean
    requiresManualCleanup?: boolean
    reason?: string
    error?: any
    steps?: string[]
    strategiesUsed?: string[]
    emergencyCleanup?: boolean
  }
}

export interface EmailCleanupOptions {
  email: string
  password: string
  aggressive?: boolean
  cleanDeviceRecords?: boolean
  waitTime?: number
}

/**
 * Comprehensive Firebase email cleanup utility
 * Resolves auth/email-already-in-use errors by cleaning cached data
 */
export const cleanupFirebaseEmail = async (
  email: string,
  password: string,
  options: Partial<EmailCleanupOptions> = {},
): Promise<CleanupResult> => {
  const normalizedEmail = email.trim().toLowerCase()
  const steps: string[] = []

  console.log("🧹 Starting comprehensive Firebase cleanup for:", normalizedEmail)

  try {
    // Step 1: Initial diagnostics
    steps.push("Starting cleanup diagnostics")
    console.log("🔍 Step 1: Running initial diagnostics...")

    const signInMethods = await fetchSignInMethodsForEmail(auth, normalizedEmail)
    console.log("🔍 Current sign-in methods:", signInMethods)
    steps.push(`Found ${signInMethods.length} sign-in methods`)

    // Step 2: Attempt to sign in and delete cached account
    steps.push("Attempting cached account cleanup")
    console.log("👻 Step 2: Attempting to sign in to cached account...")

    let hadCachedAccount = false

    try {
      const ghostUser = await signInWithEmailAndPassword(auth, normalizedEmail, password)
      console.log("👻 Found cached account:", ghostUser.user.email)
      steps.push("Found cached account in Firebase Auth")

      // Delete the cached account
      await deleteUser(ghostUser.user)
      console.log("🗑️ Cached account deleted successfully")
      steps.push("Deleted cached account")
      hadCachedAccount = true

      // Wait for Firebase to process - increased wait time for better propagation
      const waitTime = options.waitTime || 5000
      console.log(`⏳ Waiting ${waitTime}ms for Firebase Auth to propagate changes...`)
      await new Promise((resolve) => setTimeout(resolve, waitTime))
      steps.push(`Waited ${waitTime}ms for Firebase processing`)
    } catch (signInError: any) {
      console.log("👻 Sign-in failed:", signInError.code)

      if (signInError.code === "auth/user-not-found") {
        console.log("✅ No cached account found in Auth")
        steps.push("No cached account found in Firebase Auth")
      } else if (signInError.code === "auth/wrong-password") {
        console.log("⚠️ Cached account exists with different password")
        steps.push("Cached account exists with different password")

        return {
          success: false,
          message: "Cached account exists with different password - manual cleanup required",
          details: {
            requiresManualCleanup: true,
            reason: "password_mismatch",
            steps,
          },
        }
      } else if (signInError.code === "auth/too-many-requests") {
        console.log("⚠️ Too many requests - need to wait")
        steps.push("Rate limited - too many requests")

        return {
          success: false,
          message: "Too many login attempts. Please wait a few minutes and try again.",
          details: {
            requiresManualCleanup: false,
            reason: "rate_limited",
            steps,
          },
        }
      } else {
        console.log("❌ Unexpected sign-in error:", signInError.code)
        steps.push(`Unexpected sign-in error: ${signInError.code}`)
      }
    }

    // Step 2.5: Additional wait and verification after account deletion
    if (hadCachedAccount) {
      console.log("🔄 Step 2.5: Additional verification after account deletion...")
      steps.push("Additional verification after account deletion")

      // Wait additional time and verify multiple times
      for (let attempt = 1; attempt <= 3; attempt++) {
        console.log(`🔍 Verification attempt ${attempt}/3`)
        try {
          const verifyMethods = await fetchSignInMethodsForEmail(auth, normalizedEmail)
          if (verifyMethods.length === 0) {
            console.log(`✅ Verification successful on attempt ${attempt}`)
            steps.push(`Verification successful on attempt ${attempt}`)
            break
          } else {
            console.log(`⚠️ Still found ${verifyMethods.length} sign-in methods on attempt ${attempt}`)
            if (attempt < 3) {
              await new Promise((resolve) => setTimeout(resolve, 2000))
            }
          }
        } catch (verifyError: any) {
          console.log(`⚠️ Verification attempt ${attempt} failed:`, verifyError.message)
          if (attempt < 3) {
            await new Promise((resolve) => setTimeout(resolve, 2000))
          }
        }
      }
    }

    // Step 3: Clean Firestore user data
    steps.push("Cleaning Firestore user data")
    console.log("🗑️ Step 3: Cleaning Firestore user data...")

    let cleanedFirestore = false

    try {
      const userQuery = query(collection(db, "users"), where("email", "==", normalizedEmail))
      const userSnapshot = await getDocs(userQuery)

      if (!userSnapshot.empty) {
        console.log("🗑️ Found orphaned Firestore user data, cleaning...")

        for (const userDoc of userSnapshot.docs) {
          // Store user data before deletion for potential recovery
          const userData = userDoc.data()

          // Create backup record
          await setDoc(doc(collection(db, "cleanupBackups")), {
            originalCollection: "users",
            originalDocId: userDoc.id,
            originalData: userData,
            cleanupReason: "email_cleanup",
            cleanupTimestamp: serverTimestamp(),
            email: normalizedEmail,
          })

          // Delete the user document
          await deleteDoc(userDoc.ref)
          console.log("🗑️ Deleted user document:", userDoc.id)
        }

        cleanedFirestore = true
        steps.push(`Cleaned ${userSnapshot.size} user documents from Firestore`)
      } else {
        console.log("✅ No orphaned Firestore user data found")
        steps.push("No orphaned user data found in Firestore")
      }
    } catch (firestoreError: any) {
      console.error("❌ Error cleaning Firestore user data:", firestoreError)
      steps.push(`Error cleaning Firestore: ${firestoreError.message}`)
    }

    // Step 4: Clean deleted account records
    steps.push("Cleaning deleted account records")
    console.log("🗑️ Step 4: Cleaning deleted account records...")

    let cleanedDeletedRecords = false

    try {
      const deletedQuery = query(collection(db, "deletedAccounts"), where("email", "==", normalizedEmail))
      const deletedSnapshot = await getDocs(deletedQuery)

      if (!deletedSnapshot.empty) {
        console.log("🗑️ Found deleted account records, cleaning...")

        for (const deletedDoc of deletedSnapshot.docs) {
          await deleteDoc(deletedDoc.ref)
          console.log("🗑️ Deleted account record:", deletedDoc.id)
        }

        cleanedDeletedRecords = true
        steps.push(`Cleaned ${deletedSnapshot.size} deleted account records`)
      } else {
        console.log("✅ No deleted account records found")
        steps.push("No deleted account records found")
      }
    } catch (deletedError: any) {
      console.error("❌ Error cleaning deleted account records:", deletedError)
      steps.push(`Error cleaning deleted records: ${deletedError.message}`)
    }

    // Step 5: Clean device registration records (optional)
    let cleanedDeviceRecords = false

    if (options.cleanDeviceRecords) {
      steps.push("Cleaning device registration records")
      console.log("🗑️ Step 5: Cleaning device registration records...")

      try {
        const deviceQuery = query(collection(db, "userDevices"), where("userEmail", "==", normalizedEmail))
        const deviceSnapshot = await getDocs(deviceQuery)

        if (!deviceSnapshot.empty) {
          console.log("🗑️ Found device registration records, cleaning...")

          for (const deviceDoc of deviceSnapshot.docs) {
            // Create backup before deletion
            const deviceData = deviceDoc.data()

            await setDoc(doc(collection(db, "cleanupBackups")), {
              originalCollection: "userDevices",
              originalDocId: deviceDoc.id,
              originalData: deviceData,
              cleanupReason: "email_cleanup",
              cleanupTimestamp: serverTimestamp(),
              email: normalizedEmail,
            })

            await deleteDoc(deviceDoc.ref)
            console.log("🗑️ Deleted device record:", deviceDoc.id)
          }

          cleanedDeviceRecords = true
          steps.push(`Cleaned ${deviceSnapshot.size} device registration records`)
        } else {
          console.log("✅ No device registration records found")
          steps.push("No device registration records found")
        }
      } catch (deviceError: any) {
        console.error("❌ Error cleaning device records:", deviceError)
        steps.push(`Error cleaning device records: ${deviceError.message}`)
      }
    }

    // Step 6: Final verification
    steps.push("Running final verification")
    console.log("✅ Step 6: Running final verification...")

    try {
      const finalSignInMethods = await fetchSignInMethodsForEmail(auth, normalizedEmail)
      console.log("🔍 Final sign-in methods check:", finalSignInMethods)
      steps.push(`Final verification: ${finalSignInMethods.length} sign-in methods remaining`)

      if (finalSignInMethods.length === 0) {
        console.log("✅ Email appears to be fully cleaned")
        steps.push("Email successfully cleaned")
      } else {
        console.log("⚠️ Email may still have cached data")
        steps.push("Email may still have cached data")
      }
    } catch (verificationError: any) {
      console.log("⚠️ Could not verify cleanup:", verificationError.message)
      steps.push(`Verification failed: ${verificationError.message}`)
    }

    const cleanupDetails = {
      hadCachedAccount,
      cleanedFirestore,
      cleanedDeletedRecords,
      cleanedDeviceRecords,
      steps,
    }

    // Determine success based on what was cleaned
    const success = hadCachedAccount || cleanedFirestore || cleanedDeletedRecords || cleanedDeviceRecords

    return {
      success: true, // Always return success if we completed the process
      message: success
        ? "Cleanup completed successfully - found and cleaned cached data"
        : "Cleanup completed - no cached data found to clean",
      details: cleanupDetails,
    }
  } catch (error: any) {
    console.error("❌ Cleanup process failed:", error)
    steps.push(`Cleanup failed: ${error.message}`)

    return {
      success: false,
      message: `Cleanup failed: ${error.message}`,
      details: {
        error,
        steps,
      },
    }
  }
}

/**
 * Test if email is available after cleanup
 */
export const testEmailAvailability = async (
  email: string,
  password: string,
): Promise<{
  available: boolean
  error?: any
}> => {
  try {
    const normalizedEmail = email.trim().toLowerCase()
    console.log("🧪 Testing email availability:", normalizedEmail)

    // Try to create a test account
    const testUser = await createUserWithEmailAndPassword(auth, normalizedEmail, password)
    console.log("✅ Test account created successfully")

    // If successful, immediately delete it
    await deleteUser(testUser.user)
    console.log("✅ Test account deleted - email is available")

    return { available: true }
  } catch (error: any) {
    console.log("❌ Email availability test failed:", error.code)
    return {
      available: false,
      error: {
        code: error.code,
        message: error.message,
      },
    }
  }
}

/**
 * Log cleanup attempt for debugging and analytics
 */
export const logCleanupAttempt = async (email: string, result: CleanupResult, userId?: string): Promise<void> => {
  try {
    const logData = {
      email: email.trim().toLowerCase(),
      userId: userId || null,
      cleanupResult: result,
      timestamp: new Date().toISOString(),
      createdAt: serverTimestamp(),
      action: "firebase_cleanup_attempt",
      success: result.success,
      message: result.message,
      details: result.details || {},
    }

    await addDoc(collection(db, "cleanupLogs"), logData)
    console.log("📝 Cleanup attempt logged successfully")
  } catch (logError: any) {
    console.warn("⚠️ Failed to log cleanup attempt:", logError.message)
  }
}

/**
 * Get cleanup statistics for analytics
 */
export const getCleanupStats = async (
  timeframe: "day" | "week" | "month" = "day",
): Promise<{
  totalAttempts: number
  successfulCleanups: number
  failedCleanups: number
  commonErrors: { [key: string]: number }
}> => {
  try {
    const now = new Date()
    const timeframeDays = timeframe === "day" ? 1 : timeframe === "week" ? 7 : 30
    const startDate = new Date(now.getTime() - timeframeDays * 24 * 60 * 60 * 1000)

    const logsQuery = query(collection(db, "cleanupLogs"), where("timestamp", ">=", startDate.toISOString()))

    const logsSnapshot = await getDocs(logsQuery)
    const logs = logsSnapshot.docs.map((doc) => doc.data())

    const stats = {
      totalAttempts: logs.length,
      successfulCleanups: logs.filter((log) => log.success).length,
      failedCleanups: logs.filter((log) => !log.success).length,
      commonErrors: {} as { [key: string]: number },
    }

    // Count common error types
    logs
      .filter((log) => !log.success)
      .forEach((log) => {
        const errorReason = log.details?.reason || "unknown"
        stats.commonErrors[errorReason] = (stats.commonErrors[errorReason] || 0) + 1
      })

    return stats
  } catch (error: any) {
    console.error("❌ Error getting cleanup stats:", error)
    return {
      totalAttempts: 0,
      successfulCleanups: 0,
      failedCleanups: 0,
      commonErrors: {},
    }
  }
}

/**
 * Advanced cleanup with multiple strategies
 */
export const advancedEmailCleanup = async (
  email: string,
  password: string,
  strategies: ("auth" | "firestore" | "devices" | "deleted")[] = ["auth", "firestore", "deleted"],
): Promise<CleanupResult> => {
  const normalizedEmail = email.trim().toLowerCase()
  const steps: string[] = []
  let overallSuccess = false

  console.log("🚀 Starting advanced cleanup with strategies:", strategies)

  try {
    for (const strategy of strategies) {
      switch (strategy) {
        case "auth":
          console.log("🔐 Running Auth cleanup strategy...")
          steps.push("Auth cleanup strategy")

          try {
            const authResult = await cleanupFirebaseEmail(normalizedEmail, password, {
              email: normalizedEmail,
              password,
              aggressive: true,
            })

            if (authResult.success && authResult.details?.hadCachedAccount) {
              overallSuccess = true
              steps.push("Auth cleanup successful")
            }
          } catch (authError: any) {
            steps.push(`Auth cleanup failed: ${authError.message}`)
          }
          break

        case "firestore":
          console.log("🗄️ Running Firestore cleanup strategy...")
          steps.push("Firestore cleanup strategy")

          try {
            // Clean all related Firestore collections
            const collections = ["users", "userProfiles", "studentProfiles"]

            for (const collectionName of collections) {
              const query_ = query(collection(db, collectionName), where("email", "==", normalizedEmail))
              const snapshot = await getDocs(query_)

              if (!snapshot.empty) {
                for (const doc_ of snapshot.docs) {
                  await deleteDoc(doc_.ref)
                }
                steps.push(`Cleaned ${snapshot.size} documents from ${collectionName}`)
                overallSuccess = true
              }
            }
          } catch (firestoreError: any) {
            steps.push(`Firestore cleanup failed: ${firestoreError.message}`)
          }
          break

        case "devices":
          console.log("📱 Running Device cleanup strategy...")
          steps.push("Device cleanup strategy")

          try {
            const deviceCollections = ["userDevices", "deviceActivity", "deviceSecurityLogs"]

            for (const collectionName of deviceCollections) {
              const query_ = query(collection(db, collectionName), where("userEmail", "==", normalizedEmail))
              const snapshot = await getDocs(query_)

              if (!snapshot.empty) {
                for (const doc_ of snapshot.docs) {
                  await deleteDoc(doc_.ref)
                }
                steps.push(`Cleaned ${snapshot.size} documents from ${collectionName}`)
                overallSuccess = true
              }
            }
          } catch (deviceError: any) {
            steps.push(`Device cleanup failed: ${deviceError.message}`)
          }
          break

        case "deleted":
          console.log("🗑️ Running Deleted records cleanup strategy...")
          steps.push("Deleted records cleanup strategy")

          try {
            const deletedQuery = query(collection(db, "deletedAccounts"), where("email", "==", normalizedEmail))
            const deletedSnapshot = await getDocs(deletedQuery)

            if (!deletedSnapshot.empty) {
              for (const doc_ of deletedSnapshot.docs) {
                await deleteDoc(doc_.ref)
              }
              steps.push(`Cleaned ${deletedSnapshot.size} deleted account records`)
              overallSuccess = true
            }
          } catch (deletedError: any) {
            steps.push(`Deleted records cleanup failed: ${deletedError.message}`)
          }
          break
      }

      // Wait between strategies
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    return {
      success: overallSuccess,
      message: overallSuccess
        ? "Advanced cleanup completed successfully"
        : "Advanced cleanup completed but no cached data found",
      details: {
        steps,
        strategiesUsed: strategies,
      },
    }
  } catch (error: any) {
    console.error("❌ Advanced cleanup failed:", error)

    return {
      success: false,
      message: `Advanced cleanup failed: ${error.message}`,
      details: {
        error,
        steps,
        strategiesUsed: strategies,
      },
    }
  }
}

/**
 * Emergency cleanup - most aggressive approach
 */
export const emergencyCleanup = async (email: string): Promise<CleanupResult> => {
  const normalizedEmail = email.trim().toLowerCase()
  console.log("🚨 EMERGENCY CLEANUP for:", normalizedEmail)

  try {
    // Use all available strategies
    const result = await advancedEmailCleanup(normalizedEmail, "temp_password_123", [
      "auth",
      "firestore",
      "devices",
      "deleted",
    ])

    // Additional emergency measures
    const emergencySteps = [...(result.details?.steps || [])]

    // Clear any remaining activity logs
    try {
      const activityQuery = query(collection(db, "activityLogs"), where("userEmail", "==", normalizedEmail))
      const activitySnapshot = await getDocs(activityQuery)

      if (!activitySnapshot.empty) {
        for (const doc_ of activitySnapshot.docs) {
          await deleteDoc(doc_.ref)
        }
        emergencySteps.push(`Cleaned ${activitySnapshot.size} activity logs`)
      }
    } catch (activityError: any) {
      emergencySteps.push(`Activity logs cleanup failed: ${activityError.message}`)
    }

    // Log emergency cleanup
    await logCleanupAttempt(normalizedEmail, {
      ...result,
      message: "EMERGENCY CLEANUP: " + result.message,
      details: {
        ...result.details,
        emergencyCleanup: true,
        steps: emergencySteps,
      },
    })

    return {
      ...result,
      message: "EMERGENCY CLEANUP: " + result.message,
      details: {
        ...result.details,
        emergencyCleanup: true,
        steps: emergencySteps,
      },
    }
  } catch (error: any) {
    console.error("❌ Emergency cleanup failed:", error)

    return {
      success: false,
      message: `Emergency cleanup failed: ${error.message}`,
      details: {
        error,
        emergencyCleanup: true,
      },
    }
  }
}

export default {
  cleanupFirebaseEmail,
  testEmailAvailability,
  logCleanupAttempt,
  getCleanupStats,
  advancedEmailCleanup,
  emergencyCleanup,
}
