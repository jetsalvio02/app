// src/screens/TimePickerTestScreen.tsx

import moment from "moment";
import React, { useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import DateTimePickerModal from "react-native-modal-datetime-picker";

const TimePickerTestScreen = () => {
  const [selectedTime, setSelectedTime] = useState("");
  const [isPickerVisible, setPickerVisible] = useState(false);

  const showTimePicker = () => setPickerVisible(true);
  const hideTimePicker = () => setPickerVisible(false);

  const handleConfirm = (date: Date) => {
    const formattedTime = moment(date).format("hh:mm A");
    setSelectedTime(formattedTime);
    hideTimePicker();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Time Picker Test</Text>

      <TouchableOpacity onPress={showTimePicker} style={styles.input}>
        <Text style={{ color: selectedTime ? "#000" : "#888" }}>
          {selectedTime || "Select Time"}
        </Text>
      </TouchableOpacity>

      <DateTimePickerModal
        isVisible={isPickerVisible}
        mode="time"
        onConfirm={handleConfirm}
        onCancel={hideTimePicker}
        is24Hour={false}
        display={Platform.OS === "ios" ? "spinner" : "default"}
      />
    </View>
  );
};

export default TimePickerTestScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 24,
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 24,
    marginBottom: 20,
    textAlign: "center",
    color: "#2d72d9",
    fontWeight: "bold",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 12,
    padding: 14,
    backgroundColor: "#f9f9f9",
    fontSize: 16,
  },
});
