#!/bin/sh
set -eu

# Keep USB development separate from the LAN server and its .env settings.
metro_port=8082
api_port=${HRM_API_PORT:-5001}
metro_url="http://127.0.0.1:$metro_port"
export EXPO_PUBLIC_BASE_URL="http://127.0.0.1:$api_port/api"

case "$*" in
  ""|--restart) ;;
  *) echo "Usage: npm run start:usb [-- --restart]" >&2; exit 2 ;;
esac

if ! command -v adb >/dev/null 2>&1; then
  for sdk in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" "$HOME/Android/Sdk" "$PWD/.expo/android-sdk"; do
    if [ -n "$sdk" ] && [ -x "$sdk/platform-tools/adb" ]; then
      export ANDROID_HOME="$sdk"
      export PATH="$sdk/platform-tools:$PATH"
      break
    fi
  done
fi

if ! command -v adb >/dev/null 2>&1; then
  echo "Install Android SDK Platform Tools and add adb to PATH." >&2
  exit 1
fi
if ! adb -d get-state 2>/dev/null | grep -qx device; then
  echo "Waiting for one Android phone. Unlock it and allow USB debugging."
  echo "If it only charges, try a data cable and another USB port. Press Ctrl+C to stop."
  adb -d wait-for-usb-device
fi
serial=$(adb -d get-serialno)
if ! adb -s "$serial" shell pm path host.exp.exponent | grep -q '^package:'; then
  echo "Install Expo Go on the connected phone first." >&2
  exit 1
fi

restore_ports() {
  mappings=$(adb -s "$serial" reverse --list) || return 1
  for port in "$metro_port" "$api_port"; do
    if ! printf '%s\n' "$mappings" | grep -Eq " tcp:$port tcp:$port[[:space:]]*$"; then
      adb -s "$serial" reverse --no-rebind "tcp:$port" "tcp:$port" || return 1
    fi
  done
}

# A fast disconnect/reconnect can happen between polls. ADB assigns a new
# transport ID each time, even when the same phone comes back on the same port.
usb_transport() {
  adb devices -l | awk -v phone="$serial" '$1 == phone && $2 == "device" { print $NF }'
}

watch_usb() {
  while sleep 3; do
    current=$(usb_transport)
    if [ "$current" = "$transport" ]; then continue; fi
    if [ -z "$current" ]; then
      echo "USB disconnected. Waiting for the same phone to reconnect."
    elif restore_ports; then
      echo "USB restored for HRM. If needed, reload the project in Expo Go."
    else
      echo "Could not restore the USB ports. Retrying."
      continue
    fi
    transport=$current
  done
}

transport=$(usb_transport)
restore_ports

echo "USB ready for Metro ($metro_port) and the HRM API ($api_port)."
if ! curl -fs --max-time 3 -o /dev/null "$EXPO_PUBLIC_BASE_URL/health"; then
  echo "HRM API unavailable on port $api_port. Check the backend before signing in." >&2
fi

running=false
if curl -fs --max-time 3 -H 'expo-platform: android' -H 'Accept: application/expo+json' "$metro_url/" |
  grep -Eq '"slug":[[:space:]]*"HRM_APP"'; then
  running=true
elif curl -s --max-time 3 -o /dev/null "$metro_url/status"; then
  echo "Port $metro_port is already in use. Could not verify the HRM project." >&2
  exit 1
fi

# A stale Expo Go loading screen can ignore the same deep link after reconnection.
# Only restart on explicit request, so a normal launch preserves the current session.
if [ "${1:-}" = "--restart" ]; then
  adb -s "$serial" shell am force-stop host.exp.exponent
else
  echo "If Expo Go stays on the loading screen, run npm run start:usb -- --restart"
fi

if [ "$running" = true ]; then
  adb -s "$serial" shell am start -W -a android.intent.action.VIEW \
    -d "exp://127.0.0.1:$metro_port" -p host.exp.exponent
  echo "Reusing Metro. Keep this terminal open for USB reconnection. Press Ctrl+C to stop watching."
  watch_usb
  exit 0
fi

watch_usb &
watcher=$!
trap 'kill "$watcher" 2>/dev/null || true' EXIT
export EXPO_OFFLINE=1
expo start --go --localhost --port "$metro_port" --android
