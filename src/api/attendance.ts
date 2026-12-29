import { isAxiosError } from "axios";
import * as Location from "expo-location";
import { Platform } from "react-native";
import axiosClient from "./axiosClient";

export type Pose = "left" | "right" | "up";
export type FaceStatus = "none" | "pending" | "approved" | "rejected";
export type Face = { status: FaceStatus; steps: Pose[]; photoSaved: boolean };
export type Place = { lat: number; lng: number; accuracy: number };
export type Point = Place & { at: string };
export type Shift = {
  _id: string;
  open: boolean;
  clockInAt: string;
  clockOutAt: string | null;
  autoClosed: boolean;
  status: "verified" | "review" | "approved" | "rejected";
};
export type Challenge = { id: string; steps: Pose[] };
export type Capture = { kind: "register"; steps: Pose[] } |
  ({ kind: "clock-in"; place: Place; expires: number } & Challenge);

export const labels = {
  verified: "Face matched", review: "HR review", approved: "Approved", rejected: "Rejected",
};

export const clock = (value: string) => new Date(value).toLocaleTimeString("en-GB", {
  hour: "2-digit", minute: "2-digit",
});
export const dateLabel = (value: string | Date) => new Date(value).toLocaleDateString("en-GB", {
  weekday: "short", day: "numeric", month: "short",
});

export function elapsed(start: string, end: string | number) {
  const seconds = Math.max(0, Math.floor((new Date(end).getTime() - Date.parse(start)) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, "0")).join(":");
}

export function disconnected(error: unknown) {
  return isAxiosError(error) && !error.response && error.code !== "ERR_CANCELED";
}

export function problem(error: unknown) {
  if (!isAxiosError<{ message?: string; triesLeft?: number }>(error)) {
    return error instanceof Error ? error.message : "Something went wrong. Try again.";
  }
  if (disconnected(error)) {
    if (__DEV__ && Platform.OS === "android" && process.env.EXPO_PUBLIC_BASE_URL?.startsWith("http://127.0.0.1:")) {
      return "HRM is offline. Reconnect the USB cable and run npm run start:usb on your computer, or open the Wi-Fi project in Expo Go.";
    }
    return "Cannot reach HRM. Check your network and try again.";
  }
  const data = error.response?.data;
  if (!data?.message) return "HRM could not complete the request. Please try again.";
  const left = data.triesLeft;
  return data.message + (left ? ". " + left + (left === 1 ? " try" : " tries") + " left before HR review." : "");
}

export function toPlace(coords: Location.LocationObjectCoords): Place {
  if (coords.accuracy == null || coords.accuracy < 0) throw new Error("Location accuracy unavailable. Try again outside.");
  return { lat: coords.latitude, lng: coords.longitude, accuracy: coords.accuracy };
}

export async function locate(wait = 18000, permission?: Location.LocationPermissionResponse): Promise<Place> {
  const access = permission ?? await Location.getForegroundPermissionsAsync();
  if (!access.granted) throw new Error("Allow location access in app permissions and try again.");
  if (!await Location.hasServicesEnabledAsync()) throw new Error("Turn on location services and try again.");
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const position = await Promise.race([
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Could not find your location. Move near a window and try again.")), wait);
      }),
    ]);
    return toPlace(position.coords);
  } finally {
    clearTimeout(timer);
  }
}

export async function photoForm(uris: string[], capture: Capture) {
  if (uris.length !== 3) throw new Error("Take all three photos before submitting.");
  const form = new FormData();
  for (const [index, uri] of uris.entries()) {
    const name = index + ".jpg";
    if (Platform.OS === "web") {
      const blob = await (await fetch(uri)).blob();
      form.append("photos", blob, name);
    } else {
      // React Native streams these files from its local cache in pose order.
      form.append("photos", { uri, type: "image/jpeg", name } as unknown as Blob);
    }
  }
  if (capture.kind === "register") form.append("consent", "true");
  else {
    form.append("challengeId", capture.id);
    for (const [key, value] of Object.entries(capture.place)) form.append(key, String(value));
  }
  return form;
}

export const attendance = {
  current: async () => (await axiosClient.get<{ shift: Shift | null }>("/attendance/current", { timeout: 12000 })).data.shift,
  face: async () => (await axiosClient.get<Face>("/face/me", { timeout: 12000 })).data,
  history: async () => (await axiosClient.get<Shift[]>("/attendance/my", { timeout: 12000 })).data,
  challenge: async (place: Place, signal: AbortSignal): Promise<Capture> => {
    const expires = Date.now() + 120000;
    const { data } = await axiosClient.post<Challenge>("/attendance/challenge", {}, { timeout: 12000, signal });
    return { ...data, kind: "clock-in", place, expires };
  },
  submit: async (capture: Capture, uris: string[]) => {
    const form = await photoForm(uris, capture);
    const config = { headers: { "Content-Type": "multipart/form-data" }, timeout: 90000 };
    if (capture.kind === "register") {
      const { data } = await axiosClient.post<Face>("/face", form, config);
      if (data.status !== "pending" || !data.photoSaved) {
        throw new Error("Could not confirm that your photo was saved. Refresh to check registration.");
      }
      return { face: data };
    }
    if (Date.now() >= capture.expires) throw new Error("Face check expired. Start clock-in again.");
    return (await axiosClient.post<{ shift: Shift }>("/attendance/clock-in", form, config)).data;
  },
  clockOut: async () => {
    const place = await locate(6000).catch(() => ({}));
    return (await axiosClient.post<{ shift: Shift }>("/attendance/clock-out", place, { timeout: 20000 })).data.shift;
  },
};
