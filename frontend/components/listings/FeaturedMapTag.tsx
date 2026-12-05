import { StyleSheet, Text } from "react-native";
import { Studently } from "@/constants/theme";

export function FeaturedMapTag() {
  return <Text style={styles.tag}>Featured</Text>;
}

const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start",
    backgroundColor: "#FFF4D6",
    color: "#694400",
    borderColor: "#E9CD89",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 6,
    marginBottom: 4,
    fontFamily: Studently.type.bodyBold,
    fontSize: 11,
    lineHeight: 16,
  },
});
