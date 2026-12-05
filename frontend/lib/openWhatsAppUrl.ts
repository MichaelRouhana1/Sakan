import { Linking } from "react-native";
import { isSafeHttpUrl } from "@/lib/safeUrl";

export function openWhatsAppUrl(url: string): Promise<unknown> {
  if (!isSafeHttpUrl(url)) {
    return Promise.reject(new Error("Invalid WhatsApp URL"));
  }
  return Linking.openURL(url);
}
