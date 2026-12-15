import path from "node:path";

/**
 * Persist our upload files as `/uploads/...` with no host.
 * Absolute `http(s)://<any-host>/uploads/...` values collapse to that path.
 * Anything else (external images, university PDFs under `/wp-content/uploads/`)
 * is returned unchanged.
 */
export function storedUploadPath(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return trimmed;

  if (trimmed.startsWith("/")) {
    const rewritten = relativeUploadPath(trimmed);
    return rewritten ?? trimmed;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return trimmed;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return trimmed;
  const rewritten = relativeUploadPath(`${parsed.pathname}${parsed.search}`);
  return rewritten ?? trimmed;
}

function relativeUploadPath(value: string): string | null {
  const hashless = value.split("#")[0] ?? value;
  const queryAt = hashless.indexOf("?");
  const pathname = queryAt === -1 ? hashless : hashless.slice(0, queryAt);
  const search = queryAt === -1 ? "" : hashless.slice(queryAt);
  if (!pathname.startsWith("/uploads/")) return null;
  const normalized = path.posix.normalize(pathname);
  if (!normalized.startsWith("/uploads/")) return null;
  return `${normalized}${search}`;
}
