import { Ionicons } from "@expo/vector-icons";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Lister } from "@/constants/listerTheme";

export function BuildingPhotoHint({ description }: { description: string }) {
  const { size } = useDesktopDesign();
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [tapped, setTapped] = useState(false);
  const [position, setPosition] = useState<{ left: number; top: number }>();
  const open = hovered || focused || tapped;

  function enter() {
    clearTimeout(hoverTimer.current);
    setHovered(true);
  }

  function leave() {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(false), 120);
  }

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  useLayoutEffect(() => {
    if (!open) return;

    const dismiss = () => {
      clearTimeout(hoverTimer.current);
      setHovered(false);
      setFocused(false);
      setTapped(false);
    };
    const place = () => {
      const rect = trigger.current?.getBoundingClientRect();
      const tooltip = panel.current;
      if (!rect || !tooltip) return;
      const margin = 12;
      const gap = 6;
      const below = rect.bottom + gap;
      const lastTop = window.innerHeight - tooltip.offsetHeight - margin;
      setPosition({
        left: Math.max(margin, Math.min(rect.left, window.innerWidth - tooltip.offsetWidth - margin)),
        top: Math.max(margin, below <= lastTop ? below : rect.top - tooltip.offsetHeight - gap),
      });
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (!trigger.current?.contains(event.target) && !panel.current?.contains(event.target)) dismiss();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };

    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, size]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-label="Optional building photos"
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") enter(); }}
        onPointerLeave={(event) => { if (event.pointerType === "mouse") leave(); }}
        onFocus={(event) => setFocused(event.currentTarget.matches(":focus-visible"))}
        onBlur={() => setFocused(false)}
        onClick={() => setTapped((value) => !value)}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: size(4),
          minHeight: size(26),
          margin: 0,
          padding: `0 ${size(8)}px`,
          border: `1px solid ${Lister.color.border}`,
          borderRadius: Lister.radius.pill,
          backgroundColor: open ? Lister.color.bgWash : Lister.color.surfaceMuted,
          color: Lister.color.inkMuted,
          fontFamily: `${Lister.type.bodySemi}, sans-serif`,
          fontSize: size(12),
          lineHeight: `${size(18)}px`,
          cursor: "pointer",
        }}
      >
        Optional
        <Ionicons aria-hidden name="information-circle-outline" size={size(13)} color={Lister.color.inkMuted} />
      </button>
      {open && typeof document !== "undefined" && createPortal(
        <div
          ref={panel}
          id={id}
          role="tooltip"
          onPointerEnter={(event) => { if (event.pointerType === "mouse") enter(); }}
          onPointerLeave={(event) => { if (event.pointerType === "mouse") leave(); }}
          style={{
            position: "fixed",
            zIndex: 100,
            ...position,
            visibility: position ? "visible" : "hidden",
            boxSizing: "border-box",
            width: `min(${size(284)}px, calc(100vw - 24px))`,
            padding: `${size(10)}px ${size(12)}px`,
            borderRadius: size(Lister.radius.md),
            backgroundColor: Lister.color.primaryDeep,
            color: Lister.color.surface,
            boxShadow: "0 6px 20px rgba(26, 26, 26, 0.16)",
            fontFamily: `${Lister.type.body}, sans-serif`,
            fontSize: size(13),
            lineHeight: `${size(19)}px`,
          }}
        >
          {description}
        </div>,
        document.body,
      )}
    </>
  );
}
