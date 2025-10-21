import { doc, getDoc } from "firebase/firestore"
import { db } from "../src/firebase/config"

export const checkUserPermissions = async (userId: string): Promise<{ isAdmin: boolean; isCoordinator: boolean; canLog: boolean }> => {
  try {
    const userDoc = await getDoc(doc(db, "users", userId))
    if (userDoc.exists()) {
      const userData = userDoc.data()
      const role = userData.role
      return {
        isAdmin: userData.isAdmin === true || role === "admin" || role === "coordinator",
        isCoordinator: role === "coordinator",
        canLog: true, // All authenticated users can log activities
      }
    }
    return { isAdmin: false, isCoordinator: false, canLog: true }
  } catch (error) {
    console.warn("Could not check user permissions:", error)
    return { isAdmin: false, isCoordinator: false, canLog: false }
  }
}

export const safeLogActivity = async (
  userId: string,
  action: string,
  details: string,
  additionalData?: Record<string, any>,
) => {
  try {
    const { canLog } = await checkUserPermissions(userId)
    if (!canLog) {
      console.warn("User does not have permission to log activities")
      return false
    }

    // Your logging logic here
    return true
  } catch (error) {
    console.warn("Safe log activity failed:", error)
    return false
  }
}
