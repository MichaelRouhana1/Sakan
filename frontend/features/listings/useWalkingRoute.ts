import { useEffect, useState } from "react";
import {
  fetchWalkingRoute,
  type LngLat,
  type WalkingRouteResult,
} from "@/lib/mapboxWalkingRoute";

type Args = {
  enabled: boolean;
  listingId: string | null;
  campusSlug: string | null;
  from: LngLat | null;
  to: LngLat | null;
  retainPrevious?: boolean;
};

export function useWalkingRoute({
  enabled,
  listingId,
  campusSlug,
  from,
  to,
  retainPrevious = true,
}: Args): WalkingRouteResult | null {
  const requestKey = JSON.stringify([listingId, campusSlug, from?.lat, from?.lng, to?.lat, to?.lng]);
  const [route, setRoute] = useState<{ requestKey: string; result: WalkingRouteResult } | null>(null);

  useEffect(() => {
    if (!enabled || !listingId || !campusSlug || !from || !to) {
      // Only drop route when selection gone — avoids line flicker on remount/refetch.
      if (!listingId) setRoute(null);
      return;
    }
    const ac = new AbortController();
    let alive = true;
    void fetchWalkingRoute(listingId, campusSlug, from, to, ac.signal).then(
      (next) => {
        if (alive) setRoute({ requestKey, result: next });
      },
      (err: unknown) => {
        if (
          alive &&
          !(err instanceof Error && err.name === "AbortError")
        ) {
          setRoute(null);
        }
      },
    );
    return () => {
      alive = false;
      ac.abort();
    };
  }, [
    enabled,
    listingId,
    campusSlug,
    from?.lat,
    from?.lng,
    to?.lat,
    to?.lng,
    requestKey,
  ]);

  return route && (retainPrevious || route.requestKey === requestKey) ? route.result : null;
}
