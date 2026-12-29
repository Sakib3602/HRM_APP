import axiosClient from "@/api/axiosClient";
import { usePresence } from "@/api/socket";
import { Chat, chatKey, titleFor, useChats, useTeam } from "./useChats";
import { useAuth } from "@/context/AuthContext";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Alert,
  Modal,
  RefreshControl,
  StatusBar,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const BRAND = {
  50: "#f4f7ec",
  100: "#e6edd3",
  200: "#c8d9a3",
  400: "#9dbd5e",
  500: "#80A33C",
  600: "#698532",
  700: "#4f6626",
};

const getInitials = (name?: string) =>
  name?.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase() ?? "?";
const avatarPalette = ["#5C8A4B", "#4F7A3D", "#3F6B34", "#6FA05C", "#7CA666", "#457038"];
const getAvatarColor = (name?: string) => avatarPalette[(name?.charCodeAt(0) ?? 0) % avatarPalette.length];
const formatTime = (dateStr: string) =>
  new Date(dateStr).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

export default function ChatList() {
  const { user } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const id = user?._id ?? "";
  const isHR = user?.role === "hr";
  const { online: onlineIds, connected } = usePresence();
  const { team, refresh } = useTeam(id);
  const { data: myChats = [], isLoading, isError, isRefetching } = useChats();
  const employees = team.data ?? [];
  const openChat = (chat: Chat) => router.push({
    pathname: isHR ? "/(hr)/(tabs)/chat/[chatId]" : "/(employee)/(tabs)/chat/[chatId]",
    params: { chatId: chat._id },
  });

  const created = (chat: Chat) => {
    queryClient.setQueryData<Chat[]>([...chatKey(id), "conversations"], (old = []) =>
      [chat, ...old.filter((item) => item._id !== chat._id)]);
    openChat(chat);
  };

  // Group creation state
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedForGroup, setSelectedForGroup] = useState<string[]>([]);

  const startDirectChatMutation = useMutation({
    mutationFn: async (employeeId: string) => {
      const res = await axiosClient.post("/chats/direct", { employeeId }, { timeout: 12000 });
      return res.data as Chat;
    },
    onSuccess: created,
    onError: () => Alert.alert("Could not open chat", "Check your connection and try again."),
  });

  const createGroupMutation = useMutation({
    mutationFn: async () => {
      const res = await axiosClient.post("/chats/group", {
        groupName,
        participantIds: selectedForGroup,
      }, { timeout: 12000 });
      return res.data as Chat;
    },
    onError: () => Alert.alert("Could not create group", "Check your connection and try again."),
    onSuccess: (chat) => {
      setGroupModalOpen(false);
      setGroupName("");
      setSelectedForGroup([]);
      created(chat);
    },
  });

  const toggleGroupMember = (id: string) => {
    setSelectedForGroup((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const filter = search.trim().toLowerCase();
  const filteredChats = myChats.filter((chat) => titleFor(chat, id).toLowerCase().includes(filter));
  const suggestedPeople = employees.filter((p) =>
    [p.name, p.email, p.department].some((field) => field?.toLowerCase().includes(filter)));
  const groupCandidates = employees;
  const startChat = (personId: string) => {
    const existing = myChats.find((chat) =>
      !chat.isGroup && chat.participants.some((person) => person._id === personId));
    if (existing) return openChat(existing);
    if (!startDirectChatMutation.isPending) startDirectChatMutation.mutate(personId);
  };

  return (
    <SafeAreaView className="flex-1 bg-white" edges={["top"]}>
      <StatusBar barStyle="dark-content" />

      {/* Header with New Group button */}
      <View className="px-5 pt-2 pb-3 flex-row items-center justify-between">
        <View>
          <Text className="text-2xl font-bold" style={{ color: BRAND[700] }}>
            Team Chat
          </Text>
          <Text className="text-sm mt-0.5" style={{ color: "#64748B" }}>
            {team.isLoading ? "Loading team…" : team.isError ? "Team unavailable" : employees.length + (employees.length === 1 ? " colleague" : " colleagues")}
          </Text>
        </View>
        {isHR && <TouchableOpacity
          onPress={() => setGroupModalOpen(true)}
          activeOpacity={0.85}
          className="flex-row items-center gap-1.5 px-3.5 py-2.5 rounded-xl"
          style={{ backgroundColor: BRAND[700] }}
        >
          <Ionicons name="people" size={14} color="#fff" />
          <Text className="text-xs font-bold text-white">New Group</Text>
        </TouchableOpacity>}
      </View>
      {(isError || team.isError || !connected) && (
        <TouchableOpacity accessibilityRole="button" onPress={() => void refresh()}
          style={{ marginHorizontal: 20, marginBottom: 10, backgroundColor: "#FFF5DE", borderRadius: 12,
            minHeight: 48, padding: 12, flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={{ flex: 1, color: "#72471D" }}>
            {isError || team.isError ? "Could not load team chat. Check your connection." : "Connecting to live chat…"}
          </Text>
          <Text style={{ fontWeight: "700", color: "#633C12" }}>Retry</Text>
        </TouchableOpacity>
      )}

      {/* Search */}
      <View className="px-5 mb-3">
        <View className="flex-row items-center rounded-2xl px-3.5" style={{ backgroundColor: BRAND[50] }}>
          <Ionicons name="search" size={16} color={BRAND[400]} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search people and groups"
            placeholderTextColor="#64748B"
            className="flex-1 py-3 px-2.5 text-sm text-gray-800"
          />
        </View>
      </View>

      {/* Suggested people strip */}
      {suggestedPeople.length > 0 && (
        <View className="mb-2">
          <Text className="px-5 text-[11px] font-bold uppercase tracking-wide mb-2.5" style={{ color: "#64748B" }}>
            People
          </Text>
          <FlatList
            horizontal
            data={suggestedPeople}
            keyExtractor={(item) => item._id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, gap: 16 }}
            renderItem={({ item }) => {
              const isOnline = onlineIds.has(item._id);
              return (
                <TouchableOpacity
                  onPress={() => startChat(item._id)}
                  activeOpacity={0.8}
                  style={{ width: 76, alignItems: "center" }}
                >
                  <View style={{ position: "relative" }}>
                    <View
                      className="w-14 h-14 rounded-full justify-center items-center"
                      style={{
                        backgroundColor: getAvatarColor(item.name),
                        borderWidth: isOnline ? 2.5 : 0,
                        borderColor: "#22C55E",
                      }}
                    >
                      <Text className="text-white text-base font-bold">{getInitials(item.name)}</Text>
                    </View>
                    {isOnline && (
                      <View
                        style={{
                          position: "absolute",
                          bottom: 0,
                          right: 0,
                          width: 14,
                          height: 14,
                          borderRadius: 7,
                          backgroundColor: "#22C55E",
                          borderWidth: 2,
                          borderColor: "#fff",
                        }}
                      />
                    )}
                  </View>
                  <Text className="text-[11px] mt-1.5 text-center" style={{ color: BRAND[700] }} numberOfLines={1}>
                    {item.name.split(" ")[0] + (item.role === "hr" ? " (HR)" : "")}
                  </Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {/* Recent chats */}
      {isLoading ? (
        <View className="flex-1 justify-center items-center">
          <ActivityIndicator color={BRAND[500]} />
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={filteredChats}
          keyExtractor={(item) => item._id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 20 }}
          refreshControl={<RefreshControl refreshing={isRefetching || team.isRefetching} onRefresh={() => void refresh()} tintColor={BRAND[500]} />}
          ListHeaderComponent={filteredChats.length ? (
              <Text className="px-3 text-[11px] font-bold uppercase tracking-wide mb-1" style={{ color: "#64748B" }}>
                Recent
              </Text>
            ) : undefined}
          ListEmptyComponent={
            <View className="items-center py-16">
              <Ionicons name="chatbubbles-outline" size={34} color={BRAND[600]} />
              <Text className="text-sm font-semibold mt-2" style={{ color: BRAND[700] }}>
                {isError ? "Chats unavailable" : filter ? "No matching conversations" : "No conversations yet"}
              </Text>
              <Text className="text-xs mt-1" style={{ color: "#64748B" }}>
                {isError ? "Pull down to try again" : suggestedPeople.length ? "Tap a colleague above to start chatting" : "Pull down to refresh your team"}
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            const displayName = titleFor(item, id);
            const other = !item.isGroup ? item.participants.find((p) => p._id !== user?._id) : null;
            const isOnline = other ? onlineIds.has(other._id) : false;

            return (
              <TouchableOpacity
                onPress={() => openChat(item)}
                activeOpacity={0.7}
                className="flex-row items-center px-3 py-2.5 rounded-2xl mb-1"
              >
                <View style={{ position: "relative" }}>
                  <View
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: 26,
                      justifyContent: "center",
                      alignItems: "center",
                      backgroundColor: item.isGroup ? BRAND[700] : getAvatarColor(displayName),
                    }}
                  >
                    {item.isGroup ? (
                      <Ionicons name="people" size={20} color="#fff" />
                    ) : (
                      <Text className="text-white text-sm font-bold">{getInitials(displayName)}</Text>
                    )}
                  </View>
                  {!item.isGroup && isOnline && (
                    <View
                      style={{
                        position: "absolute",
                        bottom: 0,
                        right: 0,
                        width: 13,
                        height: 13,
                        borderRadius: 6.5,
                        backgroundColor: "#22C55E",
                        borderWidth: 2,
                        borderColor: "#fff",
                      }}
                    />
                  )}
                </View>

                <View className="flex-1 ml-3">
                  <View className="flex-row justify-between items-center">
                    <Text className="text-sm font-semibold flex-1" style={{ color: BRAND[700] }} numberOfLines={1}>
                      {displayName}
                    </Text>
                    {item.lastMessage && (
                      <Text className="text-[10px] ml-2" style={{ color: "#64748B" }}>
                        {formatTime(item.lastMessage.createdAt)}
                      </Text>
                    )}
                  </View>
                  <Text className="text-xs mt-0.5" style={{ color: "#64748B" }} numberOfLines={1}>
                    {item.lastMessage ? item.lastMessage.text : "No messages yet"}
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      {/* Create Group Modal */}
      <Modal
        visible={groupModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setGroupModalOpen(false)}
      >
        <View className="flex-1 justify-end" style={{ backgroundColor: "rgba(15,23,42,0.45)" }}>
          <View className="bg-white rounded-t-3xl" style={{ maxHeight: "85%" }}>
            <View className="flex-row justify-between items-center px-5 pt-5 pb-3">
              <Text className="text-lg font-bold" style={{ color: BRAND[700] }}>
                Create Group Chat
              </Text>
              <TouchableOpacity onPress={() => setGroupModalOpen(false)}>
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <View className="px-5 mb-4">
              <Text className="text-xs font-bold mb-1.5" style={{ color: BRAND[700] }}>
                Group name
              </Text>
              <TextInput
                value={groupName}
                onChangeText={setGroupName}
                placeholder="e.g. Sales Team"
                placeholderTextColor="#9CA3AF"
                className="rounded-xl px-4 py-3 text-sm text-gray-800"
                style={{ backgroundColor: BRAND[50] }}
              />
            </View>

            <View className="px-5 mb-2 flex-row items-center justify-between">
              <Text className="text-xs font-bold" style={{ color: BRAND[700] }}>
                Select members
              </Text>
              <Text className="text-xs font-bold" style={{ color: BRAND[500] }}>
                {selectedForGroup.length} selected
              </Text>
            </View>

            <FlatList
              data={groupCandidates}
              keyExtractor={(item) => item._id}
              contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 12 }}
              style={{ maxHeight: 280 }}
              renderItem={({ item }) => {
                const checked = selectedForGroup.includes(item._id);
                return (
                  <TouchableOpacity
                    onPress={() => toggleGroupMember(item._id)}
                    activeOpacity={0.7}
                    className="flex-row items-center gap-3 px-3 py-2.5 rounded-xl mb-1"
                    style={{ backgroundColor: checked ? BRAND[100] : "transparent" }}
                  >
                    <View
                      className="w-9 h-9 rounded-full justify-center items-center"
                      style={{ backgroundColor: getAvatarColor(item.name) }}
                    >
                      <Text className="text-white text-xs font-bold">{getInitials(item.name)}</Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-semibold" style={{ color: BRAND[700] }}>
                        {item.name}
                      </Text>
                      <Text className="text-xs" style={{ color: "#64748B" }}>
                        {item.department}
                      </Text>
                    </View>
                    <View
                      className="w-5 h-5 rounded-full justify-center items-center"
                      style={{
                        backgroundColor: checked ? BRAND[500] : "transparent",
                        borderWidth: checked ? 0 : 1.5,
                        borderColor: "#CBD5E1",
                      }}
                    >
                      {checked && <Ionicons name="checkmark" size={13} color="#fff" />}
                    </View>
                  </TouchableOpacity>
                );
              }}
            />

            <View className="px-5 py-4 border-t flex-row gap-3" style={{ borderColor: BRAND[50] }}>
              <TouchableOpacity
                onPress={() => setGroupModalOpen(false)}
                className="flex-1 rounded-xl py-3 items-center"
                style={{ backgroundColor: BRAND[50] }}
              >
                <Text className="text-sm font-bold" style={{ color: "#64748B" }}>
                  Cancel
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => createGroupMutation.mutate()}
                disabled={!groupName.trim() || selectedForGroup.length < 2 || createGroupMutation.isPending}
                className="flex-1 rounded-xl py-3 items-center"
                style={{
                  backgroundColor: BRAND[700],
                  opacity: !groupName.trim() || selectedForGroup.length < 2 ? 0.5 : 1,
                }}
              >
                {createGroupMutation.isPending ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text className="text-sm font-bold text-white">Create Group</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
