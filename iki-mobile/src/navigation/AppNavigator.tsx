import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import LiveGuardScreen from "../screens/LiveGuardScreen"; import VoiceGuardScreen from "../screens/VoiceGuardScreen"; import InsightsScreen from "../screens/InsightsScreen"; import AboutScreen from "../screens/AboutScreen"; import { colors } from "../utils/theme";
const Stack = createNativeStackNavigator(); const Tabs = createBottomTabNavigator();
const Nav = NavigationContainer as React.ComponentType<any>;
function TabsView() { return <Tabs.Navigator screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.teal, tabBarInactiveTintColor: colors.muted, tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6, borderTopColor: colors.border }, tabBarLabelStyle: { fontWeight: "700" } }}><Tabs.Screen name="Live" component={LiveGuardScreen} /><Tabs.Screen name="Voice" component={VoiceGuardScreen} /><Tabs.Screen name="Insights" component={InsightsScreen} /><Tabs.Screen name="About" component={AboutScreen} /></Tabs.Navigator>; }
export default function AppNavigator() { return <Nav><Stack.Navigator><Stack.Screen name="Iki" component={TabsView} options={{ headerShown: false }} /></Stack.Navigator></Nav>; }