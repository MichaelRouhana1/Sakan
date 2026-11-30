import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { EditListingScreen } from "@/components/listings/edit/EditListingScreen";
import { Lister } from "@/constants/listerTheme";
import { WEB_NAV_HEIGHT } from "@/constants/webLayout";
import { EditListingProvider } from "@/features/listings/edit/EditListingProvider";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { useHostRailInset } from "@/components/web/hostRailInset";
import { useDesktopDesign, useLayoutWidth } from "@/components/ui/DesktopDesign";
import type { HostEditSection } from "@/constants/hostRoutes";

const PANEL_WIDTH = 480;
const SLIDE_MS = 280;

type Props = {
  listingId: string;
  onClose: () => void;
  initialSection?: HostEditSection | null;
};

export function EditListingDrawer({ listingId, onClose, initialSection = null }: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const reduced = useReducedMotion();
  const railInset = useHostRailInset();
  const { width } = useWindowDimensions();
  const fullBleed = useLayoutWidth() < 760;
  const shift = fullBleed ? Math.max(width, PANEL_WIDTH) : PANEL_WIDTH;
  const [open, setOpen] = useState(false);
  const [portalRoot, setPortalRoot] = useState<HTMLElement | null>(null);
  const closing = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  function beginClose() {
    if (closing.current) return;
    closing.current = true;
    if (reduced) {
      onCloseRef.current();
      return;
    }
    setOpen(false);
    closeTimer.current = setTimeout(() => onCloseRef.current(), SLIDE_MS);
  }

  useEffect(() => {
    if (Platform.OS !== "web") return;
    setPortalRoot(document.body);
  }, []);

  useEffect(() => {
    closing.current = false;
    if (closeTimer.current != null) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, [listingId]);

  useEffect(() => {
    if (!portalRoot) return;
    // A close already in flight must not replay the enter animation.
    // Re-running this effect mid-close was opening a second sheet
    // behind the one sliding away, then dismissing that one too.
    if (closing.current) return;
    if (reduced) {
      setOpen(true);
      return;
    }
    setOpen(false);
    const frame = requestAnimationFrame(() => {
      if (closing.current) return;
      setOpen(true);
    });
    return () => cancelAnimationFrame(frame);
  }, [listingId, portalRoot, reduced]);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      beginClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [reduced]);

  useEffect(() => {
    return () => {
      if (closeTimer.current != null) clearTimeout(closeTimer.current);
    };
  }, []);

  const motion =
    Platform.OS === "web" && !reduced
      ? {
          transitionProperty: "transform, opacity",
          transitionDuration: `${SLIDE_MS}ms`,
          transitionTimingFunction: "cubic-bezier(0.22, 1, 0.36, 1)",
        }
      : null;

  if (!portalRoot) return null;

  const webTopStyle =
    Platform.OS === "web"
      ? ({
          top: `calc(var(--sk-offline-bar-h, 0px) + var(--sk-service-bar-h, 0px) + ${designSize(WEB_NAV_HEIGHT)}px)`,
        } as object)
      : null;

  const sheet = (
    <View style={[styles.root, webTopStyle, railInset > 0 ? { left: railInset } : null]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Close edit"
        onPress={beginClose}
        style={[styles.scrim, { opacity: open ? 1 : 0 }, motion]}
      />
      <View
        accessibilityViewIsModal
        style={[
          styles.panel,
          fullBleed ? styles.panelFull : styles.panelFixed,
          { transform: [{ translateX: open ? 0 : shift }] },
          motion,
        ]}
      >
        <EditListingProvider listingId={listingId}>
          <EditListingScreen
            key={`${listingId}:${initialSection ?? ""}`}
            listingId={listingId}
            layout="panel"
            onClose={beginClose}
            initialSection={initialSection}
          />
        </EditListingProvider>
      </View>
    </View>
  );

  return createPortal(sheet, portalRoot);
}

const baseStyles = StyleSheet.create({
  root: {
    position: "fixed" as unknown as "absolute",
    top: WEB_NAV_HEIGHT,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 60,
    flexDirection: "row",
    justifyContent: "flex-end",
    overflow: "hidden",
    pointerEvents: "box-none",
  },
  scrim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(18, 24, 38, 0.18)",
    cursor: "pointer",
  },
  panel: {
    height: "100%",
    minHeight: 0,
    flexDirection: "column",
    overflow: "hidden",
    backgroundColor: Lister.color.bg,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: Lister.color.border,
    ...(Platform.OS === "web"
      ? { boxShadow: "-20px 0 48px rgba(18, 24, 38, 0.14)" }
      : null),
  },
  panelFixed: {
    width: PANEL_WIDTH,
  },
  panelFull: {
    width: "100%",
  },
});
