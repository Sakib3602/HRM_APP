import { attendance, type Shift } from "@/api/attendance";
import { useAuth } from "@/context/AuthContext";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState } from "react-native";

export const shiftKeys = (id: string) => ({
  current: ["attendance", id, "current"],
  face: ["attendance", id, "face"],
  history: ["attendance", id, "history"],
});

export function useShift() {
  const { user } = useAuth();
  return useQuery<Shift | null>({
    queryKey: shiftKeys(user?._id ?? "").current,
    queryFn: attendance.current,
    enabled: user?.role === "employee",
  });
}

export function useElapsedTime(running: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (AppState.currentState === "active") setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, [running]);
  return now;
}
