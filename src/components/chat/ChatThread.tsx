import { mergeMessages, type Message, titleFor, useChats } from "./useChats";
import axiosClient from "@/api/axiosClient";
import { connectSocket, usePresence } from "@/api/socket";
import { useAuth } from "@/context/AuthContext";
import { Ionicons } from "@expo/vector-icons";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useState } from "react";
import {
    ActivityIndicator,
    AppState,
    FlatList,
    KeyboardAvoidingView,
    Platform,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BRAND = { 50: "#f4f7ec", 100: "#e6edd3", 500: "#80A33C", 700: "#4f6626" };

const getInitials = (name?: string) =>
  name?.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase() ?? "?";
const avatarPalette = ["#5C8A4B", "#4F7A3D", "#3F6B34", "#6FA05C", "#7CA666", "#457038"];
const getAvatarColor = (name?: string) => avatarPalette[(name?.charCodeAt(0) ?? 0) % avatarPalette.length];
const formatTime = (dateStr: string) =>
  new Date(dateStr).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

interface Page {
  messages: Message[];
  pagination: { page: number; hasMore: boolean };
}

export default function ChatThread() {
  const { chatId } = useLocalSearchParams<{ chatId: string }>();
  return <Conversation key={chatId} chatId={chatId} />;
}

function Conversation({ chatId }: { chatId: string }) {
  const { user } = useAuth();
  const router = useRouter();
  const { online, connected } = usePresence();
  const [live, setLive] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const { data: chats } = useChats();
  const activeChat = chats?.find((chat) => chat._id === chatId);
  const displayName = activeChat ? titleFor(activeChat, user?._id ?? "") : "Conversation";
  const other = activeChat?.participants.find((p) => p._id !== user?._id);
  const isOnline = !!other && online.has(other._id);
  const { data, isPending, isError, refetch, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfiniteQuery({
      queryKey: ["messages", user?._id, chatId],
      initialPageParam: 1,
      queryFn: async ({ pageParam, signal }) => {
        const res = await axiosClient.get<Page>("/chats/" + chatId + "/messages", {
          params: { page: pageParam, limit: 25 }, timeout: 12000, signal,
        });
        return res.data;
      },
      getNextPageParam: ({ pagination }) => pagination.hasMore ? pagination.page + 1 : undefined,
    });

  // History, acknowledgements and room events can contain the same stored message.
  const messages = mergeMessages(live, data?.pages.flatMap((page) => page.messages) ?? []);
  const append = useCallback((message: Message) => {
    setLive((items) => items.some((item) => item._id === message._id) ? items : [message, ...items]);
  }, []);

  useFocusEffect(useCallback(() => {
    const socket = connectSocket();
    const join = () => {
      socket.emit("join-chat", chatId);
      void refetch();
    };
    const receive = (event: { chatId: string; message: Message }) => {
      if (chatId === event.chatId) append(event.message);
    };
    socket.on("connect", join);
    socket.on("receive-message", receive);
    if (socket.connected) join();
    const listener = AppState.addEventListener("change", (s) => {
      if (s === "active") {
        if (socket.connected) void refetch();
        else connectSocket();
      }
    });
    return () => {
      listener.remove();
      if (socket.connected) socket.emit("leave-chat", chatId);
      socket.off("connect", join);
      socket.off("receive-message", receive);
    };
  }, [chatId, append, refetch]));

  const handleSend = () => {
    const text = input.trim();
    if (!text || sending) return;
    const socket = connectSocket();
    if (!socket.connected) {
      setError("Not connected. Your draft is saved here. Try again when online.");
      return;
    }
    setError("");
    setSending(true);
    socket.timeout(12000).emit("send-message", { chatId, text },
      (err: Error | null, result?: { message?: Message; error?: string }) => {
        setSending(false);
        if (err || !result?.message) {
          setError(result?.error || "Delivery unconfirmed. Check the conversation before retrying.");
          void refetch();
          return;
        }
        append(result.message);
        setInput("");
      });
  };

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <View className="flex-row items-center px-3 py-3 border-b" style={{ borderColor: BRAND[100] }}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace(user?.role === "hr" ? "/(hr)/(tabs)/chat" : "/(employee)/(tabs)/chat")} className="p-1.5 mr-1">
          <Ionicons name="chevron-back" size={22} color={BRAND[700]} />
        </TouchableOpacity>

        <View style={{ position: "relative" }}>
          <View
            style={{
              width: 40,
              height: 40,
              borderRadius: 20,
              justifyContent: "center",
              alignItems: "center",
              backgroundColor: activeChat?.isGroup ? BRAND[700] : getAvatarColor(displayName),
            }}
          >
            {activeChat?.isGroup ? (
              <Ionicons name="people" size={17} color="#fff" />
            ) : (
              <Text className="text-white text-xs font-bold">{getInitials(displayName)}</Text>
            )}
          </View>
          {!activeChat?.isGroup && isOnline && (
            <View
              style={{
                position: "absolute",
                bottom: 0,
                right: 0,
                width: 11,
                height: 11,
                borderRadius: 5.5,
                backgroundColor: "#22C55E",
                borderWidth: 2,
                borderColor: "#fff",
              }}
            />
          )}
        </View>

        <View className="ml-3 flex-1">
          <Text className="text-sm font-bold" style={{ color: BRAND[700] }} numberOfLines={1}>
            {displayName}
          </Text>
          <Text className="text-xs" style={{ color: isOnline ? "#22C55E" : "#94A3B8" }}>
            {!connected ? "Reconnecting…" : activeChat?.isGroup
              ? `${activeChat.participants.length} members`
              : isOnline
              ? "Active now"
              : "Offline"}
          </Text>
        </View>
      </View>

      <KeyboardAvoidingView
        className="flex-1"
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
      >
        {isError && (
          <TouchableOpacity style={{ padding: 16 }} onPress={() => void refetch()}>
            <Text style={{ color: "#9B3525" }}>Could not load messages. Tap to retry.</Text>
          </TouchableOpacity>
        )}
        {isPending ? (
          <View className="flex-1 justify-center items-center">
            <ActivityIndicator color={BRAND[500]} />
          </View>
        ) : (
          <FlatList
            data={messages}
            keyExtractor={(item) => item._id}
            inverted
            contentContainerStyle={{ paddingHorizontal: 16, paddingVertical: 12 }}
            onEndReached={() => { if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage(); }}
            onEndReachedThreshold={0.3}
            ListFooterComponent={
              isFetchingNextPage ? <ActivityIndicator color={BRAND[500]} style={{ marginVertical: 10 }} /> : undefined
            }
            renderItem={({ item }) => {
              const isMine = item.sender?._id === user?._id;
              return (
                <View className={`flex-row ${isMine ? "justify-end" : "justify-start"} mb-2.5`}>
                  <View style={{ maxWidth: "75%" }}>
                    {!isMine && activeChat?.isGroup && (
                      <Text className="text-[10px] font-semibold mb-1 px-1" style={{ color: "#64748B" }}>
                        {item.sender?.name ?? "Former colleague"}
                      </Text>
                    )}
                    <View
                      className="px-4 py-2.5 rounded-2xl"
                      style={{
                        backgroundColor: isMine ? BRAND[700] : BRAND[50],
                        borderBottomRightRadius: isMine ? 4 : 16,
                        borderBottomLeftRadius: isMine ? 16 : 4,
                      }}
                    >
                      <Text className="text-sm leading-5" style={{ color: isMine ? "#fff" : BRAND[700] }}>
                        {item.text}
                      </Text>
                    </View>
                    <Text
                      className={`text-[10px] mt-1 px-1 ${isMine ? "text-right" : "text-left"}`}
                      style={{ color: "#94A3B8" }}
                    >
                      {formatTime(item.createdAt)}
                    </Text>
                  </View>
                </View>
              );
            }}
          />
        )}

        {!!error && <Text accessibilityRole="alert" style={{ paddingHorizontal: 16, color: "#9B3525" }}>{error}</Text>}
        <View className="flex-row items-center px-4 py-3 border-t gap-2.5" style={{ borderColor: BRAND[100] }}>
          <TextInput
            value={input}
            editable={!sending}
            onChangeText={(text) => { setInput(text); setError(""); }}
            placeholder="Type a message..."
            placeholderTextColor="#94A3B8"
            className="flex-1 px-4 py-2.5 rounded-full text-sm text-gray-800"
            style={{ backgroundColor: BRAND[50], maxHeight: 120 }}
            multiline
          />
          <TouchableOpacity
            onPress={handleSend}
            accessibilityLabel="Send message"
            disabled={sending || !input.trim()}
            className="w-12 h-12 rounded-full justify-center items-center"
            style={{ backgroundColor: BRAND[700], opacity: input.trim() ? 1 : 0.4 }}
          >
            {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={17} color="#fff" />}
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
