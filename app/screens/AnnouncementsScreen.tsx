"use client"

import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import type { NativeStackNavigationProp } from "@react-navigation/native-stack"
import { collection, deleteDoc, doc, onSnapshot, orderBy, query } from "firebase/firestore"
import { useEffect, useState } from "react"
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  FlatList,
  Image,
  Platform,
  RefreshControl,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from "../../hooks/useAuth"
import { db } from "../../src/firebase/config"
import type { Announcement, DrawerStackParamList } from "../navigation/types"

const { width } = Dimensions.get('window')

type NavigationProp = NativeStackNavigationProp<DrawerStackParamList>

const AnnouncementsScreen = () => {
  const navigation = useNavigation<NavigationProp>()
  const { user } = useAuth()

  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  // Check if user is admin
  const isAdmin = user?.isAdmin || user?.role === "admin"

  useEffect(() => {
    const q = query(collection(db, "announcements"), orderBy("date", "desc"))
    const unsubscribe = onSnapshot(q, (querySnapshot) => {
      const announcementsData: Announcement[] = []
      querySnapshot.forEach((doc) => {
        announcementsData.push({
          id: doc.id,
          ...doc.data(),
        } as Announcement)
      })
      setAnnouncements(announcementsData)
      setLoading(false)
      setRefreshing(false)
    })

    return () => unsubscribe()
  }, [])

  const onRefresh = () => {
    setRefreshing(true)
  }

  const handleCreateAnnouncement = () => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to create announcements.")
      return
    }
    navigation.navigate("CreateAnnouncement", {})
  }

  const handleEditAnnouncement = (announcement: Announcement) => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to edit announcements.")
      return
    }
    navigation.navigate("CreateAnnouncement", { isEdit: true, announcement })
  }

  const handleDeleteAnnouncement = async (announcementId: string) => {
    if (!isAdmin) {
      Alert.alert("Access Denied", "You don't have permission to delete announcements.")
      return
    }

    Alert.alert(
      "Delete Announcement",
      "Are you sure you want to delete this announcement?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteDoc(doc(db, "announcements", announcementId))
              Alert.alert("Success", "Announcement deleted successfully!")
            } catch (error) {
              console.error("Error deleting announcement:", error)
              Alert.alert("Error", "Failed to delete announcement. Please try again.")
            }
          },
        },
      ],
      { cancelable: true },
    )
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    })
  }

  const renderAnnouncement = ({ item }: { item: Announcement }) => (
    <View style={styles.announcementCard}>
      {item.imageUrl && (
        <View style={styles.imageContainer}>
          <Image 
            source={{ uri: item.imageUrl }} 
            style={styles.announcementImage}
            resizeMode="cover"
          />
          <View style={styles.imageOverlay} />
        </View>
      )}
      
      <View style={styles.announcementContent}>
        <View style={styles.headerRow}>
          <View style={styles.dateTimeContainer}>
            <View style={styles.dateChip}>
              <Ionicons name="calendar-outline" size={14} color="#3B82F6" />
              <Text style={styles.announcementDate}>{formatDate(item.date)}</Text>
            </View>
            {item.time && (
              <View style={styles.timeChip}>
                <Ionicons name="time-outline" size={14} color="#6B7280" />
                <Text style={styles.announcementTime}>{item.time}</Text>
              </View>
            )}
          </View>
        </View>

        <Text style={styles.announcementTitle}>{item.title}</Text>
        
        <Text style={styles.announcementDescription} numberOfLines={4}>
          {item.description}
        </Text>

        {item.reminders && (
          <View style={styles.reminderContainer}>
            <Ionicons name="alert-circle" size={16} color="#F59E0B" />
            <Text style={styles.announcementReminders}>{item.reminders}</Text>
          </View>
        )}
      </View>

      {isAdmin && (
        <View style={styles.adminActions}>
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => handleEditAnnouncement(item)}
            activeOpacity={0.7}
          >
            <Ionicons name="pencil" size={18} color="#3B82F6" />
            <Text style={styles.actionButtonText}>Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.deleteButton}
            onPress={() => handleDeleteAnnouncement(item.id)}
            activeOpacity={0.7}
          >
            <Ionicons name="trash-outline" size={18} color="#EF4444" />
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  )

  if (loading) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" translucent={false} />
        <View style={styles.loadingContainer}>
          <View style={styles.loadingContent}>
            <ActivityIndicator size="large" color="#3B82F6" />
            <Text style={styles.loadingText}>Loading announcements...</Text>
          </View>
        </View>
      </SafeAreaView>
    )
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" translucent={false} />

      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerContent}>
          <View style={styles.titleRow}>
            <Ionicons name="megaphone" size={28} color="#3B82F6" />
            <Text style={styles.headerTitle}>Announcements</Text>
          </View>
          <Text style={styles.headerSubtitle}>Stay updated with the latest events and news</Text>
        </View>
        {isAdmin && (
          <TouchableOpacity 
            style={styles.addButton} 
            onPress={handleCreateAnnouncement} 
            activeOpacity={0.8}
          >
            <Ionicons name="add" size={24} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>

      {/* Announcements List */}
      {announcements.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.emptyIconContainer}>
            <Ionicons name="megaphone-outline" size={80} color="#CBD5E1" />
          </View>
          <Text style={styles.emptyTitle}>No Announcements Yet</Text>
          <Text style={styles.emptySubtitle}>
            {isAdmin 
              ? "Create your first announcement to keep everyone informed" 
              : "Check back later for updates and important information"}
          </Text>
          {isAdmin && (
            <TouchableOpacity 
              style={styles.createFirstButton} 
              onPress={handleCreateAnnouncement} 
              activeOpacity={0.8}
            >
              <Ionicons name="add-circle-outline" size={20} color="#FFFFFF" />
              <Text style={styles.createFirstButtonText}>Create Announcement</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={announcements}
          renderItem={renderAnnouncement}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={["#3B82F6"]}
              tintColor="#3B82F6"
            />
          }
        />
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 8,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  headerContent: {
    flex: 1,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 6,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#0F172A",
    marginLeft: 10,
  },
  headerSubtitle: {
    fontSize: 14,
    color: "#64748B",
    lineHeight: 20,
    marginLeft: 38,
  },
  addButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#3B82F6",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 6,
      },
    }),
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8FAFC",
  },
  loadingContent: {
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
    color: "#64748B",
    fontWeight: "500",
  },
  emptyContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 40,
  },
  emptyIconContainer: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
  },
  emptyTitle: {
    fontSize: 22,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#1E293B",
    marginBottom: 12,
    textAlign: "center",
  },
  emptySubtitle: {
    fontSize: 15,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 32,
  },
  createFirstButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#3B82F6",
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    ...Platform.select({
      ios: {
        shadowColor: "#3B82F6",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  createFirstButtonText: {
    fontSize: 16,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#FFFFFF",
    marginLeft: 8,
  },
  listContent: {
    padding: 16,
    paddingBottom: 24,
  },
  announcementCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    marginBottom: 16,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 12,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  imageContainer: {
    width: "100%",
    height: 200,
    position: "relative",
  },
  announcementImage: {
    width: "100%",
    height: "100%",
  },
  imageOverlay: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: "rgba(0, 0, 0, 0.1)",
  },
  announcementContent: {
    padding: 16,
  },
  headerRow: {
    marginBottom: 12,
  },
  dateTimeContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  dateChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  timeChip: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F1F5F9",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
  },
  announcementDate: {
    fontSize: 13,
    color: "#3B82F6",
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
  },
  announcementTime: {
    fontSize: 13,
    color: "#64748B",
    fontWeight: "500",
  },
  announcementTitle: {
    fontSize: 20,
    fontWeight: Platform.OS === "ios" ? "700" : "bold",
    color: "#0F172A",
    marginBottom: 10,
    lineHeight: 28,
  },
  announcementDescription: {
    fontSize: 15,
    color: "#475569",
    lineHeight: 24,
    marginBottom: 12,
  },
  reminderContainer: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#FFFBEB",
    padding: 12,
    borderRadius: 10,
    borderLeftWidth: 3,
    borderLeftColor: "#F59E0B",
    gap: 8,
  },
  announcementReminders: {
    flex: 1,
    fontSize: 14,
    color: "#92400E",
    lineHeight: 20,
    fontWeight: "500",
  },
  adminActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    padding: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 10,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#EFF6FF",
    gap: 6,
  },
  deleteButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: "#FEF2F2",
    gap: 6,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#3B82F6",
  },
  deleteButtonText: {
    fontSize: 14,
    fontWeight: Platform.OS === "ios" ? "600" : "bold",
    color: "#EF4444",
  },
})

export default AnnouncementsScreen