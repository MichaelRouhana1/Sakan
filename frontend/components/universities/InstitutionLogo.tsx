import { useEffect, useMemo, useState } from "react";
import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { Studently } from "@/constants/theme";
import {
  institutionLogoSource,
  isCircularInstitutionSeal,
} from "@/lib/institutionLogoSources";
import { institutionLogoCandidates } from "@/lib/institutionLogos";
import { resolveMediaUrl } from "@/lib/mediaUrl";

type Props = {
  shortName: string;
  slug?: string | null;
  website?: string | null;
  logoUrl?: string | null;
  size?: number;
  imageStyle?: ImageStyle;
  fallbackStyle?: ViewStyle;
  fallbackTextStyle?: TextStyle;
};

export function InstitutionLogo({
  shortName,
  slug,
  website,
  logoUrl,
  size = 32,
  imageStyle,
  fallbackStyle,
  fallbackTextStyle,
}: Props) {
  const { styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const local = institutionLogoSource(slug);
  const candidates = useMemo(() => {
    if (local) return [];
    return institutionLogoCandidates(website, logoUrl)
      .map((url) => resolveMediaUrl(url))
      .filter((url): url is string => Boolean(url));
  }, [local, website, logoUrl]);
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    setIdx(0);
  }, [candidates]);

  const uri = idx < candidates.length ? candidates[idx] : null;
  const borderWidth = 1;
  const innerSize = Math.max(0, size - borderWidth * 2);
  const circular = Boolean(local && isCircularInstitutionSeal(slug));
  const padding = circular
    ? Math.max(2, Math.round(innerSize * 0.06))
    : Math.ceil(innerSize * 0.16);
  const frameStyle = [
    styles.frame,
    {
      width: size,
      height: size,
      borderRadius: Math.ceil(size / 2),
      borderWidth,
    },
    fallbackStyle,
  ];

  if (local) {
    return (
      <View style={[frameStyle, { padding }]}>
        {circular ? (
          <View
            style={[
              styles.sealMask,
              { borderRadius: Math.ceil(innerSize / 2) },
            ]}
          >
            <Image
              source={local}
              style={[{ width: "100%", height: "100%" }, imageStyle]}
              resizeMode="contain"
            />
          </View>
        ) : (
          <Image
            source={local}
            style={[{ width: "100%", height: "100%" }, imageStyle]}
            resizeMode="contain"
          />
        )}
      </View>
    );
  }

  if (uri) {
    return (
      <View style={[frameStyle, { padding }]}>
        <Image
          source={{ uri }}
          style={[{ width: "100%", height: "100%" }, imageStyle]}
          resizeMode="contain"
          onError={() => setIdx((i) => i + 1)}
        />
      </View>
    );
  }

  return (
    <View style={frameStyle}>
      <Text style={[styles.fallbackText, fallbackTextStyle]}>
        {shortName.slice(0, 3)}
      </Text>
    </View>
  );
}

const baseStyles = StyleSheet.create({
  frame: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: Studently.color.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  sealMask: {
    width: "100%",
    height: "100%",
    overflow: "hidden",
  },
  fallbackText: {
    fontFamily: Studently.type.bodyBold,
    fontSize: 10,
    color: Studently.color.primary,
  },
});
