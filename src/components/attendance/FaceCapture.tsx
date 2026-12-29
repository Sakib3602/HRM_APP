import { attendance, locate, problem, type Capture, type Pose } from "@/api/attendance";
import { Ionicons } from "@expo/vector-icons";
import { Camera, CameraView } from "expo-camera";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, AppState, Linking, Modal, Platform, Pressable, StyleSheet, Text, View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const poses = {
  front: ["Look straight ahead", "scan-outline"],
  left: ["Turn your head to your left", "arrow-back"],
  right: ["Turn your head to your right", "arrow-forward"],
  up: ["Lift your chin and look up", "arrow-up"],
} as const;

export function removePhotos(uris: string[]) {
  for (const uri of uris) {
    if (Platform.OS === "web") {
      if (uri.startsWith("blob:")) URL.revokeObjectURL(uri);
      continue;
    }
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // Already removed by the camera cache.
    }
  }
}

async function takeJpeg(camera: CameraView) {
  const raw = await camera.takePictureAsync({ quality: 0.9, exif: false, imageType: "jpg" });
  try {
    const context = ImageManipulator.manipulate(raw.uri, { maxWidth: 960, maxHeight: 960 });
    try {
      const resized = await context.renderAsync();
      try {
        const result = await resized.saveAsync({ format: SaveFormat.JPEG, compress: 0.84 });
        if (Platform.OS !== "web" && new File(result.uri).size > 1024 * 1024) {
          removePhotos([result.uri]);
          throw new Error("Photo too large");
        }
        return result.uri;
      } finally {
        resized.release();
      }
    } finally {
      context.release();
    }
  } finally {
    removePhotos([raw.uri]);
  }
}

export type CameraRequest = { kind: "preview" } | { kind: "register"; steps: Pose[] } | { kind: "clock-in" };
type Failure = { message: string; settings?: boolean };
interface Props {
  request: CameraRequest;
  onSubmit: (capture: Capture, uris: string[]) => void;
  onCancel: (reason?: string) => void;
}

const unavailable: Failure = {
  message: "Check that camera access is on and close other apps using the front camera.",
  settings: true,
};

export default function FaceCapture(props: Props) {
  const { onCancel } = props;
  const [shown, setShown] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  return (
    <Modal visible hardwareAccelerated animationType={Platform.OS === "android" ? "none" : "slide"}
      onShow={() => setShown(true)} onRequestClose={() => onCancel()}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.row}>
          <Text style={styles.progress}>{props.request.kind === "preview" ? "Camera test" :
            props.request.kind === "register" ? "Face registration" : "Clock in"}</Text>
          <Pressable accessibilityLabel="Close camera" onPress={() => onCancel()} style={styles.close}>
            <Ionicons name="close" size={28} color="#fff" />
          </Pressable>
        </View>
        {failure ? (
          <View style={[styles.guide, { flex: 1, justifyContent: "center" }]}>
            <Ionicons name="warning-outline" size={38} color="#FFDC99" />
            <Text accessibilityRole="alert" style={styles.instruction}>{failure.message}</Text>
            <Pressable accessibilityRole="button" onPress={() => setFailure(null)} style={styles.button}>
              <Text style={styles.label}>Try again</Text>
            </Pressable>
            {failure.settings && Platform.OS !== "web" && (
              <Pressable accessibilityRole="button" style={styles.settings} onPress={() => {
                void Linking.openSettings().catch(() => setFailure({
                  message: "Open your phone settings and check app permissions, then try again.",
                }));
              }}>
                <Text style={styles.progress}>Open settings</Text>
              </Pressable>
            )}
          </View>
        ) : shown ? (
          // Mount only once the Android dialog has a visible surface. A retry gets a fresh camera.
          <CameraSession {...props} fail={setFailure} />
        ) : <ActivityIndicator color="#76EDD0" />}
      </SafeAreaView>
    </Modal>
  );
}

function CameraSession({ request, onSubmit, onCancel, fail }: Props & { fail: (error: Failure) => void }) {
  const camera = useRef<CameraView>(null);
  const photos = useRef<string[]>([]);
  const alive = useRef(true);
  const busy = useRef(false);
  const requestingPermission = useRef(false);
  const [stage, setStage] = useState<"permission" | "starting" | "ready">("permission");
  const [capture, setCapture] = useState<Capture | null>(request.kind === "register" ? request : null);
  const [preparing, setPreparing] = useState("Finding your location…");
  const [step, setStep] = useState(0);
  const [taking, setTaking] = useState(false);
  const [count, setCount] = useState(0);
  const [error, setError] = useState("");
  const preview = request.kind === "preview";
  const ready = stage === "ready";
  const pose = capture && step ? capture.steps[step - 1] : "front";
  const [instruction, icon] = poses[pose];

  useEffect(() => {
    alive.current = true;
    const files = photos.current;
    const sub = AppState.addEventListener("change", state => {
      // An Android permission dialog can pause the activity before the grant arrives.
      if (state === "background" && !requestingPermission.current) {
        alive.current = false;
        onCancel("Camera closed. Open it again to continue.");
      }
    });
    return () => {
      alive.current = false;
      sub.remove();
      removePhotos(files);
    };
  }, [onCancel]);

  useEffect(() => {
    let cancelled = false;
    const open = async () => {
      if (Platform.OS === "web" && !window.isSecureContext) {
        return fail({ message: "Open HRM over HTTPS or use Expo Go to access the camera." });
      }
      let permission = await Camera.getCameraPermissionsAsync();
      if (cancelled) return;
      if (!permission.granted && permission.canAskAgain) {
        requestingPermission.current = true;
        try {
          permission = await Camera.requestCameraPermissionsAsync();
        } finally {
          requestingPermission.current = false;
        }
      }
      if (cancelled) return;
      if (!permission.granted) {
        fail({
          message: Platform.OS === "web" ? "Allow this site to use the camera in your browser settings." :
            "Allow camera access in app permissions. If you use Expo Go, check its Camera permission.",
          settings: true,
        });
        return;
      }
      setStage("starting");
    };
    void open().catch(() => { if (!cancelled) fail(unavailable); });
    return () => { cancelled = true; };
  }, [fail]);

  useEffect(() => {
    if (stage !== "starting" && !taking) return;
    const timeout = setTimeout(() => fail(unavailable), taking ? 20000 : 10000);
    return () => clearTimeout(timeout);
  }, [stage, taking, step, fail]);

  useEffect(() => {
    if (!ready || request.kind !== "clock-in") return;
    const controller = new AbortController();
    const { signal } = controller;
    let checkingLocation = true;
    const prepare = async () => {
      let permission: Location.LocationPermissionResponse;
      requestingPermission.current = true;
      try {
        permission = await Location.requestForegroundPermissionsAsync();
      } finally {
        requestingPermission.current = false;
      }
      if (signal.aborted) return;
      const place = await locate(18000, permission);
      if (signal.aborted) return;
      checkingLocation = false;
      setPreparing("Getting face check instructions…");
      const next = await attendance.challenge(place, signal);
      if (!signal.aborted) setCapture(next);
    };
    void prepare().catch(err => {
      if (!signal.aborted) fail({ message: problem(err), settings: checkingLocation });
    });
    return () => controller.abort();
  }, [ready, request, fail]);

  useEffect(() => {
    if (capture?.kind !== "clock-in") return;
    const timeout = setTimeout(() => onCancel("Face check expired. Start clock-in again."),
      Math.max(0, capture.expires - Date.now()));
    return () => clearTimeout(timeout);
  }, [capture, onCancel]);

  const take = async () => {
    if (!ready || !capture || busy.current || !camera.current || !alive.current) return;
    busy.current = true;
    setTaking(true);
    setError("");
    try {
      // Keep the user's hands free while they turn away from the shutter button.
      while (photos.current.length < 3) {
        setStep(photos.current.length);
        for (const second of [3, 2, 1]) {
          setCount(second);
          await new Promise(resolve => setTimeout(resolve, 1000));
          if (!alive.current || !camera.current || AppState.currentState !== "active") return;
        }
        setCount(0);
        const uri = await takeJpeg(camera.current);
        if (!alive.current || AppState.currentState !== "active") return removePhotos([uri]);
        photos.current.push(uri);
      }
      // The upload now owns these files. Unmounting deletes only unsent photos.
      onSubmit(capture, photos.current.splice(0));
    } catch (err) {
      if (alive.current) {
        setError("Could not take this photo. Hold still and try again.");
        if (__DEV__) console.warn("Face camera capture failed", (err as { code?: string })?.code);
      }
    } finally {
      if (alive.current) {
        busy.current = false;
        setCount(0);
        setTaking(false);
      }
    }
  };

  const waiting = stage === "permission" ? "Checking camera access…" :
    !ready ? "Starting camera…" : !capture && !preview ? preparing : "";
  return (
    <>
      <View style={styles.preview}>
        {stage !== "permission" && (
          <CameraView ref={camera} facing="front" mirror={false} mode="picture"
            pictureSize={Platform.OS === "android" ? "1280x960" : undefined}
            onCameraReady={() => setStage("ready")} onMountError={() => fail(unavailable)}
            style={StyleSheet.absoluteFill} />
        )}
        {ready ? <View pointerEvents="none" style={styles.oval} /> : <ActivityIndicator color="#76EDD0" />}
        {!!count && <Text style={styles.count}>{count}</Text>}
      </View>
      <View style={styles.guide}>
        {waiting ? (
          <Text accessibilityLiveRegion="polite" style={styles.instruction}>{waiting}</Text>
        ) : preview ? (
          <>
            <Text style={styles.instruction}>Front camera</Text>
            <Text style={styles.hint}>Preview only. No photos are taken or sent.</Text>
            <Pressable accessibilityRole="button" onPress={() => onCancel()} style={styles.button}>
              <Text style={styles.label}>Done</Text>
            </Pressable>
          </>
        ) : (
          <>
            <View style={styles.row}>
              <Ionicons name={icon} size={26} color="#76EDD0" />
              <Text style={styles.progress}>Photo {step + 1} of 3</Text>
            </View>
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.4} style={styles.instruction}>{instruction}</Text>
            <Text maxFontSizeMultiplier={1.4} style={styles.hint}>{error || (taking ?
              "Hold this pose until the next instruction." :
              "The camera will take and submit three photos. Follow each countdown.")}</Text>
            {taking ? (
              <View style={styles.captureStatus}>
                <ActivityIndicator color="#76EDD0" />
                <Text style={styles.progress}>{count ? "Hold still" : "Taking photo…"}</Text>
              </View>
            ) : (
              <Pressable accessibilityRole="button" onPress={take} style={styles.button}>
                <Text style={styles.label}>{error ? "Retry photo" : "Start capture"}</Text>
              </Pressable>
            )}
          </>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#0B2524", paddingHorizontal: 20 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 6, gap: 10 },
  progress: { color: "#FFF", fontWeight: "600", fontSize: 16 },
  close: { height: 48, width: 48, alignItems: "center", justifyContent: "center" },
  settings: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
  preview: { flex: 1, width: "100%", maxWidth: 500, alignSelf: "center", alignItems: "center", justifyContent: "center", overflow: "hidden", borderRadius: 24, backgroundColor: "#000" },
  oval: { height: "78%", maxWidth: "86%", aspectRatio: 0.74, borderRadius: 300, borderColor: "#FFFFFFCC", borderWidth: 2 },
  count: { position: "absolute", fontWeight: "700", color: "white", fontSize: 36, bottom: 12, backgroundColor: "#0B2524CC", borderRadius: 40, paddingHorizontal: 18 },
  captureStatus: { minHeight: 54, marginTop: 12, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 },
  guide: { alignItems: "center", paddingVertical: 18, gap: 8 },
  instruction: { textAlign: "center", color: "white", fontSize: 22, fontWeight: "700" },
  hint: { textAlign: "center", color: "#C4DDD8", fontSize: 15, lineHeight: 21 },
  button: { width: "100%", maxWidth: 460, minHeight: 54, marginTop: 12, backgroundColor: "#7CEACE", borderRadius: 16, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 17, color: "#0B443E", fontWeight: "700" },
});
