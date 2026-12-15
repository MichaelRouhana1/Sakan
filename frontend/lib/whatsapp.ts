/** Official WhatsApp app green, and the darker green used while pressed. */
export const WHATSAPP_GREEN = "#25D366";
export const WHATSAPP_GREEN_PRESSED = "#1DA851";

export type WhatsAppInquiryAnswers = {
  moveInDate?: string;
  household?: string;
  rentAcceptance?: string;
};

export type ListingAvailabilityForContact = "available" | "pending" | "rented";

type ListingMessageParams = {
  listingId: string;
  listingTitle: string;
  answers?: WhatsAppInquiryAnswers;
};

export function buildWhatsAppListingUrl(params: ListingMessageParams & { phone: string }): string {
  const digits = params.phone.replace(/\D/g, "");
  const text = buildWhatsAppListingMessage(params);
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppListingMessage(params: ListingMessageParams): string {
  const title = params.listingTitle.trim() || "listing";
  const date = params.answers?.moveInDate?.trim();
  const household = params.answers?.household?.trim();
  const rent = params.answers?.rentAcceptance?.trim();
  const sentences = [sentence(`Hi! I'm interested in the ${title}`)];
  if (date) sentences.push(sentence(`I'd like to move in on ${date}`));
  if (household) sentences.push(sentence(`It would be ${household}`));
  if (rent) sentences.push(rent);

  const message = sentences.join(" ").replace(/[‘’]/g, "'").replace(/—/g, "-");
  const link = `https://studently.app/listing/${encodeURIComponent(params.listingId)}`;
  return `${message}\n\nIs it still available?\n${link}`;
}

function sentence(text: string): string {
  return /[.!?؟]$/.test(text) ? text : `${text}.`;
}

export function listingAllowsWhatsApp(
  availability?: ListingAvailabilityForContact | null,
): boolean {
  return availability !== "rented";
}

export function hasUsableWhatsAppPhone(phone?: string | null): boolean {
  if (!phone) return false;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 10;
}
