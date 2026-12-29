import { locate, toPlace, type Point } from "@/api/attendance";
import axiosClient from "@/api/axiosClient";
import { useAuth } from "@/context/AuthContext";
import { isAxiosError } from "axios";
import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState, Platform } from "react-native";
import { useShift } from "./useShift";

const LocationStatus = createContext("Checking location…");
export const useLocationStatus = () => useContext(LocationStatus);

type Queue = Record<string, Point[]>;
const minute = 60_000;
const maxAge = 16 * 60 * minute;
const distance = (a: Point, b: Point) =>
  Math.hypot((b.lng - a.lng) * Math.cos(a.lat * Math.PI / 180), b.lat - a.lat) * 111195;

// Pending points are isolated per account. Sent points are removed immediately.
function queueFor(id: string) {
  const file = Platform.OS === "web" ? null : new File(Paths.cache, "shift-points-" + id + ".json");
  let waiting: Queue = {};
  try {
    if (file?.exists) waiting = JSON.parse(file.textSync());
  } catch {
    // A cache eviction must not stop tracking.
  }
  function persist() {
    if (!file) return;
    try {
      if (Object.keys(waiting).length) file.write(JSON.stringify(waiting));
      else if (file.exists) file.delete();
    } catch {
      // Continue sending from memory when device storage is full.
    }
  }
  let sending = false;
  const controller = new AbortController();
  async function flush() {
    if (sending || controller.signal.aborted || AppState.currentState !== "active") return;
    sending = true;
    try {
      for (const shift of Object.keys(waiting)) {
        while (waiting[shift]?.length && !controller.signal.aborted) {
          const points = waiting[shift].slice(0, 200);
          try {
            await axiosClient.post("/attendance/" + shift + "/points", { points }, {
              timeout: 12000, signal: controller.signal,
            });
          } catch (error) {
            if (!isAxiosError(error) || error.response?.status !== 404) return;
          }
          if (controller.signal.aborted) return;
          waiting[shift].splice(0, points.length);
          if (!waiting[shift].length) delete waiting[shift];
          persist();
        }
      }
    } finally {
      sending = false;
    }
  }
  return {
    flush,
    stop: () => controller.abort(),
    add(shift: string, point: Point) {
      (waiting[shift] ??= []).push(point);
      persist();
      void flush();
    },
  };
}

export default function ShiftTracker({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const id = user?._id;
  const { data: shift, refetch } = useShift();
  const shiftId = shift?.open ? shift._id : null;
  const start = shift?.clockInAt;
  const [status, setStatus] = useState("Checking location…");
  const [active, setActive] = useState(AppState.currentState === "active");

  useEffect(() => {
    let alive = true;
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") setActive(false);
      else void refetch().then(() => {
        if (alive && AppState.currentState === "active") setActive(true);
      });
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void refetch();
    }, minute);
    return () => { alive = false; sub.remove(); clearInterval(timer); };
  }, [refetch]);

  useEffect(() => {
    if (!id || !active) return;
    const queue = queueFor(id);
    void queue.flush();
    let stopped = false;
    let last: Point | undefined;
    let watcher: Location.LocationSubscription | undefined;
    const save = (place: Omit<Point, "at">) => {
      if (stopped || !shiftId || !start || AppState.currentState !== "active") return;
      if (Date.now() - Date.parse(start) >= maxAge) return;
      const point = { ...place, at: new Date().toISOString() };
      setStatus("Location on while the app is open");
      if (last && Date.now() - Date.parse(last.at) < 55000 &&
          distance(point, last) < Math.max(25, point.accuracy)) return;
      last = point;
      queue.add(shiftId, point);
    };
    const failed = () => {
      if (!stopped) setStatus("Location unavailable. Check permission and GPS.");
    };
    const startWatch = async () => {
      if (!shiftId) return;
      if (!(await Location.getForegroundPermissionsAsync()).granted || stopped) return failed();
      const subscription = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, distanceInterval: 25, timeInterval: 8000 },
        ({ coords }) => {
          try { save(toPlace(coords)); } catch { failed(); }
        }, failed,
      );
      if (stopped) subscription.remove();
      else watcher = subscription;
    };
    void startWatch().catch(failed);
    const timer = setInterval(() => {
      void queue.flush();
      if (shiftId && start && Date.now() - Date.parse(start) < maxAge) {
        void locate().then(save, failed);
        if (!watcher) void startWatch().catch(failed);
      }
    }, minute);

    return () => {
      stopped = true;
      watcher?.remove();
      clearInterval(timer);
      queue.stop();
    };
  }, [active, id, shiftId, start]);

  return <LocationStatus.Provider value={status}>{children}</LocationStatus.Provider>;
}
