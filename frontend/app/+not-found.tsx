import { Link, Stack, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { NotFoundStreet } from "@/components/common/NotFoundStreet";
import { LText } from "@/components/lister/Typography";
import { WebShell } from "@/components/web/WebShell";
import { Studently } from "@/constants/theme";
import { WEB_CONTENT_PAD_X } from "@/constants/webLayout";
import { homeBrowseHref, nativeBrowseHref } from "@/lib/browseSearchUrl";

const web = Platform.OS === "web";
const { color, radius, space, type } = Studently;
const title = "404 · Page not found · Studently";

export default function NotFoundScreen() {
  useFocusEffect(useCallback(() => {
    if (!web) return;
    const previous = document.title;
    document.title = title;
    return () => { document.title = previous; };
  }, []));

  const content = (
    <View role="main" style={styles.content}>
      <NotFoundStreet />
      <LText accessibilityRole="header" accessibilityLabel="404 — Page not found" variant="display" style={styles.title}>
        Page not found
      </LText>
      <LText tone="muted" style={styles.message}>
        This link may be out of date, or the address may be incorrect.
      </LText>
      <Link href="/" replace asChild>
        <Pressable style={styles.action}>
          {({ pressed, hovered }) => (
            <View style={[styles.home, (pressed || hovered) && styles.active]}>
              <LText tone="inverse" variant="subtitle" style={styles.label}>Back to home</LText>
            </View>
          )}
        </Pressable>
      </Link>
      <Link href={web ? homeBrowseHref({}) : nativeBrowseHref({})} replace asChild>
        <Pressable style={styles.search}>
          {({ pressed, hovered }) => (
            <LText style={[styles.link, (pressed || hovered) && styles.highlight]}>
              Find a room
            </LText>
          )}
        </Pressable>
      </Link>
    </View>
  );

  return (
    <>
      <Stack.Screen options={{ title }} />
      {web ? (
        <WebShell showFooter={false}>{content}</WebShell>
      ) : (
        <SafeAreaView style={styles.screen}>
          <ScrollView contentContainerStyle={styles.scroll}>{content}</ScrollView>
        </SafeAreaView>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.bg },
  scroll: { flexGrow: 1, padding: space.md },
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: web ? space.md - WEB_CONTENT_PAD_X : 0,
  },
  title: { textAlign: "center", marginTop: space.lg },
  message: {
    maxWidth: 350,
    textAlign: "center",
    fontSize: 16,
    lineHeight: 24,
    marginTop: space.sm,
    marginBottom: space.lg,
  },
  action: {
    maxWidth: "100%",
    width: 200,
    borderRadius: radius.md,
  },
  home: {
    minHeight: 52,
    paddingHorizontal: space.lg,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.md,
    backgroundColor: color.primary,
  },
  active: { backgroundColor: color.primaryPressed },
  label: { fontFamily: type.bodyBold, fontSize: 19, textAlign: "center" },
  search: { minHeight: 44, marginTop: space.sm, justifyContent: "center" },
  link: { fontFamily: type.bodySemi, textDecorationLine: "underline", textAlign: "center" },
  highlight: { color: color.primaryPressed },
});
