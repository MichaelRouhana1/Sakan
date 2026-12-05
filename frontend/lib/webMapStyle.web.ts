import type { ErrorEvent, Map as MapboxMap } from "mapbox-gl";

const readyStyles = new WeakSet<NonNullable<MapboxMap["style"]>>();

// style.load signals that layers can be added, even while basemap tiles are pending.
export function canAddWebMapLayers(map: MapboxMap): boolean {
  return Boolean(map.style && readyStyles.has(map.style));
}

type SourceTileError = ErrorEvent & { tile?: unknown; source?: { type?: string } };

export function observeWebMapStyle(map: MapboxMap): void {
  map.on("style.load", () => {
    if (map.style) readyStyles.add(map.style);
  });

  let warnedAboutTerrain = false;
  map.on("error", (event: SourceTileError) => {
    if (event.tile && event.source?.type === "raster-dem") {
      if (!warnedAboutTerrain) {
        console.warn("A Mapbox terrain tile could not load.");
        warnedAboutTerrain = true;
      }
      return;
    }
    // Keep Mapbox's default reporting for every other error.
    console.error(event.error);
  });
}
