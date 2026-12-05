import { Linking } from "react-native";

/**
 * Only allow absolute http:// or https:// URLs when opening user- or
 * data-supplied external links. Blocks javascript:, data:, file:, vbscript:, etc.
 */
export function isSafeHttpUrl(url: string | null | undefined): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function openSafeExternalUrl(
  url: string | null | undefined,
): Promise<boolean> {
  if (!isSafeHttpUrl(url)) {
    return Promise.resolve(false);
  }
  return Linking.openURL(url.trim())
    .then(() => true)
    .catch(() => false);
}
