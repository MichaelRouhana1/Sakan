import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Image, Platform, Pressable, StyleSheet, View } from "react-native";
import { stubStamp } from "@/components/campus/BenefitCard";
import { TicketBackdrop } from "@/components/campus/TicketBackdrop";
import { LText } from "@/components/lister/Typography";
import { Studently } from "@/constants/theme";
import { categoryMeta } from "@/features/benefits/categories";
import {
  isCampusExclusive,
  type StudentBenefit,
} from "@/features/benefits/types";
import { benefitCompanyLogo } from "@/lib/benefitCompanyLogos";
import { TICKET_SHADOW, ticketNativeShadow, ticketMaskStyle } from "@/lib/ticketMask";

type Props = {
  benefit: StudentBenefit;
  /** Below this the stub drops under the body and the tear runs horizontally. */
  stack: boolean;
  compact: boolean;
  onShare?: () => void;
  linkCopied?: boolean;
};

const IS_WEB = Platform.OS === "web";
/** Same bite geometry as BenefitCard so the hero reads as the "same ticket, bigger". */
const NOTCH = 24;
const CORNER = 28;
const STUB_W = 212;
const STUB_STACK_H = 92;

function ticketMask(stack: boolean, w: number, h: number): object {
  return ticketMaskStyle({
    w,
    h,
    corner: CORNER,
    notch: NOTCH,
    tear: stack
      ? { axis: "horizontal", y: h - STUB_STACK_H }
      : { axis: "vertical", x: w - STUB_W },
  });
}

function stampSize(stamp: string): number {
  if (stamp.length <= 4) return 30;
  if (stamp.length <= 6) return 24;
  return 20;
}

export function BenefitHeroTicket({
  benefit,
  stack,
  compact,
  onShare,
  linkCopied = false,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const meta = categoryMeta(benefit.category);
  const exclusive = isCampusExclusive(benefit);
  const logo = benefitCompanyLogo(benefit.companyName);
  const stamp = stubStamp(benefit.title);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [stubH, setStubH] = useState(0);

  const holderLabel = exclusive
    ? benefit.applicableUniversities.join(" · ")
    : benefit.isGlobal
      ? "Any university"
      : "Lebanon students";

  return (
    <View
      style={[styles.shadowWrap, IS_WEB && styles.shadowWrapWeb]}
      {...(IS_WEB ? ({ className: "studently-benefit-card-shadow" } as object) : null)}
    >
      <View
        onLayout={(e) => {
          const { width: w, height: h } = e.nativeEvent.layout;
          if (w !== size.w || h !== size.h) setSize({ w, h });
        }}
        style={[
          styles.ticket,
          ticketMask(stack, size.w, size.h),
          stack ? styles.ticketStack : styles.ticketRow,
        ]}
      >
        {!IS_WEB ? (
          <TicketBackdrop
            w={size.w}
            h={size.h}
            corner={CORNER}
            notch={NOTCH}
            tear={
              stack
                ? { axis: "horizontal", at: size.h - (stubH || STUB_STACK_H) }
                : { axis: "vertical", at: size.w - STUB_W }
            }
            fill={Studently.color.surface}
            stubFill={meta.tint}
          />
        ) : null}
        {/* Body */}
        <View style={[styles.body, compact && styles.bodyCompact]}>
          <View style={[styles.brandRow, compact && styles.brandRowCompact]}>
            <View
              style={[
                styles.logoWell,
                compact && styles.logoWellCompact,
                logo ? styles.logoWellImg : { backgroundColor: meta.tint },
              ]}
            >
              {logo ? (
                <Image
                  source={logo}
                  style={compact ? styles.logoImgCompact : styles.logoImg}
                  resizeMode="contain"
                  accessibilityIgnoresInvertColors
                />
              ) : (
                <Ionicons
                  name={meta.icon}
                  size={designSize(compact ? 24 : 30)}
                  color={meta.accent}
                />
              )}
            </View>
            <View style={styles.copy}>
              <View style={styles.companyRow}>
                <LText
                  variant="label"
                  style={[styles.company, { color: meta.accent }]}
                  numberOfLines={1}
                >
                  {benefit.companyName}
                </LText>
                {onShare ? (
                  <Pressable
                    onPress={() => {
                      if (!IS_WEB) {
                        void Haptics.selectionAsync().catch(() => {});
                      }
                      onShare();
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      linkCopied
                        ? "Link copied"
                        : IS_WEB
                          ? "Copy link to this offer"
                          : "Share this offer"
                    }
                    hitSlop={6}
                    style={({ pressed, hovered }) => [
                      styles.shareBtn,
                      linkCopied && styles.shareBtnCopied,
                      (pressed || hovered) && styles.shareBtnActive,
                    ]}
                  >
                    {({ pressed, hovered }) => (
                      <Ionicons
                        name={
                          linkCopied
                            ? "checkmark"
                            : IS_WEB
                              ? "link-outline"
                              : "share-outline"
                        }
                        size={designSize(17)}
                        color={
                          linkCopied || pressed || hovered
                            ? Studently.color.primary
                            : Studently.color.inkMuted
                        }
                      />
                    )}
                  </Pressable>
                ) : null}
              </View>
              <LText
                variant="display"
                accessibilityRole="header"
                style={[styles.title, compact && styles.titleCompact]}
              >
                {benefit.title}
              </LText>
            </View>
          </View>

          <View style={styles.chipRow}>
            <View
              style={[
                styles.chip,
                { backgroundColor: meta.tint, borderColor: meta.tint },
              ]}
            >
              <Ionicons name={meta.icon} size={designSize(12)} color={meta.accent} />
              <LText
                variant="caption"
                style={[styles.chipText, { color: meta.accent }]}
              >
                {meta.label}
              </LText>
            </View>
            <View style={styles.chip}>
              <Ionicons
                name={benefit.isGlobal ? "globe-outline" : "flag-outline"}
                size={designSize(12)}
                color={Studently.color.inkMuted}
              />
              <LText variant="caption" style={styles.chipText}>
                {benefit.isGlobal ? "Global offer" : "Lebanon only"}
              </LText>
            </View>
            {exclusive ? (
              <View style={[styles.chip, styles.chipExclusive]}>
                <Ionicons
                  name="school-outline"
                  size={designSize(12)}
                  color={Studently.color.primary}
                />
                <LText
                  variant="caption"
                  style={[styles.chipText, styles.chipTextExclusive]}
                >
                  Campus exclusive
                </LText>
              </View>
            ) : null}
          </View>
        </View>

        {/* Perforation (drawn inside TicketBackdrop SVG on native) */}
        {IS_WEB ? (
          <View
            style={stack ? styles.railHorizontal : styles.railVertical}
            accessibilityElementsHidden
          >
            <View
              style={[
                styles.dash,
                stack ? styles.dashHorizontal : styles.dashVertical,
              ]}
            />
          </View>
        ) : null}

        {/* Stub — category-tinted, carries the value and who it's for */}
        <View
          onLayout={(e) => {
            const h = e.nativeEvent.layout.height;
            if (h !== stubH) setStubH(h);
          }}
          style={[
            styles.stub,
            stack ? styles.stubStack : styles.stubRow,
            IS_WEB ? { backgroundColor: meta.tint } : null,
          ]}
        >
          <View style={[styles.stampBadge, { borderColor: meta.accent }]}>
            <LText
              style={[
                styles.stamp,
                {
                  color: meta.accent,
                  fontSize: stampSize(stamp),
                  lineHeight: stampSize(stamp) + 4,
                },
              ]}
              numberOfLines={1}
            >
              {stamp}
            </LText>
          </View>
          <View style={[styles.holder, stack && styles.holderStack]}>
            <LText
              variant="label"
              style={[styles.holderLabel, { color: meta.accent }]}
            >
              Valid for
            </LText>
            <LText
              variant="caption"
              style={styles.holderValue}
              numberOfLines={2}
            >
              {holderLabel}
            </LText>
          </View>
        </View>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  shadowWrap: {
    width: "100%",
    overflow: "visible",
    ...(IS_WEB ? null : ticketNativeShadow()),
  },
  shadowWrapWeb: {
    ...(IS_WEB
      ? ({ filter: TICKET_SHADOW, WebkitFilter: TICKET_SHADOW } as object)
      : null),
  },
  ticket: {
    width: "100%",
    backgroundColor: IS_WEB ? Studently.color.surface : "transparent",
    overflow: "visible",
  },
  ticketRow: {
    flexDirection: "row",
    alignItems: "stretch",
  },
  ticketStack: {
    flexDirection: "column",
    alignItems: "stretch",
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 22,
    paddingVertical: 32,
    paddingLeft: 36,
    paddingRight: 28,
  },
  bodyCompact: {
    gap: 16,
    paddingVertical: 24,
    paddingHorizontal: 22,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 20,
  },
  brandRowCompact: {
    gap: 14,
  },
  logoWell: {
    width: 68,
    height: 68,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    flexShrink: 0,
  },
  logoWellCompact: {
    width: 52,
    height: 52,
    borderRadius: 16,
  },
  logoWellImg: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Studently.color.border,
  },
  logoImg: {
    width: 48,
    height: 48,
    borderRadius: 12,
  },
  logoImgCompact: {
    width: 36,
    height: 36,
    borderRadius: 9,
  },
  copy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  companyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  company: {
    letterSpacing: 0.8,
    flexShrink: 1,
  },
  shareBtn: {
    width: 36,
    height: 36,
    marginTop: -6,
    marginBottom: -8,
    marginRight: -4,
    borderRadius: Studently.radius.pill,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: "rgba(26, 26, 26, 0.06)",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    ...(IS_WEB
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color, border-color",
          transitionDuration: "160ms",
        } as object)
      : null),
  },
  shareBtnCopied: {
    backgroundColor: Studently.color.primaryMist,
    borderColor: Studently.color.primarySoft,
  },
  shareBtnActive: {
    backgroundColor: Studently.color.primaryMist,
    borderColor: Studently.color.primarySoft,
  },
  title: {
    fontSize: 38,
    lineHeight: 44,
    letterSpacing: -0.9,
  },
  titleCompact: {
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.5,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Studently.radius.pill,
    backgroundColor: Studently.color.surfaceMuted,
    borderWidth: 1,
    borderColor: Studently.color.border,
  },
  chipExclusive: {
    backgroundColor: Studently.color.primaryMist,
    borderColor: Studently.color.primarySoft,
  },
  chipText: {
    color: Studently.color.inkMuted,
    fontFamily: Studently.type.bodyMedium,
  },
  chipTextExclusive: {
    color: Studently.color.primary,
    fontFamily: Studently.type.bodySemi,
  },

  railVertical: {
    width: 0,
    alignSelf: "stretch",
    position: "relative",
    zIndex: 2,
    pointerEvents: "none",
  },
  railHorizontal: {
    height: 0,
    alignSelf: "stretch",
    position: "relative",
    zIndex: 2,
    pointerEvents: "none",
  },
  dash: {
    position: "absolute",
    borderColor: "rgba(197, 205, 216, 0.95)",
  },
  dashVertical: {
    top: NOTCH / 2,
    bottom: NOTCH / 2,
    left: -1,
    borderLeftWidth: 2,
    borderStyle: "dashed",
  },
  dashHorizontal: {
    left: NOTCH / 2,
    right: NOTCH / 2,
    top: -1,
    borderTopWidth: 2,
    borderStyle: "dashed",
  },
  stub: {
    flexShrink: 0,
    gap: 14,
  },
  stubRow: {
    width: STUB_W,
    minWidth: STUB_W,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  stubStack: {
    width: "100%",
    minHeight: STUB_STACK_H,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 18,
    paddingHorizontal: 22,
  },
  stampBadge: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: "rgba(255, 255, 255, 0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  stamp: {
    fontFamily: Studently.type.bodyBold,
    letterSpacing: -0.4,
    textAlign: "center",
    ...(IS_WEB ? ({ whiteSpace: "nowrap" } as object) : null),
  },
  holder: {
    alignItems: "center",
    gap: 2,
    maxWidth: "100%",
  },
  holderStack: {
    alignItems: "flex-end",
    flexShrink: 1,
  },
  holderLabel: {
    fontSize: 10,
    lineHeight: 14,
    letterSpacing: 1,
    opacity: 0.85,
  },
  holderValue: {
    color: Studently.color.ink,
    fontFamily: Studently.type.bodySemi,
    textAlign: "center",
  },
});
