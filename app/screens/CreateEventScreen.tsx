"use client";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Application from "expo-application";
import * as Location from "expo-location";
import { addDoc, collection, doc, updateDoc } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Pressable,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { executeFirestoreOperation } from "../../src/firebase/config";

import { Platform } from "react-native";
import DateTimePickerModal from "react-native-modal-datetime-picker";
import { SafeAreaView } from "react-native-safe-area-context";
import { useSSAOfficers } from "../../hooks/useSSAOfficers";
import { db } from "../../src/firebase/config";
import type { RootStackParamList } from "../../src/navigation/types";
import { getCurrentAcademicYear } from "../../utils/academicYear";

// Location configuration - SAME AS CheckInOutScreen
const PREDEFINED_LOCATIONS = [
  {
    name: "Kabankalan Catholic College",
    latitude: 9.9981,
    longitude: 122.8147,
    radius: 200,
  },
  {
    name: "Tampalon Test Location",
    latitude: 10.0,
    longitude: 123.0,
    radius: 500,
  },
];

// Required to Attend options
const REQUIRED_TO_ATTEND_OPTIONS = [
  "1st Year Students",
  "2nd Year Students",
  "3rd Year Students",
  "4th Year Students",
];

// Types for status options
type TimeSlot = {
  start: string;
  end: string;
};

type Schedule = {
  attendanceTimeIn: TimeSlot;
  attendanceTimeOut: TimeSlot;
};

type StatusOption = {
  id: string;
  label: string;
  morningSchedule?: Schedule;
  afternoonSchedule?: Schedule;
};

// Status options with predefined schedules
const STATUS_OPTIONS: StatusOption[] = [
  {
    id: "wholeday",
    label: "Wholeday",
    morningSchedule: {
      attendanceTimeIn: { start: "07:00 AM", end: "08:00 AM" },
      attendanceTimeOut: { start: "10:00 AM", end: "11:00 AM" },
    },
    afternoonSchedule: {
      attendanceTimeIn: { start: "01:00 PM", end: "02:00 PM" },
      attendanceTimeOut: { start: "03:00 PM", end: "04:00 PM" },
    },
  },
  {
    id: "morning",
    label: "Morning",
    morningSchedule: {
      attendanceTimeIn: { start: "07:00 AM", end: "08:00 AM" },
      attendanceTimeOut: { start: "10:00 AM", end: "11:00 AM" },
    },
    afternoonSchedule: undefined,
  },
  {
    id: "afternoon",
    label: "Afternoon",
    morningSchedule: undefined,
    afternoonSchedule: {
      attendanceTimeIn: { start: "01:00 PM", end: "02:00 PM" },
      attendanceTimeOut: { start: "03:00 PM", end: "04:00 PM" },
    },
  },
];

type EventForm = {
  title: string;
  date: string;
  status: string;
  // Morning schedule
  morningAttendanceInStart: string;
  morningAttendanceInEnd: string;
  morningAttendanceOutStart: string;
  morningAttendanceOutEnd: string;
  // Afternoon schedule
  afternoonAttendanceInStart: string;
  afternoonAttendanceInEnd: string;
  afternoonAttendanceOutStart: string;
  afternoonAttendanceOutEnd: string;
  // Location
  place: string;
  latitude: string;
  longitude: string;
  radius: string;
  // Assigned officers
  assignedOfficers: string[];
  // Required to attend
  requiredToAttend: string[];
};

type RouteProps = {
  key: string;
  name: "CreateEvent";
  params?: {
    event?: any;
  };
};

type NavigationProps = NativeStackNavigationProp<
  RootStackParamList,
  "CreateEvent"
>;

type DateValue =
  | string
  | Date
  | { toDate: () => Date }
  | { start: Date; end: Date; label: string };

function isDateRange(
  value: any
): value is { start: Date; end: Date; label: string } {
  return (
    value &&
    typeof value === "object" &&
    "start" in value &&
    "end" in value &&
    "label" in value &&
    value.start instanceof Date &&
    value.end instanceof Date
  );
}

const normalizeDate = (dateValue: DateValue): string => {
  if (typeof dateValue === "string") {
    return dateValue;
  }
  // Handle Firestore Timestamp
  if (
    dateValue &&
    typeof dateValue === "object" &&
    "toDate" in dateValue &&
    typeof dateValue.toDate === "function"
  ) {
    return (dateValue as { toDate: () => Date })
      .toDate()
      .toISOString()
      .split("T")[0];
  }
  // Handle Date object
  if (dateValue instanceof Date) {
    return dateValue.toISOString().split("T")[0];
  }
  // Handle date range object with start/end
  if (isDateRange(dateValue)) {
    return dateValue.start.toISOString().split("T")[0];
  }
  return "";
};

const convertTimeTo24Hour = (time12Hour: string): string => {
  if (!time12Hour) return "";
  const [time, period] = time12Hour.split(" ");
  let [hours, minutes] = time.split(":").map(Number);
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}`;
};

const convertTimeTo12Hour = (time24Hour: string): string => {
  if (!time24Hour) return "";
  let [hours, minutes] = time24Hour.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${hours}:${minutes.toString().padStart(2, "0")} ${period}`;
};

const timeToMinutes = (timeStr: string): number => {
  if (!timeStr) return 0;
  const [time, period] = timeStr.split(" ");
  let [hours, minutes] = time.split(":").map(Number);
  if (period === "PM" && hours !== 12) hours += 12;
  if (period === "AM" && hours === 12) hours = 0;
  return hours * 60 + minutes;
};

const CreateEventScreen = () => {
  const route = useRoute<RouteProps>();
  const navigation = useNavigation<NavigationProps>();
  const isEdit = !!route.params?.event;
  const existingEvent = route.params?.event;

  const currentYear = getCurrentAcademicYear();
  const { officers: ssaoOfficers, loading: officersLoading } = useSSAOfficers(
    typeof currentYear === "string" ? currentYear : currentYear.label ?? ""
  );

  const [form, setForm] = useState<EventForm>({
    title: "",
    date: "",
    status: "wholeday",
    // Morning schedule
    morningAttendanceInStart: "",
    morningAttendanceInEnd: "",
    morningAttendanceOutStart: "",
    morningAttendanceOutEnd: "",
    // Afternoon schedule
    afternoonAttendanceInStart: "",
    afternoonAttendanceInEnd: "",
    afternoonAttendanceOutStart: "",
    afternoonAttendanceOutEnd: "",
    // Location
    place: "",
    latitude: "",
    longitude: "",
    radius: "100",
    // Assigned officers
    assignedOfficers: [],
    // Required to attend
    requiredToAttend: [],
  });

  const [pickerType, setPickerType] = useState<string | null>(null);
  const [showPicker, setShowPicker] = useState(false);
  const [showStatusPicker, setShowStatusPicker] = useState(false);
  const [showOfficersPicker, setShowOfficersPicker] = useState(false);
  const [selectedOfficers, setSelectedOfficers] = useState<string[]>([]);
  const [showRequiredOfficersPicker, setShowRequiredOfficersPicker] =
    useState(false);
  const [selectedRequiredOfficers, setSelectedRequiredOfficers] = useState<
    string[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [gettingLocation, setGettingLocation] = useState(false);
  const [showLocationPicker, setShowLocationPicker] = useState(false);

  useEffect(() => {
    if (isEdit && existingEvent) {
      // Determine status based on existing data
      let status = "wholeday";
      if (existingEvent.status && typeof existingEvent.status === "string") {
        status = existingEvent.status;
      } else if (
        existingEvent.status &&
        typeof existingEvent.status === "object" &&
        existingEvent.status.id
      ) {
        status = existingEvent.status.id;
      }

      setForm({
        title: existingEvent.title,
        date: normalizeDate(existingEvent.date),
        status: status,
        morningAttendanceInStart: existingEvent.morningAttendanceInStart || "",
        morningAttendanceInEnd: existingEvent.morningAttendanceInEnd || "",
        morningAttendanceOutStart:
          existingEvent.morningAttendanceOutStart || "",
        morningAttendanceOutEnd: existingEvent.morningAttendanceOutEnd || "",
        afternoonAttendanceInStart:
          existingEvent.afternoonAttendanceInStart || "",
        afternoonAttendanceInEnd: existingEvent.afternoonAttendanceInEnd || "",
        afternoonAttendanceOutStart:
          existingEvent.afternoonAttendanceOutStart || "",
        afternoonAttendanceOutEnd:
          existingEvent.afternoonAttendanceOutEnd || "",
        place: existingEvent.place,
        latitude: existingEvent.latitude?.toString() || "",
        longitude: existingEvent.longitude?.toString() || "",
        radius: existingEvent.radius?.toString() || "100",
        assignedOfficers: existingEvent.assignedOfficers || [],
        requiredToAttend: existingEvent.requiredToAttend || [],
      });
      setSelectedOfficers(existingEvent.assignedOfficers || []);
      setSelectedRequiredOfficers(existingEvent.requiredToAttend || []);
    } else {
      // Set default times for wholeday when creating new event
      const wholeday = STATUS_OPTIONS.find(
        (option) => option.id === "wholeday"
      );
      if (wholeday) {
        setForm((prev) => ({
          ...prev,
          morningAttendanceInStart:
            wholeday.morningSchedule?.attendanceTimeIn.start || "",
          morningAttendanceInEnd:
            wholeday.morningSchedule?.attendanceTimeIn.end || "",
          morningAttendanceOutStart:
            wholeday.morningSchedule?.attendanceTimeOut.start || "",
          morningAttendanceOutEnd:
            wholeday.morningSchedule?.attendanceTimeOut.end || "",
          afternoonAttendanceInStart:
            wholeday.afternoonSchedule?.attendanceTimeIn.start || "",
          afternoonAttendanceInEnd:
            wholeday.afternoonSchedule?.attendanceTimeIn.end || "",
          afternoonAttendanceOutStart:
            wholeday.afternoonSchedule?.attendanceTimeOut.start || "",
          afternoonAttendanceOutEnd:
            wholeday.afternoonSchedule?.attendanceTimeOut.end || "",
        }));
      }
    }
  }, [isEdit, existingEvent]);

  // Sync selectedOfficers with form.assignedOfficers
  useEffect(() => {
    setForm((prev) => ({ ...prev, assignedOfficers: selectedOfficers }));
  }, [selectedOfficers]);

  // Sync selectedRequiredOfficers with form.requiredToAttend
  useEffect(() => {
    setForm((prev) => ({
      ...prev,
      requiredToAttend: selectedRequiredOfficers,
    }));
  }, [selectedRequiredOfficers]);

  const handleStatusChange = (statusId: string) => {
    const selectedStatus = STATUS_OPTIONS.find(
      (option) => option.id === statusId
    );
    if (selectedStatus) {
      setForm((prev) => ({
        ...prev,
        status: statusId,
        // Morning schedule
        morningAttendanceInStart:
          selectedStatus.morningSchedule?.attendanceTimeIn.start || "",
        morningAttendanceInEnd:
          selectedStatus.morningSchedule?.attendanceTimeIn.end || "",
        morningAttendanceOutStart:
          selectedStatus.morningSchedule?.attendanceTimeOut.start || "",
        morningAttendanceOutEnd:
          selectedStatus.morningSchedule?.attendanceTimeOut.end || "",
        // Afternoon schedule
        afternoonAttendanceInStart:
          selectedStatus.afternoonSchedule?.attendanceTimeIn.start || "",
        afternoonAttendanceInEnd:
          selectedStatus.afternoonSchedule?.attendanceTimeIn.end || "",
        afternoonAttendanceOutStart:
          selectedStatus.afternoonSchedule?.attendanceTimeOut.start || "",
        afternoonAttendanceOutEnd:
          selectedStatus.afternoonSchedule?.attendanceTimeOut.end || "",
      }));
    }
    setShowStatusPicker(false);
  };

  const resetForm = () => {
    const wholeday = STATUS_OPTIONS.find((option) => option.id === "wholeday");
    setForm({
      title: "",
      date: "",
      status: "wholeday",
      morningAttendanceInStart:
        wholeday?.morningSchedule?.attendanceTimeIn.start || "",
      morningAttendanceInEnd:
        wholeday?.morningSchedule?.attendanceTimeIn.end || "",
      morningAttendanceOutStart:
        wholeday?.morningSchedule?.attendanceTimeOut.start || "",
      morningAttendanceOutEnd:
        wholeday?.morningSchedule?.attendanceTimeOut.end || "",
      afternoonAttendanceInStart:
        wholeday?.afternoonSchedule?.attendanceTimeIn.start || "",
      afternoonAttendanceInEnd:
        wholeday?.afternoonSchedule?.attendanceTimeIn.end || "",
      afternoonAttendanceOutStart:
        wholeday?.afternoonSchedule?.attendanceTimeOut.start || "",
      afternoonAttendanceOutEnd:
        wholeday?.afternoonSchedule?.attendanceTimeOut.end || "",
      place: "",
      latitude: "",
      longitude: "",
      radius: "100",
      assignedOfficers: [],
      requiredToAttend: [],
    });
    setSelectedOfficers([]);
    setSelectedRequiredOfficers([]);
  };

  const getCurrentLocation = async () => {
    try {
      setGettingLocation(true);

      const currentPermission = await Location.getForegroundPermissionsAsync();
      console.log("[v0] Current permission status:", currentPermission.status);

      if (currentPermission.status !== "granted") {
        const { status, canAskAgain } =
          await Location.requestForegroundPermissionsAsync();
        console.log(
          "[v0] New permission status:",
          status,
          "Can ask again:",
          canAskAgain
        );

        if (status !== "granted") {
          if (!canAskAgain) {
            Alert.alert(
              "Permission Required",
              "Location permission is required to set event location. Please enable it in your device settings.",
              [
                { text: "Cancel" },
                {
                  text: "Open Settings",
                  onPress: () => {
                    if (Platform.OS === "ios") {
                      Linking.openURL("app-settings:");
                    } else {
                      Linking.openURL("package:" + Application.applicationId);
                    }
                  },
                },
              ]
            );
          } else {
            Alert.alert(
              "Permission Required",
              "Location permission is required to set event location. Please grant permission and try again.",
              [
                { text: "Cancel" },
                { text: "Try Again", onPress: getCurrentLocation },
              ]
            );
          }
          return;
        }
      }

      const locationEnabled = await Location.hasServicesEnabledAsync();
      console.log("[v0] Location services enabled:", locationEnabled);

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
                  Linking.openURL("app-settings:");
                } else {
                  Linking.openURL("package:" + Application.applicationId);
                }
              },
            },
          ]
        );
        return;
      }

      console.log("[v0] Getting current location with high accuracy...");

      // Get multiple readings for better accuracy
      const readings = [];
      for (let i = 0; i < 3; i++) {
        try {
          const location = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.BestForNavigation,
            timeInterval: 1000,
            distanceInterval: 0,
          });
          readings.push(location);
          console.log(`[v0] Reading ${i + 1}:`, {
            latitude: location.coords.latitude,
            longitude: location.coords.longitude,
            accuracy: location.coords.accuracy,
          });
        } catch (error) {
          console.log(`[v0] Reading ${i + 1} failed:`, error);
        }
      }

      if (readings.length === 0) {
        throw new Error("Failed to get any location readings");
      }

      let bestLocation = readings[0];
      for (const reading of readings) {
        if (reading.coords.accuracy && bestLocation.coords.accuracy) {
          if (reading.coords.accuracy < bestLocation.coords.accuracy) {
            bestLocation = reading;
          }
        }
      }

      // If all readings have similar accuracy (within 20m), average them
      const accuracies = readings.map((r) => r.coords.accuracy || 999);
      const maxAccuracy = Math.max(...accuracies);
      const minAccuracy = Math.min(...accuracies);

      if (maxAccuracy - minAccuracy < 20 && readings.length > 1) {
        const avgLat =
          readings.reduce((sum, r) => sum + r.coords.latitude, 0) /
          readings.length;
        const avgLng =
          readings.reduce((sum, r) => sum + r.coords.longitude, 0) /
          readings.length;
        const avgAccuracy =
          accuracies.reduce((sum, a) => sum + a, 0) / accuracies.length;

        console.log(
          "[v0] Using averaged location from",
          readings.length,
          "readings"
        );

        setForm((prev) => ({
          ...prev,
          latitude: avgLat.toFixed(6),
          longitude: avgLng.toFixed(6),
        }));

        Alert.alert(
          "Location Set Successfully",
          `Current location has been set (averaged from ${
            readings.length
          } readings):\n\nLatitude: ${avgLat.toFixed(
            6
          )}\nLongitude: ${avgLng.toFixed(
            6
          )}\n\nAccuracy: ±${avgAccuracy.toFixed(0)}m`
        );
      } else {
        console.log("[v0] Using best single reading");

        setForm((prev) => ({
          ...prev,
          latitude: bestLocation.coords.latitude.toFixed(6),
          longitude: bestLocation.coords.longitude.toFixed(6),
        }));

        Alert.alert(
          "Location Set Successfully",
          `Current location has been set:\n\nLatitude: ${bestLocation.coords.latitude.toFixed(
            6
          )}\nLongitude: ${bestLocation.coords.longitude.toFixed(
            6
          )}\n\nAccuracy: ±${
            bestLocation.coords.accuracy?.toFixed(0) || "Unknown"
          }m`
        );
      }
    } catch (error: any) {
      console.error("[v0] Error getting location:", error);

      let errorMessage =
        "Failed to get current location. Please try again or enter coordinates manually.";

      if (error.message?.includes("permission")) {
        errorMessage =
          "Location permission is required. Please grant permission in your device settings.";
      } else if (error?.code === "E_LOCATION_TIMEOUT") {
        errorMessage =
          "Location request timed out. Please ensure you have a clear view of the sky and try again.";
      } else if (error?.code === "E_LOCATION_UNAVAILABLE") {
        errorMessage =
          "Location is temporarily unavailable. Please try again in a moment.";
      }

      Alert.alert("Location Error", errorMessage, [
        { text: "Cancel" },
        { text: "Try Again", onPress: getCurrentLocation },
        {
          text: "Open Settings",
          onPress: () => {
            if (Platform.OS === "ios") {
              Linking.openURL("app-settings:");
            } else {
              Linking.openURL("package:" + Application.applicationId);
            }
          },
        },
      ]);
    } finally {
      setGettingLocation(false);
    }
  };

  const selectPredefinedLocation = (
    location: (typeof PREDEFINED_LOCATIONS)[0]
  ) => {
    setForm((prev) => ({
      ...prev,
      place: location.name,
      latitude: location.latitude.toFixed(6),
      longitude: location.longitude.toFixed(6),
      radius: location.radius.toString(),
    }));
    setShowLocationPicker(false);

    Alert.alert(
      "Location Selected",
      `${
        location.name
      } has been set as the event location.\n\nCoordinates: ${location.latitude.toFixed(
        6
      )}, ${location.longitude.toFixed(6)}\nRadius: ${location.radius}m`
    );
  };

  const validateCoordinates = (lat: string, lng: string) => {
    const latitude = Number.parseFloat(lat);
    const longitude = Number.parseFloat(lng);

    if (isNaN(latitude) || isNaN(longitude)) {
      return false;
    }

    if (latitude < -90 || latitude > 90) {
      return false;
    }

    if (longitude < -180 || longitude > 180) {
      return false;
    }

    if (latitude === 0 && longitude === 0) {
      return false;
    }

    return true;
  };

  const calculateDistance = (
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number => {
    const R = 6371e3; // Earth's radius in meters
    const φ1 = (lat1 * Math.PI) / 180;
    const φ2 = (lat2 * Math.PI) / 180;
    const Δφ = ((lat2 - lat1) * Math.PI) / 180;
    const Δλ = ((lon2 - lon1) * Math.PI) / 180;

    const a =
      Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
      Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  };

  const validateEventTimes = () => {
    const selectedStatus = STATUS_OPTIONS.find(
      (option) => option.id === form.status
    );

    // Validate morning schedule if it exists
    if (selectedStatus?.morningSchedule) {
      if (
        timeToMinutes(form.morningAttendanceInStart) >
        timeToMinutes(form.morningAttendanceInEnd)
      ) {
        Alert.alert(
          "Invalid Times",
          "Morning attendance time in start must be before end time."
        );
        return false;
      }

      if (
        timeToMinutes(form.morningAttendanceOutStart) >
        timeToMinutes(form.morningAttendanceOutEnd)
      ) {
        Alert.alert(
          "Invalid Times",
          "Morning attendance time out start must be before end time."
        );
        return false;
      }
    }

    // Validate afternoon schedule if it exists
    if (selectedStatus?.afternoonSchedule) {
      if (
        timeToMinutes(form.afternoonAttendanceInStart) >
        timeToMinutes(form.afternoonAttendanceInEnd)
      ) {
        Alert.alert(
          "Invalid Times",
          "Afternoon attendance time in start must be before end time."
        );
        return false;
      }

      if (
        timeToMinutes(form.afternoonAttendanceOutStart) >
        timeToMinutes(form.afternoonAttendanceOutEnd)
      ) {
        Alert.alert(
          "Invalid Times",
          "Afternoon attendance time out start must be before end time."
        );
        return false;
      }
    }

    return true;
  };

  const handleSave = async () => {
    const { title, date, place, latitude, longitude, radius } = form;

    if (!title || !date || !place) {
      Alert.alert("Missing Fields", "Please fill out all required fields.");
      return;
    }

    // Validate event times
    if (!validateEventTimes()) {
      return;
    }

    // Validate location coordinates if provided
    if (latitude && longitude) {
      if (!validateCoordinates(latitude, longitude)) {
        Alert.alert(
          "Invalid Coordinates",
          "Please enter valid latitude (-90 to 90) and longitude (-180 to 180) values."
        );
        return;
      }
    }

    // Validate radius
    const radiusNum = Number.parseFloat(radius);
    if (isNaN(radiusNum) || radiusNum <= 0) {
      Alert.alert(
        "Invalid Radius",
        "Please enter a valid radius in meters (greater than 0)."
      );
      return;
    }

    // Check if location is near predefined locations
    if (latitude && longitude) {
      const eventLat = Number.parseFloat(latitude);
      const eventLng = Number.parseFloat(longitude);

      const nearbyLocations = PREDEFINED_LOCATIONS.filter((loc) => {
        const distance = calculateDistance(
          eventLat,
          eventLng,
          loc.latitude,
          loc.longitude
        );
        return distance <= 1000; // Within 1km
      });

      if (nearbyLocations.length > 0) {
        const locationNames = nearbyLocations
          .map(
            (loc) =>
              `${loc.name} (${calculateDistance(
                eventLat,
                eventLng,
                loc.latitude,
                loc.longitude
              ).toFixed(0)}m away)`
          )
          .join("\n");

        Alert.alert(
          "Location Notice",
          `This event location is near:\n\n${locationNames}\n\nThis will help with attendance verification.`,
          [{ text: "Continue", onPress: () => saveEvent() }]
        );
        return;
      }
    }

    saveEvent();
  };

  const saveEvent = async () => {
    const selectedStatus = STATUS_OPTIONS.find(
      (option) => option.id === form.status
    );

    setIsLoading(true);

    const payload = {
      title: form.title,
      date: form.date,
      status: form.status,
      statusLabel: selectedStatus?.label || "Wholeday",

      // Morning schedule
      morningAttendanceInStart: form.morningAttendanceInStart,
      morningAttendanceInEnd: form.morningAttendanceInEnd,
      morningAttendanceOutStart: form.morningAttendanceOutStart,
      morningAttendanceOutEnd: form.morningAttendanceOutEnd,

      // Afternoon schedule
      afternoonAttendanceInStart: form.afternoonAttendanceInStart,
      afternoonAttendanceInEnd: form.afternoonAttendanceInEnd,
      afternoonAttendanceOutStart: form.afternoonAttendanceOutStart,
      afternoonAttendanceOutEnd: form.afternoonAttendanceOutEnd,

      // Legacy fields for compatibility
      startTime:
        form.morningAttendanceInStart || form.afternoonAttendanceInStart,
      endTime: form.morningAttendanceInEnd || form.afternoonAttendanceInEnd,
      checkInStart:
        form.morningAttendanceInStart || form.afternoonAttendanceInStart,
      checkInEnd: form.morningAttendanceInEnd || form.afternoonAttendanceInEnd,
      checkOutStart:
        form.morningAttendanceOutStart || form.afternoonAttendanceOutStart,
      checkOutEnd:
        form.morningAttendanceOutEnd || form.afternoonAttendanceOutEnd,

      place: form.place,
      latitude: form.latitude
        ? Number.parseFloat(Number.parseFloat(form.latitude).toFixed(6))
        : null,
      longitude: form.longitude
        ? Number.parseFloat(Number.parseFloat(form.longitude).toFixed(6))
        : null,
      radius: Number.parseFloat(form.radius),
      locationRequired: !!(form.latitude && form.longitude),
      description: `${selectedStatus?.label || "Wholeday"} event at ${
        form.place
      }. ${
        form.latitude && form.longitude
          ? `Location verification enabled with ${form.radius}m radius.`
          : "No location verification."
      }`,
      location: form.place, // For compatibility
      server: "main", // For compatibility
      assignedOfficers: form.assignedOfficers,
      requiredToAttend: form.requiredToAttend,
      updatedAt: new Date(),
    };

    try {
      if (isEdit && existingEvent?.id) {
        await executeFirestoreOperation(async () => {
          await updateDoc(doc(db, "events", existingEvent.id), payload);
        });
        Alert.alert("Success", "Event updated successfully.", [
          {
            text: "OK",
            onPress: () => {
              resetForm();
              navigation.goBack();
            },
          },
        ]);
      } else {
        await executeFirestoreOperation(async () => {
          await addDoc(collection(db, "events"), {
            ...payload,
            createdAt: new Date(),
          });
        });
        Alert.alert("Success", "Event created successfully.", [
          {
            text: "Create Another",
            onPress: () => resetForm(),
          },
          {
            text: "Done",
            onPress: () => {
              resetForm();
              navigation.navigate("Main", { screen: "Events" });
            },
            style: "default",
          },
        ]);
      }
    } catch (error) {
      console.error("[v0] Error saving event:", error);
      Alert.alert("Error", "Could not save event. Please try again later.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleConfirm = (value: Date) => {
    let formatted: string;
    if (pickerType === "date") {
      // Normalize date to local timezone to prevent timezone shift
      const year = value.getFullYear();
      const month = String(value.getMonth() + 1).padStart(2, "0");
      const day = String(value.getDate()).padStart(2, "0");
      formatted = `${year}-${month}-${day}`;
    } else {
      formatted = value.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      });
    }
    if (pickerType) {
      setForm({ ...form, [pickerType]: formatted });
    }
    setShowPicker(false);
    setPickerType(null);
  };

  const renderTimeField = (
    label: string,
    value: string,
    fieldName: string,
    isHalf?: boolean
  ) => {
    return (
      <View style={[styles.inputContainer, isHalf && styles.timeInputHalf]}>
        <Text style={styles.inputLabel}>{label}</Text>
        <View style={styles.inputWrapper}>
          <Ionicons
            name="time-outline"
            size={20}
            color="#6B7280"
            style={styles.inputIcon}
          />
          {Platform.OS === "web" ? (
            // Web: Use native HTML time input directly
            <View style={styles.webTimeInputContainer}>
              <Text
                style={[
                  styles.input,
                  styles.touchableInput,
                  styles.inputWithIcon,
                  { color: value ? "#1F2937" : "#9CA3AF" },
                ]}
              >
                {value || "Select time"}
              </Text>
              <input
                key={fieldName}
                type="time"
                value={convertTimeTo24Hour(value)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    [fieldName]: convertTimeTo12Hour(
                      (e.target as HTMLInputElement).value
                    ),
                  })
                }
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: "100%",
                  opacity: 0,
                  cursor: "pointer",
                  zIndex: 2,
                }}
              />
              <Ionicons
                name="chevron-down"
                size={20}
                color="#6B7280"
                style={styles.dropdownIcon}
              />
            </View>
          ) : (
            // Mobile: Use TouchableOpacity with DateTimePickerModal
            <TouchableOpacity
              onPress={() => {
                setPickerType(fieldName);
                setShowPicker(true);
              }}
              style={styles.inputWrapperTouchable}
            >
              <Text
                style={[
                  styles.input,
                  styles.touchableInput,
                  styles.inputWithIcon,
                  { color: value ? "#1F2937" : "#9CA3AF" },
                ]}
              >
                {value || "Select time"}
              </Text>
              <Ionicons name="chevron-down" size={20} color="#6B7280" />
            </TouchableOpacity>
          )}
        </View>
      </View>
    );
  };

  const renderInputField = (
    label: string,
    value: string,
    placeholder: string,
    onPress?: () => void,
    icon?: string,
    isTextInput?: boolean,
    keyboardType?: "default" | "numeric" | "decimal-pad",
    onChangeText?: (text: string) => void
  ) => {
    if (isTextInput) {
      return (
        <View style={styles.inputContainer}>
          <Text style={styles.inputLabel}>{label}</Text>
          <View style={styles.inputWrapper}>
            {icon && (
              <Ionicons
                name={icon as any}
                size={20}
                color="#6B7280"
                style={styles.inputIcon}
              />
            )}
            <TextInput
              style={[styles.input, icon && styles.inputWithIcon]}
              placeholder={placeholder}
              value={value}
              onChangeText={
                onChangeText ||
                ((text) =>
                  setForm({
                    ...form,
                    [label
                      .toLowerCase()
                      .replace(/\s+/g, "")
                      .replace(/[()]/g, "")]: text,
                  }))
              }
              placeholderTextColor="#9CA3AF"
              keyboardType={keyboardType || "default"}
            />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.inputContainer}>
        <Text style={styles.inputLabel}>{label}</Text>
        <TouchableOpacity onPress={onPress} style={styles.inputWrapper}>
          {icon && (
            <Ionicons
              name={icon as any}
              size={20}
              color="#6B7280"
              style={styles.inputIcon}
            />
          )}
          <Text
            style={[
              styles.input,
              styles.touchableInput,
              icon && styles.inputWithIcon,
              { color: value ? "#1F2937" : "#9CA3AF" },
            ]}
          >
            {value || placeholder}
          </Text>
          <Ionicons name="chevron-down" size={20} color="#6B7280" />
        </TouchableOpacity>
      </View>
    );
  };

  const renderStatusPicker = () => {
    if (!showStatusPicker) return null;

    return (
      <View style={styles.locationPickerOverlay}>
        <View style={styles.locationPickerContainer}>
          <View style={styles.locationPickerHeader}>
            <Text style={styles.locationPickerTitle}>Select Status</Text>
            <TouchableOpacity onPress={() => setShowStatusPicker(false)}>
              <Ionicons name="close" size={24} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.locationPickerList}>
            {STATUS_OPTIONS.map((status) => (
              <TouchableOpacity
                key={status.id}
                style={[
                  styles.locationPickerItem,
                  form.status === status.id && styles.selectedStatusType,
                ]}
                onPress={() => handleStatusChange(status.id)}
              >
                <View style={styles.locationPickerItemContent}>
                  <Ionicons
                    name="calendar"
                    size={20}
                    color={form.status === status.id ? "#3B82F6" : "#6B7280"}
                  />
                  <View style={styles.locationPickerItemText}>
                    <Text
                      style={[
                        styles.locationPickerItemName,
                        form.status === status.id && styles.selectedStatusText,
                      ]}
                    >
                      {status.label}
                    </Text>
                  </View>
                </View>
                {form.status === status.id && (
                  <Ionicons name="checkmark-circle" size={20} color="#3B82F6" />
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
    );
  };

  const renderLocationPicker = () => {
    if (!showLocationPicker) return null;

    return (
      <View style={styles.locationPickerOverlay}>
        <View style={styles.locationPickerContainer}>
          <View style={styles.locationPickerHeader}>
            <Text style={styles.locationPickerTitle}>Select Location</Text>
            <TouchableOpacity onPress={() => setShowLocationPicker(false)}>
              <Ionicons name="close" size={24} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.locationPickerList}>
            {PREDEFINED_LOCATIONS.map((location, index) => (
              <TouchableOpacity
                key={location.name}
                style={styles.locationPickerItem}
                onPress={() => selectPredefinedLocation(location)}
              >
                <View style={styles.locationPickerItemContent}>
                  <Ionicons name="location" size={20} color="#3B82F6" />
                  <View style={styles.locationPickerItemText}>
                    <Text style={styles.locationPickerItemName}>
                      {location.name}
                    </Text>
                    <Text style={styles.locationPickerItemCoords}>
                      {location.latitude.toFixed(4)},{" "}
                      {location.longitude.toFixed(4)} • {location.radius}m
                      radius
                    </Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>
    );
  };

  const renderOfficersPicker = () => {
    if (!showOfficersPicker) return null;

    if (officersLoading) {
      return (
        <View style={styles.locationPickerOverlay}>
          <View style={styles.locationPickerContainer}>
            <View style={styles.locationPickerHeader}>
              <Text style={styles.locationPickerTitle}>Select Officers</Text>
              <TouchableOpacity onPress={() => setShowOfficersPicker(false)}>
                <Ionicons name="close" size={24} color="#6B7280" />
              </TouchableOpacity>
            </View>
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="large" color="#3B82F6" />
              <Text style={styles.loadingText}>Loading officers...</Text>
            </View>
          </View>
        </View>
      );
    }

    const toggleOfficer = (officerName: string) => {
      setSelectedOfficers((prev) =>
        prev.includes(officerName)
          ? prev.filter((name) => name !== officerName)
          : [...prev, officerName]
      );
    };

    return (
      <View style={styles.locationPickerOverlay}>
        <View style={styles.locationPickerContainer}>
          <View style={styles.locationPickerHeader}>
            <Text style={styles.locationPickerTitle}>Select Officers</Text>
            <TouchableOpacity onPress={() => setShowOfficersPicker(false)}>
              <Ionicons name="close" size={24} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.locationPickerList}>
            {ssaoOfficers.map((officer, index) => {
              const isSelected = selectedOfficers.includes(officer.name);
              return (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.locationPickerItem,
                    isSelected && styles.selectedStatusType,
                  ]}
                  onPress={() => toggleOfficer(officer.name)}
                >
                  <View style={styles.locationPickerItemContent}>
                    <Ionicons
                      name="person"
                      size={20}
                      color={isSelected ? "#3B82F6" : "#6B7280"}
                    />
                    <View style={styles.locationPickerItemText}>
                      <Text
                        style={[
                          styles.locationPickerItemName,
                          isSelected && styles.selectedStatusText,
                        ]}
                      >
                        {officer.name}
                      </Text>
                      <Text style={styles.locationPickerItemCoords}>
                        {officer.position}
                      </Text>
                    </View>
                  </View>
                  {isSelected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color="#3B82F6"
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    );
  };

  const renderRequiredOfficersPicker = () => {
    if (!showRequiredOfficersPicker) return null;

    const toggleRequiredOfficer = (option: string) => {
      setSelectedRequiredOfficers((prev) =>
        prev.includes(option)
          ? prev.filter((name) => name !== option)
          : [...prev, option]
      );
    };

    return (
      <View style={styles.locationPickerOverlay}>
        <View style={styles.locationPickerContainer}>
          <View style={styles.locationPickerHeader}>
            <Text style={styles.locationPickerTitle}>
              Select Required to Attend
            </Text>
            <TouchableOpacity
              onPress={() => setShowRequiredOfficersPicker(false)}
            >
              <Ionicons name="close" size={24} color="#6B7280" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.locationPickerList}>
            {REQUIRED_TO_ATTEND_OPTIONS.map((option) => {
              const isSelected = selectedRequiredOfficers.includes(option);
              return (
                <TouchableOpacity
                  key={option}
                  style={[
                    styles.locationPickerItem,
                    isSelected && styles.selectedStatusType,
                  ]}
                  onPress={() => toggleRequiredOfficer(option)}
                >
                  <View style={styles.locationPickerItemContent}>
                    <Ionicons
                      name="school"
                      size={20}
                      color={isSelected ? "#3B82F6" : "#6B7280"}
                    />
                    <View style={styles.locationPickerItemText}>
                      <Text
                        style={[
                          styles.locationPickerItemName,
                          isSelected && styles.selectedStatusText,
                        ]}
                      >
                        {option}
                      </Text>
                    </View>
                  </View>
                  {isSelected && (
                    <Ionicons
                      name="checkmark-circle"
                      size={20}
                      color="#3B82F6"
                    />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </View>
    );
  };

  const selectedStatus = STATUS_OPTIONS.find(
    (option) => option.id === form.status
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor="#FFFFFF"
        translucent={false}
      />
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backButton}
          >
            <Ionicons name="arrow-back" size={24} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>
            {isEdit ? "Edit Event" : "Create Event"}
          </Text>
          <View style={styles.headerSpacer} />
        </View>

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.formContainer}>
            {/* Event Title */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Event Title</Text>
              <View style={styles.inputWrapper}>
                <Ionicons
                  name="calendar-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, styles.inputWithIcon]}
                  placeholder="Enter event title"
                  value={form.title}
                  onChangeText={(text) => setForm({ ...form, title: text })}
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            </View>

            {/* Event Date */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Event Date</Text>
              <View style={styles.inputWrapper}>
                <Ionicons
                  name="calendar"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />

                {Platform.OS === "web" ? (
                  // Web: Use native HTML date input
                  <View style={{ flex: 1 }}>
                    <input
                      type="date"
                      value={form.date}
                      onChange={(e) =>
                        setForm({ ...form, date: e.target.value })
                      }
                      style={{
                        width: "100%",
                        border: "none",
                        backgroundColor: "transparent",
                        fontSize: 16,
                        color: form.date ? "#1F2937" : "#9CA3AF",
                        paddingTop: 16,
                        paddingBottom: 16,
                        outline: "none",
                      }}
                    />
                  </View>
                ) : (
                  // Mobile: Touchable opens the DateTimePickerModal
                  <TouchableOpacity
                    onPress={() => {
                      setPickerType("date");
                      setShowPicker(true);
                    }}
                    style={styles.inputWrapperTouchable}
                  >
                    <Text
                      style={[
                        styles.input,
                        styles.touchableInput,
                        styles.inputWithIcon,
                        { color: form.date ? "#1F2937" : "#9CA3AF" },
                      ]}
                    >
                      {form.date || "Select date"}
                    </Text>
                    <Ionicons name="chevron-down" size={20} color="#6B7280" />
                  </TouchableOpacity>
                )}
              </View>
            </View>

            {/* Status */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Status</Text>
              <TouchableOpacity
                onPress={() => setShowStatusPicker(true)}
                style={styles.inputWrapper}
              >
                <Ionicons
                  name="list-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <Text
                  style={[
                    styles.input,
                    styles.touchableInput,
                    styles.inputWithIcon,
                    { color: "#1F2937" },
                  ]}
                >
                  {selectedStatus?.label || "Select status"}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {/* Morning Schedule */}
            {selectedStatus?.morningSchedule && (
              <View style={styles.sectionContainer}>
                <Text style={styles.sectionTitle}>Morning Schedule</Text>

                <Text style={styles.sectionSubtitle}>Attendance Time In</Text>
                <View style={styles.timeRow}>
                  {renderTimeField(
                    "Start",
                    form.morningAttendanceInStart,
                    "morningAttendanceInStart",
                    true
                  )}
                  {renderTimeField(
                    "End",
                    form.morningAttendanceInEnd,
                    "morningAttendanceInEnd",
                    true
                  )}
                </View>

                <Text style={styles.sectionSubtitle}>Attendance Time Out</Text>
                <View style={styles.timeRow}>
                  {renderTimeField(
                    "Start",
                    form.morningAttendanceOutStart,
                    "morningAttendanceOutStart",
                    true
                  )}
                  {renderTimeField(
                    "End",
                    form.morningAttendanceOutEnd,
                    "morningAttendanceOutEnd",
                    true
                  )}
                </View>
              </View>
            )}

            {/* Afternoon Schedule */}
            {selectedStatus?.afternoonSchedule && (
              <View style={styles.sectionContainer}>
                <Text style={styles.sectionTitle}>Afternoon Schedule</Text>

                <Text style={styles.sectionSubtitle}>Attendance Time In</Text>
                <View style={styles.timeRow}>
                  {renderTimeField(
                    "Start",
                    form.afternoonAttendanceInStart,
                    "afternoonAttendanceInStart",
                    true
                  )}
                  {renderTimeField(
                    "End",
                    form.afternoonAttendanceInEnd,
                    "afternoonAttendanceInEnd",
                    true
                  )}
                </View>

                <Text style={styles.sectionSubtitle}>Attendance Time Out</Text>
                <View style={styles.timeRow}>
                  {renderTimeField(
                    "Start",
                    form.afternoonAttendanceOutStart,
                    "afternoonAttendanceOutStart",
                    true
                  )}
                  {renderTimeField(
                    "End",
                    form.afternoonAttendanceOutEnd,
                    "afternoonAttendanceOutEnd",
                    true
                  )}
                </View>
              </View>
            )}

            {/* Venue */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Venue / Location</Text>
              <View style={styles.inputWrapper}>
                <Ionicons
                  name="location-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <TextInput
                  style={[styles.input, styles.inputWithIcon]}
                  placeholder="Enter venue or location"
                  value={form.place}
                  onChangeText={(text) => setForm({ ...form, place: text })}
                  placeholderTextColor="#9CA3AF"
                />
              </View>
            </View>

            {/* Assigned Officers */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Assigned Officers</Text>
              <TouchableOpacity
                onPress={() => setShowOfficersPicker(true)}
                style={styles.inputWrapper}
              >
                <Ionicons
                  name="people-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <Text
                  style={[
                    styles.input,
                    styles.touchableInput,
                    styles.inputWithIcon,
                    {
                      color:
                        selectedOfficers.length > 0 ? "#1F2937" : "#9CA3AF",
                    },
                  ]}
                >
                  {selectedOfficers.length > 0
                    ? selectedOfficers.join(", ")
                    : "Select officers"}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {/* Required to Attend */}
            <View style={styles.inputContainer}>
              <Text style={styles.inputLabel}>Required to Attend</Text>
              <TouchableOpacity
                onPress={() => setShowRequiredOfficersPicker(true)}
                style={styles.inputWrapper}
              >
                <Ionicons
                  name="people-circle-outline"
                  size={20}
                  color="#6B7280"
                  style={styles.inputIcon}
                />
                <Text
                  style={[
                    styles.input,
                    styles.touchableInput,
                    styles.inputWithIcon,
                    {
                      color:
                        selectedRequiredOfficers.length > 0
                          ? "#1F2937"
                          : "#9CA3AF",
                    },
                  ]}
                >
                  {selectedRequiredOfficers.length > 0
                    ? selectedRequiredOfficers.join(", ")
                    : "Select required officers"}
                </Text>
                <Ionicons name="chevron-down" size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            {/* Location Coordinates Section */}
            <View style={styles.sectionContainer}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Location Coordinates</Text>
                <View style={styles.locationButtonGroup}>
                  <TouchableOpacity
                    onPress={() => setShowLocationPicker(true)}
                    style={[
                      styles.locationButton,
                      styles.locationButtonSecondary,
                    ]}
                  >
                    <Ionicons name="list" size={16} color="#6B7280" />
                    <Text
                      style={[styles.locationButtonText, { color: "#6B7280" }]}
                    >
                      Presets
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={getCurrentLocation}
                    style={styles.locationButton}
                    disabled={gettingLocation}
                  >
                    {gettingLocation ? (
                      <ActivityIndicator size="small" color="#3B82F6" />
                    ) : (
                      <Ionicons name="location" size={16} color="#3B82F6" />
                    )}
                    <Text style={styles.locationButtonText}>
                      {gettingLocation ? "Getting..." : "Current"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={styles.sectionSubtitle}>
                Set coordinates to enable location-based attendance verification
              </Text>

              <View style={styles.timeRow}>
                <View style={styles.timeInputHalf}>
                  {renderInputField(
                    "Latitude",
                    form.latitude,
                    "e.g., 9.9981",
                    undefined,
                    "navigate",
                    true,
                    "decimal-pad",
                    (text) => setForm({ ...form, latitude: text })
                  )}
                </View>
                <View style={styles.timeInputHalf}>
                  {renderInputField(
                    "Longitude",
                    form.longitude,
                    "e.g., 122.8147",
                    undefined,
                    "navigate",
                    true,
                    "decimal-pad",
                    (text) => setForm({ ...form, longitude: text })
                  )}
                </View>
              </View>

              {/* Radius */}
              <View style={styles.inputContainer}>
                <Text style={styles.inputLabel}>Allowed Radius (meters)</Text>
                <View style={styles.inputWrapper}>
                  <Ionicons
                    name="radio-button-on"
                    size={20}
                    color="#6B7280"
                    style={styles.inputIcon}
                  />
                  <TextInput
                    style={[styles.input, styles.inputWithIcon]}
                    placeholder="100"
                    value={form.radius}
                    onChangeText={(text) => setForm({ ...form, radius: text })}
                    placeholderTextColor="#9CA3AF"
                    keyboardType="numeric"
                  />
                </View>
                <Text style={styles.helperText}>
                  Students must be within this distance to time in/out
                </Text>
              </View>

              {/* Location Preview */}
              {form.latitude &&
                form.longitude &&
                validateCoordinates(form.latitude, form.longitude) && (
                  <View style={styles.locationPreview}>
                    <View style={styles.locationPreviewHeader}>
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color="#10B981"
                      />
                      <Text style={styles.locationPreviewTitle}>
                        Location Set
                      </Text>
                    </View>
                    <Text style={styles.locationPreviewText}>
                      Coordinates: {Number.parseFloat(form.latitude).toFixed(6)}
                      , {Number.parseFloat(form.longitude).toFixed(6)}
                    </Text>
                    <Text style={styles.locationPreviewText}>
                      Radius: {form.radius}m • Location verification enabled
                    </Text>
                  </View>
                )}
            </View>
          </View>
        </ScrollView>

        {/* Action Buttons */}
        <View style={styles.actionContainer}>
          <Pressable
            style={({ pressed }) => [
              styles.button,
              styles.primaryButton,
              pressed && styles.buttonPressed,
              isLoading && styles.buttonDisabled,
            ]}
            onPress={handleSave}
            disabled={isLoading}
          >
            {({ pressed }) => (
              <>
                {isLoading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Ionicons
                      name={isEdit ? "checkmark" : "add"}
                      size={20}
                      color="#FFFFFF"
                      style={styles.buttonIcon}
                    />
                    <Text style={styles.buttonText}>
                      {isEdit ? "Update" : "Create Event"}
                    </Text>
                  </>
                )}
              </>
            )}
          </Pressable>
          {isEdit && (
            <Pressable
              style={({ pressed }) => [
                styles.button,
                styles.secondaryButton,
                pressed && styles.secondaryButtonPressed,
              ]}
              onPress={() => {
                resetForm();
                navigation.goBack();
              }}
            >
              {({ pressed }) => (
                <>
                  <Ionicons
                    name="close"
                    size={20}
                    color="#6B7280"
                    style={styles.buttonIcon}
                  />
                  <Text style={styles.secondaryButtonText}>Cancel</Text>
                </>
              )}
            </Pressable>
          )}
        </View>

        {Platform.OS !== "web" && (
          <DateTimePickerModal
            isVisible={showPicker}
            mode={pickerType === "date" ? "date" : "time"}
            onConfirm={handleConfirm}
            onCancel={() => setShowPicker(false)}
            is24Hour={false}
            display={Platform.OS === "ios" ? "spinner" : "default"}
            themeVariant="light"
            textColor="#000"
          />
        )}

        {renderStatusPicker()}
        {renderLocationPicker()}
        {renderOfficersPicker()}
        {renderRequiredOfficersPicker()}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  container: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 2,
      },
      android: {
        elevation: 2,
      },
    }),
  },
  backButton: {
    padding: 8,
    marginLeft: -8,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#1F2937",
    flex: 1,
    textAlign: "center",
  },
  headerSpacer: {
    width: 40,
  },
  scrollContent: {
    flexGrow: 1,
  },
  formContainer: {
    padding: 20,
  },
  inputContainer: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    backgroundColor: "#F9FAFB",
    minHeight: 52,
    paddingHorizontal: 16,
  },
  inputWrapperTouchable: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 52,
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    fontSize: 16,
    color: "#1F2937",
    paddingVertical: Platform.OS === "ios" ? 16 : 12,
  },
  inputWithIcon: {
    paddingLeft: 0,
  },
  touchableInput: {
    paddingVertical: 16,
  },
  sectionContainer: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#1F2937",
    marginBottom: 16,
  },
  sectionSubtitle: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginBottom: 12,
    marginTop: 16,
  },
  locationButtonGroup: {
    flexDirection: "row",
    gap: 8,
  },
  locationButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EBF4FF",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  locationButtonSecondary: {
    backgroundColor: "#F3F4F6",
  },
  locationButtonText: {
    fontSize: 14,
    color: "#3B82F6",
    marginLeft: 4,
    fontWeight: Platform.OS === "ios" ? "500" : "400",
  },
  timeRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  timeInputHalf: {
    flex: 1,
    marginBottom: 0,
  },
  helperText: {
    fontSize: 12,
    color: "#6B7280",
    marginTop: 4,
    lineHeight: 16,
  },
  locationPreview: {
    backgroundColor: "#F0FDF4",
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
    borderWidth: 1,
    borderColor: "#BBF7D0",
  },
  locationPreviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  locationPreviewTitle: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#10B981",
    marginLeft: 8,
  },
  locationPreviewText: {
    fontSize: 14,
    color: "#059669",
    lineHeight: 20,
  },
  locationPickerOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 1000,
  },
  locationPickerContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    margin: 20,
    maxHeight: "70%",
    width: "90%",
  },
  locationPickerHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  locationPickerTitle: {
    fontSize: 18,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#1F2937",
  },
  locationPickerList: {
    maxHeight: 300,
  },
  locationPickerItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#F3F4F6",
  },
  selectedStatusType: {
    backgroundColor: "#EBF4FF",
    borderLeftWidth: 4,
    borderLeftColor: "#3B82F6",
  },
  locationPickerItemContent: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  locationPickerItemText: {
    marginLeft: 12,
    flex: 1,
  },
  locationPickerItemName: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "500" : "400",
    color: "#1F2937",
  },
  selectedStatusText: {
    color: "#3B82F6",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  locationPickerItemCoords: {
    fontSize: 14,
    color: "#6B7280",
    marginTop: 2,
  },
  categoryHeader: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginTop: 16,
    marginBottom: 8,
    marginLeft: 16,
  },
  actionContainer: {
    padding: 20,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
    backgroundColor: "#FFFFFF",
  },
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    borderRadius: 12,
    marginBottom: 12,
    minHeight: 52,
  },
  primaryButton: {
    backgroundColor: "#3B82F6",
    ...Platform.select({
      ios: {
        shadowColor: "#3B82F6",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  secondaryButton: {
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#D1D5DB",
  },
  buttonIcon: {
    marginRight: 8,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#6B7280",
  },
  buttonPressed: {
    opacity: 0.8,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  secondaryButtonPressed: {
    backgroundColor: "#E5E7EB",
  },
  loadingContainer: {
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  loadingText: {
    fontSize: 16,
    color: "#6B7280",
    marginTop: 10,
  },
  webTimeInputContainer: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  dropdownIcon: {
    position: "absolute",
    right: 0,
  },
});

export default CreateEventScreen;
