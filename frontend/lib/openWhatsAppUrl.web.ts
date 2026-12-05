import { isSafeHttpUrl } from "@/lib/safeUrl";

/** Run synchronously in the button's gesture so browsers can allow the new tab. */
export async function openWhatsAppUrl(url: string): Promise<void> {
  if (!isSafeHttpUrl(url)) {
    throw new Error("Invalid WhatsApp URL");
  }
  // Opening about:blank first lets us detect blockers. Passing `noopener` to
  // window.open returns null even for successful opens in some browsers.
  const tab = window.open("about:blank", "_blank");
  if (!tab) throw new Error("WhatsApp window blocked");
  try {
    tab.opener = null;
    tab.location.replace(url);
  } catch (error) {
    tab.close();
    throw error;
  }
}
