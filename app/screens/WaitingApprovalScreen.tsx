import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { doc, onSnapshot } from "firebase/firestore";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { auth, db } from "../../src/firebase/config";
import type { RootStackParamList } from "../../src/navigation/types";

type NavigationProp = NativeStackNavigationProp<
  RootStackParamList,
  "WaitingApproval"
>;

const WaitingApprovalScreen: React.FC = () => {
  const navigation = useNavigation<NavigationProp>();
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      Alert.alert("Error", "User not authenticated. Please login again.");
      navigation.navigate("Login");
      return;
    }

    const userDocRef = doc(db, "users", currentUser.uid);
    const unsubscribe = onSnapshot(
      userDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          // Admins are always approved, non-admins need both approved and active
          if (
            data.isAdmin === true ||
            (data.approved === true && data.isActive === true)
          ) {
            // RootNavigator will automatically handle navigation when userApproved state changes
            console.log(
              "User approved - RootNavigator will handle navigation automatically"
            );
          }
        }
        setLoading(false);
      },
      (error) => {
        console.error("Error listening to user approval status:", error);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [navigation]);

  return (
    <View style={styles.container}>
      {loading ? (
        <>
          <ActivityIndicator size="large" color="#408EE0" />
          <Text style={styles.text}>Checking approval status...</Text>
        </>
      ) : (
        <Text style={styles.text}>
          Your account is currently pending approval. Please wait for an
          administrator to approve your account.
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
    backgroundColor: "#F8FAFC",
  },
  text: {
    marginTop: 16,
    fontSize: 16,
    color: "#374151",
    textAlign: "center",
  },
});

export default WaitingApprovalScreen;
