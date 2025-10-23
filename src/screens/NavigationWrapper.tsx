"use client";

import React from "react";
import { StyleSheet, View } from "react-native";
import DashboardScreen from "../../app/DashboardScreen";
import CreateEventScreen from "./CreateEventScreen";
import EventsScreen from "./EventsScreen";

interface NavigationProp {
  navigate: (screenName: string, screenParams?: any) => void;
  goBack: () => void;
}

interface RouteProp {
  params: any;
}

interface NavigationWrapperProps {
  currentScreen?: "Dashboard" | "Events" | "CreateEvent";
  eventData?: any;
}

const NavigationWrapper: React.FC<NavigationWrapperProps> = ({
  currentScreen = "Dashboard",
  eventData,
}) => {
  const [screen, setScreen] = React.useState(currentScreen);
  const [params, setParams] = React.useState<any>(eventData);

  const navigation: NavigationProp = {
    navigate: (screenName: string, screenParams?: any) => {
      setScreen(screenName as any);
      setParams(screenParams);
    },
    goBack: () => {
      setScreen("Dashboard");
      setParams(null);
    },
  };

  const renderScreen = () => {
    switch (screen) {
      case "Events":
        return <EventsScreen {...({ navigation } as any)} />;
      case "CreateEvent":
        return (
          <CreateEventScreen {...({ navigation, route: { params } } as any)} />
        );
      default:
        return <DashboardScreen {...({ navigation } as any)} />;
    }
  };

  return <View style={styles.container}>{renderScreen()}</View>;
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#ffffff",
  },
});

export default NavigationWrapper;
