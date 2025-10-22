"use client"

import { Ionicons } from "@expo/vector-icons"
import { useState } from "react"
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  Modal,
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native"
import { SafeAreaView } from "react-native-safe-area-context"
import { useAuth } from "../../hooks/useAuth"
import { type SSAOOfficer, useSSAOfficers } from "../../hooks/useSSAOfficers"
import { getCurrentAcademicYear } from "../../utils/academicYear"

// import ssaoLogo from '../../assets/images/ssao.png';

const { width, height } = Dimensions.get("window")
const isIOS = Platform.OS === "ios"
const isWeb = Platform.OS === "web"
const isTablet = width >= 768
const isSmallScreen = width < 375

interface Officer {
  id: string
  position: string
  name: string
  icon: string
}

const SSAOScreen = () => {
  const [selectedAcademicYear, setSelectedAcademicYear] = useState<string>(getCurrentAcademicYear().label)
  const [modalVisible, setModalVisible] = useState(false)
  const [editingOfficer, setEditingOfficer] = useState<SSAOOfficer | null>(null)
  const [formData, setFormData] = useState({
    position: "",
    name: "",
    icon: "star",
    academicYear: getCurrentAcademicYear().label,
  })

  const { user } = useAuth()
  const { officers, loading, error, addOfficer, updateOfficer, deleteOfficer } = useSSAOfficers(selectedAcademicYear)

  const handleAddOfficer = () => {
    setEditingOfficer(null)
    setFormData({
      position: "",
      name: "",
      icon: "star",
      academicYear: selectedAcademicYear,
    })
    setModalVisible(true)
  }

  const handleEditOfficer = (officer: SSAOOfficer) => {
    setEditingOfficer(officer)
    setFormData({
      position: officer.position,
      name: officer.name,
      icon: officer.icon,
      academicYear: officer.academicYear,
    })
    setModalVisible(true)
  }

  const handleDeleteOfficer = (officer: SSAOOfficer) => {
    const confirmDelete = () => {
      deleteOfficer(officer.id).catch((error) => {
        if (isWeb) {
          alert("Failed to delete officer")
        } else {
          Alert.alert("Error", "Failed to delete officer")
        }
      })
    }

    if (isWeb) {
      if (window.confirm(`Are you sure you want to delete ${officer.position}?`)) {
        confirmDelete()
      }
    } else {
      Alert.alert("Delete Officer", `Are you sure you want to delete ${officer.position}?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: confirmDelete,
        },
      ])
    }
  }

  const handleSaveOfficer = async () => {
    if (!formData.position.trim() || !formData.name.trim()) {
      Alert.alert("Error", "Please fill in all required fields")
      return
    }

    try {
      if (editingOfficer) {
        await updateOfficer(editingOfficer.id, formData)
      } else {
        await addOfficer(formData)
      }
      setModalVisible(false)
    } catch (error) {
      Alert.alert("Error", "Failed to save officer")
    }
  }

  const renderHeader = () => (
    <View style={styles.headerContainer}>
      <View style={styles.headerTop}>
        <View style={styles.logoContainer}>
          <Image
            // source={ssaoLogo}
            style={styles.logo}
          />
        </View>
        {user?.isAdmin && (
          <TouchableOpacity style={styles.addButton} onPress={handleAddOfficer} activeOpacity={0.7}>
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.headerTextContainer}>
        <Text style={styles.title}>SSAO Officers</Text>
        <Text style={styles.subtitle}>School Year {selectedAcademicYear || getCurrentAcademicYear().label}</Text>
        <View style={styles.badgeContainer}>
          <Ionicons name="people-outline" size={14} color="#2563EB" />
          <Text style={styles.badgeText}>{officers.length} Officers</Text>
        </View>
      </View>
    </View>
  )

  const renderOfficerCard = ({ item }: { item: SSAOOfficer }) => (
    <View style={styles.card}>
      <View style={styles.cardContent}>
        <View style={styles.cardLeft}>
          <View style={styles.iconContainer}>
            <Ionicons name={item.icon as any} size={22} color="#2563EB" />
          </View>
          <View style={styles.textContainer}>
            <Text style={styles.position}>{item.position}</Text>
            <Text style={styles.name} numberOfLines={2}>
              {item.name}
            </Text>
          </View>
        </View>
        {user?.isAdmin && (
          <View style={styles.cardRight}>
            <TouchableOpacity style={styles.actionButton} onPress={() => handleEditOfficer(item)} activeOpacity={0.6}>
              <Ionicons name="create-outline" size={20} color="#2563EB" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.actionButton, styles.deleteButton]}
              onPress={() => handleDeleteOfficer(item)}
              activeOpacity={0.6}
            >
              <Ionicons name="trash-outline" size={20} color="#DC2626" />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  )

  const renderItem = ({ item }: { item: SSAOOfficer }) => renderOfficerCard({ item })

  const renderFooter = () => (
    <View style={styles.footer}>
      <View style={styles.footerDivider} />
      <Text style={styles.footerText}>Supreme Students Affairs Organization</Text>
      <Text style={styles.footerSubtext}>Kabankalan Catholic College Inc.</Text>
    </View>
  )

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFFFFF" />

      {loading ? (
        <View style={styles.centerContainer}>
          <View style={styles.loadingSpinner}>
            <Ionicons name="hourglass-outline" size={32} color="#2563EB" />
          </View>
          <Text style={styles.centerText}>Loading officers...</Text>
        </View>
      ) : error ? (
        <View style={styles.centerContainer}>
          <View style={styles.errorIcon}>
            <Ionicons name="alert-circle-outline" size={48} color="#DC2626" />
          </View>
          <Text style={styles.centerTitle}>Something went wrong</Text>
          <Text style={styles.centerSubtext}>{error}</Text>
        </View>
      ) : officers.length === 0 ? (
        <View style={styles.centerContainer}>
          <View style={styles.emptyIcon}>
            <Ionicons name="people-outline" size={56} color="#94A3B8" />
          </View>
          <Text style={styles.centerTitle}>No Officers Yet</Text>
          <Text style={styles.centerSubtext}>There are no SSAO officers for the current academic year.</Text>
          {user?.isAdmin && (
            <TouchableOpacity style={styles.primaryButton} onPress={handleAddOfficer} activeOpacity={0.8}>
              <Ionicons name="add" size={20} color="#FFFFFF" />
              <Text style={styles.primaryButtonText}>Add First Officer</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : (
        <FlatList
          data={officers}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContainer}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={renderHeader}
          ListFooterComponent={renderFooter}
        />
      )}

      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={styles.modalContainer} edges={["top"]}>
          <View style={styles.modalHeader}>
            <TouchableOpacity
              onPress={() => setModalVisible(false)}
              style={styles.modalCloseButton}
              activeOpacity={0.6}
            >
              <Ionicons name="close" size={24} color="#64748B" />
            </TouchableOpacity>
            <Text style={styles.modalTitle}>{editingOfficer ? "Edit Officer" : "Add Officer"}</Text>
            <TouchableOpacity onPress={handleSaveOfficer} style={styles.modalSaveButton} activeOpacity={0.8}>
              <Text style={styles.modalSaveButtonText}>Save</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalContent} showsVerticalScrollIndicator={false}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Position *</Text>
              <TextInput
                style={styles.input}
                value={formData.position}
                onChangeText={(text) => setFormData({ ...formData, position: text })}
                placeholder="e.g., President, Vice President"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Name *</Text>
              <TextInput
                style={styles.input}
                value={formData.name}
                onChangeText={(text) => setFormData({ ...formData, name: text })}
                placeholder="Enter full name"
                placeholderTextColor="#94A3B8"
              />
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Icon</Text>
              <TextInput
                style={styles.input}
                value={formData.icon}
                onChangeText={(text) => setFormData({ ...formData, icon: text })}
                placeholder="e.g., star, trophy, ribbon"
                placeholderTextColor="#94A3B8"
              />
              <Text style={styles.inputHint}>Use Ionicons name (star, trophy, ribbon, medal, etc.)</Text>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  listContainer: {
    paddingHorizontal: 16,
    paddingBottom: 32,
  },
  headerContainer: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    marginTop: 16,
    marginBottom: 20,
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
  headerTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  logoContainer: {
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
      },
      android: {
        elevation: 3,
      },
    }),
  },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 12,
    backgroundColor: "#E0E7FF",
  },
  headerTextContainer: {
    gap: 6,
  },
  title: {
    fontSize: 26,
    fontWeight: "700",
    color: "#0F172A",
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 15,
    color: "#64748B",
    fontWeight: "400",
  },
  badgeContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    alignSelf: "flex-start",
    marginTop: 2,
  },
  badgeText: {
    fontSize: 13,
    color: "#2563EB",
    marginLeft: 5,
    fontWeight: "500",
  },
  addButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#2563EB",
    alignItems: "center",
    justifyContent: "center",
    ...Platform.select({
      ios: {
        shadowColor: "#2563EB",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#F1F5F9",
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.04,
        shadowRadius: 2,
      },
      android: {
        elevation: 1,
      },
    }),
  },
  cardContent: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 16,
  },
  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  textContainer: {
    flex: 1,
    gap: 3,
  },
  position: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
    lineHeight: 20,
  },
  name: {
    fontSize: 14,
    color: "#64748B",
    lineHeight: 18,
  },
  cardRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: 8,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F8FAFC",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButton: {
    backgroundColor: "#FEF2F2",
  },
  footer: {
    alignItems: "center",
    paddingVertical: 24,
    marginTop: 16,
    gap: 8,
  },
  footerDivider: {
    width: 40,
    height: 3,
    backgroundColor: "#E2E8F0",
    borderRadius: 2,
    marginBottom: 8,
  },
  footerText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#475569",
    textAlign: "center",
  },
  footerSubtext: {
    fontSize: 13,
    color: "#94A3B8",
    textAlign: "center",
  },
  centerContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
    backgroundColor: "#F8FAFC",
  },
  loadingSpinner: {
    marginBottom: 16,
  },
  errorIcon: {
    marginBottom: 16,
  },
  emptyIcon: {
    marginBottom: 20,
  },
  centerTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#0F172A",
    marginBottom: 8,
    textAlign: "center",
  },
  centerText: {
    fontSize: 15,
    color: "#64748B",
    fontWeight: "500",
  },
  centerSubtext: {
    fontSize: 15,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 22,
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2563EB",
    paddingHorizontal: 24,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 24,
    gap: 8,
    ...Platform.select({
      ios: {
        shadowColor: "#2563EB",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.3,
        shadowRadius: 4,
      },
      android: {
        elevation: 4,
      },
    }),
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  modalContainer: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  modalCloseButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -8,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: "#0F172A",
  },
  modalSaveButton: {
    paddingHorizontal: 18,
    paddingVertical: 8,
    backgroundColor: "#2563EB",
    borderRadius: 10,
  },
  modalSaveButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  modalContent: {
    flex: 1,
    padding: 20,
  },
  inputGroup: {
    marginBottom: 24,
  },
  inputLabel: {
    fontSize: 15,
    fontWeight: "600",
    color: "#0F172A",
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    backgroundColor: "#FFFFFF",
    color: "#0F172A",
  },
  inputHint: {
    fontSize: 13,
    color: "#94A3B8",
    marginTop: 6,
    lineHeight: 18,
  },
})

export default SSAOScreen
