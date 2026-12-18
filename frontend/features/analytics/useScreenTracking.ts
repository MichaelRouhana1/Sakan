import { usePathname } from "expo-router";
import { useEffect } from "react";
import { initAnalytics, screen, setAnalyticsRoute } from "./analytics";

export function useScreenTracking() {
  const path = usePathname();
  // Gate SDK callbacks immediately, including during navigation into admin.
  setAnalyticsRoute(path);
  useEffect(() => {
    let active = true;
    void initAnalytics().then(() => { if (active) screen(path); });
    return () => { active = false; };
  }, [path]);
}
