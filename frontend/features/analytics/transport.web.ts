import posthog from "posthog-js";
import { filterCapture } from "./control";
import type { AnalyticsTransport } from "./transport";

export function createTransport(key: string, host: string): AnalyticsTransport {
  posthog.init(key, {
    api_host: host, person_profiles: "identified_only", autocapture: false,
    capture_pageview: false, capture_pageleave: false, disable_session_recording: true,
    disable_surveys: true, capture_exceptions: false,
    opt_out_useragent_filter: __DEV__ && process.env.EXPO_PUBLIC_POSTHOG_DEBUG === "true",
    save_referrer: false, save_campaign_params: false, before_send: filterCapture,
  });
  posthog.capture("Application Opened", { from_background: false });
  return {
    capture: (event, props) => { posthog.capture(event, props); },
    screen: name => { posthog.capture("$screen", { $screen_name: name }); },
    identify: (id, props) => posthog.identify(id, props), reset: () => posthog.reset(),
    optOut: () => { posthog.opt_out_capturing(); }, optIn: () => { posthog.opt_in_capturing(); },
  };
}
