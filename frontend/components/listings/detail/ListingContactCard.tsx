import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { FavoriteButton } from '@/components/ui/FavoriteButton';
import { Ionicons } from "@expo/vector-icons";
import { Platform, Pressable, StyleSheet, View } from "react-native";
import { ListingMoreMenu } from "@/components/listings/detail/ListingMoreMenu";
import { listingMoveInRows } from "@/components/listings/detail/listingMoveIn";
import { LText } from "@/components/lister/Typography";
import { Studently } from "@/constants/theme";
import { useNetwork } from "@/features/network/NetworkProvider";
import { LButton } from "@/components/lister/Button";
import { labelPosterRole } from "@/lib/listingLabels";
import { rentPriceType } from "@/lib/rentPriceType";
import type { Listing } from "@/types/listing";

type Props = {
  listing: Listing;
  title: string;
  price: string;
  priceLabel: string;
  saved: boolean;
  linkCopied: boolean;
  canContact: boolean;
  canCall: boolean;
  onSave: () => void;
  onShare: () => void;
  onWhatsApp: () => void;
  onCall: () => void;
  reported: boolean;
  onReport: () => void;
  canReport?: boolean;
};

const IS_WEB = Platform.OS === "web";

const TERM_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Deposit: "wallet-outline",
  "Min stay": "calendar-outline",
  Available: "key-outline",
};

function hostInitial(name: string | null): string {
  const letter = name?.trim().charAt(0);
  return letter ? letter.toUpperCase() : "H";
}

export function ListingContactCard({
  listing,
  title,
  price,
  priceLabel,
  saved,
  linkCopied,
  canContact,
  canCall,
  onSave,
  onShare,
  onWhatsApp,
  onCall,
  reported,
  onReport,
  canReport = true,
}: Props) {
  const { size, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);

  const { isOffline } = useNetwork();

  const role = listing.listingPosterRole
    ? labelPosterRole(listing.listingPosterRole)
    : null;
  const contactName = listing.contactName?.trim() || null;
  const hostCaption = [role, "No booking fee"].filter(Boolean).join(" · ");
  const showFrom = priceLabel.toLowerCase() === "from";
  const terms = listingMoveInRows(listing);

  return (
    <View style={[styles.cardTop, baseStyles.cardRadius]}>
      <View style={styles.head}>
        <LText variant="subtitle" style={styles.title} numberOfLines={2}>
          {title}
        </LText>
        <View style={styles.iconBtns}>
          <ListingMoreMenu
            linkCopied={linkCopied}
            reported={reported}
            onShare={onShare}
            onReport={onReport}
            canReport={canReport}
          />
          <FavoriteButton saved={saved} onPress={onSave} iconSize={20}
            accessibilityLabel={saved ? 'Unsave listing' : 'Save listing'} style={styles.iconBtn}/>
        </View>
      </View>

      <View style={styles.pricing}>
        <View style={styles.rentRow}>
          {showFrom && <LText tone="muted" style={styles.rentUnit}>From</LText>}
          <LText variant="body" style={[rentPriceType, styles.rent]}>
            {price}
          </LText>
          <LText tone="muted" style={styles.rentUnit}>
            / month
          </LText>
        </View>
        {terms.length > 0 && (
          <View style={styles.terms}>
            {terms.map(({ label, value }) => (
              <View key={label} style={styles.termRow}>
                <Ionicons name={TERM_ICONS[label]} size={size(16)} color={Studently.color.inkMuted} aria-hidden />
                <LText tone="muted" style={styles.termLabel}>
                  {label === "Min stay" ? "Minimum stay" : label}
                </LText>
                <LText style={styles.termValue}>{value}</LText>
              </View>
            ))}
          </View>
        )}
      </View>

      <View style={styles.actions}>
        {listing.availability === "rented" ? null : canContact ? (
          <LButton
            label="WhatsApp"
            icon={<Ionicons name="logo-whatsapp" size={20} color={Studently.color.surface} accessible={false} importantForAccessibility="no" aria-hidden />}
            onPress={onWhatsApp}
            disabled={isOffline}
            accessibilityHint={isOffline ? "Unavailable while offline" : undefined}
            style={baseStyles.contactButton}
          />
        ) : (
          <View style={[styles.outline, styles.disabled]}>
            <LText variant="subtitle" style={styles.outlineText}>
              WhatsApp soon
            </LText>
          </View>
        )}
        {isOffline && canContact && listing.availability !== "rented" ? (
          <LText variant="caption" tone="muted" testID="contact-card-offline-hint">
            Connect to message on WhatsApp
          </LText>
        ) : null}

        {canCall && !canContact ? (
          <LButton
            label="Call the poster"
            onPress={onCall}
            icon={<Ionicons name="call-outline" size={20} color={Studently.color.surface} aria-hidden />}
            style={baseStyles.contactButton}
          />
        ) : canCall ? (
          <Pressable
            onPress={onCall}
            accessibilityRole="button"
            accessibilityLabel="Call the poster"
            style={({ hovered, pressed }) => [baseStyles.outline, (hovered || pressed) && styles.outlineHover]}
          >
            <Ionicons name="call-outline" size={20} color={Studently.color.ink} />
            <LText variant="subtitle" style={styles.outlineText}>
              Call
            </LText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.host}>
        <View style={styles.avatar} accessibilityElementsHidden>
          <LText variant="body" style={styles.avatarLetter}>
            {hostInitial(contactName)}
          </LText>
        </View>
        <View style={styles.hostCopy}>
          <LText variant="body" style={styles.hostName} numberOfLines={1}>
            {contactName ?? "Host"}
          </LText>
          <LText variant="caption" tone="muted" style={styles.hostMeta}>
            {hostCaption}
          </LText>
        </View>
      </View>

      {canReport ? (
        <View style={styles.footer}>
          {reported ? (
            <LText variant="caption" tone="muted">
              You reported this listing
            </LText>
          ) : (
            <Pressable
              onPress={onReport}
              accessibilityRole="button"
              accessibilityLabel="Report this listing"
              style={styles.report}
            >
              {({ hovered }) => (
                <LText
                  variant="caption"
                  tone="muted"
                  style={[styles.reportText, hovered && styles.reportHover]}
                >
                  Report this listing
                </LText>
              )}
            </Pressable>
          )}
        </View>
      ) : null}
    </View>
  );
}

const CARD_SHADOW = IS_WEB
  ? ({
      boxShadow: "0 8px 24px rgba(18, 24, 38, 0.08)",
    } as object)
  : {
      shadowColor: "#121826",
      shadowOpacity: 0.1,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 4,
    };

const baseStyles = StyleSheet.create({
  contactButton: {
    minHeight: 52,
    borderRadius: Studently.radius.md,
    paddingHorizontal: 12,
  },
  cardRadius: { borderRadius: 16 },
  cardTop: {
    backgroundColor: Studently.color.surface,
    borderWidth: 1,
    borderColor: "#E5EAF1",
    padding: 16,
    gap: 14,
    overflow: "visible",
    ...CARD_SHADOW,
  },
  head: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    zIndex: 8,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: Studently.type.bodyBold,
    fontSize: 16,
    lineHeight: 21,
    color: Studently.color.ink,
  },
  iconBtns: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    flexShrink: 0,
    zIndex: 3,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: "#D9E0EA",
    alignItems: "center",
    justifyContent: "center",
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  iconBtnHover: {
    borderColor: Studently.color.ink,
  },
  pricing: {
    gap: 12,
    paddingBottom: 4,
  },
  rentRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  rent: {
    fontSize: 32,
    lineHeight: 36,
    letterSpacing: -1,
  },
  rentUnit: {
    fontFamily: Studently.type.bodyMedium,
    fontSize: 14,
    lineHeight: 20,
  },
  terms: {
    borderTopWidth: 1,
    borderTopColor: "#E5EAF1",
    paddingTop: 12,
    gap: 9,
  },
  termRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  termLabel: {
    flexGrow: 1,
    fontSize: 14,
    lineHeight: 20,
  },
  termValue: {
    flexShrink: 1,
    textAlign: "right",
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 20,
    fontVariant: ["tabular-nums"],
  },
  actions: {
    gap: 8,
  },
  outline: {
    minHeight: 52,
    borderRadius: Studently.radius.md,
    borderWidth: 1.5,
    borderColor: Studently.color.ink,
    backgroundColor: Studently.color.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    ...(IS_WEB
      ? ({
          cursor: "pointer",
          transitionProperty: "background-color, border-color",
          transitionDuration: "160ms",
        } as object)
      : null),
  },
  outlineHover: {
    backgroundColor: Studently.color.surfaceMuted,
    borderColor: Studently.color.ink,
  },
  outlineText: {
    color: Studently.color.ink,
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
  },
  disabled: { opacity: 0.45 },
  host: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: Studently.color.primary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  avatarLetter: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 14,
    lineHeight: 18,
    color: "#fff",
  },
  hostCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  hostName: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 14,
    lineHeight: 18,
    color: Studently.color.ink,
  },
  hostMeta: {
    fontSize: 12,
    lineHeight: 16,
  },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "#E5EAF1",
    paddingTop: 10,
  },
  report: {
    alignSelf: "flex-start",
    paddingVertical: 2,
    ...(IS_WEB ? ({ cursor: "pointer" } as object) : null),
  },
  reportText: {
    fontSize: 12,
  },
  reportHover: {
    textDecorationLine: "underline",
    textDecorationColor: Studently.color.inkMuted,
  },
});
