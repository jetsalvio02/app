import { useState, useEffect, useCallback } from 'react'
import { doc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { auth, db } from '../src/firebase/config'
import { onAuthStateChanged, User } from 'firebase/auth'
import AsyncStorage from '@react-native-async-storage/async-storage'

export interface UserSettings {
  biometricEnabled: boolean
  notificationsEnabled: boolean
  darkModeEnabled: boolean
  autoSyncEnabled: boolean
  otpEnabled: boolean
}

const defaultSettings: UserSettings = {
  biometricEnabled: false,
  notificationsEnabled: true,
  darkModeEnabled: false,
  autoSyncEnabled: true,
  otpEnabled: false,
}

export const useUserSettings = () => {
  const [settings, setSettings] = useState<UserSettings>(defaultSettings)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<User | null>(null)

  // Load biometric setting from AsyncStorage (available even when not authenticated)
  const loadBiometricSetting = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem('biometricEnabled')
      return stored ? JSON.parse(stored) : false
    } catch (error) {
      console.error('Error loading biometric setting from storage:', error)
      return false
    }
  }, [])

  // Listen to auth state changes
  useEffect(() => {
    const initializeSettings = async () => {
      const biometricEnabled = await loadBiometricSetting()

      const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser)
        if (currentUser) {
          loadSettings(currentUser.uid)
        } else {
          // When not authenticated, use default settings but preserve biometric setting
          setSettings({
            ...defaultSettings,
            biometricEnabled,
          })
          setLoading(false)
        }
      })

      return unsubscribe
    }

    const cleanup = initializeSettings()
    return () => {
      cleanup.then(unsub => unsub?.())
    }
  }, [loadBiometricSetting])

  const loadSettings = useCallback(async (userId: string) => {
    try {
      setLoading(true)
      const userDoc = await getDoc(doc(db, 'users', userId))
      if (userDoc.exists()) {
        const userData = userDoc.data()
        const userSettings = userData.settings || {}
        setSettings({
          ...defaultSettings,
          ...userSettings,
        })
      } else {
        setSettings(defaultSettings)
      }
    } catch (error) {
      console.error('Error loading user settings:', error)
      setSettings(defaultSettings)
    } finally {
      setLoading(false)
    }
  }, [])

  const updateSetting = useCallback(async <K extends keyof UserSettings>(
    key: K,
    value: UserSettings[K]
  ) => {
    if (!user) return

    try {
      const newSettings = { ...settings, [key]: value }
      setSettings(newSettings)

      // Update in Firestore
      await updateDoc(doc(db, 'users', user.uid), {
        [`settings.${key}`]: value,
        updatedAt: serverTimestamp(),
      })

      // Also store biometric setting in AsyncStorage for non-authenticated access
      if (key === 'biometricEnabled') {
        try {
          await AsyncStorage.setItem('biometricEnabled', JSON.stringify(value))
          console.log(`✅ Biometric setting stored in AsyncStorage: ${value}`)
        } catch (storageError) {
          console.error('❌ Failed to store biometric setting in AsyncStorage:', storageError)
        }
      }

      console.log(`✅ Setting ${key} updated to ${value}`)
    } catch (error) {
      console.error(`Error updating setting ${key}:`, error)
      // Revert on error
      setSettings(settings)
    }
  }, [user, settings])

  const updateSettings = useCallback(async (newSettings: Partial<UserSettings>) => {
    if (!user) return

    try {
      const updatedSettings = { ...settings, ...newSettings }
      setSettings(updatedSettings)

      // Update in Firestore
      const updates: any = { updatedAt: serverTimestamp() }
      Object.keys(newSettings).forEach(key => {
        updates[`settings.${key}`] = newSettings[key as keyof UserSettings]
      })

      await updateDoc(doc(db, 'users', user.uid), updates)

      console.log('✅ Settings updated:', newSettings)
    } catch (error) {
      console.error('Error updating settings:', error)
      // Revert on error
      setSettings(settings)
    }
  }, [user, settings])

  return {
    settings,
    loading,
    updateSetting,
    updateSettings,
  }
}
