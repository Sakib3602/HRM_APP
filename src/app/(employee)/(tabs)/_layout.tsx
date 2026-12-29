import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function EmployeeTabsLayout() {
  const bottom = Math.max(8, useSafeAreaInsets().bottom);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#11615D",
        tabBarInactiveTintColor: "#687582",
        tabBarHideOnKeyboard: true,

        tabBarStyle: {
          height: 60 + bottom,
          paddingBottom: bottom,
          paddingTop: 4,
        },

        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="home"
              size={size}
              color={typeof color === "string" ? color : "#506764"}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="checklist"
        options={{
          title: "Checklist",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="checkmark-circle"
              size={size}
              color={typeof color === "string" ? color : "#506764"}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="chatbubbles-outline"
              size={size}
              color={typeof color === "string" ? color : "#506764"}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons
              name="person"
              size={size}
              color={typeof color === "string" ? color : "#506764"}
            />
          ),
        }}
      />
      <Tabs.Screen
      name="JobReport/JobReport"
      options={{ href: null }}  
      />
      <Tabs.Screen
      name="leaveReport/LeaveReport"
      options={{ href: null }}  
      />
      <Tabs.Screen
      name="incidentReport/IncidentReport"
      options={{ href: null }}  
      />
      <Tabs.Screen
      name="DailyLog/DailyLog"
      options={{ href: null }}  
      />

    </Tabs>
  );
}
