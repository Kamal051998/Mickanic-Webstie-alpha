/* PricingService
   - Select active LeadPricingRule by (category, region) with default fallback = 1500 cents
   - Compute tax (temporary simple rules; ready to swap to Stripe Tax later)
*/

import { LeadPricingRule } from "@/api/entities";
import { getEnv } from "@/components/utils/env";

export const DEFAULT_PRICE_CENTS = 1500; // $15 default

/**
 * Fetch active price for given category/region.
 * @param {string} category
 * @param {string} region
 * @returns {Promise<{priceCents: number, appliedRuleId: string | null}>}
 */
export async function getPriceForListing(category, region) {
  const cat = (category || "").trim();
  const reg = (region || "").trim();

  // Try exact active match for (category, region)
  let rules = [];
  try {
    rules = await LeadPricingRule.filter({ category: cat, region: reg, isActive: true });
  } catch {
    rules = [];
  }
  if (Array.isArray(rules) && rules.length > 0) {
    const r = rules[0];
    return { priceCents: Number(r.priceCents) || DEFAULT_PRICE_CENTS, appliedRuleId: r.id };
  }

  // If no exact active, fallback to any active by category (region-agnostic)
  let catRules = [];
  try {
    catRules = await LeadPricingRule.filter({ category: cat, isActive: true });
  } catch {
    catRules = [];
  }
  if (Array.isArray(catRules) && catRules.length > 0) {
    const r = catRules[0];
    return { priceCents: Number(r.priceCents) || DEFAULT_PRICE_CENTS, appliedRuleId: r.id };
  }

  // Default
  return { priceCents: DEFAULT_PRICE_CENTS, appliedRuleId: null };
}

/**
 * Compute tax for a region.
 * For now: ON -> HST 13%, others 0.
 * @param {number} amountCents
 * @param {string} region
 * @returns {number} taxCents
 */
export function computeTaxCents(amountCents, region) {
  const reg = (region || "").toUpperCase();
  if (!amountCents || amountCents <= 0) return 0;
  if (reg === "ON") {
    // Round to nearest cent
    return Math.round(amountCents * 0.13);
  }
  return 0;
}

/**
 * Convenience: build a full pricing summary for a listing object.
 * Uses listing.category (or serviceCategory) and listing.locationRegion (or province).
 * @param {any} listing
 * @returns {Promise<{subtotalCents: number, taxCents: number, totalCents: number, appliedRuleId: string | null, category: string, region: string}>}
 */
export async function getSummaryForListing(listing) {
  if (!listing) {
    return { subtotalCents: DEFAULT_PRICE_CENTS, taxCents: 0, totalCents: DEFAULT_PRICE_CENTS, appliedRuleId: null, category: "", region: "" };
  }
  const category = (listing.category || listing.serviceCategory || "").toString();
  const region = (listing.locationRegion || listing.province || "").toString();
  const { priceCents, appliedRuleId } = await getPriceForListing(category, region);
  const taxCents = computeTaxCents(priceCents, region);
  const totalCents = priceCents + taxCents;
  return { subtotalCents: priceCents, taxCents, totalCents, appliedRuleId, category, region };
}

/**
 * Resolve full pricing (base/discount/tax/total) with optional promo.
 * Logs once per call if DEBUG_PRICING=true.
 * @param {any} listing
 * @param {boolean} promoActive
 * @returns {Promise<{priceCents:number, discountCents:number, taxCents:number, totalCents:number, appliedRuleId:string|null, category:string, region:string}>}
 */
export async function resolveFullPricing(listing, promoActive = false) {
  const env = getEnv();
  const category = (listing?.category || listing?.serviceCategory || "").toString();
  const region = (listing?.locationRegion || listing?.province || "").toString();
  const { priceCents, appliedRuleId } = await getPriceForListing(category, region);
  const discountCents = promoActive ? Math.round(Number(priceCents || 0) * 0.5) : 0;
  const subtotalCents = Number(priceCents || 0) - discountCents;
  const taxCents = computeTaxCents(subtotalCents, region || "ON");
  const totalCents = subtotalCents + taxCents;
  if ((env.DEBUG_PRICING || "").toString().toLowerCase() === "true") {
    try {
      const listingId = listing?.id || "(unknown)";
      // eslint-disable-next-line no-console
      console.log("[DEBUG_PRICING]", {
        listingId,
        category,
        region,
        matchedRuleId: appliedRuleId || "fallback",
        priceCents,
        discountCents,
        taxCents,
        totalCents,
      });
    } catch {}
  }
  return { priceCents, discountCents, taxCents, totalCents, appliedRuleId, category, region };
}