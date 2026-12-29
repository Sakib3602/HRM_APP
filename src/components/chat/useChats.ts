import axiosClient from "@/api/axiosClient";
import { connectSocket } from "@/api/socket";
import { useAuth } from "@/context/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect } from "react";
import { AppState } from "react-native";

export interface Person {
  _id: string;
  name: string;
  email: string;
  department: string;
  role: string;
}

export interface Message {
  _id: string;
  chat: string;
  sender: Pick<Person, "_id" | "name"> | null;
  text: string;
  createdAt: string;
}

export interface Chat {
  _id: string;
  isGroup: boolean;
  groupName?: string;
  participants: Person[];
  lastMessage?: Message | null;
  updatedAt: string;
}

export function titleFor(chat: Chat, me: string) {
  if (chat.isGroup) return chat.groupName || "Group";
  const other = chat.participants.find((p) => p._id !== me);
  return other ? other.name + (other.role === "hr" ? " (HR)" : "") : "Former colleague";
}

export const chatKey = (id: string) => ["team-chat", id] as const;

export function useChats() {
  const { user } = useAuth();
  const id = user?._id ?? "";
  return useQuery({
    queryKey: [...chatKey(id), "conversations"],
    enabled: !!id,
    queryFn: async ({ signal }) =>
      (await axiosClient.get<Chat[]>("/chats/my", { signal, timeout: 12000 })).data,
  });
}

export function useTeam(id: string) {
  const client = useQueryClient();
  const team = useQuery({
    queryKey: [...chatKey(id), "people"],
    enabled: !!id,
    queryFn: async ({ signal }) => {
      const { data } = await axiosClient.get<{ users: Person[] }>("/users/allUsers", { signal, timeout: 12000 });
      return data.users.filter((p) => p._id !== id);
    },
  });

  const refresh = useCallback(() => {
    connectSocket();
    return client.invalidateQueries({ queryKey: chatKey(id) });
  }, [client, id]);

  useFocusEffect(useCallback(() => {
    void refresh();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void refresh();
    });
    return () => sub.remove();
  }, [refresh]));

  useEffect(() => {
    const socket = connectSocket();
    const reload = () => { void client.invalidateQueries({ queryKey: chatKey(id) }); };
    const onMessage = ({ chatId, message }: { chatId: string; message: Message }) => {
      const key = [...chatKey(id), "conversations"];
      const chats = client.getQueryData<Chat[]>(key);
      const current = chats?.find((c) => c._id === chatId);
      if (!current || !chats) return reload();
      client.setQueryData(key, [
        { ...current, lastMessage: message, updatedAt: message.createdAt },
        ...chats.filter((c) => c._id !== chatId),
      ]);
    };
    socket.on("connect", reload);
    socket.on("receive-message", onMessage);
    return () => {
      socket.off("connect", reload);
      socket.off("receive-message", onMessage);
    };
  }, [client, id]);

  return { team, refresh };
}

export function mergeMessages(live: Message[], history: Message[]) {
  const unique = new Map([...history, ...live].map((message) => [message._id, message]));
  return [...unique.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
