import ShiftTracker from "@/components/attendance/ShiftTracker";
import { useAuth } from "@/context/AuthContext";
import { Redirect, Stack } from "expo-router";

export default function EmployeeLayout() {
  const { user, isLoading } = useAuth();
  if (isLoading) return null;
  if (!user || user.isActive === false) return <Redirect href="/(auth)/login" />;
  if (user.role !== "employee") return <Redirect href="/(hr)/(tabs)/dashboard" />;

  return (
    <ShiftTracker key={user._id}>
      <Stack screenOptions={{ headerShown: false }} />
    </ShiftTracker>
  );
}
