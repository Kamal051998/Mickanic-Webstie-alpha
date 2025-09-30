
/* Typed config/env reader (frontend-safe).
   Reads from window.__ENV__ (preferred) or process.env (if available).
   DO NOT hardcode secrets. */
//
// @typedef {Object} AppConfig
// @property {string | null} STRIPE_PUBLIC_KEY
// @property {string | null} STRIPE_SECRET_KEY  // should be backend-only; surfaced here only if explicitly injected
// @property {string | null} STRIPE_WEBHOOK_SECRET  // backend-only
// @property {string} PLATFORM_CURRENCY
// @property {string} PLATFORM_COUNTRY
// @property {string} [DEBUG_PRICING] // Added for debug pricing, defaults to "false" if not set

/**
 * Safely mask a key if present (show only last 6 chars).
 * @param {string | null | undefined} v
 * @returns {string}
 */
export function maskKey(v) {
  if (!v || typeof v !== "string") return "not-set";
  const tail = v.slice(-6);
  return `•••${tail} (${v.length} chars)`;
}

/**
 * Read environment variables from window.__ENV__ or process.env.
 * This is frontend-only; secrets should remain on the backend.
 * @returns {AppConfig & {DEBUG_PRICING?: string}}
 */
export function getEnv() {
  const w = typeof window !== "undefined" ? window : {};
  const winEnv = w.__ENV__ || {};
  // Avoid referencing undefined 'process' identifier; use globalThis safely
  const g = typeof globalThis !== "undefined" ? globalThis : {};
  const nodeEnv = g && g.process && g.process.env ? g.process.env : {};

  const pick = (k, def = null) => {
    if (winEnv && typeof winEnv[k] === "string") return winEnv[k];
    if (nodeEnv && typeof nodeEnv[k] === "string") return nodeEnv[k];
    return def;
  };

  return {
    STRIPE_PUBLIC_KEY: pick("STRIPE_PUBLIC_KEY", null),
    // The following should be provided server-side only; we do NOT require them in FE
    STRIPE_SECRET_KEY: pick("STRIPE_SECRET_KEY", null),
    STRIPE_WEBHOOK_SECRET: pick("STRIPE_WEBHOOK_SECRET", null),
    PLATFORM_CURRENCY: pick("PLATFORM_CURRENCY", "CAD"),
    PLATFORM_COUNTRY: pick("PLATFORM_COUNTRY", "CA"),
    DEBUG_PRICING: pick("DEBUG_PRICING", "false"),
  };
}
