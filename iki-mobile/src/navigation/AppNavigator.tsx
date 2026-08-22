import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import LiveGuardScreen from "../screens/LiveGuardScreen";
import VoiceGuardScreen from "../screens/VoiceGuardScreen";
import InsightsScreen from "../screens/InsightsScreen";
import AboutScreen from "../screens/AboutScreen";
import SettingsScreen from "../screens/SettingsScreen";
import { navigationRef } from "./navigationRef";
import { colors } from "../utils/theme";

const Stack = createNativeStackNavigator();
const Tabs = createBottomTabNavigator();
const Nav = NavigationContainer as React.ComponentType<any>;

function TabsView() {
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.teal,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6, borderTopColor: colors.border },
        tabBarLabelStyle: { fontWeight: "700", fontSize: 11 },
      }}
    >
      <Tabs.Screen name="Live" component={LiveGuardScreen} />
      <Tabs.Screen name="Voice" component={VoiceGuardScreen} />
      <Tabs.Screen name="Insights" component={InsightsScreen} />
      <Tabs.Screen name="About" component={AboutScreen} />
      <Tabs.Screen name="Settings" component={SettingsScreen} />
    </Tabs.Navigator>
  );
}

export default function AppNavigator() {
  const linking = {
    prefixes: ["iki://", "https://iki.app"],
    config: {
      screens: {
        Iki: {
          screens: { Live: "live", Voice: "voice", Insights: "insights", About: "about", Settings: "settings" },
        },
      },
    },
  };
  return (
    <Nav ref={navigationRef} linking={linking as any}>
      <Stack.Navigator>
        <Stack.Screen name="Iki" component={TabsView} options={{ headerShown: false }} />
      </Stack.Navigator>
    </Nav>
  );
}
