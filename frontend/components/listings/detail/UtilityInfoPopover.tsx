import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { LText } from "@/components/lister/Typography";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import type { UtilityDetailItem } from "@/lib/utilityDetails";
import { useCoarsePointer } from "@/lib/useCoarsePointer";

let createPortalWeb:
  | ((children: React.ReactNode, container: Element) => React.ReactPortal)
  | null = null;
if (Platform.OS === "web") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  createPortalWeb = require("react-dom").createPortal;
}

const POPOVER_CSS = `
@keyframes skUtilPopAbove {
  from { opacity: 0; transform: translateY(4px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes skUtilPopBelow {
  from { opacity: 0; transform: translateY(-4px) scale(0.985); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.sk-util-pop-above {
  animation: skUtilPopAbove 140ms cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: bottom left;
}
.sk-util-pop-below {
  animation: skUtilPopBelow 140ms cubic-bezier(0.16, 1, 0.3, 1);
  transform-origin: top left;
}
.sk-util-info-btn:focus-visible,
.sk-util-row-btn:focus-visible {
  outline: 2px solid var(--sk-primary, #EA3F4A);
  outline-offset: 2px;
}
@keyframes skUtilDrawerIn {
  from { opacity: 0; transform: translateY(-3px); }
  to { opacity: 1; transform: translateY(0); }
}
.sk-util-drawer {
  animation: skUtilDrawerIn 160ms cubic-bezier(0.16, 1, 0.3, 1);
}
@media (prefers-reduced-motion: reduce) {
  .sk-util-pop-above,
  .sk-util-pop-below,
  .sk-util-drawer { animation: none; }
}
`;

function ensurePopoverCss() {
  if (Platform.OS !== "web" || typeof document === "undefined") return;
  let tag = document.getElementById("sk-util-pop-css");
  if (!tag) {
    tag = document.createElement("style");
    tag.id = "sk-util-pop-css";
    document.head.appendChild(tag);
  }
  if (tag.textContent !== POPOVER_CSS) {
    tag.textContent = POPOVER_CSS;
  }
}

type DesktopTriggerProps = {
  title: string;
  items: readonly UtilityDetailItem[];
  testID?: string;
};

/**
 * Subtle info icon beside a desktop utility column label.
 * Hover or keyboard focus opens a crisp portaled popover; click toggles for touch laptops.
 */
export function UtilityInfoPopover({ title, items, testID }: DesktopTriggerProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const coarse = useCoarsePointer();
  const tipId = `util-tip-${useId().replace(/:/g, "")}`;

  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [coords, setCoords] = useState<{
    top?: number;
    bottom?: number;
    left: number;
    flipped: boolean;
  } | null>(null);

  const anchorRef = useRef<View>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cancelClose = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    cancelClose();
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 120);
  }, [cancelClose]);

  useEffect(() => {
    ensurePopoverCss();
    return () => cancelClose();
  }, [cancelClose]);

  useEffect(() => {
    if (!open || Platform.OS !== "web") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      const triggerNode = anchorRef.current as unknown as HTMLElement | null;
      const panelNode = document.getElementById(tipId);
      if (triggerNode?.contains(target) || panelNode?.contains(target)) return;
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, tipId]);

  const popoverWidth = designSize(268);

  useLayoutEffect(() => {
    if (!open || Platform.OS !== "web") {
      setCoords(null);
      return;
    }
    const node = anchorRef.current as unknown as HTMLElement | null;
    if (!node?.getBoundingClientRect) return;

    const place = () => {
      const rect = node.getBoundingClientRect();
      const gap = 8;
      const estHeight = items.length > 1 ? 150 : 104;
      const flipped = rect.top > estHeight + 16;
      const idealLeft = rect.left - 12;
      const left = Math.max(12, Math.min(idealLeft, window.innerWidth - popoverWidth - 12));
      if (flipped) {
        setCoords({
          bottom: window.innerHeight - rect.top + gap,
          left,
          flipped: true,
        });
      } else {
        setCoords({
          top: rect.bottom + gap,
          left,
          flipped: false,
        });
      }
    };

    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open, popoverWidth, items.length]);

  if (!items.length) return null;

  const active = open || hovered;

  return (
    <View
      ref={anchorRef}
      style={styles.triggerWrap}
      {...(Platform.OS === "web"
        ? {
            onMouseEnter: () => {
              if (coarse) return;
              cancelClose();
              setHovered(true);
              setOpen(true);
            },
            onMouseLeave: () => {
              setHovered(false);
              if (!coarse) scheduleClose();
            },
          }
        : {})}
    >
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityLabel={`${title} info`}
        accessibilityHint="Shows additional technical specifications"
        accessibilityState={{ expanded: open }}
        hitSlop={8}
        onFocus={() => {
          cancelClose();
          setOpen(true);
        }}
        onBlur={() => {
          if (!coarse) scheduleClose();
        }}
        onPress={() => {
          cancelClose();
          setOpen((v) => !v);
        }}
        style={[styles.infoBtn, active && styles.infoBtnActive]}
        {...(Platform.OS === "web"
          ? ({
              className: "sk-util-info-btn",
              "aria-expanded": open,
              "aria-controls": open ? tipId : undefined,
            } as object)
          : {})}
      >
        <Ionicons
          name={active ? "information-circle" : "information-circle-outline"}
          size={designSize(15)}
          color={active ? Studently.color.ink : Studently.color.inkFaint}
          accessible={false}
          aria-hidden
        />
      </Pressable>

      {open && coords && createPortalWeb && typeof document !== "undefined"
        ? createPortalWeb(
            <div
              id={tipId}
              role="tooltip"
              data-testid={testID ? `${testID}-popover` : undefined}
              className={coords.flipped ? "sk-util-pop-above" : "sk-util-pop-below"}
              onMouseEnter={() => {
                if (coarse) return;
                cancelClose();
                setHovered(true);
              }}
              onMouseLeave={() => {
                setHovered(false);
                if (!coarse) scheduleClose();
              }}
              style={{
                position: "fixed",
                top: coords.top,
                bottom: coords.bottom,
                left: coords.left,
                width: popoverWidth,
                zIndex: 900,
                backgroundColor: "#FFFFFF",
                borderRadius: designSize(12),
                padding: `${designSize(12)}px ${designSize(14)}px`,
                boxShadow:
                  "0 0 0 1px rgba(15, 23, 42, 0.08), 0 14px 32px -6px rgba(18, 24, 38, 0.16), 0 4px 10px -2px rgba(18, 24, 38, 0.06)",
                boxSizing: "border-box",
                fontFamily: "'DMSans_400Regular', 'DM Sans', sans-serif",
              }}
            >
              <div
                style={{
                  fontSize: designSize(12),
                  lineHeight: `${designSize(16)}px`,
                  fontWeight: 600,
                  color: "#1A1A1A",
                  paddingBottom: designSize(8),
                  borderBottom: "1px solid #EEF0F4",
                  marginBottom: designSize(8),
                }}
              >
                {title}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: designSize(8) }}>
                {items.map((item) => (
                  <div
                    key={`${item.label}-${item.value}`}
                    style={{ display: "flex", flexDirection: "column", gap: 2 }}
                  >
                    {items.length > 1 ? (
                      <span
                        style={{
                          fontSize: designSize(11),
                          lineHeight: `${designSize(14)}px`,
                          fontWeight: 600,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase",
                          color: "#71717A",
                        }}
                      >
                        {item.label}
                      </span>
                    ) : null}
                    <span
                      style={{
                        fontSize: designSize(13),
                        lineHeight: `${designSize(18)}px`,
                        color: "#1A1A1A",
                      }}
                    >
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
    </View>
  );
}

type MobileDisclosureProps = {
  title: string;
  items: readonly UtilityDetailItem[];
  open: boolean;
  onToggle: () => void;
  testID?: string;
};

/** Compact info trigger button placed in the header row of a mobile utility card. */
export function MobileUtilityInfoButton({
  title,
  hasDetails,
  open,
  onToggle,
  testID,
}: {
  title: string;
  hasDetails: boolean;
  open: boolean;
  onToggle: () => void;
  testID?: string;
}) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  if (!hasDetails) return null;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${title} info`}
      accessibilityState={{ expanded: open }}
      hitSlop={10}
      onPress={onToggle}
      style={({ pressed }) => [
        styles.mobileInfoBtn,
        (open || pressed) && styles.mobileInfoBtnActive,
      ]}
    >
      <Ionicons
        name={open ? "information-circle" : "information-circle-outline"}
        size={designSize(17)}
        color={open ? Studently.color.ink : Studently.color.inkFaint}
        accessible={false}
        aria-hidden
      />
    </Pressable>
  );
}

/** Clean inline detail tray shown below an expanded mobile utility row. */
export function MobileUtilityDetailsPanel({
  items,
  open,
  testID,
  flush = false,
}: Omit<MobileDisclosureProps, "title" | "onToggle"> & { flush?: boolean }) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  useEffect(() => {
    ensurePopoverCss();
  }, []);

  if (!open || !items.length) return null;

  return (
    <View
      testID={testID}
      style={[styles.mobilePanel, flush && styles.mobilePanelFlush]}
      {...(Platform.OS === "web" ? ({ className: "sk-util-drawer" } as object) : {})}
    >
      {items.map((item) => (
        <View key={`${item.label}-${item.value}`} style={styles.mobileRow}>
          {items.length > 1 ? (
            <LText variant="label" tone="muted" style={styles.mobileItemLabel}>
              {item.label}
            </LText>
          ) : null}
          <LText variant="caption" style={styles.mobileItemValue}>
            {item.value}
          </LText>
        </View>
      ))}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  triggerWrap: {
    alignSelf: "center",
  },
  infoBtn: {
    width: 22,
    height: 22,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    ...(Platform.OS === "web"
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color",
          transitionDuration: "140ms",
        } as object)
      : null),
  },
  infoBtnActive: {
    backgroundColor: "rgba(26, 26, 26, 0.06)",
  },

  mobileInfoBtn: {
    width: 26,
    height: 26,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  mobileInfoBtnActive: {
    backgroundColor: "rgba(26, 26, 26, 0.07)",
  },
  mobilePanel: {
    marginLeft: 48,
    marginTop: -2,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: "#F6F7F8",
    gap: 8,
  },
  mobilePanelFlush: {
    marginLeft: 0,
    marginTop: 4,
    marginBottom: 2,
  },
  mobileRow: {
    gap: 2,
  },
  mobileItemLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    letterSpacing: 0.45,
    color: Studently.color.inkMuted,
  },
  mobileItemValue: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Studently.type.bodyMedium,
    color: Studently.color.ink,
  },
});
