import { clock, dateLabel, elapsed, labels, problem, type Shift } from "@/api/attendance";
import axiosClient from "@/api/axiosClient";
import { ink, muted, styles as s, teal } from "@/components/attendance/styles";
import { useAuth } from "@/context/AuthContext";
import { Ionicons } from "@expo/vector-icons";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type Employee = { _id: string; name: string; department: string };
type RecordItem = Shift & { employee: Employee | null; reviewReason?: string };
type FaceItem = { _id: string; employee: Employee; status: "approved" | "pending"; photo: string | null };
type Detail = {
  shift: RecordItem; registeredPhoto: string | null; photos: string[];
  route: { distance: number; stops: unknown[]; gaps: unknown[] };
};
type Selection = { face: FaceItem } | { shift: RecordItem };
type Decision = "approved" | "rejected";

const green = "#446323";
const get = async <T,>(url: string, params?: Record<string, string>) =>
  (await axiosClient.get<T>(url, { params, timeout: 15000 })).data;

function Proof({ id }: { id: string }) {
  // Use the authenticated HTTP client and keep private photos out of the image disk cache.
  const photo = useQuery({
    queryKey: ["attendance-photo", id], gcTime: 0, retry: false,
    queryFn: async ({ signal }) => {
      const response = await axiosClient.get<Blob>("/face/photos/" + id, { responseType: "blob", signal, timeout: 15000 });
      return new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Cannot read photo"));
        reader.readAsDataURL(response.data);
      });
    },
  });
  if (photo.isPending) return <ActivityIndicator style={{ height: 100 }} color={green} />;
  if (photo.isError) return <Text style={s.text}>Photo unavailable or expired</Text>;
  return <Image source={{ uri: photo.data }} contentFit="contain" cachePolicy="none"
    style={{ width: "100%", height: 245, backgroundColor: "#EDF2EA", borderRadius: 12 }} />;
}

function Review({ item, close }: { item: Selection; close: () => void }) {
  const client = useQueryClient();
  const { user } = useAuth();
  const face = "face" in item ? item.face : null;
  const selected = "shift" in item ? item.shift : null;
  const detail = useQuery({
    queryKey: ["hr-clock", user?._id, "shift", selected?._id], enabled: !!selected,
    queryFn: () => get<Detail>("/attendance/" + selected!._id), gcTime: 0,
  });
  const shift = detail.data?.shift ?? selected;
  const employee = face?.employee ?? shift?.employee;
  const canReview = face?.status === "pending" || detail.data?.shift.status === "review";
  const save = useMutation({
    mutationFn: (decision: Decision) => axiosClient.patch(
      face ? "/face/" + face.employee._id : "/attendance/" + selected!._id + "/review",
      { decision }, { timeout: 15000 }),
    onSuccess: close,
    onError: err => Alert.alert("Could not save review", problem(err)),
    onSettled: () => client.invalidateQueries({ queryKey: ["hr-clock", user?._id] }),
  });
  const decide = (decision: Decision) => {
    const label = decision === "approved" ? "Approve" : face?.status === "approved" ? "Reset registration" : "Reject";
    Alert.alert(label + "?", face && decision === "rejected" ? "The employee will need to register their face again." :
      "This decision will also appear on the web.", [
      { text: "Cancel", style: "cancel" },
      { text: label, style: decision === "rejected" ? "destructive" : "default", onPress: () => save.mutate(decision) },
    ]);
  };
  return (
    <Modal visible animationType="slide" onRequestClose={close}>
      <SafeAreaView style={s.page}>
        <ScrollView contentContainerStyle={s.body}>
          <View style={s.line}>
            <Text style={s.title}>{face ? "Face registration" : "Shift details"}</Text>
            <Pressable accessibilityLabel="Close" onPress={close} style={s.action}>
              <Ionicons name="close" color={ink} size={26} />
            </Pressable>
          </View>
          <Text style={s.heading}>{employee?.name ?? "Former employee"}</Text>
          {employee?.department ? <Text style={s.text}>{employee.department}</Text> : null}
          {shift && (
            <View style={s.card}>
              <Text style={s.strong}>{dateLabel(shift.clockInAt)} · {labels[shift.status]}</Text>
              <Text style={s.text}>{clock(shift.clockInAt)} – {shift.clockOutAt ? clock(shift.clockOutAt) : "Working now"}</Text>
              {!!shift.reviewReason && <Text style={s.alert}>{shift.reviewReason}</Text>}
              {detail.isPending ? <ActivityIndicator /> : detail.isError ? (
                <Pressable onPress={() => void detail.refetch()} style={s.action}><Text style={s.link}>Retry shift details</Text></Pressable>
              ) : (
                <Text style={s.text}>{detail.data.route.distance} m travelled · {detail.data.route.stops.length} stops · {detail.data.route.gaps.length} tracking gaps</Text>
              )}
            </View>
          )}
          <Text style={s.strong}>Registration photo</Text>
          {face?.photo || detail.data?.registeredPhoto ?
            <Proof id={face?.photo || detail.data!.registeredPhoto!} /> : <Text style={s.text}>No photo available</Text>}
          {!!detail.data?.photos.length && <Text style={s.strong}>Clock-in photos</Text>}
          {detail.data?.photos.map(id => <Proof key={id} id={id} />)}
          {canReview && (
            <Pressable disabled={save.isPending} onPress={() => decide("approved")} style={[s.button, { backgroundColor: green }]}>
              <Text style={s.buttonLabel}>Approve</Text>
            </Pressable>
          )}
          {(canReview || face?.status === "approved") && (
            <Pressable disabled={save.isPending} onPress={() => decide("rejected")} style={s.action}>
              <Text style={[s.strong, { color: "#A13124" }]}>{canReview ? "Reject" : "Reset registration"}</Text>
            </Pressable>
          )}
          {save.isPending && <ActivityIndicator color={teal} />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export default function HrDashboard() {
  const { user } = useAuth();
  const id = user?._id;
  const client = useQueryClient();
  const [day, setDay] = useState(() => new Date());
  const [item, setItem] = useState<Selection | null>(null);
  const [expanded, setExpanded] = useState(false);
  const from = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const to = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  const today = from.toDateString() === new Date().toDateString();
  const move = (n: number) => setDay(new Date(day.getFullYear(), day.getMonth(), day.getDate() + n));
  const shifts = useQuery({
    queryKey: ["hr-clock", id, "daily", from.toISOString()],
    queryFn: () => get<RecordItem[]>("/attendance", { from: from.toISOString(), to: to.toISOString() }),
    refetchInterval: today ? 60000 : false,
  });
  const review = useQuery({
    queryKey: ["hr-clock", id, "review"], queryFn: () => get<RecordItem[]>("/attendance", { status: "review" }),
    refetchInterval: 60000,
  });
  const faces = useQuery({
    queryKey: ["hr-clock", id, "faces"], queryFn: () => get<FaceItem[]>("/face"), refetchInterval: 60000,
  });
  const refresh = useCallback(() => client.invalidateQueries({ queryKey: ["hr-clock", id] }), [client, id]);
  useFocusEffect(useCallback(() => { void refresh(); }, [refresh]));
  const all = [shifts, review, faces];
  const pending = faces.data?.filter(f => f.status === "pending") ?? [];
  const approved = faces.data?.filter(f => f.status === "approved") ?? [];
  const row = (key: string, name: string, sub: string, target: Selection) => (
    <Pressable key={key} onPress={() => setItem(target)} style={[s.line, s.item, { flexDirection: "row" }]}>
      <View style={{ flex: 1, gap: 5 }}>
        <Text style={s.strong}>{name}</Text>
        <Text style={s.text}>{sub}</Text>
      </View>
      <Ionicons name="chevron-forward" color={muted} size={19} />
    </Pressable>
  );

  return (
    <SafeAreaView style={s.page} edges={["top"]}>
      <ScrollView contentContainerStyle={s.body} refreshControl={
        <RefreshControl refreshing={all.some(q => q.isRefetching)} onRefresh={() => void refresh()} />
      }>
        <Text style={s.heading}>HR Dashboard</Text>
        {all.some(q => q.isError) && (
          <Pressable onPress={() => void refresh()}><Text style={s.alert}>Some attendance data could not load. Tap to retry.</Text></Pressable>
        )}
        {all.some(q => q.isPending) && <ActivityIndicator color={green} />}
        {(pending.length > 0 || !!review.data?.length) && (
          <View style={s.card}>
            <Text style={s.title}>Needs review</Text>
            {pending.map(f => row(f._id, f.employee.name, "Face registration", { face: f }))}
            {review.data?.map(shift => row(shift._id, shift.employee?.name ?? "Former employee",
              dateLabel(shift.clockInAt) + " · Clock-in check", { shift }))}
          </View>
        )}
        <View style={s.card}>
          <Text style={s.title}>Attendance</Text>
          <View style={[s.line, { backgroundColor: "#F0F5E9", borderRadius: 12 }]}>
            <Pressable accessibilityLabel="Previous day" style={s.action} onPress={() => move(-1)}>
              <Ionicons name="chevron-back" color={green} size={22}/>
            </Pressable>
            <Pressable style={s.action} onPress={() => setDay(new Date())}>
              <Text style={[s.strong, { color: green }]}>{today ? "Today · " : ""}{dateLabel(from)}</Text>
            </Pressable>
            <Pressable accessibilityLabel="Next day" disabled={today} style={s.action} onPress={() => move(1)}>
              <Ionicons name="chevron-forward" color={today ? "#A4B59A" : green} size={22}/>
            </Pressable>
          </View>
          {shifts.data?.length === 0 && <Text style={s.text}>No shifts recorded for this day.</Text>}
          {shifts.data?.map(shift => row(shift._id, shift.employee?.name ?? "Former employee",
            clock(shift.clockInAt) + (shift.clockOutAt ? " – " + clock(shift.clockOutAt) + " · " +
              elapsed(shift.clockInAt, shift.clockOutAt) : " · Working now") + " · " + labels[shift.status], { shift }))}
        </View>
        {!!approved.length && (
          <View style={s.card}>
            <Pressable style={s.line} onPress={() => setExpanded(v => !v)} accessibilityState={{ expanded }}>
              <Text style={s.title}>Registered faces ({approved.length})</Text>
              <Ionicons name={expanded ? "chevron-up" : "chevron-down"} color={green} size={22}/>
            </Pressable>
            {expanded && approved.map(f => row(f._id, f.employee.name, f.employee.department, { face: f }))}
          </View>
        )}
      </ScrollView>
      {item && <Review item={item} close={() => setItem(null)} />}
    </SafeAreaView>
  );
}
