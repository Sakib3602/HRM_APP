import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function HrTabsLayout() {
  const bottom = Math.max(8, useSafeAreaInsets().bottom);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: "#80A33C",
        tabBarInactiveTintColor: "#687582",
        tabBarHideOnKeyboard: true,
        tabBarStyle: {
          height: 60 + bottom,
          paddingBottom: bottom,
          paddingTop: 4,
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: "600" },
      }}
    >
      <Tabs.Screen
        name="dashboard"
        options={{
          title: "Dashboard",
          tabBarIcon: ({ color, size }) => <Ionicons name="home" size={size} color={typeof color === "string" ? color : "#506764"} />,
        }}
      />
      <Tabs.Screen
        name="employees"
        options={{
          title: "Employees",
          tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={typeof color === "string" ? color : "#506764"} />,
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          title: "Chat",
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" size={size} color={typeof color === "string" ? color : "#506764"} />,
        }}
      />
      <Tabs.Screen
        name="quicktask"
        options={{
          title: "Quick Task",
          tabBarIcon: ({ color, size }) => <Ionicons name="list" size={size} color={typeof color === "string" ? color : "#506764"} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={typeof color === "string" ? color : "#506764"} />,
        }}
        />
        <Tabs.Screen
        name="HrDocument/hrDocument"
        options={{ href: null }}  
      />
        <Tabs.Screen
        name="HrMeetingsAndAnnounc/hrMeetingsAndAnnounc"
        options={{ href: null }}  
      />
        <Tabs.Screen
        name="HrOfficeActivity/office-activity"
        options={{ href: null }}  
      />
        <Tabs.Screen
        name="HrEmployeeRecords/employee-records"
        options={{ href: null }}  
      />
      
    </Tabs>
  );
}
