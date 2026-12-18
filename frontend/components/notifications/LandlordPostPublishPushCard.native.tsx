import React, { useEffect, useState } from "react";
import { track } from "@/features/analytics/analytics";
import { useAuthSession } from "@/features/auth/AuthSessionProvider";
import {
  canShowSoftAskForUser,
  dismissSoftAskForUser,
  markSoftAskShown,
  readSoftAskRecord,
  requestNotificationPermissionAndRegister,
} from "@/features/notifications/notificationPermissions";
import { LandlordPostPublishPushCardView } from "./NotificationViews";

/**
 * Shown on the CreationWizard post-publish success screen (native only)
 * instead of prompting landlords immediately after sign-in.
 */
export function LandlordPostPublishPushCard() {
  const { isSignedIn, user } = useAuthSession();
  const [phase, setPhase] = useState<"hidden" | "ask" | "enabled">("hidden");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!isSignedIn || !user?.id) return;
    let alive = true;
    void (async () => {
      const eligible = await canShowSoftAskForUser(user.id);
      if (!alive || !eligible) return;
      const record = await readSoftAskRecord(user.id);
      if (!alive) return;
      track("notification_soft_ask_shown", { trigger: "post_publish_landlord", dismiss_count_prior: record.dismissals });
      markSoftAskShown();
      setPhase("ask");
    })();
    return () => {
      alive = false;
    };
  }, [isSignedIn, user?.id]);

  if (phase === "hidden" || !user?.id) return null;

  const handleTurnOn = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const result = await requestNotificationPermissionAndRegister();
      track("notification_soft_ask_accepted", { trigger: "post_publish_landlord", os_permission_result: result.state === "granted" ? "granted" : result.state === "blocked" ? "denied" : "undetermined" });
      if (result.state === "granted") {
        setPhase("enabled");
      } else {
        setPhase("hidden");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleNotNow = async () => {
    if (busy) return;
    setPhase("hidden");
    const record = await dismissSoftAskForUser(user.id);
    track("notification_soft_ask_declined", { trigger: "post_publish_landlord", dismiss_count_after: record.dismissals });
  };

  return (
    <LandlordPostPublishPushCardView
      status={phase}
      busy={busy}
      onTurnOn={() => void handleTurnOn()}
      onNotNow={() => void handleNotNow()}
    />
  );
}
