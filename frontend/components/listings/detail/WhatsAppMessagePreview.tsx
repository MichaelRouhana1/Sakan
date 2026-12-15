import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Image } from "expo-image";
import { Image as WallpaperImage, Platform, StyleSheet, useColorScheme, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { LText } from "@/components/lister/Typography";
import { ListingPhotoImage } from "@/components/listings/ListingPhotoImage";
import { Studently } from "@/constants/theme";
import { resolveMediaUrl } from "@/lib/mediaUrl";
import type { Listing } from "@/types/listing";

export function WhatsAppMessagePreview({ message, listing }: { message: string; listing: Listing }) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  
  const photo = listing.photos?.find(({ url }) => url?.trim());
  const title = listing.title?.trim() || listing.pbsaBuildingName?.trim() || listing.area;
  const price = Number.isFinite(listing.monthlyRentUsd)
    ? `$${Math.round(listing.monthlyRentUsd).toLocaleString("en-US")}/mo`
    : "";
  const dark = useColorScheme() === "dark";
  const palette = dark
    ? { bg: "#0B0B0B", bubble: "#144D37", text: "#FAFAFA", check: "#A1B8AF" }
    : { bg: "#EFEAE2", bubble: "#D0FECF", text: "#0A0A0A", check: "#66776B" };

  return (
    <View testID="whatsapp-message-preview" style={[styles.chat, { backgroundColor: palette.bg }]}>
      <View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        aria-hidden
        style={[StyleSheet.absoluteFill, styles.wallpaper]}
      >
        {dark ? (
          // Transparent tile from https://static.whatsapp.net/rsrc.php/yp/r/OA5z0a81CZk.webp
          <WallpaperImage
            source={require("@/assets/images/whatsapp-chat-doodles.webp")}
            resizeMode={Platform.OS === "web" ? "repeat" : "cover"}
            accessible={false}
            style={styles.darkDoodles}
          />
        ) : (
          <>
            <Image
              source={require("@/assets/images/whatsapp-chat-wallpaper.png")}
              contentFit="cover"
              accessible={false}
              style={StyleSheet.absoluteFill}
            />
            <View style={[StyleSheet.absoluteFill, styles.warmShade]} />
          </>
        )}
      </View>
      <View style={[styles.bubble, { backgroundColor: palette.bubble }]}>
        <View accessible={false} aria-hidden style={[styles.tail, { borderTopColor: palette.bubble }]} />
        <View testID="whatsapp-preview-listing" style={styles.card}>
          <ListingPhotoImage
            uri={resolveMediaUrl(photo?.url ?? listing.coverUrl)}
            style={styles.photo}
            accessibilityLabel={title}
          />
          <View style={styles.details}>
            <LText style={[styles.title, { color: palette.text }]}>{title}</LText>
            <LText style={[styles.meta, { color: palette.text }]}>{[price, listing.area].filter(Boolean).join(" · ")}</LText>
          </View>
        </View>
        <LText testID="whatsapp-preview-text" style={[styles.message, { color: palette.text }]}>{message}</LText>
        <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={styles.checks}>
          <Svg width={designSize(19)} height={designSize(12)} viewBox="0 0 19 12">
            <Path
              d="M1 6.7 4.8 10.6 12.1 1.3 M8.1 8.6 10.1 10.6 17.5 1.3"
              fill="none"
              stroke={palette.check}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </View>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  chat: { flexGrow: 1, padding: 20, alignItems: "center" },
  wallpaper: { overflow: "hidden" },
  darkDoodles: {
    position: "absolute",
    top: "-5%",
    left: "-5%",
    width: "110%",
    height: "110%",
    tintColor: "#FFFFFF",
    opacity: 0.075,
  },
  warmShade: { backgroundColor: "rgba(72, 46, 14, 0.035)" },
  bubble: { width: "100%", maxWidth: 540, paddingHorizontal: 14, paddingTop: 6, paddingBottom: 8, borderRadius: 12, borderTopRightRadius: 0 },
  card: { marginHorizontal: -8, marginBottom: 9, borderRadius: 8, overflow: "hidden", backgroundColor: "rgba(0, 0, 0, 0.08)" },
  photo: { width: "100%", aspectRatio: 2, maxHeight: 200 },
  details: { padding: 10, gap: 2 },
  title: { fontFamily: Studently.type.bodySemi, fontSize: 15, lineHeight: 20 },
  meta: { fontSize: 14, lineHeight: 19 },
  tail: { position: "absolute", right: -7, top: 0, width: 0, height: 0, borderTopWidth: 9, borderRightWidth: 8, borderRightColor: "transparent" },
  message: { fontSize: 17, lineHeight: 25, flexShrink: 1 },
  checks: { alignSelf: "flex-end", marginTop: 4, marginRight: -5 },
});
