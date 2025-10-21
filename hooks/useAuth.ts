"use client"

import { onAuthStateChanged, signOut } from "firebase/auth"
import { doc, onSnapshot } from "firebase/firestore"
import { useEffect, useState } from "react"
import type { UserType } from "../../../fingerprint-ssao/src/navigation/types"
import { auth, db } from "../src/firebase/config"

/**
 * Hook to listen to Firebase Auth state and fetch user profile from Firestore.
 * Returns the authenticated user, loading state, and logout function.
 */
export const useAuth = () => {
  const [user, setUser] = useState<UserType | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let userUnsubscribe: (() => void) | null = null

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const userRef = doc(db, "users", firebaseUser.uid)

          // Set up real-time listener for user document changes
          userUnsubscribe = onSnapshot(userRef, (userSnap) => {
            if (userSnap.exists()) {
              const data = userSnap.data()
              const userData: UserType = {
                id: firebaseUser.uid,
                uid: firebaseUser.uid,
                fullName: data.fullName ?? "",
                email: firebaseUser.email ?? "",
                studentId: data.studentId ?? "",
                isAdmin: data.isAdmin ?? false,
                department: data.department ?? "",
                course: data.course ?? "",
                year: data.year ?? "",
                section: data.section ?? "",
                role: data.role ?? "user",
                registeredDeviceId: data.registeredDeviceId,
                deviceRegisteredAt: data.deviceRegisteredAt,
                lastDeviceUpdate: data.lastDeviceUpdate,
                lastLoginDevice: data.lastLoginDevice,
                lastLoginPlatform: data.lastLoginPlatform,
              }
              setUser(userData)
            } else {
              console.warn("No user profile found in Firestore")
              setUser(null)
            }
            setLoading(false)
          }, (error) => {
            console.error("Error listening to user profile:", error)
            setUser(null)
            setLoading(false)
          })
        } catch (err) {
          console.error("Error setting up user listener:", err)
          setUser(null)
          setLoading(false)
        }
      } else {
        setUser(null)
        setLoading(false)
      }
    })

    return () => {
      unsubscribe()
      if (userUnsubscribe) {
        userUnsubscribe()
      }
    }
  }, [])

  /**
   * Logout function to sign out the current user
   */
  const logout = async () => {
    try {
      await signOut(auth)
      setUser(null)
    } catch (error) {
      console.error("Error signing out:", error)
      throw error
    }
  }

  return { user, loading, logout }
}
