/** Only same-site paths ("/store/1"), never "//evil.com" or "https://..." (open redirect). */
export function safeRedirect(raw: string | null | undefined, fallback = "/"): string {
  const value = (raw ?? "").trim();
  return value.startsWith("/") && !value.startsWith("//") && !value.includes("://") && !value.includes("\\") ? value : fallback;
}

/** The ?redirect (or legacy ?next / ?callbackUrl) target of an auth page, made safe. */
export function redirectFromParams(params: URLSearchParams | { get(name: string): string | null }, fallback = "/"): string {
  return safeRedirect(params.get("redirect") || params.get("next") || params.get("callbackUrl"), fallback);
}

export function loginHref(options: { redirect?: string; tab?: "login" | "register"; reason?: string } = {}): string {
  const params = new URLSearchParams();
  if (options.tab === "register") params.set("tab", "register");
  if (options.redirect) params.set("redirect", options.redirect);
  if (options.reason) params.set("reason", options.reason);
  const query = params.toString();
  return query ? `/login?${query}` : "/login";
}
