import { useDesktopDesign } from "@/components/ui/DesktopDesign";
import { useRouter } from "expo-router";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import {
  CAMPUS_MOBILE_DEFAULT_HREF,
  MOBILE_FOOTER_MAX_WIDTH,
} from "@/constants/mobileNavConfig";
import { Studently } from "@/constants/theme";
import { setStudentlyProduct } from "@/lib/studentlyProduct";

type Props = {
  variant: "toCampus" | "toHousing";
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  label?: string;
};

export function ProductSwitchControl({
  variant,
  style,
  textStyle,
  label,
}: Props) {
  const { size: designSize, styles: resolveStyles } = useDesktopDesign();
  const styles = resolveStyles(baseStyles);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const text =
    label ?? (variant === "toCampus" ? "Campus" : "Housing");

  const onPress = () => {
    void setStudentlyProduct(variant === "toCampus" ? "campus" : "housing");
    const isMobileCampus =
      Platform.OS !== "web" || (width > 0 && width <= MOBILE_FOOTER_MAX_WIDTH);
    const campusTarget = isMobileCampus ? CAMPUS_MOBILE_DEFAULT_HREF : "/campus";
    const target = (variant === "toCampus" ? campusTarget : "/") as never;
    if (Platform.OS === "web") {
      router.push(target);
      return;
    }
    router.replace(target);
  };

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        variant === "toCampus" ? "Switch to Campus" : "Switch to Housing"
      }
      style={({ pressed }) => [
        styles.hit,
        pressed && styles.pressed,
        style,
      ]}
    >
      <Text style={[styles.text, textStyle]}>{text}</Text>
    </Pressable>
  );
}

const baseStyles = StyleSheet.create({
  hit: {
    paddingVertical: 8,
    paddingHorizontal: 4,
    cursor: "pointer",
  },
  pressed: {
    opacity: 0.8,
  },
  text: {
    fontFamily: Studently.type.bodySemi,
    fontSize: 15,
    color: Studently.color.ink,
    textDecorationLine: "underline",
  },
});
