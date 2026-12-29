// src/app/(employee)/(tabs)/home.tsx
import { clock, elapsed } from "@/api/attendance";
import { useShift, useElapsedTime } from "@/components/attendance/useShift";
import { useLocationStatus } from "@/components/attendance/ShiftTracker";
import { useAuth } from "@/context/AuthContext";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Dimensions,
  NativeScrollEvent,
  NativeSyntheticEvent,
  RefreshControl,
  ScrollView,
  StatusBar,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const { width } = Dimensions.get("window");
const HEADER_HEIGHT = Math.max(384, Math.min(width * 1.15, 465));
const CARD_WIDTH = Math.max(168, width * 0.43);
const CARD_SPACING = 12;

const PALETTE = {
  dark: "#11615D",
  darkDeep: "#11615D",
  mint: "#5FE0B8",
  mintLight: "#E6FBF4",
  blue: "#4A6CF7",
  blueLight: "#EBEEFE",
  purple: "#7C6FF0",
  purpleLight: "#F0EEFE",
  amber: "#F5A623",
  amberLight: "#FFF6E5",
  rose: "#F0637A",
  roseLight: "#FDECEF",
};

// এখানে route প্রপার্টি যোগ করা হয়েছে
const menuItems: {
  key: string;
  label: string;
  sub: string;
  icon: keyof typeof Ionicons.glyphMap;
  bg: string;
  tint: string;
  route: string; 
}[] = [
  { key: "clock_in_out", label: "Clock In/Out", sub: "My shifts", icon: "time-outline", bg: PALETTE.blueLight, tint: PALETTE.blue, route: "/DailyLog/DailyLog" },
  { key: "job_report", label: "Job Report", sub: "Submit new", icon: "document-text-outline", bg: PALETTE.mintLight, tint: "#0E9F76", route: "/JobReport/JobReport" },
  { key: "incident_report", label: "Incident Report", sub: "Report issue", icon: "warning-outline", bg: PALETTE.amberLight, tint: PALETTE.amber, route: "/incidentReport/IncidentReport" },
  { key: "leave_report", label: "Leave Report", sub: "History", icon: "calendar-outline", bg: PALETTE.purpleLight, tint: PALETTE.purple, route: "/leaveReport/LeaveReport" },
];

const colleaguesOnLeave = [
  { key: "1", name: "Nusrat Jahan", dept: "Design", initials: "NJ", color: "#7C6FF0" },
  { key: "2", name: "Tanvir Ahmed", dept: "Engineering", initials: "TA", color: "#4A6CF7" },
];

export default function EmployeeHome() {
  const { user } = useAuth();
  const router = useRouter();
  const { data: shift, refetch, isRefetching, isPending, isError } = useShift();
  const now = useElapsedTime(!!shift);
  const location = useLocationStatus();
  const [activeIndex, setActiveIndex] = useState(0);

  const today = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const hour = new Date().getHours();
  const greeting = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  // onPress ফাংশন আপডেট করা হলো
  const handlePress = (route: string) => {
    router.push(route as any);
  };

  const handleCarouselScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const index = Math.round(x / (CARD_WIDTH + CARD_SPACING));
    if (index !== activeIndex && index >= 0 && index < menuItems.length) {
      setActiveIndex(index);
    }
  };

  return (
    <View className="flex-1 bg-white">
      <StatusBar barStyle="light-content" />
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 30 }}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor="#fff" />}>

      <View style={{ height: HEADER_HEIGHT, overflow: "hidden" }}>
        <LinearGradient
          colors={[PALETTE.darkDeep, PALETTE.dark]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ flex: 1, borderBottomLeftRadius: 32, borderBottomRightRadius: 32 }}
        >
          <View
            style={{
              position: "absolute",
              width: 200,
              height: 200,
              borderRadius: 200,
              backgroundColor: "rgba(95,224,184,0.06)",
              top: -50,
              right: -40,
            }}
          />
          <View
            style={{
              position: "absolute",
              width: 26,
              height: 26,
              borderRadius: 26,
              backgroundColor: PALETTE.mint,
              opacity: 0.85,
              bottom: 40,
              left: 24,
            }}
          />

          <SafeAreaView edges={["top"]} style={{ flex: 1 }}>
            <View className="flex-row justify-between items-center px-5 pt-3">
              <View className="flex-row items-center gap-3">
                <View
                  className="w-11 h-11 rounded-full justify-center items-center"
                  style={{ backgroundColor: "rgba(255,255,255,0.15)", borderWidth: 1.5, borderColor: "rgba(255,255,255,0.3)" }}
                >
                  <Text className="text-white font-bold text-base">
                    {user?.name?.charAt(0)?.toUpperCase() ?? "?"}
                  </Text>
                </View>
                <View>
                  <Text className="text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>
                    {greeting},
                  </Text>
                  <Text className="text-white text-base font-bold">{user?.name ?? "Employee"}</Text>
                </View>
              </View>

              <TouchableOpacity
                className="w-10 h-10 rounded-full justify-center items-center"
                style={{ backgroundColor: "rgba(255,255,255,0.1)" }}
              >
                <Ionicons name="notifications-outline" size={18} color="#fff" />
                <View
                  className="absolute top-2 right-2.5 w-2 h-2 rounded-full"
                  style={{ backgroundColor: PALETTE.mint, borderWidth: 1, borderColor: PALETTE.dark }}
                />
              </TouchableOpacity>
            </View>

            <Text className="text-xs px-5 mt-1" style={{ color: "rgba(255,255,255,0.4)" }}>
              {today}
            </Text>

            <View className="flex-1 items-center justify-center" style={{ paddingBottom: 26 }}>
              <Text
                className="text-xs font-semibold tracking-widest"
                style={{ color: "rgba(255,255,255,0.5)", letterSpacing: 2 }}
              >
                {shift ? "CURRENT SHIFT" : "ATTENDANCE"}
              </Text>
              <Text className="text-white font-bold mt-2" style={{ fontSize: shift ? 48 : 30, fontVariant: ["tabular-nums"] }}>
                {shift ? elapsed(shift.clockInAt, now) : isPending ? "Checking…" : isError ? "Unavailable" : "Off the clock"}
              </Text>

              {shift && (
                <Text style={{ color: "#CBF9E8", fontSize: 13, textAlign: "center", marginHorizontal: 16 }}>
                  {clock(shift.clockInAt)} · {location}
                </Text>
              )}
              <TouchableOpacity
                onPress={() => router.push("/(employee)/(tabs)/DailyLog/DailyLog")}
                activeOpacity={0.85}
                className="flex-row items-center gap-2 px-6 py-3 rounded-full mt-5"
                style={{ backgroundColor: PALETTE.mint }}
              >
                <Ionicons name={shift ? "stop" : "play"} size={15} color={PALETTE.darkDeep} />
                <Text className="text-sm font-bold" style={{ color: PALETTE.darkDeep }}>
                  {shift ? "Clock Out" : isError || isPending ? "View shifts" : "Clock In"}
                </Text>
              </TouchableOpacity>
            </View>
          </SafeAreaView>
        </LinearGradient>
      </View>

        {/* Menu Carousel — clean cards with themed shadows, no clipping */}
        <View style={{ marginBottom: 26, marginTop: 24 }}>
          <View className="flex-row items-center justify-between px-6 mb-3">
            <Text className="text-base font-bold" style={{ color: PALETTE.dark }}>
              Quick Access
            </Text>
            <View className="flex-row gap-1.5">
              {menuItems.map((_, i) => (
                <View
                  key={i}
                  style={{
                    width: activeIndex === i ? 18 : 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: PALETTE.dark,
                    opacity: activeIndex === i ? 1 : 0.3,
                  }}
                />
              ))}
            </View>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={CARD_WIDTH + CARD_SPACING}
            decelerationRate="fast"
            contentContainerStyle={{ paddingHorizontal: 26, gap: CARD_SPACING, paddingVertical: 8 }}
            style={{ overflow: "visible" }}
            onScroll={handleCarouselScroll}
            scrollEventThrottle={32}
          >
            {menuItems.map((item) => (
              <TouchableOpacity
                key={item.key}
                onPress={() => handlePress(item.route)} // <-- এখানে route পাস করা হয়েছে
                activeOpacity={0.85}
                style={{
                  width: CARD_WIDTH,
                  backgroundColor: "#fff",
                  padding: 14,
                  flexDirection: "row",
                  alignItems: "center",
                  borderWidth: 1,
                  borderColor: "#F8FAFC",
                  shadowColor: item.tint,
                  shadowOffset: { width: 0, height: 6 },
                  shadowOpacity: 0.08,
                  shadowRadius: 12,
                  elevation: 4,
                }}
              >
                <View
                  className="w-10 h-10 justify-center items-center mr-3"
                  style={{ backgroundColor: item.bg, borderRadius: 10 }}
                >
                  <Ionicons name={item.icon} size={18} color={item.tint} />
                </View>

                <View className="flex-1">
                  <Text className="text-[10px] text-gray-400 font-medium" numberOfLines={1}>
                    {item.label}
                  </Text>
                  <Text className="text-sm font-bold text-gray-800 mt-0.5" numberOfLines={1}>
                    {item.sub}
                  </Text>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* White content container */}
        <View className="bg-white flex-1 rounded-t-[32px] pt-6" style={{ minHeight: 500 }}>
          {/* Announcement banner — upgraded to a stunning gradient card */}
          <View className="px-5 mb-7">
            <LinearGradient
              colors={["#11615D", "#0A3B39"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                borderRadius: 20,
                padding: 16,
                flexDirection: "row",
                alignItems: "center",
                shadowColor: "#11615D",
                shadowOffset: { width: 0, height: 6 },
                shadowOpacity: 0.2,
                shadowRadius: 12,
                elevation: 4,
              }}
            >
              <View
                className="w-10 h-10 rounded-full justify-center items-center mr-3"
                style={{ backgroundColor: "rgba(255,255,255,0.18)" }}
              >
                <Ionicons name="megaphone-outline" size={18} color="#fff" />
              </View>
              <View className="flex-1">
                <Text className="text-white text-sm font-bold">New HR policy update</Text>
                <Text className="text-xs mt-0.5" style={{ color: "rgba(255,255,255,0.68)" }}>
                  Tap to read the latest announcement
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.6)" />
            </LinearGradient>
          </View>

          {/* Next Holiday */}
          <View className="px-5">
            <Text className="text-base font-bold mb-3" style={{ color: PALETTE.dark }}>
              Next Holiday
            </Text>
            <View
              className="rounded-2xl p-4 flex-row items-center justify-between"
              style={{
                backgroundColor: PALETTE.mintLight,
                borderWidth: 1,
                borderColor: "rgba(95,224,184,0.3)",
                shadowColor: "#0E9F76",
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.04,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              <View>
                <Text className="text-sm font-bold" style={{ color: PALETTE.dark }}>
                  Tuesday, 17 August
                </Text>
                <Text className="text-xs mt-0.5" style={{ color: "#0E9F76" }}>
                  Independence Day
                </Text>
              </View>
              <View className="w-11 h-11 rounded-full justify-center items-center" style={{ backgroundColor: PALETTE.dark }}>
                <Ionicons name="calendar" size={20} color="#fff" />
              </View>
            </View>
          </View>

          {/* Colleagues on leave */}
          <View className="mt-7 px-5">
            <View className="flex-row items-center justify-between mb-3">
              <Text className="text-base font-bold" style={{ color: PALETTE.dark }}>
                On Leave Today
              </Text>
              <Text className="text-xs font-semibold" style={{ color: PALETTE.blue }}>
                See all
              </Text>
            </View>

            {colleaguesOnLeave.length === 0 ? (
              <View
                className="bg-white rounded-2xl p-5 items-center border"
                style={{
                  borderColor: "#F1F5F9",
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 4 },
                  shadowOpacity: 0.02,
                  shadowRadius: 8,
                  elevation: 1,
                }}
              >
                <Ionicons name="sunny-outline" size={26} color={PALETTE.amber} />
                <Text className="text-xs text-gray-400 mt-2">Everyones in today</Text>
              </View>
            ) : (
              <View className="gap-2.5">
                {colleaguesOnLeave.map((c) => (
                  <View
                    key={c.key}
                    className="flex-row items-center bg-white rounded-2xl p-3.5 border"
                    style={{
                      borderColor: "#F8FAFC",
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 4 },
                      shadowOpacity: 0.03,
                      shadowRadius: 8,
                      elevation: 2,
                    }}
                  >
                    <View
                      className="w-10 h-10 rounded-full justify-center items-center mr-3"
                      style={{
                        backgroundColor: c.color + "15",
                        borderWidth: 1.5,
                        borderColor: c.color,
                      }}
                    >
                      <Text className="text-xs font-bold" style={{ color: c.color }}>
                        {c.initials}
                      </Text>
                    </View>
                    <View className="flex-1">
                      <Text className="text-sm font-semibold text-gray-800">{c.name}</Text>
                      <Text className="text-xs text-gray-400">{c.dept}</Text>
                    </View>
                    <View className="px-2.5 py-1 rounded-full" style={{ backgroundColor: PALETTE.amberLight }}>
                      <Text className="text-[10px] font-bold" style={{ color: PALETTE.amber }}>
                        On Leave
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Who's on Birthday */}
          <View className="mt-7 px-5" style={{ marginBottom: 20 }}>
            <Text className="text-base font-bold" style={{ color: PALETTE.dark }}>
              Whos on Birthday
            </Text>
            <View
              className="bg-white rounded-2xl p-5 mt-3 items-center border"
              style={{
                borderColor: "#F8FAFC",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 4 },
                shadowOpacity: 0.03,
                shadowRadius: 8,
                elevation: 2,
              }}
            >
              <View
                className="w-12 h-12 rounded-full justify-center items-center mb-2"
                style={{ backgroundColor: PALETTE.amberLight }}
              >
                <Ionicons name="gift-outline" size={22} color={PALETTE.amber} />
              </View>
              <Text className="text-xs text-gray-400 font-medium">No birthdays today</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}