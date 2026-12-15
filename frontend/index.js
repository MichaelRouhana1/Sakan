import { installClerkOfflineWebGuard } from "./lib/clerkOfflineRecovery";

if (typeof window !== "undefined" && window.location?.href && !window.__STUDENTLY_OAUTH_HREF) {
  window.__STUDENTLY_OAUTH_HREF = window.location.href;
}

installClerkOfflineWebGuard();

import "expo-router/entry";
