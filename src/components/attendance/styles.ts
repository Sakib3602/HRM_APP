import { StyleSheet } from "react-native";

export const ink = "#123B38";
export const teal = "#11615D";
export const muted = "#506764";
export const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F4F8F7" },
  body: { padding: 20, paddingBottom: 40, gap: 16, maxWidth: 700, width: "100%", alignSelf: "center" },
  heading: { fontSize: 25, fontWeight: "700", color: ink },
  title: { fontSize: 19, fontWeight: "700", color: ink },
  text: { fontSize: 15, color: muted, lineHeight: 22 },
  strong: { fontSize: 16, fontWeight: "600", color: ink },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, minHeight: 48 },
  card: { padding: 20, borderRadius: 16, backgroundColor: "white", gap: 14 },
  item: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "#CDDDDB", gap: 4 },
  button: { minHeight: 52, backgroundColor: teal, borderRadius: 14, paddingHorizontal: 18, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  buttonLabel: { color: "white", fontSize: 16, fontWeight: "700", flexShrink: 1, textAlign: "center", paddingVertical: 10 },
  link: { color: teal, fontWeight: "700", fontSize: 15 },
  action: { minHeight: 48, minWidth: 48, alignItems: "center", justifyContent: "center" },
  alert: { backgroundColor: "#FFF0E5", padding: 14, borderRadius: 12, color: "#913E18", lineHeight: 21, fontSize: 15 },
  caption: { fontSize: 13, fontWeight: "500", color: muted },
  timer: { fontSize: 42, color: "#fff", fontWeight: "700", fontVariant: ["tabular-nums"] },
  status: { fontSize: 14, color: teal, fontWeight: "600" },
});
