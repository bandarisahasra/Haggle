function normalizeOrigin(raw: string, defaultProtocol: "http" | "https" = "https"): string | null {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `${defaultProtocol}://${trimmed}`;
  try {
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the canonical site origin:
 * 1. NEXT_PUBLIC_SITE_URL if set
 * 2. Request origin (when handling an incoming Request)
 * 3. VERCEL_URL with https://
 * 4. http://localhost:3000 fallback (for local builds / metadataBase)
 */
export function getSiteUrl(
  env: NodeJS.ProcessEnv = process.env,
  requestUrl?: string
): string {
  const explicit = env.NEXT_PUBLIC_SITE_URL
    ? normalizeOrigin(env.NEXT_PUBLIC_SITE_URL, "https")
    : null;
  if (explicit) {
    return explicit;
  }

  if (requestUrl) {
    try {
      const origin = new URL(requestUrl).origin;
      if (origin && origin !== "null") {
        return origin;
      }
    } catch {
      // Ignore malformed request URL and fall through to VERCEL_URL
    }
  }

  const vercel = env.VERCEL_URL
    ? normalizeOrigin(env.VERCEL_URL, "https")
    : null;
  if (vercel) {
    return vercel;
  }

  return "http://localhost:3000";
}

export function buildReportShareUrl(
  slug: string,
  env: NodeJS.ProcessEnv = process.env,
  requestUrl?: string
): string {
  return `${getSiteUrl(env, requestUrl)}/r/${slug}`;
}
