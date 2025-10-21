import { useState, useEffect, useCallback } from "react"
import * as Location from "expo-location"

interface LocationState {
  permission: Location.LocationPermissionResponse | null
  currentLocation: Location.LocationObject | null
  status: "checking" | "allowed" | "denied" | "error"
  error: string
  isEnabled: boolean
  debugInfo: string
}

interface UseLocationReturn extends LocationState {
  requestPermission: () => Promise<void>
  getCurrentLocation: () => Promise<void>
  refreshLocation: () => Promise<void>
  checkLocationAccess: (location: Location.LocationObject) => void
  updateLocationForTesting: () => Promise<{ latitude: number; longitude: number } | undefined>
}

const ALLOWED_LOCATIONS = [
  {
    name: "Your Current Location (Test)",
    latitude: 10.0,
    longitude: 123.0,
    radius: 100,
  },
  {
    name: "Kabankalan Catholic College",
    latitude: 9.9981,
    longitude: 122.8147,
    radius: 200,
  },
]

export const useLocation = (): UseLocationReturn => {
  const [state, setState] = useState<LocationState>({
    permission: null,
    currentLocation: null,
    status: "checking",
    error: "",
    isEnabled: false,
    debugInfo: "",
  })

  const calculateDistance = useCallback((lat1: number, lon1: number, lat2: number, lon2: number): number => {
    const R = 6371e3 // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180
    const φ2 = (lat2 * Math.PI) / 180
    const Δφ = ((lat2 - lat1) * Math.PI) / 180
    const Δλ = ((lon2 - lon1) * Math.PI) / 180

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

    return R * c
  }, [])

  const checkLocationAccess = useCallback((location: Location.LocationObject) => {
    const userLat = location.coords.latitude
    const userLon = location.coords.longitude

    console.log("🎯 Checking location access for:", { userLat, userLon })

    // Check if user is within any allowed location
    const locationChecks = ALLOWED_LOCATIONS.map((allowedLocation) => {
      const distance = calculateDistance(userLat, userLon, allowedLocation.latitude, allowedLocation.longitude)

      console.log(
        `📏 Distance to ${allowedLocation.name}: ${distance.toFixed(2)}m (allowed: ${allowedLocation.radius}m)`,
      )

      return {
        ...allowedLocation,
        distance,
        isWithin: distance <= allowedLocation.radius,
      }
    })

    const isWithinAllowedArea = locationChecks.some((check) => check.isWithin)
    const nearestLocation = locationChecks.reduce((nearest, current) =>
      current.distance < nearest.distance ? current : nearest,
    )

    // Create debug info
    const debugInfo =
      `Your location: ${userLat.toFixed(6)}, ${userLon.toFixed(6)}\n\n` +
      `Allowed Locations:\n` +
      locationChecks
        .map(
          (loc) =>
            `• ${loc.name}\n  ${loc.latitude.toFixed(6)}, ${loc.longitude.toFixed(6)}\n  Distance: ${loc.distance.toFixed(2)}m (${loc.isWithin ? "ALLOWED" : "TOO FAR"})\n`,
        )
        .join("\n") +
      `\nGPS Accuracy: ±${location.coords.accuracy?.toFixed(2) || "Unknown"}m`

    setState(prev => ({
      ...prev,
      debugInfo,
    }))

    console.log("🔍 Location debug info:", debugInfo)

    if (isWithinAllowedArea) {
      console.log("✅ Location allowed")
      setState(prev => ({
        ...prev,
        status: "allowed",
        error: "",
      }))
    } else {
      console.log("❌ Location denied")
      setState(prev => ({
        ...prev,
        status: "denied",
        error:
          `You must be within ${nearestLocation.radius}m of an allowed location.\n\n` +
          `Nearest: ${nearestLocation.name}\n` +
          `Distance: ${Math.round(nearestLocation.distance)}m\n` +
          `GPS accuracy: ±${location.coords.accuracy?.toFixed(0) || "Unknown"}m\n\n` +
          `For testing: Use "Set Current Location" to allow your current position.`,
      }))
    }
  }, [calculateDistance])

  const getCurrentLocation = useCallback(async () => {
    try {
      console.log("📍 Getting current location...")
      setState(prev => ({ ...prev, status: "checking", error: "" }))

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      })

      console.log("📍 Current location:", location.coords)
      setState(prev => ({
        ...prev,
        currentLocation: location,
      }))
      checkLocationAccess(location)
    } catch (error: any) {
      console.error("❌ Error getting current location:", error)
      setState(prev => ({
        ...prev,
        status: "error",
        error: error?.code === "E_LOCATION_UNAVAILABLE"
          ? "Location is temporarily unavailable. Please try again in a moment."
          : "Failed to get your current location. Please check your GPS settings and try again.",
      }))
    }
  }, [checkLocationAccess])

  const requestPermission = useCallback(async () => {
    try {
      console.log("🔍 Requesting location permission...")
      setState(prev => ({ ...prev, status: "checking", error: "" }))

      // Check if location services are enabled first
      const locationEnabled = await Location.hasServicesEnabledAsync()
      console.log("📍 Location services enabled:", locationEnabled)
      setState(prev => ({ ...prev, isEnabled: locationEnabled }))

      if (!locationEnabled) {
        setState(prev => ({
          ...prev,
          status: "error",
          error: "Location services are disabled. Please enable location services in your device settings.",
        }))
        return
      }

      // Check current permission status first
      const currentPermission = await Location.getForegroundPermissionsAsync()
      console.log("🔐 Current permission status:", currentPermission.status)

      if (currentPermission.status === "granted") {
        console.log("✅ Permission already granted")
        await getCurrentLocation()
        return
      }

      // Request permission if not granted
      const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync()
      console.log("🔐 New permission status:", status, "Can ask again:", canAskAgain)

      const permissionResponse = { status, canAskAgain } as Location.LocationPermissionResponse
      setState(prev => ({ ...prev, permission: permissionResponse }))

      if (status === "granted") {
        console.log("✅ Permission granted, getting location")
        await getCurrentLocation()
      } else if (status === "denied" && !canAskAgain) {
        console.log("❌ Permission permanently denied")
        setState(prev => ({
          ...prev,
          status: "denied",
          error: "Location permission was permanently denied. Please enable it in your device settings.",
        }))
      } else {
        console.log("❌ Permission denied")
        setState(prev => ({
          ...prev,
          status: "denied",
          error: "Location permission is required for attendance verification.",
        }))
      }
    } catch (error) {
      console.error("❌ Error requesting location permission:", error)
      setState(prev => ({
        ...prev,
        status: "error",
        error: "Failed to request location permission.",
      }))
    }
  }, [getCurrentLocation])

  const refreshLocation = useCallback(async () => {
    console.log("🔄 Refreshing location...")
    setState(prev => ({ ...prev, status: "checking", error: "" }))

    if (state.permission?.status === "granted") {
      await getCurrentLocation()
    } else {
      await requestPermission()
    }
  }, [state.permission?.status, getCurrentLocation, requestPermission])

  const updateLocationForTesting = useCallback(async () => {
    try {
      console.log("🔄 Getting your current location for testing...")
      // Check permission first
      const permission = await Location.getForegroundPermissionsAsync()
      console.log("🔐 Current permission for testing:", permission.status)

      if (permission.status !== "granted") {
        throw new Error("Location permission not granted")
      }

      // Check if location services are enabled
      const locationEnabled = await Location.hasServicesEnabledAsync()
      if (!locationEnabled) {
        throw new Error("Location services disabled")
      }

      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.BestForNavigation,
      })

      const currentLat = location.coords.latitude
      const currentLon = location.coords.longitude

      console.log("📍 Your current location:", { currentLat, currentLon })

      // Update the first allowed location with your current coordinates
      ALLOWED_LOCATIONS[0] = {
        name: "Your Current Location (Test)",
        latitude: currentLat,
        longitude: currentLon,
        radius: 100,
      }

      // Refresh location check with new coordinates
      checkLocationAccess(location)

      return {
        latitude: currentLat,
        longitude: currentLon,
      }
    } catch (error: any) {
      console.error("❌ Error getting current location for testing:", error)
      throw error
    }
  }, [checkLocationAccess])

  // Initialize location permission on mount
  useEffect(() => {
    requestPermission()
  }, [requestPermission])

  return {
    ...state,
    requestPermission,
    getCurrentLocation,
    refreshLocation,
    checkLocationAccess,
    updateLocationForTesting,
  }
}
