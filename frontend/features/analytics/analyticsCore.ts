import AsyncStorage from "@react-native-async-storage/async-storage";
import { control, normalizeRoute } from "./control";
import { eventKeys, type AnalyticsEvents, type EventName, type NoPII } from "./events";
import { sanitizeProperties, shouldCapture } from "./sanitize";
import { createTransport, type AnalyticsTransport } from "./transport";

const storageKey = "@studently/analytics_opt_out";
const key = process.env.EXPO_PUBLIC_POSTHOG_API_KEY?.trim();
const enabled = Boolean(key && process.env.EXPO_PUBLIC_ANALYTICS_ENABLED !== "false");
let transport: AnalyticsTransport | null = null;
let hydration: Promise<void> | null = null;
let ready = false;
let identity: { id: string; props: Parameters<typeof identifyUser>[1] } | null = null;
let lastScreen: string | null = null;
const listeners = new Set<() => void>();
const pendingEvents: { event: EventName; props: Record<string, string | number | boolean | null | string[]> }[] = [];
const safely = (fn: () => void) => { try { fn(); } catch { /* Analytics never blocks the app. */ } };
const notify = () => listeners.forEach(fn => safely(fn));

export function initAnalytics(): Promise<void> {
  if (!hydration) hydration = (async () => {
    try { control.optedOut = (await AsyncStorage.getItem(storageKey)) === "true"; }
    catch { control.optedOut = true; }
    ready = true;
    activate();
    notify();
  })();
  return hydration;
}
function activate() {
  if (!ready || !enabled || !key) return;
  if (!control.sessionReady || !shouldCapture(control.optedOut, control.route)) {
    if (control.optedOut || !shouldCapture(false, control.route)) pendingEvents.length = 0;
    if (transport) safely(transport.optOut);
    lastScreen = null;
    return;
  }
  if (!transport) safely(() => { transport = createTransport(key, "https://eu.i.posthog.com"); });
  else safely(transport.optIn);
  if (identity && transport) safely(() => transport?.identify(identity!.id, identity!.props));
  if (transport) for (const entry of pendingEvents.splice(0)) send(entry.event, entry.props);
  if (control.route) screen(control.route);
}
export function setAnalyticsRoute(path: string | null) {
  const wasAllowed = shouldCapture(control.optedOut, control.route);
  control.route = path;
  if (wasAllowed !== shouldCapture(control.optedOut, path)) activate();
}
export function isAnalyticsOptedOut() { return control.optedOut; }
export function setAnalyticsSessionReady(value: boolean) {
  if (control.sessionReady === value) return;
  control.sessionReady = value;
  activate();
}
export function subscribeAnalytics(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function setAnalyticsOptOut(value: boolean): Promise<void> {
  control.optedOut = value;
  if (value) pendingEvents.length = 0;
  if (value && transport) safely(transport.optOut);
  else if (!value) activate();
  notify();
  return AsyncStorage.setItem(storageKey, String(value)).catch(() => {});
}
export function track<K extends EventName>(event: K, props: NoPII<AnalyticsEvents[K]>) {
  if (!enabled || !shouldCapture(ready ? control.optedOut : false, control.route)) return;
  const cleaned = sanitizeProperties(props, eventKeys[event]);
  if (!transport || !control.sessionReady) {
    if (pendingEvents.length < 50) pendingEvents.push({ event, props: cleaned });
    return;
  }
  send(event, cleaned);
}
function send(event: EventName, props: Record<string, string | number | boolean | null | string[]>) {
  safely(() => transport?.capture(event, {
    ...props,
  }));
}
export function screen(name: string) {
  const normalized = normalizeRoute(name);
  if (transport && control.sessionReady && shouldCapture(control.optedOut, control.route) && lastScreen !== name) {
    lastScreen = name;
    safely(() => transport?.screen(normalized));
  }
}
export function identifyUser(id: string, props: { role: "student" | "landlord"; campus_id: string | null; has_campus: boolean; locale: string; app_platform: string }) {
  control.authenticated = true;
  if (!/^user_[a-zA-Z0-9]+$/.test(id)) return;
  identity = { id, props };
  if (transport && control.sessionReady && shouldCapture(control.optedOut, control.route))
    safely(() => transport?.identify(id, sanitizeProperties(props, ["role", "campus_id", "has_campus", "locale", "app_platform"])));
}
export function resetUser() {
  control.authenticated = false;
  identity = null;
  if (transport) safely(transport.reset);
}
