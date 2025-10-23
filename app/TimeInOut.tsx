// export { default } from './screens/CheckInOutScreen';
import { Ionicons } from "@expo/vector-icons"
import { useFocusEffect, useNavigation, useRoute } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import * as Application from "expo-application"
import * as LocalAuthentication from "expo-local-authentication"
import * as Location from "expo-location"
import { getAuth } from "firebase/auth"
import {
    addDoc,
    collection,
    doc,
    getDoc,
    getDocs,
    onSnapshot,
    query,
    serverTimestamp,
    where,
    type Unsubscribe,
} from "firebase/firestore"
import type React from "react"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import {
    ActivityIndicator,
    Alert,
    BackHandler,
    Dimensions,
    Linking,
    Platform,
    SafeAreaView,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View
} from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { useAuth } from "../hooks/useAuth"
import { db } from "../src/firebase/config"
import type { EventType, RootStackParamList } from "../src/navigation/types"
import { authenticateWithBiometrics } from "../utils/biometric-auth"

// Initialize Firebase Authentication
const auth = getAuth()

const ATTENDANCE_CHECK_TASK = "ATTENDANCE_CHECK_TASK"

// Enhanced responsive design
const { width: screenWidth, height: screenHeight } = Dimensions.get("window")
const isIOS = Platform.OS === "ios"
const isAndroid = Platform.OS === "android"

// Screen size categories
const isSmallScreen = screenWidth < 375
const isMediumScreen = screenWidth >= 375 && screenWidth < 414
const isLargeScreen = screenWidth >= 414

// Responsive scaling
const scale = (size: number) => {
    if (isSmallScreen) return size * 0.9
    if (isLargeScreen) return size * 1.1
    return size
}

// Location caching configuration
const LOCATION_CACHE_TTL = 30000 // 30 seconds cache (increased for stability)
const LOCATION_ACCURACY_THRESHOLD = 20 // Base 20m threshold for accuracy (dynamic)
const LOCATION_TIMEOUT = 15000 // 15 seconds timeout
const LOCATION_UPDATE_INTERVAL = 20000 // Update every 20 seconds (optimized)
const MAX_LOCATION_RETRIES = 5 // Increased retries for better acquisition
const RETRY_JITTER_BASE = 1000 // Base delay for jitter

type CheckInOutScreenProps = {
    route: {
        params: {
            type: "checkin" | "checkout"
            fullName: string
            eventId: string
            studentId: string
            department: string
            eventTitle: string
            eventLocation: string
            eventLatitude: number
            eventLongitude: number
            eventRadius: number
        }
    }
}

type SessionType = "Whole day" | "Morning" | "Afternoon"

const CheckInOutScreen: React.FC = () => {
    const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>()
    const route = useRoute<any>()
    const insets = useSafeAreaInsets()

    const routeParams = route.params as CheckInOutScreenProps["route"]["params"] | undefined

    const {
        type = "checkin",
        fullName: paramFullName = "",
        eventId,
        studentId: paramStudentId = "",
        department: paramDepartment = "",
        eventTitle: paramEventTitle = "",
        eventLocation: paramEventLocation = "",
        eventLatitude: paramEventLatitude,
        eventLongitude: paramEventLongitude,
        eventRadius: paramEventRadius,
    } = routeParams || {}

    const { user, loading, logout } = useAuth()

    const fullName = user?.fullName || paramFullName || "User"
    const studentId = user?.studentId || paramStudentId || ""
    const department = user?.department || paramDepartment || ""

    // Refs for location management
    const locationWatcherRef = useRef<Location.LocationSubscription | null>(null)
    const locationCacheRef = useRef<{
        location: Location.LocationObject | null
        timestamp: number
    }>({ location: null, timestamp: 0 })
    const isLocationFetchingRef = useRef(false)
    const locationTimeoutRef = useRef<number | null>(null)

    // PHASE 1: Consolidated State Variables for Better Performance
    // Event State Group - Consolidated event-related state
    const [eventState, setEventState] = useState({
        events: [] as EventType[],
        activeEvent: null as EventType | null,
        loading: true,
        error: null as string | null,
        hasAlreadyCheckedIn: false,
        hasAlreadyCheckedOut: false,
        checkingAttendance: false,
        eventEnded: false,
        checkOutEnded: false,
        connectionRetryCount: 0,
        morningCheckInDone: false,
        morningCheckOutDone: false,
        afternoonCheckInDone: false,
        afternoonCheckOutDone: false,
    })

    // Use params for event details, fallback to fetched event
    const eventTitle = paramEventTitle || eventState.activeEvent?.title || ""
    const eventLocation = paramEventLocation || eventState.activeEvent?.place || ""
    const eventLatitude = paramEventLatitude || eventState.activeEvent?.latitude
    const eventLongitude = paramEventLongitude || eventState.activeEvent?.longitude
    const eventRadius = paramEventRadius || eventState.activeEvent?.radius || 100

    // Location State Group - Consolidated location-related state
    const [locationState, setLocationState] = useState({
        currentLocation: null as Location.LocationObject | null,
        locationPermission: null as Location.LocationPermissionResponse | null,
        locationStatus: "checking",
        locationError: "",
        locationDebugInfo: "",
        isLocationEnabled: false,
        lastLocationFetch: 0,
        isLocationRequestInProgress: false,
        retryCount: 0,
        maxRetries: 3, // Increased retries for better location acquisition
        isRetrying: false,
        nextRetryTime: 0,
    })

    // UI State Group - Consolidated UI-related state
    const [uiState, setUIState] = useState({
        processing: false,
        refreshing: false,
        currentTime: new Date(),
        testMode: false,
        isVerifyingLocation: false,
    })

    // Biometric State Group - Consolidated biometric-related state
    const [biometricState, setBiometricState] = useState<{
        isSupported: boolean
        isEnrolled: boolean
        biometricType: LocalAuthentication.AuthenticationType[] | null
    }>({
        isSupported: false,
        isEnrolled: false,
        biometricType: null,
    })

    // Helper functions to update consolidated state
    const updateEventState = (updates: Partial<typeof eventState>) => {
        setEventState((prev) => ({ ...prev, ...updates }))
    }

    const updateLocationState = (updates: Partial<typeof locationState>) => {
        setLocationState((prev) => ({ ...prev, ...updates }))
    }

    const updateUIState = (updates: Partial<typeof uiState>) => {
        setUIState((prev) => ({ ...prev, ...updates }))
    }

    const updateBiometricState = (updates: Partial<typeof biometricState>) => {
        setBiometricState((prev) => ({ ...prev, ...updates }))
    }

    /**
     * Finds the currently active event based on current time
     * An event is considered active if current time is between startTime and endTime
     * For check-out, also considers checkOutStart and checkOutEnd if available
     */
    const findActiveEvent = (
        events: EventType[],
        currentTime: Date,
        type: "checkin" | "checkout",
    ): EventType | null => {
        for (const event of events) {
            const startTime24 = convertTo24Hour(
                type === "checkin" ? event.startTime : event.checkOutStart || event.startTime,
            )
            const endTime24 = convertTo24Hour(
                type === "checkin" ? event.endTime : event.checkOutEnd || event.endTime,
            )

            if (!startTime24 || !endTime24) continue

            const today = new Date().toISOString().split("T")[0]
            const eventStart = new Date(`${today}T${startTime24}:00`)
            const eventEnd = new Date(`${today}T${endTime24}:00`)

            // Add 5-minute buffer for event end to allow grace period
            const eventEndBuffer = new Date(eventEnd.getTime() + 5 * 60 * 1000)

            if (currentTime >= eventStart && currentTime <= eventEndBuffer) {
                return event
            }
        }
        return null
    }

    // Direct state access
    const {
        activeEvent: event,
        hasAlreadyCheckedIn,
        hasAlreadyCheckedOut,
        checkingAttendance,
        eventEnded,
        checkOutEnded,
    } = eventState

    const {
        currentLocation,
        locationPermission,
        locationStatus,
        locationError,
        locationDebugInfo,
        isLocationEnabled,
    } = locationState

    const { processing, refreshing, currentTime, testMode, isVerifyingLocation } = uiState

    const { isSupported: biometricSupported, isEnrolled: biometricEnrolled, biometricType } = biometricState

    // ============================================
    // ENHANCED LOCATION FUNCTIONS - OPTIMIZED
    // ============================================

    /**
     * Check if cached location is still valid
     */
    const isCachedLocationValid = useCallback((): boolean => {
        const cache = locationCacheRef.current
        if (!cache.location) return false

        const age = Date.now() - cache.timestamp
        const isValid = age < LOCATION_CACHE_TTL

        if (isValid) {
            console.log(`✅ Using cached location (age: ${Math.round(age / 1000)}s)`)
        }

        return isValid
    }, [])

    /**
     * Get location from cache if valid
     */
    const getCachedLocation = useCallback((): Location.LocationObject | null => {
        if (isCachedLocationValid()) {
            return locationCacheRef.current.location
        }
        return null
    }, [isCachedLocationValid])

    /**
     * Update location cache
     */
    const updateLocationCache = useCallback((location: Location.LocationObject) => {
        locationCacheRef.current = {
            location,
            timestamp: Date.now(),
        }
        console.log("📦 Location cached:", {
            lat: location.coords.latitude.toFixed(6),
            lon: location.coords.longitude.toFixed(6),
            accuracy: location.coords.accuracy?.toFixed(1),
        })
    }, [])

    /**
     * Start continuous location watching for real-time updates
     */
    const startLocationWatcher = useCallback(async () => {
        try {
            // Don't start if already watching
            if (locationWatcherRef.current) {
                console.log("📍 Location watcher already active")
                return
            }

            console.log("🔄 Starting location watcher...")

            const watcher = await Location.watchPositionAsync(
                {
                    accuracy: Location.Accuracy.Balanced, // Balanced for speed
                    timeInterval: LOCATION_UPDATE_INTERVAL,
                    distanceInterval: 10, // Update if moved 10m
                },
                (location) => {
                    console.log("📍 Location updated from watcher:", {
                        lat: location.coords.latitude.toFixed(6),
                        lon: location.coords.longitude.toFixed(6),
                        accuracy: location.coords.accuracy?.toFixed(1),
                    })

                    // Update cache
                    updateLocationCache(location)

                    // Update state
                    updateLocationState({
                        currentLocation: location,
                        lastLocationFetch: Date.now(),
                    })

                    // Check location access with new location
                    if (event) {
                        checkLocationAccess(location)
                    }
                },
            )

            locationWatcherRef.current = watcher
            console.log("✅ Location watcher started successfully")
        } catch (error) {
            console.error("❌ Error starting location watcher:", error)
        }
    }, [event])

    /**
     * Stop location watcher
     */
    const stopLocationWatcher = useCallback(() => {
        if (locationWatcherRef.current) {
            locationWatcherRef.current.remove()
            locationWatcherRef.current = null
            console.log("🛑 Location watcher stopped")
        }
    }, [])

    /**
     * Enhanced location permission request with better flow
     */
    const requestLocationPermission = async () => {
        try {
            console.log("🔍 Requesting location permission...")

            // Check if location services are enabled first
            const locationEnabled = await Location.hasServicesEnabledAsync()
            console.log("📍 Location services enabled:", locationEnabled)

            updateLocationState({ isLocationEnabled: locationEnabled })

            if (!locationEnabled) {
                updateLocationState({
                    locationStatus: "error",
                    locationError:
                        "Location services are disabled. Please enable location services in your device settings.",
                })

                Alert.alert(
                    "Location Services Disabled",
                    "Please enable location services in your device settings to continue.",
                    [
                        { text: "Cancel", style: "cancel" },
                        {
                            text: "Open Settings",
                            onPress: () => {
                                if (Platform.OS === "ios") {
                                    Linking.openURL("app-settings:")
                                } else {
                                    Linking.openSettings()
                                }
                            },
                        },
                    ],
                )
                return
            }

            // Check current permission status
            const currentPermission = await Location.getForegroundPermissionsAsync()
            console.log("🔐 Current permission status:", currentPermission.status)

            if (currentPermission.status === "granted") {
                console.log("✅ Permission already granted")
                updateLocationState({ locationPermission: currentPermission })

                // Start getting location immediately
                await getCurrentLocation()

                // Start location watcher for continuous updates
                await startLocationWatcher()
                return
            }

            // Request permission
            const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync()
            console.log("🔐 New permission status:", status, "Can ask again:", canAskAgain)

            const permissionResponse = { status, canAskAgain } as Location.LocationPermissionResponse
            updateLocationState({ locationPermission: permissionResponse })

            if (status === "granted") {
                console.log("✅ Permission granted, getting location")
                await getCurrentLocation()
                await startLocationWatcher()
            } else if (status === "denied" && !canAskAgain) {
                console.log("❌ Permission permanently denied")
                updateLocationState({
                    locationStatus: "denied",
                    locationError:
                        "Location permission was permanently denied. Please enable it in your device settings.",
                })

                Alert.alert(
                    "Location Permission Required",
                    "Location access is required for attendance verification. Please enable it in your device settings.",
                    [
                        { text: "Cancel", style: "cancel" },
                        {
                            text: "Open Settings",
                            onPress: () => {
                                if (Platform.OS === "ios") {
                                    Linking.openURL("app-settings:")
                                } else {
                                    Linking.openSettings()
                                }
                            },
                        },
                    ],
                )
            } else {
                console.log("❌ Permission denied")
                updateLocationState({
                    locationStatus: "denied",
                    locationError: "Location permission is required for attendance verification.",
                })
            }
        } catch (error) {
            console.error("❌ Error requesting location permission:", error)
            updateLocationState({
                locationStatus: "error",
                locationError: "Failed to request location permission. Please try again.",
            })
        }
    }

    /**
     * Enhanced getCurrentLocation with caching and optimizations
     */
    const getCurrentLocation = async (forceRefresh = false): Promise<boolean> => {
        try {
            // Prevent concurrent location requests
            if (isLocationFetchingRef.current && !forceRefresh) {
                console.log("⏳ Location fetch already in progress, skipping...")
                return false
            }

            // Check cache first (unless force refresh)
            if (!forceRefresh) {
                const cachedLocation = getCachedLocation()
                if (cachedLocation) {
                    console.log("✅ Using cached location")
                    updateLocationState({
                        currentLocation: cachedLocation,
                        locationStatus: "checking",
                    })
                    checkLocationAccess(cachedLocation)
                    return true
                }
            }

            console.log("📍 Fetching fresh location...")
            isLocationFetchingRef.current = true
            updateLocationState({ locationStatus: "checking", isLocationRequestInProgress: true })

            // Set timeout for location request
            const timeoutPromise = new Promise<never>((_, reject) => {
                locationTimeoutRef.current = setTimeout(() => {
                    reject(new Error("Location request timeout"))
                }, LOCATION_TIMEOUT)
            })

            // Race between location fetch and timeout
            const locationPromise = Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.BestForNavigation, // Best accuracy for navigation
            })

            const location = await Promise.race([locationPromise, timeoutPromise])

            // Clear timeout
            if (locationTimeoutRef.current) {
                clearTimeout(locationTimeoutRef.current)
                locationTimeoutRef.current = null
            }

            console.log("📍 Fresh location obtained:", {
                lat: location.coords.latitude.toFixed(6),
                lon: location.coords.longitude.toFixed(6),
                accuracy: location.coords.accuracy?.toFixed(1),
            })

            // Check accuracy (relaxed threshold)
            if (location.coords.accuracy && location.coords.accuracy > LOCATION_ACCURACY_THRESHOLD) {
                console.log(
                    `⚠️ GPS accuracy lower than ideal: ${location.coords.accuracy}m (threshold: ${LOCATION_ACCURACY_THRESHOLD}m)`,
                )
                // Still use it but warn user
                updateLocationState({
                    locationStatus: "checking",
                    locationError: `GPS accuracy: ±${location.coords.accuracy.toFixed(0)}m. Move to an open area for better accuracy.`,
                })
            }

            // Update cache
            updateLocationCache(location)

            // Update state
            updateLocationState({
                currentLocation: location,
                retryCount: 0,
                isRetrying: false,
                nextRetryTime: 0,
                lastLocationFetch: Date.now(),
                isLocationRequestInProgress: false,
            })

            // Check location access
            checkLocationAccess(location)

            return true
        } catch (error: any) {
            console.error("❌ Error getting current location:", error)

            // Clear timeout
            if (locationTimeoutRef.current) {
                clearTimeout(locationTimeoutRef.current)
                locationTimeoutRef.current = null
            }

            const currentRetryCount = locationState.retryCount
            const isRetryableError =
                error?.code === "E_LOCATION_TIMEOUT" ||
                error?.code === "E_LOCATION_UNAVAILABLE" ||
                error?.message?.includes("timeout")

            if (isRetryableError && currentRetryCount < locationState.maxRetries) {
                // Quick retry with exponential backoff (1s, 2s)
                const delay = Math.min(1000 * Math.pow(2, currentRetryCount), 3000)
                updateLocationState({
                    isRetrying: true,
                    retryCount: currentRetryCount + 1,
                    nextRetryTime: Date.now() + delay,
                    locationStatus: "retrying",
                    locationError: `Retrying... (${currentRetryCount + 1}/${locationState.maxRetries})`,
                    isLocationRequestInProgress: false,
                })

                console.log(`🔄 Retrying location in ${delay}ms (attempt ${currentRetryCount + 1}/${locationState.maxRetries})`)

                setTimeout(() => {
                    getCurrentLocation(true)
                }, delay)
            } else {
                // Max retries reached or non-retryable error
                updateLocationState({
                    locationStatus: "error",
                    isRetrying: false,
                    retryCount: 0,
                    nextRetryTime: 0,
                    isLocationRequestInProgress: false,
                })

                let errorMessage = "Unable to get your location. Please check your GPS settings."

                if (error?.code === "E_LOCATION_SETTINGS_UNSATISFIED") {
                    errorMessage = "Location settings need adjustment. Please check your GPS settings."
                } else if (error?.message?.includes("timeout")) {
                    errorMessage = "Location request timed out. Please ensure GPS is enabled and try again."
                }

                updateLocationState({ locationError: errorMessage })
            }

            return false
        } finally {
            isLocationFetchingRef.current = false
        }
    }

    /**
     * Enhanced checkLocationAccess with better feedback
     */
    const checkLocationAccess = (location: Location.LocationObject) => {
        if (!event) {
            updateLocationState({
                locationStatus: "checking",
                locationError: "Loading event details...",
            })
            return
        }

        updateUIState({ isVerifyingLocation: true })

        const userLat = location.coords.latitude
        const userLon = location.coords.longitude

        console.log("🎯 Checking location access for:", { userLat, userLon })

        const eventLat = event.latitude
        const eventLon = event.longitude
        const eventRadius = event.radius || 100

        if (!eventLat || !eventLon) {
            console.log("❌ Event location not set")
            updateLocationState({
                locationDebugInfo: "Event location not set by admin. Please contact your administrator.",
                locationStatus: "not_configured",
                locationError: "Event location not set by admin. Please contact your administrator.",
            })
            updateUIState({ isVerifyingLocation: true })
            return
        }

        const distance = calculateDistance(userLat, userLon, eventLat, eventLon)
        console.log(`📏 Distance to event location: ${distance.toFixed(2)}m (allowed: ${eventRadius}m)`)

        const isWithinAllowedArea = distance <= eventRadius

        const debugInfo =
            `Your location: ${userLat.toFixed(6)}, ${userLon.toFixed(6)}\n\n` +
            `Event Location: ${event.place || "Unknown"}\n` +
            `Coordinates: ${eventLat.toFixed(6)}, ${eventLon.toFixed(6)}\n` +
            `Distance: ${distance.toFixed(2)}m (${isWithinAllowedArea ? "ALLOWED" : "TOO FAR"})\n` +
            `Required Radius: ${eventRadius}m\n\n` +
            `GPS Accuracy: ±${location.coords.accuracy?.toFixed(2) || "Unknown"}m`

        updateLocationState({
            locationDebugInfo: debugInfo,
            locationStatus: isWithinAllowedArea ? "allowed" : "denied",
            locationError: isWithinAllowedArea
                ? ""
                : `You are too far from the event location.\n\n` +
                    `Event: ${event.place || "Unknown"}\n` +
                    `Distance: ${Math.round(distance)}m away\n` +
                    `Required: Within ${eventRadius}m\n\n` +
                    `Please move closer to the event location.`,
        })

        updateUIState({ isVerifyingLocation: true })

        console.log("🔍 Location debug info:", debugInfo)

        if (isWithinAllowedArea) {
            console.log("✅ Location allowed")
        } else {
            console.log("❌ Location denied - too far from event location")
        }
    }

    /**
     * Calculate distance between two coordinates using Haversine formula
     */
    const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
        const R = 6371e3 // Earth's radius in meters
        const φ1 = (lat1 * Math.PI) / 180
        const φ2 = (lat2 * Math.PI) / 180
        const Δφ = ((lat2 - lat1) * Math.PI) / 180
        const Δλ = ((lon2 - lon1) * Math.PI) / 180

        const a =
            Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
            Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2)

        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))

        return R * c
    }

    /**
     * Refresh location with force refresh
     */
    const refreshLocation = async () => {
        console.log("🔄 Refreshing location...")
        updateLocationState({
            locationStatus: "checking",
            locationError: "",
        })

        if (locationPermission?.status === "granted") {
            await getCurrentLocation(true) // Force refresh
        } else {
            await requestLocationPermission()
        }
    }

    /**
     * Show location debug information
     */
    const showLocationDebug = () => {
        if (currentLocation) {
            Alert.alert("Location Debug Info", locationDebugInfo, [
                { text: "Refresh", onPress: refreshLocation },
                { text: "Close" },
            ])
        } else {
            Alert.alert("No Location", "Location not available yet. Try refreshing location first.")
        }
    }

    /**
     * Update location for testing purposes
     */
    const updateLocationForTesting = async () => {
        try {
            console.log("🔄 Getting your current location for testing...")

            const permission = await Location.getForegroundPermissionsAsync()
            console.log("🔐 Current permission for testing:", permission.status)

            if (permission.status !== "granted") {
                console.log("❌ Permission not granted, requesting...")
                Alert.alert(
                    "Location Permission Required",
                    "We need location permission to set your current location for testing. Please grant permission first.",
                    [
                        { text: "Cancel" },
                        {
                            text: "Grant Permission",
                            onPress: async () => {
                                await requestLocationPermission()
                                if (locationPermission?.status === "granted") {
                                    updateLocationForTesting()
                                }
                            },
                        },
                    ],
                )
                return
            }

            const locationEnabled = await Location.hasServicesEnabledAsync()
            if (!locationEnabled) {
                Alert.alert(
                    "Location Services Disabled",
                    "Please enable location services in your device settings.",
                    [
                        { text: "Cancel" },
                        {
                            text: "Open Settings",
                            onPress: () => {
                                if (Platform.OS === "ios") {
                                    Linking.openURL("app-settings:")
                                } else {
                                    Linking.openURL("package:" + Application.applicationId)
                                }
                            },
                        },
                    ],
                )
                return
            }

            const location = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.BestForNavigation,
            })

            const currentLat = location.coords.latitude
            const currentLon = location.coords.longitude

            console.log("📍 Your current location:", { currentLat, currentLon })

            Alert.alert(
                "Location Updated for Testing",
                `Your current location has been set as allowed:\n\nLatitude: ${currentLat.toFixed(6)}\nLongitude: ${currentLon.toFixed(6)}\n\nYou should now be able to check in/out from this location.`,
                [
                    {
                        text: "OK",
                        onPress: () => {
                            checkLocationAccess(location)
                        },
                    },
                ],
            )
        } catch (error: any) {
            console.error("❌ Error getting current location for testing:", error)

            let errorMessage = "Could not get your current location for testing."

            if (error.message?.includes("permission")) {
                errorMessage = "Location permission is required. Please grant permission in your device settings."
            } else if (error.code === "E_LOCATION_TIMEOUT") {
                errorMessage =
                    "Location request timed out. Please ensure you have a clear view of the sky and try again."
            } else if (error.code === "E_LOCATION_UNAVAILABLE") {
                errorMessage = "Location is temporarily unavailable. Please try again in a moment."
            }

            Alert.alert("Location Error", errorMessage, [
                { text: "Cancel" },
                { text: "Try Again", onPress: updateLocationForTesting },
                {
                    text: "Open Settings",
                    onPress: () => {
                        if (Platform.OS === "ios") {
                            Linking.openURL("app-settings:")
                        } else {
                            Linking.openSettings()
                        }
                    },
                },
            ])
        }
    }

    // ============================================
    // LIFECYCLE HOOKS
    // ============================================

    // Handle Android back button
    useFocusEffect(
        useCallback(() => {
            const onBackPress = () => {
                if (processing) {
                    Alert.alert("Processing", "Please wait for the current operation to complete.", [{ text: "OK" }])
                    return true
                }
                navigation.navigate("Main", { screen: "Home" })
                return true
            }

            if (isAndroid) {
                const subscription = BackHandler.addEventListener("hardwareBackPress", onBackPress)
                return () => subscription.remove()
            }
        }, [processing, navigation]),
    )

    // Cleanup on unmount
    useEffect(() => {
        return () => {
            stopLocationWatcher()
            if (locationTimeoutRef.current) {
                clearTimeout(locationTimeoutRef.current)
            }
        }
    }, [])

    // Initialize location on mount
    useEffect(() => {
        const initLocation = async () => {
            console.log("🚀 Initializing location services...")
            await requestLocationPermission()
        }

        initLocation()
    }, [])

    // Re-check location when event changes
    useEffect(() => {
        if (event && currentLocation) {
            console.log("🔄 Event changed, re-checking location...")
            checkLocationAccess(currentLocation)
        }
    }, [event])

    // Check event end periodically
    useEffect(() => {
        const attendanceCheckInterval = setInterval(() => {
            checkEventEnd()
        }, 60000) // Check every minute

        return () => clearInterval(attendanceCheckInterval)
    }, [event, hasAlreadyCheckedIn, hasAlreadyCheckedOut, eventState])

    // Update current time every second
    useEffect(() => {
        const timer = setInterval(() => {
            updateUIState({ currentTime: new Date() })
        }, 1000)

        return () => clearInterval(timer)
    }, [])

    // Find active event when events or time changes
    useEffect(() => {
        if (!eventId && eventState.events.length > 0) {
            const newActiveEvent = findActiveEvent(eventState.events, uiState.currentTime, type)
            if (newActiveEvent?.id !== eventState.activeEvent?.id) {
                updateEventState({ activeEvent: newActiveEvent })
                console.log("Active event switched:", newActiveEvent?.title)
            }
        }
    }, [eventState.events, uiState.currentTime, type, eventId])

    // Initialize app and fetch events
    useEffect(() => {
        let eventUnsubscribe: Unsubscribe | undefined
        let specificEventUnsubscribe: Unsubscribe | undefined

        const initializeApp = async () => {
            // First try to fetch today's event immediately
            await fetchTodayEvent()

            // Setup real-time event listener as backup
            const today = new Date().toISOString().split("T")[0]
            const eventsQuery = query(collection(db, "events"))

            eventUnsubscribe = onSnapshot(
                eventsQuery,
                (snapshot) => {
                    const todayEvents: EventType[] = []
                    snapshot.forEach((docSnap) => {
                        const data = docSnap.data() as any
                        const eventDate = normalizeDate(data.date)
                        if (eventDate === today) {
                            todayEvents.push({
                                ...data,
                                id: docSnap.id,
                                date: eventDate,
                            })
                        }
                    })

                    updateEventState({
                        events: todayEvents,
                        activeEvent: findActiveEvent(todayEvents, uiState.currentTime, type),
                    })
                },
                (error) => {
                    const retryDelay = Math.min(1000 * Math.pow(2, eventState.connectionRetryCount), 30000)
                    setTimeout(() => {
                        fetchTodayEvent()
                    }, retryDelay)
                },
            )

            // If we have a specific eventId, set up real-time listener for that event
            if (eventId) {
                const eventDocRef = doc(db, "events", eventId)
                specificEventUnsubscribe = onSnapshot(
                    eventDocRef,
                    (docSnap) => {
                        if (docSnap.exists()) {
                            const eventData = docSnap.data() as any
                            const eventDate = normalizeDate(eventData.date)
                            const updatedEvent = {
                                ...eventData,
                                id: docSnap.id,
                                date: eventDate,
                            }

                            setEventState((prev) => {
                                const newEvents = prev.events.filter((e: EventType) => e.id !== updatedEvent.id)
                                newEvents.push(updatedEvent)
                                return {
                                    ...prev,
                                    activeEvent: updatedEvent,
                                    events: newEvents,
                                }
                            })

                            console.log("✅ Event updated in real-time:", updatedEvent.title)

                            // Re-check location if we have current location
                            if (currentLocation) {
                                checkLocationAccess(currentLocation)
                            }
                        }
                    },
                    (error) => {
                        console.error("Error listening to specific event:", error)
                    },
                )
            }

            // Initialize biometric support check
            await checkBiometricSupport()
        }

        initializeApp()

        return () => {
            if (eventUnsubscribe) {
                eventUnsubscribe()
            }
            if (specificEventUnsubscribe) {
                specificEventUnsubscribe()
            }
        }
    }, [eventId])

    // Check existing attendance when event changes
    useEffect(() => {
        if (event) {
            checkExistingAttendance()
        }
    }, [event])

    // ============================================
    // ATTENDANCE FUNCTIONS
    // ============================================

    const checkEventEnd = async () => {
        if (!event) return

        try {
            const now = currentTime
            const today = event.date
            const sessionType = (event.sessionType || "Whole day") as SessionType

            if (sessionType === "Whole day") {
                await checkWholeDayAttendance(now, today)
            } else if (sessionType === "Morning") {
                await checkMorningAttendance(now, today)
            } else if (sessionType === "Afternoon") {
                await checkAfternoonAttendance(now, today)
            }
        } catch (error) {
            console.error("Error checking event end:", error)
        }
    }

    const checkWholeDayAttendance = async (now: Date, today: string) => {
        if (!event) return

        const checkInEnd24 = convertTo24Hour(event.endTime)
        const checkOutEnd24 = convertTo24Hour(event.checkOutEnd || "")

        // Check for check-in end
        if (!eventEnded && checkInEnd24) {
            const checkInEnd = new Date(`${today}T${checkInEnd24}:00`)
            const eventEndBuffer = new Date(checkInEnd.getTime() + 5 * 60 * 1000)

            if (now > eventEndBuffer && !hasAlreadyCheckedIn) {
                updateEventState({ eventEnded: true })
                await processAbsentStudent("checkin", "Whole day")
            }
        }

        // Check for check-out end
        if (!checkOutEnded && checkOutEnd24 && hasAlreadyCheckedIn) {
            const checkOutEnd = new Date(`${today}T${checkOutEnd24}:00`)
            const checkOutEndBuffer = new Date(checkOutEnd.getTime() + 5 * 60 * 1000)

            if (now > checkOutEndBuffer && !hasAlreadyCheckedOut) {
                updateEventState({ checkOutEnded: true })
                await processAbsentStudent("checkout", "Whole day")
            }
        }
    }

    const checkMorningAttendance = async (now: Date, today: string) => {
        if (!event) return

        const morningCheckInEnd24 = convertTo24Hour(event.endTime)
        const morningCheckOutEnd24 = convertTo24Hour(event.checkOutEnd || "")

        // Check morning check-in
        if (!eventState.morningCheckInDone && morningCheckInEnd24) {
            const morningCheckInEnd = new Date(`${today}T${morningCheckInEnd24}:00`)
            const buffer = new Date(morningCheckInEnd.getTime() + 5 * 60 * 1000)

            if (now > buffer) {
                const hasCheckedIn = await checkSpecificAttendance("checkin", "Morning")
                if (!hasCheckedIn) {
                    await processAbsentStudent("checkin", "Morning")
                    updateEventState({ morningCheckInDone: true })
                }
            }
        }

        // Check morning check-out
        if (!eventState.morningCheckOutDone && morningCheckOutEnd24) {
            const morningCheckOutEnd = new Date(`${today}T${morningCheckOutEnd24}:00`)
            const buffer = new Date(morningCheckOutEnd.getTime() + 5 * 60 * 1000)

            if (now > buffer) {
                const hasCheckedOut = await checkSpecificAttendance("checkout", "Morning")
                const hasCheckedIn = await checkSpecificAttendance("checkin", "Morning")

                // Only mark absent if they checked in but didn't check out
                if (hasCheckedIn && !hasCheckedOut) {
                    await processAbsentStudent("checkout", "Morning")
                }
                updateEventState({ morningCheckOutDone: true })
            }
        }
    }

    const checkAfternoonAttendance = async (now: Date, today: string) => {
        if (!event) return

        const afternoonCheckInEnd24 = convertTo24Hour(event.endTime)
        const afternoonCheckOutEnd24 = convertTo24Hour(event.checkOutEnd || "")

        // Check afternoon check-in
        if (!eventState.afternoonCheckInDone && afternoonCheckInEnd24) {
            const afternoonCheckInEnd = new Date(`${today}T${afternoonCheckInEnd24}:00`)
            const buffer = new Date(afternoonCheckInEnd.getTime() + 5 * 60 * 1000)

            if (now > buffer) {
                const hasCheckedIn = await checkSpecificAttendance("checkin", "Afternoon")
                if (!hasCheckedIn) {
                    await processAbsentStudent("checkin", "Afternoon")
                    updateEventState({ afternoonCheckInDone: true })
                }
            }
        }

        // Check afternoon check-out
        if (!eventState.afternoonCheckOutDone && afternoonCheckOutEnd24) {
            const afternoonCheckOutEnd = new Date(`${today}T${afternoonCheckOutEnd24}:00`)
            const buffer = new Date(afternoonCheckOutEnd.getTime() + 5 * 60 * 1000)

            if (now > buffer) {
                const hasCheckedOut = await checkSpecificAttendance("checkout", "Afternoon")
                const hasCheckedIn = await checkSpecificAttendance("checkin", "Afternoon")

                // Only mark absent if they checked in but didn't check out
                if (hasCheckedIn && !hasCheckedOut) {
                    await processAbsentStudent("checkout", "Afternoon")
                }
                updateEventState({ afternoonCheckOutDone: true })
            }
        }
    }

    const checkSpecificAttendance = async (
        attendanceType: "checkin" | "checkout",
        session: SessionType,
    ): Promise<boolean> => {
        try {
            const user = auth.currentUser
            if (!user || !event) return false

            const attendanceQuery = query(
                collection(db, "attendances"),
                where("userId", "==", user.uid),
                where("eventId", "==", event.id),
                where("type", "==", attendanceType),
                where("session", "==", session),
            )

            const snapshot = await getDocs(attendanceQuery)
            return !snapshot.empty
        } catch (error) {
            console.error("Error checking specific attendance:", error)
            return false
        }
    }

    const processAbsentStudent = async (
        attendanceType: "checkin" | "checkout",
        session: SessionType = "Whole day",
    ) => {
        try {
            const user = auth.currentUser
            if (!user || !event) return

            // Check if attendance record already exists for this type and session
            const existingAttendanceQuery = query(
                collection(db, "attendances"),
                where("userId", "==", user.uid),
                where("eventId", "==", event.id),
                where("type", "==", attendanceType),
                where("session", "==", session),
            )

            const existingAttendanceSnapshot = await getDocs(existingAttendanceQuery)

            if (!existingAttendanceSnapshot.empty) {
                console.log(`Attendance already exists for ${attendanceType} - ${session}`)
                return
            }

            const userDoc = await getDoc(doc(db, "users", user.uid))
            if (!userDoc.exists()) return

            const userData = userDoc.data()

            const attendanceData = {
                userId: user.uid,
                fullName: userData.fullName ?? "",
                studentId: userData.studentId ?? "",
                department: userData.department ?? "",
                course: userData.course ?? "",
                year: userData.year ?? "",
                section: userData.section ?? "",
                eventId: event.id,
                eventName: event.title,
                venue: event.place,
                type: attendanceType,
                session: session,
                status: "Absent",
                timestamp: serverTimestamp(),
                displayTime: "N/A",
                viewedByAdmin: false,
                authMethod: "SYSTEM",
                locationInfo: null,
                locationVerified: false,
                autoGenerated: true,
                reason: `Did not ${attendanceType === "checkin" ? "time in" : "time out"} for ${session} session before ${attendanceType === "checkin" ? "event" : "time-out period"} ended`,
            }

            await addDoc(collection(db, "attendances"), attendanceData)
            console.log(`✅ Absent record created for ${attendanceType} - ${session}`)

            const existingSanctionQuery = query(
                collection(db, "sanctions"),
                where("studentId", "==", userData.studentId),
                where("eventId", "==", event.id),
                where("sanctionType", "==", `${attendanceType}_absence_${session.toLowerCase().replace(" ", "_")}`),
                where("autoGenerated", "==", true),
            )

            const existingSanctionSnapshot = await getDocs(existingSanctionQuery)

            if (existingSanctionSnapshot.empty) {
                const sanctionData = {
                    studentId: userData.studentId ?? "",
                    fullName: userData.fullName ?? "",
                    department: userData.department ?? "",
                    course: userData.course ?? "",
                    year: userData.year ?? "",
                    section: userData.section ?? "",
                    sanctionType: `${attendanceType}_absence_${session.toLowerCase().replace(" ", "_")}`,
                    sanctionLevel: 1,
                    sanctionName: `${session} ${attendanceType === "checkin" ? "Time-In" : "Time-Out"} Absence Warning`,
                    reason: `Absence from ${session} ${attendanceType === "checkin" ? "time-in" : "time-out"}`,
                    description: `Student was absent from "${event.title}" ${session} ${attendanceType === "checkin" ? "check-in" : "check-out"} on ${event.date}. Failed to ${attendanceType === "checkin" ? "check in" : "check out"} during the designated time period.`,
                    dateIssued: new Date().toISOString().split("T")[0],
                    issuedBy: "System (Auto-Generated)",
                    status: "active",
                    severity: "low",
                    eventId: event.id,
                    eventName: event.title,
                    session: session,
                    autoGenerated: true,
                    createdAt: serverTimestamp(),
                }

                await addDoc(collection(db, "sanctions"), sanctionData)
                console.log(`✅ Sanction created for ${attendanceType} - ${session}`)
            }

            await sendAbsenceNotification(attendanceType, session)

            // Show alert only if user is on the screen
            if (attendanceType === "checkin" && type === "checkin") {
                Alert.alert(
                    `${session} Event Check-In Ended`,
                    `The ${session.toLowerCase()} time-in period for "${event.title}" has ended.\n\nSince you did not time in, this has been recorded as an absence and a warning has been issued.\n\nPlease ensure to time in on time for future events.`,
                    [{ text: "OK", onPress: () => navigation.goBack() }],
                )
            } else if (attendanceType === "checkout" && type === "checkout") {
                Alert.alert(
                    `${session} Event Check-Out Ended`,
                    `The ${session.toLowerCase()} time-out period for "${event.title}" has ended.\n\nSince you did not time out, this has been recorded as an absence and a warning has been issued.\n\nPlease ensure to time out on time for future events.`,
                    [{ text: "OK", onPress: () => navigation.goBack() }],
                )
            }
        } catch (error) {
            console.error("Error processing absent student:", error)
        }
    }

    const sendAbsenceNotification = async (attendanceType: "checkin" | "checkout", session: SessionType) => {
        try {
            // Notification logic here if needed
        } catch (error) {
            console.error("Error sending notification:", error)
        }
    }

    const onRefresh = useCallback(async () => {
        updateUIState({ refreshing: true })
        await fetchTodayEvent()
        if (event) {
            await checkExistingAttendance()
        }
        // Force refresh location
        await getCurrentLocation(true)
        updateUIState({ refreshing: false })
    }, [event])

    const checkBiometricSupport = async () => {
        try {
            if (Platform.OS === "web") {
                updateBiometricState({
                    isSupported: false,
                    isEnrolled: false,
                    biometricType: null,
                })
                return
            }

            const compatible = await LocalAuthentication.hasHardwareAsync()
            const enrolled = await LocalAuthentication.isEnrolledAsync()
            const supportedTypes = await LocalAuthentication.supportedAuthenticationTypesAsync()

            updateBiometricState({
                isSupported: compatible,
                isEnrolled: enrolled,
                biometricType: supportedTypes,
            })
        } catch (error) {
            console.error("Error checking biometric support:", error)
            updateBiometricState({
                isSupported: false,
                isEnrolled: false,
                biometricType: null,
            })
        }
    }

    const normalizeDate = (dateValue: any): string => {
        try {
            if (!dateValue) return ""

            let date: Date

            if (typeof dateValue === "string") {
                if (dateValue.includes("/")) {
                    const [month, day, year] = dateValue.split("/")
                    date = new Date(Number.parseInt(year), Number.parseInt(month) - 1, Number.parseInt(day))
                } else if (dateValue.includes("-")) {
                    date = new Date(dateValue)
                } else {
                    return dateValue
                }
            } else if (dateValue && typeof dateValue === "object" && dateValue.toDate) {
                date = dateValue.toDate()
            } else if (dateValue instanceof Date) {
                date = dateValue
            } else {
                return ""
            }

            if (isNaN(date.getTime())) {
                return ""
            }

            const year = date.getFullYear()
            const month = String(date.getMonth() + 1).padStart(2, "0")
            const day = String(date.getDate()).padStart(2, "0")

            return `${year}-${month}-${day}`
        } catch (error) {
            console.error("Error normalizing date:", error)
            return ""
        }
    }

    const fetchTodayEvent = async () => {
        try {
            // If eventId is provided, fetch the specific event
            if (eventId) {
                console.log("🔍 Fetching specific event with ID:", eventId)
                const eventDoc = await getDoc(doc(db, "events", eventId))

                if (eventDoc.exists()) {
                    const eventData = eventDoc.data() as any
                    const eventDate = normalizeDate(eventData.date)
                    const specificEvent = {
                        ...eventData,
                        id: eventDoc.id,
                        date: eventDate,
                    }

                    updateEventState({
                        events: [specificEvent],
                        activeEvent: specificEvent,
                        loading: false,
                    })

                    console.log("✅ Specific event loaded:", specificEvent.title)
                    return
                } else {
                    console.log("❌ Specific event not found, falling back to today's events")
                }
            }

            // Fetch all today's events for active detection
            const now = new Date()
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString().split("T")[0]

            console.log("🔍 Fetching events for today:", today)
            console.log("🕐 Current time:", now.toLocaleString())

            const snapshot = await getDocs(collection(db, "events"))
            const todayEvents: EventType[] = []

            snapshot.forEach((docSnap) => {
                const data = docSnap.data() as any
                const eventDate = normalizeDate(data.date)

                if (eventDate === today) {
                    todayEvents.push({
                        ...data,
                        id: docSnap.id,
                        date: eventDate,
                    })
                }
            })

            const activeEvent = findActiveEvent(todayEvents, uiState.currentTime, type)

            updateEventState({
                events: todayEvents,
                activeEvent,
                loading: false,
            })

            updateUIState({ refreshing: false })

            console.log("✅ Today's events loaded, active event:", activeEvent?.title || "None")
        } catch (err) {
            console.error("Error fetching event:", err)
            Alert.alert("Error", "Failed to load event details.")
        }
    }

    const checkExistingAttendance = async () => {
        if (!event || checkingAttendance) return

        updateEventState({ checkingAttendance: true })

        try {
            const user = auth.currentUser
            if (!user) return

            const sessionType = (event.sessionType || "Whole day") as SessionType

            // Check for check-in records
            const checkInQuery = query(
                collection(db, "attendances"),
                where("userId", "==", user.uid),
                where("eventId", "==", event.id),
                where("type", "==", "checkin"),
                where("session", "==", sessionType),
            )

            const checkInSnapshot = await getDocs(checkInQuery)
            const hasCheckedIn = !checkInSnapshot.empty

            updateEventState({ hasAlreadyCheckedIn: hasCheckedIn })

            // Check for check-out records
            const checkOutQuery = query(
                collection(db, "attendances"),
                where("userId", "==", user.uid),
                where("eventId", "==", event.id),
                where("type", "==", "checkout"),
                where("session", "==", sessionType),
            )

            const checkOutSnapshot = await getDocs(checkOutQuery)
            const hasCheckedOut = !checkOutSnapshot.empty

            updateEventState({ hasAlreadyCheckedOut: hasCheckedOut })

            console.log(`✅ Attendance status - CheckIn: ${hasCheckedIn}, CheckOut: ${hasCheckedOut}`)
        } catch (error) {
            console.error("Error checking existing attendance:", error)
        } finally {
            updateEventState({ checkingAttendance: false })
        }
    }

    const convertTo24Hour = (time12h: string) => {
        if (!time12h || time12h.trim() === "") return null

        try {
            const cleanTime = time12h.trim().toLowerCase()
            const [time, modifier] = cleanTime.split(/\s+/)

            if (!time || !modifier) return null

            const [hours, minutes] = time.split(":")

            if (!hours || !minutes) return null

            let hour24 = Number.parseInt(hours, 10)
            const min = Number.parseInt(minutes, 10)

            if (isNaN(hour24) || isNaN(min)) return null

            if (modifier.includes("am")) {
                if (hour24 === 12) hour24 = 0
            } else if (modifier.includes("pm")) {
                if (hour24 !== 12) hour24 += 12
            }

            return `${hour24.toString().padStart(2, "0")}:${min.toString().padStart(2, "0")}`
        } catch (error) {
            console.error("Error converting time:", error)
            return null
        }
    }

    const getBiometricPromptMessage = () => {
        const hasFingerprint =
            biometricSupported && biometricType?.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
        const hasFaceID =
            biometricSupported && biometricType?.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)

        if (hasFingerprint && hasFaceID) {
            return `${type === "checkin" ? "Check In" : "Check Out"} with Biometric Authentication`
        } else if (hasFingerprint) {
            return `${type === "checkin" ? "Check In" : "Check Out"} with Fingerprint`
        } else if (hasFaceID) {
            return `${type === "checkin" ? "Check In" : "Check Out"} with Face Recognition`
        }

        return `${type === "checkin" ? "Check In" : "Check Out"} with Biometric`
    }

    /**
     * Determines the current time window state for the event
     * @returns "checkin" | "checkout" | "ended" | null
     */
    const getCurrentWindowState = (): "checkin" | "checkout" | "ended" | null => {
        if (!event) return null

        const now = currentTime
        const today = event.date

        // Get check-in window times
        const checkInStart24 = convertTo24Hour(event.startTime)
        const checkInEnd24 = convertTo24Hour(event.endTime)

        // Get check-out window times (use checkOutStart/checkOutEnd if available, otherwise event times)
        const checkOutStart24 = convertTo24Hour(event.checkOutStart || event.startTime)
        const checkOutEnd24 = convertTo24Hour(event.checkOutEnd || event.endTime)

        if (!checkInStart24 || !checkInEnd24 || !checkOutStart24 || !checkOutEnd24) return null

        const checkInStart = new Date(`${today}T${checkInStart24}:00`)
        const checkInEnd = new Date(`${today}T${checkInEnd24}:00`)
        const checkOutStart = new Date(`${today}T${checkOutStart24}:00`)
        const checkOutEnd = new Date(`${today}T${checkOutEnd24}:00`)

        // Check if we're in check-in window
        if (now >= checkInStart && now <= checkInEnd) {
            return "checkin"
        }

        // Check if we're in check-out window
        if (now >= checkOutStart && now <= checkOutEnd) {
            return "checkout"
        }

        // Check if we're after check-out window end
        if (now > checkOutEnd) {
            return "ended"
        }

        // Before check-in window starts
        return "ended"
    }

    const isWithinTimeWindow = (actionType: "checkin" | "checkout"): boolean => {
        const windowState = getCurrentWindowState()
        return windowState === actionType
    }

    const isActionDisabled = () => {
        if (processing || checkingAttendance) return true

        if (locationStatus !== "allowed") return true

        if (type === "checkin") {
            // Check if current time is within check-in time window
            if (!isWithinTimeWindow(type)) return true
            if (hasAlreadyCheckedIn) return true
        }

        if (type === "checkout") {
            if (hasAlreadyCheckedOut) return true
            // If already checked in, allow checkout anytime
            if (hasAlreadyCheckedIn) return false
            // If not checked in, only allow during checkout time window
            if (!isWithinTimeWindow(type)) return true
        }

        return false
    }

    const getDisabledReason = () => {
        if (type === "checkin") {
            if (hasAlreadyCheckedIn) {
                return "Already timed in for this event"
            }
        } else {
            if (hasAlreadyCheckedOut) {
                return "Already timed out for this event"
            }
            if (!hasAlreadyCheckedIn) {
                return "You must check in first before checking out"
            }
        }

        return ""
    }

    const getDetailedAttendanceStatus = () => {
        if (!event) {
            return "No event scheduled for today"
        }

        if (locationStatus === "checking") {
            return "Verifying your location..."
        }

        if (locationStatus === "denied") {
            return "You must be at the designated location"
        }

        if (locationStatus === "error") {
            return "Location verification failed"
        }

        if (type === "checkin") {
            if (hasAlreadyCheckedIn) {
                return "You have already checked in"
            }
        }

        if (type === "checkout") {
            if (hasAlreadyCheckedOut) {
                return "You have already checked out"
            }
            if (!hasAlreadyCheckedIn) {
                return "You must check in first before checking out"
            }
        }

        return ""
    }

    const handleBiometricAuthentication = async () => {
        if (isActionDisabled()) {
            const reason = getDisabledReason()
            if (reason) {
                Alert.alert("Action Not Available", reason, [
                    { text: "OK" },
                    ...(locationStatus !== "allowed" ? [{ text: "Fix Location", onPress: updateLocationForTesting }] : []),
                ])
            }
            return
        }

        if (!biometricSupported || !biometricEnrolled) {
            Alert.alert(
                "Biometric Authentication Unavailable",
                "Biometric authentication is not available on this device. Please use manual check-in.",
                [{ text: "OK", onPress: () => handleManualCheckIn() }],
            )
            return
        }

        updateUIState({ processing: true })

        try {
            const biometricResult = await authenticateWithBiometrics(getBiometricPromptMessage())

            if (biometricResult.success) {
                console.log("✅ Physical biometric authentication successful")
                await processAttendance("BIOMETRIC")
            } else {
                console.log("❌ Physical biometric authentication failed:", biometricResult.error)
                Alert.alert(
                    "Authentication Failed",
                    biometricResult.error || "Biometric authentication failed. Would you like to try manual check-in?",
                    [
                        { text: "Cancel", style: "cancel" },
                        { text: "Manual Check-in", onPress: () => handleManualCheckIn() },
                    ],
                )
            }
        } catch (error) {
            console.error("Biometric authentication error:", error)
            Alert.alert("Error", "Authentication failed. Please try again.")
        } finally {
            updateUIState({ processing: false })
        }
    }

    const handleManualCheckIn = async () => {
        if (isActionDisabled()) {
            const reason = getDisabledReason()
            if (reason) {
                Alert.alert("Action Not Available", reason, [
                    { text: "OK" },
                    ...(locationStatus !== "allowed" ? [{ text: "Fix Location", onPress: updateLocationForTesting }] : []),
                ])
            }
            return
        }

        updateUIState({ processing: true })

        try {
            await processAttendance("MANUAL")
        } finally {
            updateUIState({ processing: false })
        }
    }

    const processAttendance = async (authMethod: string) => {
        try {
            const user = auth.currentUser
            if (!user) {
                Alert.alert("Error", "User not authenticated.")
                return
            }

            updateUIState({ processing: true })

            const userDoc = await getDoc(doc(db, "users", user.uid))
            if (!userDoc.exists()) {
                Alert.alert("Error", "User profile not found.")
                return
            }

            const userData = userDoc.data()

            if (!event) {
                Alert.alert("Error", "No event found.")
                return
            }

            const finalStatus = "On Time"
            const sessionType = (event.sessionType || "Whole day") as SessionType

            const locationInfo = currentLocation
                ? {
                        latitude: currentLocation.coords.latitude,
                        longitude: currentLocation.coords.longitude,
                        accuracy: currentLocation.coords.accuracy,
                        timestamp: currentLocation.timestamp,
                    }
                : null

            const attendanceType = type === "checkin" ? "checkin" : "checkout"

            const attendanceData = {
                userId: user.uid,
                fullName: userData?.fullName ?? "",
                studentId: userData?.studentId ?? "",
                department: userData?.department ?? "",
                course: userData?.course ?? "",
                year: userData?.year ?? "",
                section: userData?.section ?? "",
                eventId: event.id,
                eventName: event.title,
                venue: event.place,
                type: attendanceType,
                session: sessionType,
                status: finalStatus,
                timestamp: serverTimestamp(),
                displayTime: currentTime.toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
                viewedByAdmin: false,
                authMethod,
                locationInfo,
                locationVerified: locationStatus === "allowed",
            }

            await addDoc(collection(db, "attendances"), attendanceData)

            if (type === "checkin") {
                updateEventState({ hasAlreadyCheckedIn: true })
            } else if (type === "checkout") {
                updateEventState({ hasAlreadyCheckedOut: true })
            }

            const eventTimeRange =
                type === "checkin"
                    ? `${event.startTime} - ${event.endTime}`
                    : `${event.checkOutStart} - ${event.checkOutEnd}`

            Alert.alert(
                `${type === "checkin" ? "Time-In" : "Time-Out"} Successful`,
                `Hello, ${userData?.fullName || fullName}!\n\nEvent: ${event.title}\nSession: ${sessionType}\nTime: ${eventTimeRange}\nStatus: ${finalStatus}\nRecorded: ${currentTime.toLocaleTimeString()}\nMethod: ${authMethod === "BIOMETRIC" ? "Biometric" : "Manual"}${testMode ? "\n\n(Test Mode Active)" : ""}`,
                [{ text: "OK", onPress: () => navigation.navigate("Main", { screen: "Home" }) }],
            )
        } catch (error) {
            console.error("Error during time-in/out:", error)
            Alert.alert("Error", "Time-in/out failed. Please try again.")
        }
    }

    const statusConfig = useMemo(
        () => ({
            color: "#10B981",
            icon: "checkmark-circle",
            bgColor: "#ECFDF5",
        }),
        [],
    )

    const locationStatusConfig = useMemo(() => {
        switch (locationStatus) {
            case "allowed":
                return {
                    color: "#10B981",
                    icon: "checkmark-circle",
                    text: "Location Verified",
                    bgColor: "#ECFDF5",
                    description: testMode ? "Test mode active - using current location" : "You are at the correct location",
                }
            case "denied":
                return {
                    color: "#EF4444",
                    icon: "location-outline",
                    text: "Location Required",
                    bgColor: "#FEF2F2",
                    description: "You must be at the event location to time in/out",
                }
            case "checking":
                return {
                    color: "#F59E0B",
                    icon: "refresh",
                    text: "Checking Location...",
                    bgColor: "#FFFBEB",
                    description: "Please wait while we verify your location",
                }
            case "error":
                return {
                    color: "#EF4444",
                    icon: "warning",
                    text: "Location Error",
                    bgColor: "#FEF2F2",
                    description: "Unable to verify your location. Please check your settings",
                }
            default:
                return {
                    color: "#6B7280",
                    icon: "help-circle",
                    text: "Unknown",
                    bgColor: "#F9FAFB",
                    description: "Location status unknown",
                }
        }
    }, [locationStatus, testMode])

    // ============================================
    // RENDER FUNCTIONS
    // ============================================

    const renderHeader = () => (
        <View style={styles.header}>
            <TouchableOpacity
                onPress={() => navigation.goBack()}
                style={styles.backButton}
                activeOpacity={0.7}
                disabled={uiState.processing}
            >
                <Ionicons name="arrow-back" size={scale(24)} color="#1F2937" />
            </TouchableOpacity>

            <View style={styles.headerContent}>
                <Text style={styles.headerTitle}>{type === "checkin" ? "Time In" : "Time Out"}</Text>
                <Text style={styles.headerSubtitle}>Welcome {fullName.split(" ")[0]}!</Text>
                <Text style={styles.headerTime}>
                    {uiState.currentTime.toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                        hour12: true,
                    })}
                </Text>
            </View>

            {uiState.testMode && (
                <View style={styles.testModeBadge}>
                    <Ionicons name="flask" size={scale(16)} color="#F59E0B" />
                    <Text style={styles.testModeText}>TEST</Text>
                </View>
            )}
        </View>
    )

    const renderStatusCard = () => {
        const config = statusConfig

        return (
            <View key="statusCard" style={[styles.statusCard, { backgroundColor: config.bgColor }]}>
                <View style={styles.statusHeader}>
                    <View style={[styles.statusIcon, { backgroundColor: config.color }]}>
                        <Ionicons name={config.icon as any} size={24} color="#FFFFFF" />
                    </View>
                    <View style={styles.statusContent}>
                        <Text style={[styles.statusTitle, { color: config.color }]}>
                            {type === "checkin" ? "Time In" : "Time Out"}
                        </Text>
                        <Text style={styles.statusTime}>
                            {currentTime.toLocaleTimeString([], {
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                                hour12: true,
                            })}
                        </Text>
                    </View>
                </View>
            </View>
        )
    }

    const renderLocationCard = () => {
        const getLocationConfig = () => {
            switch (locationState.locationStatus) {
                case "allowed":
                    return {
                        icon: "checkmark-circle",
                        color: "#10B981",
                        bgColor: "#ECFDF5",
                        text: "Location Verified",
                        description: testMode
                            ? "Test mode active - using current location"
                            : "You are within the allowed area",
                    }
                case "denied":
                    return {
                        icon: "location-outline",
                        color: "#EF4444",
                        bgColor: "#FEF2F2",
                        text: "Location Access Denied",
                        description: locationState.locationError || "Location permission required",
                    }
                case "error":
                    return {
                        icon: "warning-outline",
                        color: "#F59E0B",
                        bgColor: "#FFFBEB",
                        text: "Location Error",
                        description: locationState.locationError || "Unable to access location",
                    }
                case "retrying":
                    return {
                        icon: "refresh",
                        color: "#3B82F6",
                        bgColor: "#EBF4FF",
                        text: "Retrying Location...",
                        description: locationState.locationError || "Attempting to get your location",
                    }
                case "checking":
                default:
                    return {
                        icon: "location",
                        color: "#3B82F6",
                        bgColor: "#EBF4FF",
                        text: "Checking Location...",
                        description: "Verifying your current location",
                    }
            }
        }

        const config = getLocationConfig()

        return (
            <View style={[styles.locationCard, { backgroundColor: config.bgColor }]}>
                <View style={styles.locationHeader}>
                    <View style={[styles.locationIcon, { backgroundColor: config.color }]}>
                        {locationState.locationStatus === "checking" || locationState.locationStatus === "retrying" ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                            <Ionicons name={config.icon as any} size={scale(20)} color="#FFFFFF" />
                        )}
                    </View>
                    <View style={styles.locationContent}>
                        <Text style={[styles.locationTitle, { color: config.color }]}>{config.text}</Text>
                        <Text style={styles.locationDescription}>{config.description}</Text>
                    </View>
                </View>

                {(locationState.locationStatus === "denied" || locationState.locationStatus === "error") && (
                    <View style={styles.locationActions}>
                        <TouchableOpacity
                            onPress={refreshLocation}
                            style={[styles.locationActionButton, styles.primaryActionButton]}
                            disabled={locationState.isLocationRequestInProgress}
                        >
                            <Ionicons name="refresh" size={scale(16)} color="#FFFFFF" />
                            <Text style={styles.primaryActionText}>Retry</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                            onPress={() => {
                                if (Platform.OS === "ios") {
                                    Linking.openURL("app-settings:")
                                } else {
                                    Linking.openSettings()
                                }
                            }}
                            style={[styles.locationActionButton, styles.secondaryActionButton]}
                        >
                            <Ionicons name="settings-outline" size={scale(16)} color="#3B82F6" />
                            <Text style={styles.secondaryActionText}>Settings</Text>
                        </TouchableOpacity>
                    </View>
                )}
            </View>
        )
    }

    const renderEventCard = () => {
        if (!event) return null

        const timeRange =
            type === "checkin" ? `${event.startTime} - ${event.endTime}` : `${event.checkOutStart} - ${event.checkOutEnd}`

        return (
            <View style={styles.eventCard}>
                <View style={styles.eventHeader}>
                    <View style={styles.eventIcon}>
                        <Ionicons name="calendar" size={24} color="#3B82F6" />
                    </View>
                    <View style={styles.eventContent}>
                        <Text style={styles.eventTitle} numberOfLines={2}>
                            {event.title}
                        </Text>
                        <Text style={styles.eventSubtitle}>Today's Event</Text>
                    </View>
                </View>

                <View style={styles.eventDetails}>
                    <View style={styles.eventDetailRow}>
                        <Ionicons name="time" size={18} color="#6B7280" />
                        <View style={styles.eventDetailContent}>
                            <Text style={styles.eventDetailLabel}>
                                {type === "checkin" ? "Time-In Time" : "Time-Out Time"}
                            </Text>
                            <Text style={styles.eventDetailValue}>{timeRange}</Text>
                        </View>
                    </View>

                    <View style={styles.eventDetailRow}>
                        <Ionicons name="location" size={18} color="#6B7280" />
                        <View style={styles.eventDetailContent}>
                            <Text style={styles.eventDetailLabel}>Venue</Text>
                            <Text style={styles.eventDetailValue} numberOfLines={2}>
                                {event.place}
                            </Text>
                        </View>
                    </View>
                </View>
            </View>
        )
    }

    const renderActionButton = () => {
        const disabled = isActionDisabled()
        const disabledReason = getDisabledReason()
        const isBiometricAvailable = biometricSupported && biometricEnrolled

        if (disabled && disabledReason) {
            return (
                <View style={styles.disabledContainer}>
                    <View style={styles.disabledIcon}>
                        <Ionicons
                            name={
                                locationStatus !== "allowed"
                                    ? "location-outline"
                                    : (type === "checkin" && hasAlreadyCheckedIn) || (type === "checkout" && hasAlreadyCheckedOut)
                                        ? "checkmark-circle"
                                        : "lock-closed"
                            }
                            size={48}
                            color={
                                locationStatus !== "allowed"
                                    ? "#EF4444"
                                    : (type === "checkin" && hasAlreadyCheckedIn) || (type === "checkout" && hasAlreadyCheckedOut)
                                        ? "#10B981"
                                        : "#9CA3AF"
                            }
                        />
                    </View>
                    <Text style={styles.disabledTitle}>{disabledReason}</Text>
                    <Text style={styles.disabledDescription}>
                        {locationStatus !== "allowed"
                            ? "Please ensure you are at the event location and have location services enabled."
                            : (type === "checkin" && hasAlreadyCheckedIn) || (type === "checkout" && hasAlreadyCheckedOut)
                                ? `You have successfully ${type === "checkin" ? "checked in for" : "checked out of"} this event.`
                                : "Please wait for the appropriate time window."}
                    </Text>

                    {locationStatus !== "allowed" && (
                        <TouchableOpacity onPress={updateLocationForTesting} style={styles.fixLocationButton}>
                            <Ionicons name="location" size={20} color="#FFFFFF" />
                            <Text style={styles.fixLocationText}>Fix Location Issue</Text>
                        </TouchableOpacity>
                    )}
                </View>
            )
        }

        return (
            <View style={styles.actionContainer}>
                <Text style={styles.actionTitle}>Ready to {type === "checkin" ? "Time In" : "Time Out"}?</Text>
                <Text style={styles.actionDescription}>
                    {isBiometricAvailable
                        ? "Use biometric authentication for secure attendance recording"
                        : "Tap the button below to record your attendance"}
                </Text>

                <TouchableOpacity
                    style={[styles.primaryButton, (processing || checkingAttendance) && styles.primaryButtonDisabled]}
                    onPress={handleBiometricAuthentication}
                    disabled={processing || checkingAttendance || disabled}
                    activeOpacity={0.8}
                >
                    {processing || checkingAttendance ? (
                        <View style={styles.loadingContainer}>
                            <ActivityIndicator size="large" color="#FFFFFF" />
                            <Text style={styles.loadingText}>Processing...</Text>
                        </View>
                    ) : (
                        <View style={styles.buttonContent}>
                            <View style={styles.biometricIcon}>
                                <Ionicons
                                    name={isBiometricAvailable ? "finger-print" : "keypad"}
                                    size={32}
                                    color="#FFFFFF"
                                />
                            </View>
                            <Text style={styles.primaryButtonText}>{type === "checkin" ? "Time In Now" : "Time Out Now"}</Text>
                            <Text style={styles.primaryButtonSubtext}>
                                {isBiometricAvailable ? "Biometric Authentication" : "Manual Entry"}
                            </Text>
                        </View>
                    )}
                </TouchableOpacity>

                {isBiometricAvailable && (
                    <TouchableOpacity
                        style={[styles.secondaryButton, disabled && styles.secondaryButtonDisabled]}
                        onPress={handleManualCheckIn}
                        disabled={processing || checkingAttendance || disabled}
                        activeOpacity={0.7}
                    >
                        <Ionicons name="keypad" size={20} color={disabled ? "#9CA3AF" : "#6B7280"} />
                        <Text style={[styles.secondaryButtonText, disabled && styles.secondaryButtonTextDisabled]}>
                            Use Manual Entry
                        </Text>
                    </TouchableOpacity>
                )}

                <View style={styles.securityInfo}>
                    <Ionicons
                        name={
                            isBiometricAvailable && locationStatus === "allowed" ? "shield-checkmark" : "information-circle"
                        }
                        size={16}
                        color={isBiometricAvailable && locationStatus === "allowed" ? "#10B981" : "#6B7280"}
                    />
                    <Text
                        style={[
                            styles.securityInfoText,
                            {
                                color: isBiometricAvailable && locationStatus === "allowed" ? "#10B981" : "#6B7280",
                            },
                        ]}
                    >
                        {isBiometricAvailable && locationStatus === "allowed"
                            ? `Secured with Biometric + Location Verification${testMode ? " (Test Mode)" : ""}`
                            : locationStatus === "allowed"
                                ? `Location Verified • Manual authentication${testMode ? " (Test Mode)" : ""}`
                                : "Location verification required"}
                    </Text>
                </View>
            </View>
        )
    }

    const renderNoEvent = () => (
        <View style={styles.noEventContainer}>
            <View style={styles.noEventIcon}>
                <Ionicons name="calendar-outline" size={64} color="#9CA3AF" />
            </View>
            <Text style={styles.noEventTitle}>No Event Today</Text>
            <Text style={styles.noEventDescription}>
                There are no scheduled events for today. Please check back later or contact your administrator.
            </Text>
            <TouchableOpacity style={styles.refreshButton} onPress={onRefresh} disabled={refreshing}>
                <Ionicons name="refresh" size={20} color="#3B82F6" />
                <Text style={styles.refreshButtonText}>Refresh</Text>
            </TouchableOpacity>
        </View>
    )

    if (loading) {
        return (
            <SafeAreaView style={styles.container}>
                <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />
                {renderHeader()}
                <View style={styles.loadingScreen}>
                    <ActivityIndicator size="large" color="#3B82F6" />
                    <Text style={styles.loadingScreenText}>Loading event details...</Text>
                </View>
            </SafeAreaView>
        )
    }

    return (
        <SafeAreaView style={[styles.container, { paddingTop: insets.top }]}>
            <StatusBar
                barStyle={Platform.OS === "ios" ? "dark-content" : "dark-content"}
                backgroundColor="#FFFFFF"
                translucent={false}
            />

            {renderHeader()}

            <ScrollView style={styles.scrollView} contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + 20 }]}>
                {eventState.activeEvent ? (
                    <>
                        {renderStatusCard()}
                        {renderLocationCard()}
                        {renderEventCard()}
                        {renderActionButton()}
                    </>
                ) : (
                    renderNoEvent()
                )}
            </ScrollView>
        </SafeAreaView>
    )
}

// ============================================
// STYLES
// ============================================

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: "#F8FAFC",
    },
    header: {
        flexDirection: "row",
        alignItems: "center",
        paddingHorizontal: scale(20),
        paddingVertical: scale(16),
        backgroundColor: "#FFFFFF",
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: "#E5E7EB",
        ...Platform.select({
            ios: {
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 3,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    backButton: {
        width: scale(40),
        height: scale(40),
        borderRadius: scale(20),
        backgroundColor: "#F3F4F6",
        alignItems: "center",
        justifyContent: "center",
        marginRight: scale(16),
    },
    headerContent: {
        flex: 1,
    },
    headerTitle: {
        fontSize: scale(20),
        fontWeight: Platform.OS === "ios" ? "700" : "bold",
        color: "#1F2937",
        letterSpacing: -0.5,
    },
    headerSubtitle: {
        fontSize: scale(14),
        color: "#6B7280",
        marginTop: 2,
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    headerTime: {
        fontSize: scale(16),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        color: "#3B82F6",
        marginTop: 4,
        letterSpacing: -0.3,
    },
    testModeBadge: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#FEF3C7",
        paddingHorizontal: scale(8),
        paddingVertical: scale(4),
        borderRadius: scale(12),
        borderWidth: 1,
        borderColor: "#F59E0B",
    },
    testModeText: {
        fontSize: scale(12),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        color: "#92400E",
        marginLeft: 4,
    },
    scrollView: {
        flex: 1,
    },
    scrollContent: {
        padding: scale(20),
    },
    statusCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: scale(16),
        padding: scale(20),
        marginBottom: scale(16),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: "#E5E7EB",
        ...Platform.select({
            ios: {
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 8,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    locationCard: {
        borderRadius: scale(16),
        padding: scale(20),
        marginBottom: scale(16),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: "rgba(0, 0, 0, 0.05)",
        ...Platform.select({
            ios: {
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 4,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    locationHeader: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: scale(12),
    },
    locationIcon: {
        width: scale(40),
        height: scale(40),
        borderRadius: scale(20),
        alignItems: "center",
        justifyContent: "center",
        marginRight: scale(12),
    },
    locationContent: {
        flex: 1,
    },
    locationTitle: {
        fontSize: scale(16),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        marginBottom: 4,
        letterSpacing: -0.3,
    },
    locationDescription: {
        fontSize: scale(14),
        color: "#6B7280",
        lineHeight: scale(20),
        fontWeight: Platform.OS === "ios" ? "400" : "normal",
    },
    locationActions: {
        flexDirection: "row",
        gap: scale(12),
        marginTop: scale(16),
    },
    locationActionButton: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: scale(10),
        paddingHorizontal: scale(16),
        borderRadius: scale(12),
        flex: 1,
        justifyContent: "center",
    },
    primaryActionButton: {
        backgroundColor: "#10B981",
        ...Platform.select({
            ios: {
                shadowColor: "#10B981",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
            },
            android: {
                elevation: 4,
            },
        }),
    },
    checkOutButton: {
        backgroundColor: "#EF4444",
        ...Platform.select({
            ios: {
                shadowColor: "#EF4444",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
            },
            android: {
                elevation: 4,
            },
        }),
    },
    disabledButton: {
        backgroundColor: "#9CA3AF",
        ...Platform.select({
            ios: {
                shadowColor: "#9CA3AF",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.1,
                shadowRadius: 2,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    buttonText: {
        color: "#FFFFFF",
        fontSize: scale(16),
        fontWeight: "600",
        textAlign: "center" as const,
    },
    disabledButtonText: {
        color: "#6B7280",
    },
    errorContainer: {
        backgroundColor: "#FEF2F2",
        borderColor: "#FECACA",
        borderWidth: 1,
        borderRadius: scale(8),
        padding: scale(16),
        marginBottom: scale(16),
    },
    errorText: {
        color: "#DC2626",
        fontSize: scale(14),
        textAlign: "center" as const,
        marginBottom: scale(8),
    },
    errorButton: {
        backgroundColor: "#DC2626",
        paddingVertical: scale(8),
        paddingHorizontal: scale(16),
        borderRadius: scale(6),
        alignSelf: "center" as const,
    },
    errorButtonText: {
        color: "#FFFFFF",
        fontSize: scale(12),
        fontWeight: "500",
    },
    loadingContainer: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        padding: scale(16),
    },
    loadingText: {
        marginLeft: scale(8),
        fontSize: scale(14),
        color: "#FFFFFF",
    },
    statusHeader: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: scale(16),
    },
    statusIcon: {
        width: scale(48),
        height: scale(48),
        borderRadius: scale(24),
        alignItems: "center",
        justifyContent: "center",
        marginRight: scale(16),
    },
    statusContent: {
        flex: 1,
    },
    statusTitle: {
        fontSize: scale(18),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        marginBottom: scale(4),
        letterSpacing: -0.3,
    },
    statusTime: {
        fontSize: scale(14),
        color: "#6B7280",
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    progressContainer: {
        marginTop: scale(16),
    },
    progressLabel: {
        fontSize: scale(14),
        color: "#6B7280",
        textAlign: "center",
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    eventCard: {
        backgroundColor: "#FFFFFF",
        borderRadius: scale(16),
        padding: scale(20),
        marginBottom: scale(16),
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: "#E5E7EB",
        ...Platform.select({
            ios: {
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.05,
                shadowRadius: 8,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    eventHeader: {
        flexDirection: "row",
        alignItems: "center",
        marginBottom: scale(16),
    },
    eventIcon: {
        width: scale(48),
        height: scale(48),
        borderRadius: scale(24),
        backgroundColor: "#EBF4FF",
        alignItems: "center",
        justifyContent: "center",
        marginRight: scale(16),
    },
    eventContent: {
        flex: 1,
    },
    eventTitle: {
        fontSize: scale(18),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        color: "#1F2937",
        marginBottom: scale(4),
        letterSpacing: -0.3,
    },
    eventSubtitle: {
        fontSize: scale(14),
        color: "#6B7280",
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    eventDetails: {
        borderTopWidth: StyleSheet.hairlineWidth,
        borderTopColor: "#E5E7EB",
        paddingTop: scale(16),
    },
    eventDetailRow: {
        flexDirection: "row",
        alignItems: "flex-start",
        marginBottom: scale(12),
    },
    eventDetailContent: {
        flex: 1,
        marginLeft: scale(12),
    },
    eventDetailLabel: {
        fontSize: scale(12),
        color: "#6B7280",
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
        textTransform: "uppercase",
        letterSpacing: 0.5,
        marginBottom: scale(2),
    },
    eventDetailValue: {
        fontSize: scale(14),
        color: "#1F2937",
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    actionContainer: {
        alignItems: "center",
    },
    actionTitle: {
        fontSize: scale(20),
        fontWeight: Platform.OS === "ios" ? "700" : "bold",
        color: "#1F2937",
        textAlign: "center",
        marginBottom: scale(8),
        letterSpacing: -0.5,
    },
    actionDescription: {
        fontSize: scale(16),
        color: "#6B7280",
        textAlign: "center",
        marginBottom: scale(32),
        lineHeight: scale(24),
        fontWeight: Platform.OS === "ios" ? "400" : "normal",
    },
    primaryButton: {
        backgroundColor: "#3B82F6",
        borderRadius: scale(16),
        paddingVertical: scale(20),
        paddingHorizontal: scale(32),
        width: "100%",
        alignItems: "center",
        marginBottom: scale(16),
        ...Platform.select({
            ios: {
                shadowColor: "#3B82F6",
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.2,
                shadowRadius: 8,
            },
            android: {
                elevation: 6,
            },
        }),
    },
    primaryButtonDisabled: {
        backgroundColor: "#9CA3AF",
        ...Platform.select({
            ios: {
                shadowOpacity: 0.1,
            },
            android: {
                elevation: 2,
            },
        }),
    },
    buttonContent: {
        alignItems: "center",
    },
    biometricIcon: {
        marginBottom: scale(8),
    },
    primaryButtonText: {
        fontSize: scale(18),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        color: "#FFFFFF",
        textAlign: "center",
        letterSpacing: -0.3,
    },
    primaryButtonSubtext: {
        fontSize: scale(12),
        color: "rgba(255, 255, 255, 0.8)",
        textAlign: "center",
        marginTop: scale(4),
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    secondaryButton: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "#F3F4F6",
        borderRadius: scale(12),
        paddingVertical: scale(12),
        paddingHorizontal: scale(20),
        borderWidth: 1,
        borderColor: "#E5E7EB",
    },
    secondaryButtonDisabled: {
        backgroundColor: "#F9FAFB",
        borderColor: "#F3F4F6",
    },
    secondaryButtonText: {
        fontSize: scale(14),
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
        color: "#6B7280",
        marginLeft: scale(8),
    },
    secondaryButtonTextDisabled: {
        color: "#9CA3AF",
    },
    securityInfo: {
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "center",
        marginTop: scale(16),
    },
    securityInfoText: {
        fontSize: scale(12),
        marginLeft: scale(6),
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    disabledContainer: {
        alignItems: "center",
        paddingVertical: scale(32),
    },
    disabledIcon: {
        marginBottom: scale(16),
    },
    disabledTitle: {
        fontSize: scale(18),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        color: "#1F2937",
        textAlign: "center",
        marginBottom: scale(8),
        letterSpacing: -0.3,
    },
    disabledDescription: {
        fontSize: scale(14),
        color: "#6B7280",
        textAlign: "center",
        lineHeight: scale(20),
        marginBottom: scale(24),
        fontWeight: Platform.OS === "ios" ? "400" : "normal",
    },
    fixLocationButton: {
        backgroundColor: "#3B82F6",
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: scale(12),
        paddingHorizontal: scale(20),
        borderRadius: scale(12),
        ...Platform.select({
            ios: {
                shadowColor: "#3B82F6",
                shadowOffset: { width: 0, height: 2 },
                shadowOpacity: 0.2,
                shadowRadius: 4,
            },
            android: {
                elevation: 4,
            },
        }),
    },
    fixLocationText: {
        color: "#FFFFFF",
        fontSize: scale(14),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        marginLeft: scale(8),
    },
    noEventContainer: {
        alignItems: "center",
        paddingVertical: scale(64),
    },
    noEventIcon: {
        marginBottom: scale(24),
    },
    noEventTitle: {
        fontSize: scale(24),
        fontWeight: Platform.OS === "ios" ? "700" : "bold",
        color: "#1F2937",
        textAlign: "center",
        marginBottom: scale(12),
        letterSpacing: -0.5,
    },
    noEventDescription: {
        fontSize: scale(16),
        color: "#6B7280",
        textAlign: "center",
        lineHeight: scale(24),
        marginBottom: scale(32),
        fontWeight: Platform.OS === "ios" ? "400" : "normal",
    },
    refreshButton: {
        flexDirection: "row",
        alignItems: "center",
        backgroundColor: "#EBF4FF",
        paddingVertical: scale(12),
        paddingHorizontal: scale(20),
        borderRadius: scale(12),
        borderWidth: 1,
        borderColor: "#3B82F6",
    },
    refreshButtonText: {
        fontSize: scale(14),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        color: "#3B82F6",
        marginLeft: scale(8),
    },
    loadingScreen: {
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: scale(64),
    },
    loadingScreenText: {
        fontSize: scale(16),
        color: "#6B7280",
        marginTop: scale(16),
        fontWeight: Platform.OS === "ios" ? "500" : "normal",
    },
    secondaryActionButton: {
        backgroundColor: "#FFFFFF",
        borderWidth: 1,
        borderColor: "#E5E7EB",
        ...Platform.select({
            ios: {
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.05,
                shadowRadius: 2,
            },
            android: {
                elevation: 1,
            },
        }),
    },
    primaryActionText: {
        color: "#FFFFFF",
        fontSize: scale(14),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        marginLeft: scale(8),
    },
    secondaryActionText: {
        color: "#3B82F6",
        fontSize: scale(14),
        fontWeight: Platform.OS === "ios" ? "600" : "bold",
        marginLeft: scale(8),
    },
})

export default CheckInOutScreen