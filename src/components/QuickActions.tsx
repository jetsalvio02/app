import type React from "react"
import { View, Text, TouchableOpacity, StyleSheet } from "react-native"
import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import type { RootStackParamList } from "../navigation/types"
import type { StackNavigationProp } from "@react-navigation/stack"

type NavigationProp = StackNavigationProp<RootStackParamList>

interface QuickActionProps {
  userFullName?: string
}

const QuickActions: React.FC<QuickActionProps> = ({ userFullName = "Student User" }) => {
  const navigation = useNavigation<NavigationProp>()

  const handleCheckIn = () => {
    navigation.navigate("TimeInOut", {
      type: "checkin",
      fullName: userFullName,
    })
  }

  const handleCheckOut = () => {
    navigation.navigate("TimeInOut", {
      type: "checkout",
      fullName: userFullName,
    })
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Quick Actions</Text>
      <View style={styles.actionsRow}>
        <TouchableOpacity style={styles.actionButton} onPress={handleCheckIn}>
          <View style={[styles.actionIcon, { backgroundColor: "#10B981" }]}>
            <Ionicons name="log-in" size={24} color="#FFFFFF" />
          </View>
          <Text style={styles.actionText}>Check In</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionButton} onPress={handleCheckOut}>
          <View style={[styles.actionIcon, { backgroundColor: "#EF4444" }]}>
            <Ionicons name="log-out" size={24} color="#FFFFFF" />
          </View>
          <Text style={styles.actionText}>Check Out</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    marginVertical: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: "600",
    color: "#1F2937",
    marginBottom: 16,
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "space-around",
  },
  actionButton: {
    alignItems: "center",
    flex: 1,
    marginHorizontal: 10,
  },
  actionIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: "500",
    color: "#374151",
    textAlign: "center",
  },
})

export default QuickActions
