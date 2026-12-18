const blocked = /email|phone|whatsapp|password|token|otp|code|message|name|address|(^q$)/i;

export function sanitizeProperties(input: unknown, allowed: readonly string[]): Record<string, string | number | boolean | null | string[]> {
  const output: Record<string, string | number | boolean | null | string[]> = {};
  if (!input || typeof input !== "object") return output;
  for (const key of allowed) {
    // This field contains a fixed enum, never an authentication code.
    if ((key !== "reason_code" && blocked.test(key)) || !Object.prototype.hasOwnProperty.call(input, key)) continue;
    const value = (input as Record<string, unknown>)[key];
    // Reject likely contact details even in a permitted string field.
    const safeString = (s: string) => s.length <= 100 && !/@|https?:|\+\d|\d{7,}/i.test(s);
    if (value === null || typeof value === "boolean" || (typeof value === "number" && Number.isFinite(value)) || (typeof value === "string" && safeString(value))) output[key] = value;
    else if (Array.isArray(value) && value.every((v) => typeof v === "string" && safeString(v))) output[key] = value.slice(0, 30);
  }
  return output;
}

export function shouldCapture(optedOut: boolean, route: string | null): boolean {
  return !optedOut && route !== null && !/^\/admin(?:\/|$)/.test(route);
}
