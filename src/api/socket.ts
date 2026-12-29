import { getAccessToken } from "@/storage/secureStore";
import { useSyncExternalStore } from "react";
import { io, Socket } from "socket.io-client";
import axiosClient from "./axiosClient";

const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL ||
  process.env.EXPO_PUBLIC_BASE_URL?.replace(/\/api\/?$/, "");

let socket: Socket | null = null;
let presence = { connected: false, online: new Set<string>() };
const subscribers = new Set<() => void>();

function updatePresence(connected: boolean, online = new Set<string>()) {
  presence = { connected, online };
  subscribers.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  return () => { subscribers.delete(notify); };
}

export function usePresence() {
  return useSyncExternalStore(subscribe, () => presence, () => presence);
}

export function getSocket(): Socket {
  if (socket) return socket;
  const client = io(SOCKET_URL, {
    autoConnect: false,
    transports: ["websocket"],
    auth: (done) => {
      getAccessToken().then((token) => done({ token }), () => done({ token: null }));
    },
  });
  socket = client;
  let recovering = false;
  client.on("connect", () => {
    recovering = false;
    updatePresence(true);
  });
  client.on("disconnect", () => updatePresence(false));
  client.on("connect_error", async (error) => {
    updatePresence(false);
    if (recovering || client.active || error.message !== "Invalid or expired token") return;
    recovering = true;
    try {
      // The HTTP client already serializes access token refreshes.
      await axiosClient.get("/auth/me", { timeout: 10000 });
      if (client === socket) client.connect();
    } catch {
      recovering = false;
    }
  });
  client.on("online-users-list", (ids: string[]) => updatePresence(true, new Set(ids)));
  client.on("user-online", ({ userId }) => updatePresence(true, new Set(presence.online).add(userId)));
  client.on("user-offline", ({ userId }) => {
    const next = new Set(presence.online);
    next.delete(userId);
    updatePresence(true, next);
  });
  return client;
}

export const connectSocket = () => {
  const client = getSocket();
  if (!client.active) client.connect();
  return client;
};

export const disconnectSocket = () => {
  socket?.removeAllListeners().disconnect();
  socket = null;
  updatePresence(false);
};
