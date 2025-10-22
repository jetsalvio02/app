import { Ionicons } from "@expo/vector-icons"
import { useNavigation } from "@react-navigation/native"
import React, { useState } from "react"
import {
  Alert,
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native"

const isIOS = Platform.OS === "ios"

const HelpCenterScreen = () => {
  const navigation = useNavigation()
  const [expandedFAQ, setExpandedFAQ] = useState<number | null>(null)

  const faqs = [
    {
      id: 1,
      question: "How do I check in/out for an event using biometric authentication?",
      answer: "Go to the Home screen and tap the 'Time In' or 'Time Out' button. The app will use your device's biometric authentication (Face ID or fingerprint) to verify your identity. Make sure your location services are enabled and you're within the designated event venue area.",
    },
    {
      id: 2,
      question: "How do I view my attendance history and records?",
      answer: "Your attendance records can be viewed in the 'Attendances' section of the drawer menu. You can see your time-in/time-out times, event details, and attendance status. Admins have access to view attendance records for all students in their department.",
    },
    {
      id: 4,
      question: "How do I enable biometric authentication for the app?",
      answer: "Go to Settings and toggle the biometric authentication switch. This will allow you to use Face ID (iOS) or fingerprint (Android) for quick login and attendance verification. Make sure biometric authentication is set up on your device first.",
    },
    {
      id: 5,
      question: "What should I do if biometric authentication fails?",
      answer: "If biometric authentication fails, ensure your fingerprint/face is clean and properly positioned. Try again with better lighting. If issues persist, contact technical support or use the manual attendance verification option if available.",
    },
    {
      id: 6,
      question: "How do I register my device for attendance tracking?",
      answer: "Device registration happens automatically when you first log in. The app will register your device information for security purposes. Admins can manage device registrations through the Device Management section.",
    },
    {
      id: 7,
      question: "How do I view and manage sanctions?",
      answer: "Navigate to the 'Sanctions' section in the drawer menu to view any sanctions against you. Admins can create, view, and manage sanctions for all students. Sanctions are automatically applied based on attendance violations.",
    },
    {
      id: 8,
      question: "How do I update my profile information?",
      answer: "Navigate to the Profile screen from the drawer menu. You can update your personal information, but some fields like student ID and department may require admin approval for changes.",
    },
    {
      id: 9,
      question: "How do I access admin features?",
      answer: "Admin features are automatically available to users with administrator privileges. These include creating events, managing attendance, viewing activity logs, and managing user accounts.",
    },
    {
      id: 10,
      question: "How do I view activity logs?",
      answer: "Activity logs can be accessed through the 'Activity Log' section in the drawer menu (admin only). This shows all system activities including attendance records, user actions, and system events.",
    },
  ]

  const contactInfo = [
    {
      id: 1,
      title: "SSAO Office",
      icon: "business-outline",
      details: "Supreme Students Affairs Organization\nKabankalan Catholic College Inc. - SSAO Department",
      contact: "Phone: 09636181808\nEmail: rhealyn23benongqt@gmail.com",
    },
    {
      id: 2,
      title: "Technical Support",
      icon: "headset-outline",
      details: "For technical issues with the app",
      contact: "Email: rhealyn23benongqt@gmail.com\nHours: Mon-Fri, 8AM-5PM",
    },
    {
      id: 3,
      title: "Department Coordinators",
      icon: "people-outline",
      details: "Contact your department coordinator for specific concerns",
      contact: "Available through the SSAO office",
    },
  ]

  const troubleshootingTips = [
    {
      id: 1,
      title: "Location Services Not Working",
      tip: "Ensure location services are enabled in your device settings and the app has permission to access your location.",
    },
    {
      id: 2,
      title: "Biometric Authentication Issues",
      tip: "Make sure your Face ID/Touch ID is properly set up in your device settings. Try restarting the app if issues persist.",
    },
    {
      id: 3,
      title: "App Not Loading Events",
      tip: "Check your internet connection and try refreshing the app. If the problem continues, contact technical support.",
    },
    {
      id: 4,
      title: "Check In/Out Not Working",
      tip: "Ensure you're within the event venue and have a stable internet connection. Some events may require specific timing.",
    },
  ]

  const handleContactPress = (contact: string) => {
    const emailRegex = /Email: (.+)/
    const phoneRegex = /Phone: (.+)/

    const emailMatch = contact.match(emailRegex)
    const phoneMatch = contact.match(phoneRegex)

    if (emailMatch) {
      const email = emailMatch[1].trim()
      Linking.openURL(`mailto:${email}`)
    } else if (phoneMatch) {
      const phone = phoneMatch[1].trim()
      Linking.openURL(`tel:${phone}`)
    } else {
      Alert.alert("Contact Information", contact)
    }
  }

  const toggleFAQ = (id: number) => {
    setExpandedFAQ(expandedFAQ === id ? null : id)
  }

  const renderSectionHeader = (title: string, iconName: string) => (
    <View style={styles.sectionHeader}>
      <Ionicons name={iconName as any} size={20} color="#3B82F6" />
      <Text style={styles.sectionHeaderText}>{title}</Text>
    </View>
  )

  const renderFAQItem = (faq: typeof faqs[0]) => (
    <View key={faq.id} style={styles.faqItem}>
      <TouchableOpacity
        style={styles.faqQuestion}
        onPress={() => toggleFAQ(faq.id)}
        activeOpacity={0.7}
      >
        <Text style={styles.faqQuestionText}>{faq.question}</Text>
        <Ionicons
          name={expandedFAQ === faq.id ? "chevron-up" : "chevron-down"}
          size={20}
          color="#6B7280"
        />
      </TouchableOpacity>
      {expandedFAQ === faq.id && (
        <View style={styles.faqAnswer}>
          <Text style={styles.faqAnswerText}>{faq.answer}</Text>
        </View>
      )}
    </View>
  )

  const renderContactItem = (contact: typeof contactInfo[0]) => (
    <View key={contact.id} style={styles.contactItem}>
      <View style={styles.contactHeader}>
        <Ionicons name={contact.icon as any} size={24} color="#3B82F6" />
        <Text style={styles.contactTitle}>{contact.title}</Text>
      </View>
      <Text style={styles.contactDetails}>{contact.details}</Text>
      <TouchableOpacity
        style={styles.contactButton}
        onPress={() => handleContactPress(contact.contact)}
        activeOpacity={0.7}
      >
        <Text style={styles.contactButtonText}>Contact</Text>
        <Ionicons name="chevron-forward" size={16} color="#3B82F6" />
      </TouchableOpacity>
    </View>
  )

  const renderTroubleshootingItem = (tip: typeof troubleshootingTips[0]) => (
    <View key={tip.id} style={styles.troubleshootingItem}>
      <Text style={styles.troubleshootingTitle}>{tip.title}</Text>
      <Text style={styles.troubleshootingTip}>{tip.tip}</Text>
    </View>
  )

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Help Center</Text>
        <Text style={styles.headerSubtitle}>Find answers and get support</Text>
      </View>

      {/* Frequently Asked Questions */}
      {renderSectionHeader("Frequently Asked Questions", "help-circle-outline")}
      <View style={styles.section}>
        {faqs.map(renderFAQItem)}
      </View>

      {/* Troubleshooting */}
      {renderSectionHeader("Troubleshooting", "construct-outline")}
      <View style={styles.section}>
        {troubleshootingTips.map(renderTroubleshootingItem)}
      </View>

      {/* Contact Information */}
      {renderSectionHeader("Contact Us", "call-outline")}
      <View style={styles.section}>
        {contactInfo.map(renderContactItem)}
      </View>

      {/* About */}
      {renderSectionHeader("About", "information-circle-outline")}
      <View style={styles.section}>
        <View style={styles.aboutItem}>
          <Text style={styles.aboutTitle}>SSAO App</Text>
          {/* <Text style={styles.aboutVersion}>Version 1.0.0</Text> */}
          <Text style={styles.aboutDescription}>
            A comprehensive attendance management application for Kabankalan Catholic College Inc. - SSAO College Department.
            Track your attendance and stay updated with campus or outside events.
          </Text>
          <Text style={styles.aboutCopyright}>
            © 2025 Kabankalan Catholic College Inc. - SSAO College Department
          </Text>
        </View>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },
  header: {
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 16,
    color: "#6B7280",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
    marginTop: 8,
  },
  sectionHeaderText: {
    fontSize: 18,
    fontWeight: isIOS ? "600" : "bold",
    color: "#1F2937",
    marginLeft: 12,
  },
  section: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginVertical: 8,
    borderRadius: 8,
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
  faqItem: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  faqQuestion: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  faqQuestionText: {
    fontSize: 16,
    color: "#374151",
    flex: 1,
    marginRight: 16,
  },
  faqAnswer: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    paddingTop: 0,
  },
  faqAnswerText: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 20,
  },
  contactItem: {
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  contactHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  contactTitle: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginLeft: 12,
  },
  contactDetails: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 12,
    lineHeight: 20,
  },
  contactButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F3F4F6",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 8,
  },
  contactButtonText: {
    fontSize: 14,
    color: "#3B82F6",
    fontWeight: isIOS ? "600" : "bold",
  },
  troubleshootingItem: {
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#E5E7EB",
  },
  troubleshootingTitle: {
    fontSize: 16,
    fontWeight: isIOS ? "600" : "bold",
    color: "#374151",
    marginBottom: 8,
  },
  troubleshootingTip: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 20,
  },
  aboutItem: {
    padding: 16,
  },
  aboutTitle: {
    fontSize: 18,
    fontWeight: isIOS ? "700" : "bold",
    color: "#1F2937",
    marginBottom: 4,
  },
  aboutVersion: {
    fontSize: 14,
    color: "#6B7280",
    marginBottom: 12,
  },
  aboutDescription: {
    fontSize: 14,
    color: "#6B7280",
    lineHeight: 20,
    marginBottom: 16,
  },
  aboutCopyright: {
    fontSize: 12,
    color: "#9CA3AF",
    textAlign: "center",
  },
})

export default HelpCenterScreen
