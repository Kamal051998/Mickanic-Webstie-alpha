
import { LeadPricingRule } from "@/api/entities";
import { getActivePromoForPro } from "@/components/services/PromoService";

// Cache: categoryId -> rule
const INDEX_TTL_MS = 5 * 60 * 1000; // was 60s -> increase to 5 minutes
let RULE_INDEX = { byRegionCategory: new Map(), byCategory: new Map(), ttl: 0 };
let PENDING = null;
let RL_SNOOZE_UNTIL = 0;
const RL_SNOOZE_MS = 10 * 60 * 1000; // was 3 minutes -> increase to 10 minutes

// Public: allow forcing a refresh (kept for compatibility)
export function invalidateLeadFeeCache() {
  RULE_INDEX = { byRegionCategory: new Map(), byCategory: new Map(), ttl: 0 };
  RL_SNOOZE_UNTIL = 0;
}

function toCents(n) {
  const x = Math.round(Number(n) || 0);
  return x < 0 ? 0 : x;
}

function taxRateForProvince(province) {
  const p = String(province || "").toUpperCase().trim();
  if (p === "ON" || p === "ONTARIO") return 0.13;
  return 0;
}

async function loadIndex() {
  const now = Date.now();

  // If rate-limited, return last known index
  if (now < RL_SNOOZE_UNTIL) return RULE_INDEX;

  // Serve from cache if fresh
  if (now < RULE_INDEX.ttl && (RULE_INDEX.byCategory.size > 0 || RULE_INDEX.byRegionCategory.size > 0)) {
    return RULE_INDEX;
  }

  // Deduplicate concurrent loads
  if (PENDING) return PENDING;

  PENDING = (async () => {
    try {
      // Single list call to avoid rate limits
      const rules = await LeadPricingRule.list(undefined, 500);
      const byRegionCategory = new Map();
      const byCategory = new Map();

      (Array.isArray(rules) ? rules : []).forEach((r) => {
        if (r?.category && r?.isActive !== false) {
          const region = (r.region || "").toUpperCase().trim();
          if (region) {
            byRegionCategory.set(`${region}:${r.category}`, r);
          } else {
            // Non-regional rules are fallbacks
            byCategory.set(r.category, r);
          }
        }
      });
      RULE_INDEX = { byRegionCategory, byCategory, ttl: now + INDEX_TTL_MS };
    } catch (e) {
      const msg = (e && (e.message || String(e))) || "";
      const status = e?.response?.status;
      if (status === 429 || /429|rate limit/i.test(msg)) {
        RL_SNOOZE_UNTIL = now + RL_SNOOZE_MS;
      }
      // Keep previous cache; shorten TTL to retry soon
      RULE_INDEX.ttl = now + 5000;
    } finally {
      PENDING = null;
    }
    return RULE_INDEX;
  })();

  return PENDING;
}

async function findRule(categoryId, province) {
  const { byRegionCategory, byCategory } = await loadIndex();
  const region = (province || "").toUpperCase().trim();

  // Prioritize region-specific rule
  if (region) {
    const regionalRule = byRegionCategory.get(`${region}:${categoryId}`);
    if (regionalRule) return regionalRule;
  }

  // Fallback to generic, non-regional rule
  return byCategory.get(categoryId) || null;
}

/**
 * Compute lead fee details for a listing and pro:
 * - priceCents from LeadPricingRule by category (default $15.00 if none)
 * - discountCents from promo (HALF_FIRST_3_MONTHS -> 50%)
 * - taxCents based on province (13% in ON)
 * - totalCents = priceCents - discountCents + taxCents
 */
export async function getLeadFeeForListing(listing, proId) {
  if (!listing) return { priceCents: 0, discountCents: 0, taxCents: 0, totalCents: 0 };

  const rule = await findRule(listing.serviceCategory, listing.province || listing.locationRegion);
  const basePrice = toCents(rule?.priceCents ?? 1500);

  let discountCents = 0;
  if (proId) {
    const promo = await getActivePromoForPro(proId);
    if (promo) discountCents = Math.round(basePrice * 0.5);
  }

  const taxableBase = Math.max(0, basePrice - discountCents);
  const taxRate = taxRateForProvince(listing.province || listing.locationRegion);
  const taxCents = toCents(taxableBase * taxRate);
  const totalCents = Math.max(0, taxableBase + taxCents);

  return {
    priceCents: basePrice,
    discountCents,
    taxCents,
    totalCents,
    ruleName: rule?.name || null,
    ruleId: rule?.id || null
  };
}
