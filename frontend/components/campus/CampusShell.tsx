import { useEffect, useLayoutEffect, useRef } from "react";
import { Platform, StyleSheet, useWindowDimensions, View } from "react-native";
import { DesktopDesignProvider, useDesktopDesign } from "@/components/ui/DesktopDesign";
import { CampusFooter } from "@/components/campus/CampusFooter";
import { CampusTopNav } from "@/components/campus/CampusTopNav";
import { DesktopDesign, Studently } from "@/constants/theme";
import { MOBILE_FOOTER_CLEARANCE } from "@/constants/mobileNavConfig";
import { useIsMobileFooterVisible } from "@/features/navigation/mobileFooterStore";
import { WEB_CONTENT_MAX, WEB_CONTENT_PAD_X } from "@/constants/webLayout";
import { CAMPUS_CSS } from "@/styles/campusCssText";

type Props = {
  children: React.ReactNode;
};

/** Gap between the top nav and page content. Pages that want to sit flush
 *  against the nav (e.g. the home hero) can negate this. */
export function campusShellPadTop(width: number): number {
  return width < 640 ? 16 : 28;
}

export function CampusShell({ children }: Props) {
  const { width } = useWindowDimensions();
  const enabled = Platform.OS === "web" && width >= DesktopDesign.layout.minWidth;
  return (
    <DesktopDesignProvider enabled={enabled}>
      <CampusShellFrame width={width}>{children}</CampusShellFrame>
    </DesktopDesignProvider>
  );
}

function CampusShellFrame({ children, width }: Props & { width: number }) {
  const { size: designSize, scale, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const rootRef = useRef<View>(null);
  const padX = width < 640 ? 16 : width < 900 ? 20 : designSize(WEB_CONTENT_PAD_X);
  const padTop = width < 900 ? campusShellPadTop(width) : designSize(campusShellPadTop(width));
  const mobileFooterVisible = useIsMobileFooterVisible();
  const padBottom = width < 640 ? 32 : designSize(48);
  const mobileFooterPad = Platform.OS === "web" && mobileFooterVisible;

  // SPA web (`output: "single"`) never mounts `app/+html.tsx`, so cuby/calendar
  // CSS would otherwise never load. Same fallback pattern as AdminNeuShell.
  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const id = "studently-campus-css";
    let style = document.getElementById(id) as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = id;
      document.head.appendChild(style);
    }
    if (style.textContent !== CAMPUS_CSS) {
      style.textContent = CAMPUS_CSS;
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const node = rootRef.current as unknown as HTMLElement | null;
    node?.style?.setProperty?.("--sk-desktop-scale", String(scale));
  }, [scale]);

  return (
    <View
      ref={rootRef}
      nativeID="studently-campus"
      {...(Platform.OS === "web" ? ({ dataSet: { desktopScale: String(scale) } } as object) : {})}
      style={[
        styles.root,
        Platform.OS === "web" ? ({ ["--sk-desktop-scale" as string]: String(scale) } as object) : null,
      ]}
      {...({ className: "studently-campus" } as object)}
    >
      <CampusTopNav />
      <View
        style={[
          styles.body,
          mobileFooterPad &&
            ({
              paddingBottom: `calc(${MOBILE_FOOTER_CLEARANCE}px + env(safe-area-inset-bottom, 0px))`,
            } as unknown as object),
        ]}
      >
        <View
          style={[
            styles.main,
            {
              paddingHorizontal: padX,
              paddingTop: padTop,
              paddingBottom: padBottom,
            },
          ]}
        >
          {children}
        </View>
        <CampusFooter />
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  root: {
    width: "100%",
    flex: 1,
    // Bound to the stack screen so this shell is the only touch scroller.
    // overflow-x:hidden alone computes overflow-y:auto on an unbounded box,
    // which eats mobile pans without actually scrolling.
    minHeight: 0,
    height: "100%" as unknown as number,
    backgroundColor: Studently.color.bg,
    boxSizing: "border-box",
    display: "flex" as unknown as "flex",
    flexDirection: "column",
    ...(Platform.OS === "web"
      ? ({
          overflowX: "hidden",
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
        } as object)
      : { overflow: "hidden" }),
  },
  body: {
    width: "100%",
    maxWidth: "100%",
    flexGrow: 1,
    flexShrink: 0,
    display: "flex" as unknown as "flex",
    flexDirection: "column",
    boxSizing: "border-box",
    minWidth: 0,
  },
  main: {
    width: "100%",
    maxWidth: WEB_CONTENT_MAX,
    alignSelf: "center",
    boxSizing: "border-box",
    flexGrow: 1,
    display: "flex" as unknown as "flex",
    flexDirection: "column",
    minWidth: 0,
  },
});
