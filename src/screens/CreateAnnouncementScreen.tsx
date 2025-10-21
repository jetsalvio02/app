"use client"

import { Ionicons } from "@expo/vector-icons"
import DateTimePicker from "@react-native-community/datetimepicker"
import { useNavigation, useRoute } from "@react-navigation/native"
import { format } from "date-fns"
import { addDoc, collection, doc, updateDoc } from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from "../../hooks/useAuth"
import { db } from "../../src/firebase/config"
import type { Announcement } from "../navigation/types"

const CreateAnnouncementScreen = () => {
  const navigation = useNavigation<any>()
  const route = useRoute<any>()
  const { user } = useAuth()

  const isEdit = route.params?.isEdit || false
  const existingAnnouncement = route.params?.announcement as Announcement | undefined

  const [loading, setLoading] = useState(false)

  // Form fields
  const [title, setTitle] = useState("")
  const [date, setDate] = useState(new Date())
  const [description, setDescription] = useState("")
  const [reminders, setReminders] = useState("")

  // Date picker state
  const [showDatePicker, setShowDatePicker] = useState(false)

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin"

  useEffect(() => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to create announcements.")
      navigation.goBack()
      return
    }

    if (isEdit && existingAnnouncement) {
      setTitle(existingAnnouncement.title)
      setDate(new Date(existingAnnouncement.date))
      setDescription(existingAnnouncement.description)
      setReminders(existingAnnouncement.reminders || "")

    }
  }, [isAdmin, isEdit, existingAnnouncement])

  const handleSave = async () => {
    if (!title.trim()) {
      Alert.alert("Validation Error", "Please enter a title for the announcement.")
      return
    }

    if (!description.trim()) {
      Alert.alert("Validation Error", "Please enter a description for the announcement.")
      return
    }

    try {
      setLoading(true)

      const announcementData = {
        title: title.trim(),
        date: format(date, "yyyy-MM-dd"),
        description: description.trim(),
        reminders: reminders.trim() || undefined,
      }

      if (isEdit && existingAnnouncement) {
        await updateDoc(doc(db, "announcements", existingAnnouncement.id), announcementData)
        Alert.alert("Success", "Announcement updated successfully!")
      } else {
        await addDoc(collection(db, "announcements"), announcementData)
        Alert.alert("Success", "Announcement created successfully!")
      }

      navigation.goBack()
    } catch (error) {
      console.error("Error saving announcement:", error)
      Alert.alert("Error", "Failed to save announcement. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const onDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false)
    if (selectedDate) {
      setDate(selectedDate)
    }
  }

  // Removed unused time picker handlers as startTime and endTime are removed

  if (!isAdmin) {
    return null
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="dark-content" backgroundColor="#EBF4FF" translucent={false} />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color="#3B82F6" />
        </TouchableOpacity>
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>
            {isEdit ? "Edit Announcement" : "Create Announcement"}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isEdit ? "Update announcement details" : "Create a new announcement for events"}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          style={styles.scrollView}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Title Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Title *</Text>
            <TextInput
              style={styles.textInput}
              value={title}
              onChangeText={setTitle}
              placeholder="Enter announcement title"
              placeholderTextColor="#9CA3AF"
              maxLength={100}
            />
          </View>

          {/* Date Picker */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Date *</Text>
            <TouchableOpacity style={styles.dateTimeButton} onPress={() => setShowDatePicker(true)}>
              <Text style={styles.dateTimeText}>{format(date, "MMM dd, yyyy")}</Text>
              <Ionicons name="calendar-outline" size={20} color="#3B82F6" />
            </TouchableOpacity>
            {showDatePicker && (
              <DateTimePicker
                value={date}
                mode="date"
                display="default"
                onChange={onDateChange}
                minimumDate={new Date()}
              />
            )}
          </View>



          {/* Description Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Description *</Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              value={description}
              onChangeText={setDescription}
              placeholder="Enter announcement description"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={4}
              textAlignVertical="top"
              maxLength={500}
            />
          </View>

          {/* Reminders Input */}
          <View style={styles.inputGroup}>
            <Text style={styles.label}>Reminders (Optional)</Text>
            <TextInput
              style={[styles.textInput, styles.multilineInput]}
              value={reminders}
              onChangeText={setReminders}
              placeholder="Enter any reminders or additional notes"
              placeholderTextColor="#9CA3AF"
              multiline
              numberOfLines={3}
              textAlignVertical="top"
              maxLength={300}
            />
          </View>
        </ScrollView>

        {/* Save Button */}
        <View style={styles.buttonContainer}>
          <TouchableOpacity
            style={[styles.saveButton, loading && styles.disabledButton]}
            onPress={handleSave}
            disabled={loading}
            activeOpacity={0.7}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="checkmark" size={20} color="#FFFFFF" />
                <Text style={styles.saveButtonText}>
                  {isEdit ? "Update Announcement" : "Create Announcement"}
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#EBF4FF",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 20,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#F3F4F6",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 16,
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: "#6B7280",
    lineHeight: 20,
  },
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#374151",
    marginBottom: 8,
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: "#1F2937",
    backgroundColor: "#FFFFFF",
  },
  multilineInput: {
    minHeight: 80,
    textAlignVertical: "top",
  },
  dateTimeButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
  },
  dateTimeText: {
    fontSize: 16,
    color: "#1F2937",
  },


  buttonContainer: {
    padding: 20,
    backgroundColor: "#FFFFFF",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5E7EB",
  },
  saveButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3B82F6",
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: 12,
  },
  disabledButton: {
    opacity: 0.6,
  },
  saveButtonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
    marginLeft: 8,
  },
})

export default CreateAnnouncementScreen
