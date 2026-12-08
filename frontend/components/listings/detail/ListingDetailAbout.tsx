import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { LText } from "@/components/lister/Typography";
import {
  listingDetailChrome as chrome,
  type ListingDetailVariant,
} from "@/components/listings/detail/listingDetailChrome";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";

type Props = {
  description: string;
  variant?: ListingDetailVariant;
};

const PREVIEW_CHARS = 180;
const PREVIEW_MAX_LINES = 4;

function prefersReducedMotionWeb(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  return Boolean(
    window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches,
  );
}

function buildPreview(raw: string): { text: string; truncated: boolean } {
  const trimmed = raw.trim();
  const lines = trimmed.split(/\r?\n/);
  const exceedsLines = lines.length > PREVIEW_MAX_LINES;
  const exceedsChars = trimmed.length > PREVIEW_CHARS;

  if (!exceedsChars && !exceedsLines) {
    return { text: trimmed, truncated: false };
  }

  let candidate = exceedsLines
    ? lines.slice(0, PREVIEW_MAX_LINES).join("\n")
    : trimmed;

  if (candidate.length > PREVIEW_CHARS) {
    const slice = candidate.slice(0, PREVIEW_CHARS);
    const lastSpace = slice.search(/\s+\S*$/);
    candidate = lastSpace > 60 ? slice.slice(0, lastSpace) : slice;
  }

  const cleaned = candidate.replace(/[\s,;:.\-—–]+$/, "");
  return { text: `${cleaned}…`, truncated: true };
}

export function ListingDetailAbout({
  description,
  variant = "card",
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const [modalOpen, setModalOpen] = useState(false);

  const web = variant === "web";
  const preview = useMemo(() => buildPreview(description), [description]);
  const paragraphs = useMemo(
    () =>
      description
        .trim()
        .split(/\r?\n\s*\r?\n+/)
        .map((p) => p.trim())
        .filter(Boolean),
    [description],
  );

  const closeModal = useCallback(() => setModalOpen(false), []);

  return (
    <View
      testID="listing-about-section"
      style={[web ? chrome.web : chrome.card, styles.gap]}
    >
      <LText
        variant="title"
        accessibilityRole="header"
        style={web ? chrome.webHeading : chrome.cardHeading}
      >
        About the property
      </LText>

      <LText variant="body" tone="muted" style={styles.body}>
        {preview.text}
      </LText>

      {preview.truncated ? (
        <Pressable
          testID="listing-about-show-more"
          accessibilityRole="button"
          accessibilityLabel="Show full property description"
          hitSlop={10}
          onPress={() => setModalOpen(true)}
          style={({ pressed, hovered }) => [
            styles.moreBtn,
            (pressed || hovered) && styles.moreBtnActive,
          ]}
        >
          <LText variant="caption" style={styles.moreLabel}>
            Show more
          </LText>
          <Ionicons
            name="chevron-forward"
            size={designSize(14)}
            color={Studently.color.primary}
            accessible={false}
            aria-hidden
          />
        </Pressable>
      ) : null}

      <AboutPropertyModal
        visible={modalOpen}
        paragraphs={paragraphs}
        wide={web}
        onClose={closeModal}
      />
    </View>
  );
}

type AboutPropertyModalProps = {
  visible: boolean;
  paragraphs: string[];
  wide: boolean;
  onClose: () => void;
};

function AboutPropertyModal({
  visible,
  paragraphs,
  wide,
  onClose,
}: AboutPropertyModalProps) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const { height: winHeight } = useWindowDimensions();
  const reduced = useReducedMotion();

  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.96);
  const translateY = useSharedValue(10);

  useEffect(() => {
    if (!visible) return;
    if (reduced || prefersReducedMotionWeb()) {
      opacity.value = 1;
      scale.value = 1;
      translateY.value = 0;
    } else {
      opacity.value = 0;
      scale.value = 0.96;
      translateY.value = 10;
      opacity.value = withTiming(1, {
        duration: 180,
        easing: Easing.out(Easing.cubic),
      });
      scale.value = withTiming(1, {
        duration: 230,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      });
      translateY.value = withTiming(0, {
        duration: 230,
        easing: Easing.bezier(0.16, 1, 0.3, 1),
      });
    }
  }, [visible, opacity, scale, translateY, reduced]);

  useEffect(() => {
    if (!visible || Platform.OS !== "web" || typeof window === "undefined") {
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible, onClose]);

  const cardAnimStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }, { scale: scale.value }],
  }));

  if (!visible) return null;

  const maxCardHeight = Math.max(260, Math.round(winHeight * 0.78));

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close property description"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />

        <Animated.View
          testID="listing-about-modal"
          accessibilityViewIsModal
          style={[
            styles.modalCard,
            wide && styles.modalCardWide,
            { maxHeight: maxCardHeight },
            cardAnimStyle,
          ]}
        >
          <View style={styles.modalHeader}>
            <LText
              variant="title"
              accessibilityRole="header"
              style={styles.modalTitle}
            >
              About the property
            </LText>

            <Pressable
              testID="listing-about-modal-close"
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={10}
              onPress={onClose}
              style={({ pressed, hovered }) => [
                styles.modalCloseBtn,
                (pressed || hovered) && styles.modalCloseBtnPressed,
              ]}
            >
              <Ionicons
                name="close"
                size={designSize(17)}
                color={Studently.color.inkMuted}
                accessible={false}
              />
            </Pressable>
          </View>

          <ScrollView
            style={styles.modalScroll}
            contentContainerStyle={styles.modalScrollContent}
            showsVerticalScrollIndicator
            bounces={false}
          >
            {paragraphs.map((paragraph, idx) => (
              <LText
                key={idx}
                variant="body"
                selectable
                style={styles.modalParagraph}
              >
                {paragraph}
              </LText>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const baseStyles = StyleSheet.create({
  gap: {
    gap: 10,
  },
  body: {
    lineHeight: 22,
  },
  moreBtn: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 2,
    paddingVertical: 2,
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  moreBtnActive: {
    opacity: 0.72,
  },
  moreLabel: {
    color: Studently.color.primary,
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 20,
  },

  // About the property popup modal
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(26, 26, 26, 0.42)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  modalCard: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: Studently.color.surface,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(26, 26, 26, 0.08)",
    overflow: "hidden",
    shadowColor: "#1A1A1A",
    shadowOffset: { width: 0, height: 16 },
    shadowOpacity: 0.18,
    shadowRadius: 32,
    elevation: 14,
  },
  modalCardWide: {
    maxWidth: 520,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(26, 26, 26, 0.08)",
  },
  modalTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.3,
    fontFamily: Studently.type.bodyBold,
    color: Studently.color.ink,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(26, 26, 26, 0.05)",
    flexShrink: 0,
    ...(Platform.OS === "web" ? { cursor: "pointer" as const } : null),
  },
  modalCloseBtnPressed: {
    backgroundColor: "rgba(26, 26, 26, 0.11)",
  },
  modalScroll: {
    flexShrink: 1,
  },
  modalScrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 22,
    gap: 14,
  },
  modalParagraph: {
    fontSize: 15,
    lineHeight: 24,
    color: Studently.color.ink,
  },
});
