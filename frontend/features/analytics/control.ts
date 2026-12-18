import { eventKeys, type EventName } from "./events";
import { sanitizeProperties, shouldCapture } from "./sanitize";
import { Platform } from "react-native";
import packageInfo from "../../package.json";

export const control = { optedOut: true, sessionReady: false, authenticated: false, route: null as string | null };
function superProperties() {
  let version = packageInfo.version;
  try {
    const constants = require("expo-constants").default as typeof import("expo-constants").default;
    version = constants.expoConfig?.version ?? constants.nativeAppVersion ?? version;
  } catch { /* Package version is available before Expo config loads. */ }
  return { app_platform: Platform.OS, app_version: version,
    release_channel: process.env.EXPO_PUBLIC_RELEASE_CHANNEL || (__DEV__ ? "development" : "production"),
    is_authenticated: control.authenticated };
}
const sdkKeys = ["token", "distinct_id", "$device_id", "$user_id", "$anon_distinct_id", "$is_identified", "$process_person_profile", "$lib", "$lib_version", "$session_id", "$insert_id", "$geoip_disable", "$app_version", "$os", "$os_version", "$device_type", "$screen_name", "$pathname", "from_background", "app_platform", "app_version", "release_channel", "is_authenticated"];
const personKeys = ["role", "campus_id", "has_campus", "locale", "app_platform"];
const lifecycle = new Set(["Application Opened", "Application Installed", "Application Updated", "Application Backgrounded", "$identify", "$screen"]);

export function filterCapture<T extends { event: string; properties?: Record<string, unknown>; $set?: Record<string, unknown>; $set_once?: Record<string, unknown> }>(event: T): T | null {
  if (!control.sessionReady || !shouldCapture(control.optedOut, control.route)) return null;
  const known = Object.prototype.hasOwnProperty.call(eventKeys, event.event);
  if (!known && !lifecycle.has(event.event)) return null;
  const keys = known ? [...eventKeys[event.event as EventName], ...sdkKeys] : sdkKeys;
  const raw = event.properties ?? {};
  // SDK identifiers and project token are required for ingestion.
  const properties = sanitizeProperties(raw, keys.filter(k => k !== "token" && k !== "$pathname"));
  if (typeof raw.token === "string") properties.token = raw.token;
  if (raw.$set && typeof raw.$set === "object") properties.$set = sanitizeProperties(raw.$set, personKeys) as never;
  if (raw.$set_once && typeof raw.$set_once === "object") properties.$set_once = sanitizeProperties(raw.$set_once, personKeys) as never;
  if (event.event === "$screen" && typeof raw.$screen_name === "string") properties.$screen_name = normalizeRoute(control.route ?? "/");
  Object.assign(properties, superProperties());
  const result = { ...event, properties } as T;
  if (event.$set) result.$set = sanitizeProperties(event.$set, personKeys) as T["$set"];
  if (event.$set_once) result.$set_once = sanitizeProperties(event.$set_once, personKeys) as T["$set_once"];
  if (__DEV__ && process.env.EXPO_PUBLIC_POSTHOG_DEBUG === "true") {
    const debug = { ...properties };
    delete debug.token;
    console.info("[analytics]", event.event, debug);
  }
  return result;
}

export function normalizeRoute(path: string): string {
  const known = new Set(["index", "home", "search", "find", "profile", "saved", "hosting", "campus", "listings", "listing", "create", "credits", "notifications", "map", "settings", "edit", "preview"]);
  return "/" + path.split("/").filter(Boolean).map(part => known.has(part) ? part : "[id]").join("/");
}
