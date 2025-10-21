"use client";

import { useNavigation } from "@react-navigation/native";
import { useCallback, useMemo } from "react";
import {
  Dimensions,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

const { width, height } =
  Platform.OS === "web"
    ? { width: 375, height: 667 } // Simulate mobile screen size on web
    : Dimensions.get("window");

const getResponsiveValues = () => {
  const isSmallPhone = width <= 375;
  const isPhone = width <= 480;
  const isTablet = width <= 768;
  const isLargeTablet = width <= 1024;

  if (isSmallPhone) {
    return {
      scale: 0.9,
      maxWidth: "100%",
      paddingHorizontal: 16,
      paddingTop: 40,
    };
  }
  if (isPhone) {
    return {
      scale: 1,
      maxWidth: "100%",
      paddingHorizontal: 20,
      paddingTop: 50,
    };
  }
  if (isTablet) {
    return { scale: 1.1, maxWidth: 600, paddingHorizontal: 32, paddingTop: 60 };
  }
  if (isLargeTablet) {
    return { scale: 1.2, maxWidth: 700, paddingHorizontal: 48, paddingTop: 80 };
  }
  return { scale: 1.3, maxWidth: 800, paddingHorizontal: 64, paddingTop: 100 };
};

const getFontSize = (baseSize: number, scale: number) => {
  const scaled = baseSize * scale;
  if (baseSize >= 40) return Math.min(scaled, 48);
  if (baseSize >= 24) return Math.min(scaled, 32);
  if (baseSize >= 18) return Math.min(scaled, 24);
  return Math.min(scaled, 18);
};

const getSpacing = (baseSize: number, scale: number) => {
  return Math.round(baseSize * scale);
};

const WelcomeScreen = () => {
  const navigation = useNavigation();
  const responsiveValues = useMemo(() => getResponsiveValues(), []);
  const { scale, maxWidth, paddingHorizontal, paddingTop } = responsiveValues;

  const handleStart = useCallback(() => {
    navigation.navigate("Login" as never);
  }, [navigation]);

  const features = [
    {
      id: "fast",
      title: "Fast & Easy",
      description: "A faster and easier way to check your attendance.",
      icon: "lightning",
    },
    {
      id: "records",
      title: "Digital Records",
      description:
        "No more paper or long processes. Just open the app, tap to time in or out, and you're done! You can also see your attendance records anytime, right from your phone.",
      icon: "document",
    },
    {
      id: "mobile",
      title: "Always Available",
      description:
        "Thank you for using our app. We're here to make attendance simple and hassle-free.",
      icon: "mobile",
    },
  ];

  const renderIcon = (iconType: string) => {
    switch (iconType) {
      case "lightning":
        return (
          <View style={styles.iconContent}>
            <View
              style={[
                styles.lightningBolt,
                { transform: [{ rotate: "15deg" }] },
              ]}
            />
          </View>
        );
      case "document":
        return (
          <View style={styles.documentIcon}>
            <View style={styles.documentLine} />
            <View style={styles.documentLine} />
            <View style={styles.documentLine} />
          </View>
        );
      case "mobile":
        return <View style={styles.mobileIcon} />;
      default:
        return null;
    }
  };

  return (
    <ScrollView
      contentContainerStyle={{ flexGrow: 1 }}
      showsVerticalScrollIndicator={false}
      scrollEnabled={true}
    >
      <View style={[styles.container, { paddingHorizontal, paddingTop }]}>
        <View style={styles.content}>
          {/* Header Section */}
          <View style={styles.header}>
            <View style={styles.logoContainer}>
              <Image
                source={require("../../assets/images/newssao.png")}
                style={[
                  styles.logo,
                  { width: 140 * scale, height: 110 * scale },
                ]}
                accessibilityLabel="SSAO Logo"
                resizeMode="contain"
              />
            </View>

            <Text
              style={[
                styles.title,
                {
                  fontSize: getFontSize(42, scale),
                  marginBottom: getSpacing(12, scale),
                },
              ]}
              accessibilityRole="header"
            >
              Hello Kccians!
            </Text>

            <Text
              style={[
                styles.tagline,
                {
                  fontSize: getFontSize(18, scale),
                  lineHeight: getFontSize(18, scale) * 1.5,
                },
              ]}
              accessibilityRole="text"
            >
              Welcome to the SSAO Attendance App
            </Text>
          </View>

          {/* Features Section */}
          <View
            style={[
              styles.featuresContainer,
              {
                marginBottom: getSpacing(48, scale),
                gap: getSpacing(16, scale),
              },
            ]}
          >
            {features.map((feature) => (
              <View
                key={feature.id}
                style={[
                  styles.featureCard,
                  {
                    padding: getSpacing(20, scale),
                    borderRadius: Math.min(16 * scale, 20),
                  },
                ]}
                accessible={true}
                accessibilityRole="text"
                accessibilityLabel={`${feature.title}: ${feature.description}`}
              >
                <View
                  style={[
                    styles.iconContainer,
                    {
                      width: Math.min(56 * scale, 64),
                      height: Math.min(56 * scale, 64),
                      borderRadius: Math.min(28 * scale, 32),
                      marginRight: getSpacing(16, scale),
                    },
                  ]}
                >
                  {renderIcon(feature.icon)}
                </View>

                <View style={styles.featureContent}>
                  <Text
                    style={[
                      styles.featureTitle,
                      {
                        fontSize: getFontSize(16, scale),
                        marginBottom: getSpacing(6, scale),
                      },
                    ]}
                  >
                    {feature.title}
                  </Text>
                  <Text
                    style={[
                      styles.featureText,
                      {
                        fontSize: getFontSize(14, scale),
                        lineHeight: getFontSize(14, scale) * 1.6,
                      },
                    ]}
                  >
                    {feature.description}
                  </Text>
                </View>
              </View>
            ))}
          </View>

          {/* CTA Button */}
          <TouchableOpacity
            style={[
              styles.button,
              {
                paddingVertical: getSpacing(16, scale),
                paddingHorizontal: getSpacing(48, scale),
                borderRadius: 30,
                minWidth: Math.min(280 * scale, 320),
              },
            ]}
            onPress={handleStart}
            accessible={true}
            accessibilityRole="button"
            accessibilityLabel="Let's Get Started - Navigate to login"
            activeOpacity={0.85}
          >
            <Text
              style={[styles.buttonText, { fontSize: getFontSize(16, scale) }]}
            >
              Let's Get Started
            </Text>
          </TouchableOpacity>
        </View>

        {/* Footer Section */}
        <View style={[styles.footer, { paddingTop: getSpacing(32, scale) }]}>
          <Text
            style={[styles.footerText, { fontSize: getFontSize(13, scale) }]}
            accessibilityRole="text"
          >
            © 2025 Kabankalan Catholic College Inc.
          </Text>
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#2563EB",
    paddingBottom: 40,
    alignItems: "center",
    justifyContent: "space-between",
  },

  content: {
    flex: 1,
    justifyContent: "center",
    paddingBottom: 40,
    maxWidth: "100%",
    width: "100%",
    alignItems: "center",
  },

  header: {
    alignItems: "center",
    marginBottom: 40,
    width: "100%",
  },

  logoContainer: {
    marginBottom: 24,
    justifyContent: "center",
    alignItems: "center",
  },

  logo: {
    resizeMode: "contain",
  },

  title: {
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
    letterSpacing: -0.5,
  },

  tagline: {
    fontWeight: "600",
    color: "#FFFFFF",
    textAlign: "center",
    opacity: 0.95,
    letterSpacing: 0.3,
  },

  featuresContainer: {
    width: "100%",
    paddingHorizontal: 8,
  },

  featureCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },

  iconContainer: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    justifyContent: "center",
    alignItems: "center",
    flexShrink: 0,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.25)",
  },

  iconContent: {
    justifyContent: "center",
    alignItems: "center",
  },

  lightningBolt: {
    width: 0,
    height: 0,
    backgroundColor: "transparent",
    borderStyle: "solid",
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderTopWidth: 20,
    borderLeftColor: "transparent",
    borderRightColor: "transparent",
    borderTopColor: "#FFFFFF",
  },

  documentIcon: {
    width: 24,
    height: 28,
    backgroundColor: "#FFFFFF",
    borderRadius: 3,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 6,
  },

  documentLine: {
    width: 16,
    height: 2,
    backgroundColor: "#2563EB",
    marginVertical: 2,
    borderRadius: 1,
  },

  mobileIcon: {
    width: 20,
    height: 32,
    backgroundColor: "#FFFFFF",
    borderRadius: 4,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  featureContent: {
    flex: 1,
    justifyContent: "flex-start",
  },

  featureTitle: {
    fontWeight: "700",
    color: "#FFFFFF",
    letterSpacing: 0.2,
  },

  featureText: {
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.95)",
    paddingTop: 2,
  },

  button: {
    backgroundColor: "#FFFFFF",
    borderRadius: 30,
    alignSelf: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
    borderWidth: 2,
    borderColor: "#FFFFFF",
  },

  buttonText: {
    fontWeight: "700",
    color: "#2563EB",
    textAlign: "center",
    letterSpacing: 0.5,
  },

  footer: {
    alignItems: "center",
    marginTop: "auto",
  },

  footerText: {
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.7)",
    textAlign: "center",
  },
});

export default WelcomeScreen;
