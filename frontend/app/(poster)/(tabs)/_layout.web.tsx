import { Slot } from "expo-router";
import { HostWebShell } from "@/components/web/HostWebShell";

/** Web-only layout for `(poster)/(tabs)` — wraps `/host-profile` in HostWebShell. */
export default function PosterTabsWebLayout() {
  return (
    <HostWebShell>
      <Slot />
    </HostWebShell>
  );
}
