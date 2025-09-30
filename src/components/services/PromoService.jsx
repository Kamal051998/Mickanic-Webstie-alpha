
/* PromoService
   - Manage pro promos and active window checks
   - Auto-create first-time promo helper
*/

import { ProPromo } from "@/api/entities";
import { JobInterest } from "@/api/entities"; // Fix: Removed 's' after JobInterest

// NEW: simple in-memory cache with TTL to avoid rate limits
const PROMO_CACHE = new Map(); // proId -> { value: promo|null, ttl: number }
const PROMO_TTL_MS = 5 * 60 * 1000; // 5 minutes
// NEW: global backoff when server returns 429
let PROMO_SNOOZE_UNTIL = 0;
const PROMO_SNOOZE_MS = 3 * 60 * 1000; // 3 minutes
// NEW: in-flight deduplication per proId to prevent burst calls
const PENDING_PROMOS = new Map(); // proId -> Promise

function toDateOnlyISO(d = new Date()) {
  // Store as YYYY-MM-DD for date-only schemas
  return d.toISOString().slice(0, 10);
}

export function isPromoActive(promo, at = new Date()) {
  if (!promo || promo.isActive === false) return false;
  const start = promo.startDate ? new Date(promo.startDate) : null;
  const end = promo.endDate ? new Date(promo.endDate) : null;
  if (!start || !end) return false;
  const t = at.getTime();
  return t >= start.getTime() && t <= end.getTime();
}

// UPDATED: cache-aware promo fetch with 429 backoff + in-flight dedup per pro
export async function getActivePromoForPro(proId) {
  if (!proId) return null;

  const cached = PROMO_CACHE.get(proId);
  if (cached && Date.now() < cached.ttl) {
    return cached.value || null;
  }

  // If snoozed due to rate limit, return last cached or null without hitting API
  if (Date.now() < PROMO_SNOOZE_UNTIL) {
    return (cached && cached.value) || null;
  }

  // Deduplicate concurrent requests for the same pro
  if (PENDING_PROMOS.has(proId)) {
    return await PENDING_PROMOS.get(proId);
  }

  const promise = (async () => {
    try {
      const promos = await ProPromo.filter({ proId, promoType: "HALF_FIRST_3_MONTHS", isActive: true });
      const arr = Array.isArray(promos) ? promos : [];
      const now = new Date();
      const active = arr.find((p) => isPromoActive(p, now));
      const selected = active || arr.sort((a, b) => new Date(b.endDate || 0) - new Date(a.endDate || 0))[0] || null;
      PROMO_CACHE.set(proId, { value: selected, ttl: Date.now() + PROMO_TTL_MS });
      return selected;
    } catch (e) {
      const msg = (e && (e.message || "")) || "";
      const status = e?.response?.status;
      if (status === 429 || /429|rate limit/i.test(msg)) {
        PROMO_SNOOZE_UNTIL = Date.now() + PROMO_SNOOZE_MS;
      }
      // On rate limit or any error, return last cached (if any), else null
      const fallback = cached ? cached.value || null : null;
      return fallback;
    } finally {
      PENDING_PROMOS.delete(proId);
    }
  })();

  PENDING_PROMOS.set(proId, promise);
  return await promise;
}

/**
 * Ensure a promo exists when a pro has created interest.
 * If pro has any JobInterest and no promo exists, create one starting today for 3 months.
 */
export async function ensurePromoOnFirstInterest(proId) {
  const existing = await ProPromo.filter({ proId, promoType: "HALF_FIRST_3_MONTHS" }).catch(() => []);
  if (Array.isArray(existing) && existing.length > 0) return existing[0];

  const interests = await JobInterest.filter({ proId }).catch(() => []);
  if (!Array.isArray(interests) || interests.length === 0) return null;

  // Create a new promo window: today -> +3 months
  const start = new Date();
  const end = new Date(start.getTime());
  end.setMonth(end.getMonth() + 3);
  const created = await ProPromo.create({
    proId,
    promoType: "HALF_FIRST_3_MONTHS",
    startDate: toDateOnlyISO(start),
    endDate: toDateOnlyISO(end),
    isActive: true,
  });

  // Update cache with fresh promo
  PROMO_CACHE.set(proId, { value: created, ttl: Date.now() + PROMO_TTL_MS });
  return created;
}
