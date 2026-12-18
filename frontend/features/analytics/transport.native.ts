import { filterCapture } from "./control";
import type { AnalyticsTransport } from "./transport";

export function createTransport(key: string, host: string): AnalyticsTransport {
  // Expo Go initializes native modules during bootstrap. Load the SDK only
  // after the app has mounted and analytics consent has been resolved.
  const PostHog = require("posthog-react-native").default as typeof import("posthog-react-native").default;
  const sdk = new PostHog(key, {
    host, personProfiles: "identified_only", captureAppLifecycleEvents: true,
    enableSessionReplay: false, disableGeoip: true, before_send: filterCapture,
    setDefaultPersonProperties: false,
  });
  return {
    capture: (event, props) => sdk.capture(event, props as Parameters<typeof sdk.capture>[1]),
    screen: name => { void sdk.screen(name).catch(() => {}); },
    identify: (id, props) => sdk.identify(id, props as Parameters<typeof sdk.identify>[1]), reset: () => sdk.reset(),
    optOut: () => { void sdk.optOut().catch(() => {}); },
    optIn: () => { void sdk.optIn().catch(() => {}); },
  };
}
