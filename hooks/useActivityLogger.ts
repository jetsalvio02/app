import { collection, addDoc, serverTimestamp } from "firebase/firestore"
import { db } from "../src/firebase/config"
import { useAuth } from "./useAuth"
import { Platform } from "react-native"

export const useActivityLogger = () => {
  const { user } = useAuth()

  const logActivity = async (action: string, details?: string, eventId?: string, eventTitle?: string) => {
    try {
      if (!user) {
        console.warn("⚠️ Cannot log activity: No user authenticated")
        return
      }

      const activityData = {
        userId: user.uid,
        userEmail: user.email || "",
        userName: user.displayName || user.fullName || user.email?.split("@")[0] || "Unknown User",
        action,
        details: details || "",
        eventId: eventId || "",
        eventTitle: eventTitle || "",
        timestamp: new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        // Include admin and department info
        isAdmin: Boolean(user.isAdmin),
        department: user.department || "",
        // Additional metadata
        ipAddress: "", // You can add IP detection if needed
        deviceInfo: `${Platform.OS} ${Platform.Version}`,
      }

      console.log("📝 Logging activity:", {
        user: activityData.userName,
        action: activityData.action,
        isAdmin: activityData.isAdmin,
        department: activityData.department,
      })

      const docRef = await addDoc(collection(db, "activityLogs"), activityData)
      console.log("✅ Activity logged successfully with ID:", docRef.id)

      return docRef.id
    } catch (error) {
      console.error("❌ Error logging activity:", error)
      throw error
    }
  }

  // Specific login logger
  const logLogin = async () => {
    try {
      await logActivity(
        "login",
        `${user?.fullName || user?.displayName || "User"} logged into the system${
          user?.isAdmin ? " (Admin)" : ""
        }${user?.department ? ` - ${user?.department}` : ""}`
      )
    } catch (error) {
      console.error("❌ Error logging login:", error)
    }
  }

  // Specific logout logger
  const logLogout = async () => {
    try {
      await logActivity(
        "logout",
        `${user?.fullName || user?.displayName || "User"} logged out of the system${
          user?.isAdmin ? " (Admin)" : ""
        }${user?.department ? ` - ${user?.department}` : ""}`
      )
    } catch (error) {
      console.error("❌ Error logging logout:", error)
    }
  }

  // Other activity loggers
  const logEventCreate = async (eventType: string, details: string) => {
    try {
      await logActivity(eventType, details)
    } catch (error) {
      console.error("❌ Error logging event:", error)
    }
  }

  return {
    logActivity,
    logLogin,
    logLogout,
    logEventCreate,
  }
}
