import { attendance, clock, dateLabel, disconnected, elapsed, labels, problem, type Capture } from "@/api/attendance";
import { getSocket } from "@/api/socket";
import FaceCapture, { removePhotos, type CameraRequest } from "@/components/attendance/FaceCapture";
import { useLocationStatus } from "@/components/attendance/ShiftTracker";
import { styles as s, teal } from "@/components/attendance/styles";
import { shiftKeys, useElapsedTime, useShift } from "@/components/attendance/useShift";
import { useAuth } from "@/context/AuthContext";
import { Ionicons } from "@expo/vector-icons";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useFocusEffect, useRouter } from "expo-router";
import { useCallback, useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Alert, Linking, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

function Action({ label, press, disabled, busy }: {
  label: string; press: () => void; disabled?: boolean; busy: string;
}) {
  return (
    <Pressable accessibilityRole="button" disabled={!!busy || disabled} onPress={press}
      style={[s.button, (disabled || !!busy) && { opacity: 0.55 }]}>
      {busy ? <ActivityIndicator color="#fff" /> : null}
      <Text style={s.buttonLabel}>{busy || label}</Text>
    </Pressable>
  );
}

export default function DailyLog() {
  const { user } = useAuth();
  const id = user?._id ?? "";
  const router = useRouter();
  const keys = shiftKeys(id);
  const client = useQueryClient();
  const current = useShift();
  const shift = current.data;
  const location = useLocationStatus();
  const face = useQuery({
    queryKey: keys.face, queryFn: attendance.face,
    refetchInterval: q => q.state.data?.status === "pending" ? 30000 : false,
  });
  const history = useQuery({ queryKey: keys.history, queryFn: attendance.history });
  const now = useElapsedTime(!!shift);
  const [camera, setCamera] = useState<CameraRequest | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lock = useRef(false);
  const active = useRef(true);
  const status = face.data?.status;
  const register = status === "none" || status === "rejected";
  const loadError = current.error ?? face.error;

  const refresh = useCallback(() => client.invalidateQueries({ queryKey: ["attendance", id] }), [client, id]);
  useFocusEffect(useCallback(() => {
    active.current = true;
    void refresh();
    const socket = getSocket();
    // Recover the server's saved state after USB/Wi-Fi returns. Never replay an upload.
    const reconnect = () => {
      const queries = client.getQueryCache().findAll({ queryKey: ["attendance", id] });
      if (queries.some(query => disconnected(query.state.error))) {
        setError("");
        void refresh();
      }
    };
    socket.on("connect", reconnect);
    return () => {
      socket.off("connect", reconnect);
      active.current = false;
      setCamera(null);
    };
  }, [client, id, refresh]));

  const run = async (label: string, work: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(label);
    setError("");
    try { await work(); }
    catch (err) {
      setError(problem(err));
      scroll.current?.scrollTo({ y: 0, animated: false });
      void refresh();
    } finally {
      lock.current = false;
      setBusy("");
    }
  };

  const begin = () => {
    if (!face.data || lock.current || shift) return;
    setError("");
    if (register) setCamera({ kind: "register", steps: face.data.steps });
    else if (status === "approved") setCamera({ kind: "clock-in" });
  };

  const cancel = useCallback((reason?: string) => {
    setCamera(null);
    if (reason) {
      setError(reason);
      scroll.current?.scrollTo({ y: 0, animated: false });
    }
  }, []);

  const submit = (capture: Capture, photos: string[]) => {
    if (!active.current || lock.current) return removePhotos(photos);
    setCamera(null);
    void run(capture.kind === "register" ? "Saving registration…" : "Checking your face…", async () => {
      try {
        const result = await attendance.submit(capture, photos);
        if ("shift" in result) {
          client.setQueryData(keys.current, result.shift);
          Alert.alert("Clocked in", result.shift.status === "review" ?
            "You can start work. HR will review your face check." : "Started at " + clock(result.shift.clockInAt));
        } else {
          client.setQueryData(keys.face, result.face);
          Alert.alert("Photo saved", "Your registration is with HR. You can clock in after approval.");
        }
        void refresh();
      } finally {
        removePhotos(photos);
      }
    });
  };

  const clockOut = () => Alert.alert("Clock out?", "This ends your shift and stops location sharing.", [
    { text: "Cancel", style: "cancel" },
    { text: "Clock out", onPress: () => void run("Clocking out…", async () => {
      const ended = await attendance.clockOut();
      client.setQueryData(keys.current, null);
      void refresh();
      Alert.alert("Clocked out", "Time worked " + elapsed(ended.clockInAt, ended.clockOutAt ?? Date.now()));
    }) },
  ]);

  return (
    <SafeAreaView style={s.page} edges={["top"]}>
      <ScrollView ref={scroll} contentContainerStyle={s.body} refreshControl={
        <RefreshControl refreshing={current.isRefetching || face.isRefetching} onRefresh={() => void refresh()} />
      }>
        <View style={s.row}>
          <Pressable accessibilityLabel="Back to home" style={s.action} onPress={() => router.navigate("/(employee)/(tabs)/home")}>
            <Ionicons name="arrow-back" color={teal} size={25}/>
          </Pressable>
          <Text style={[s.heading, { flex: 1 }]}>Clock in / out</Text>
          {!register && <Pressable accessibilityRole="button" disabled={!!busy} style={[s.action, { gap: 2 }]}
            onPress={() => setCamera({ kind: "preview" })}>
            <Ionicons name="camera-outline" color={teal} size={22} />
            <Text style={s.status}>Test camera</Text>
          </Pressable>}
        </View>
        {!!error && (!loadError || shift) && <Text accessibilityRole="alert" style={s.alert}>{error}</Text>}

        {shift ? (
          <>
            <View style={[s.card, { backgroundColor: teal }]}>
              <Text style={[s.strong, { color: "#ACF7DD" }]}>Clocked in at {clock(shift.clockInAt)}</Text>
              <Text style={s.timer}>{elapsed(shift.clockInAt, now)}</Text>
              <Text style={[s.text, { color: "white" }]}>{labels[shift.status]}</Text>
              <View style={s.row}>
                <Ionicons name="location-outline" size={20} color="white" />
                <Text style={[s.text, { flex: 1, color: "white" }]}>{location}</Text>
              </View>
            </View>
            <Action label="Clock out" press={clockOut} busy={busy} />
            {location.startsWith("Location unavailable") && (
              <Pressable style={s.action} onPress={() => void Linking.openSettings()}><Text style={s.link}>Check location settings</Text></Pressable>
            )}
          </>
        ) : current.isPending || face.isPending ? (
          <View style={s.card}><ActivityIndicator color={teal} /><Text style={s.text}>Loading your shift…</Text></View>
        ) : loadError ? (
          <View style={s.card}>
            <Text accessibilityRole="alert" style={s.alert}>{problem(loadError)}</Text>
            <Action label={disconnected(loadError) ? "Retry connection" : "Retry"} press={() => {
              setError("");
              void refresh();
            }} busy={current.isFetching || face.isFetching ? "Connecting…" : busy} />
          </View>
        ) : status === "pending" ? (
          <View style={s.card}>
            <Ionicons name="hourglass-outline" size={28} color={teal} />
            <Text style={s.title}>Waiting for HR approval</Text>
            {face.data?.photoSaved && <Text style={s.strong}>Registration photo saved</Text>}
            <Text style={s.text}>Once HR approves your photo, you can clock in here.</Text>
            <Action label="Check approval" press={() => void refresh()} disabled={face.isFetching} busy={busy} />
          </View>
        ) : register ? (
          <View style={s.card}>
            <Ionicons name="scan-outline" size={32} color={teal} />
            <Text style={s.title}>{status === "rejected" ? "Register again" : "Register your face"}</Text>
            <Text style={s.text}>Open the front camera, then tap Start capture. Follow the three countdowns in good light. HR approves your photo before your first shift.</Text>
            <Text style={s.text}>Your company keeps your face data and one photo for clock-in while you work here. Clock-in photos are kept for 30 days and shift locations for 90 days. Only your company’s HR can view these records.</Text>
            <Action label="I agree and open camera" press={begin} busy={busy} />
          </View>
        ) : (
          <View style={s.card}>
            <Text style={s.title}>Ready to start work?</Text>
            <Text style={s.text}>Clock in opens the front camera and checks your location. Take three photos as directed, then keep the app open to share your location during your shift.</Text>
            <Action label="Clock in" press={begin} disabled={status !== "approved"} busy={busy} />
          </View>
        )}

        <View style={s.card}>
          <Text style={s.title}>Recent shifts</Text>
          {history.isError ? <Action label="Retry shift history" press={() => void history.refetch()} busy="" /> :
            history.isPending ? <ActivityIndicator color={teal} /> :
            !history.data.length ? <Text style={s.text}>Your first shift will appear here.</Text> :
              history.data.map(item => (
                <View key={item._id} style={s.item}>
                  <View style={s.line}>
                    <Text style={s.strong}>{dateLabel(item.clockInAt)}</Text>
                    <Text style={[s.strong, { fontVariant: ["tabular-nums"] }]}>{elapsed(item.clockInAt, item.clockOutAt ?? now)}</Text>
                  </View>
                  <Text style={s.text}>{clock(item.clockInAt)} – {item.clockOutAt ? clock(item.clockOutAt) : "Now"}</Text>
                  <Text style={s.status}>{labels[item.status]}{item.autoClosed ? " · Auto-closed" : ""}</Text>
                </View>
              ))}
        </View>
      </ScrollView>
      {camera && <FaceCapture request={camera} onSubmit={submit} onCancel={cancel} />}
    </SafeAreaView>
  );
}
