/* ProLeadPriceService (frontend-simulated API)
   GET /api/pro/lead-price?jobId=:jobId (simulated)
   - Guards: only registered pros; must have interest on listing with status in ["interested","shortlisted","won"]
   - Seeds LeadPricingRule (General, ON) at 2500 active
   - Computes pricing with promo and tax using PricingService
*/
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { LeadPricingRule } from "@/api/entities";
import { resolveFullPricing, DEFAULT_PRICE_CENTS } from "@/components/services/PricingService";
import { getActivePromoForPro, isPromoActive } from "@/components/services/PromoService";

/** Upsert one active rule (General, ON) at 2500 cents */
async function ensureGeneralONRule() {
  const existing = await LeadPricingRule.filter({ category: "General", region: "ON" }).catch(() => []);
  if (Array.isArray(existing) && existing.length > 0) {
    await Promise.all(existing.map(r => LeadPricingRule.update(r.id, { isActive: true, priceCents: 2500 })));
  } else {
    await LeadPricingRule.create({ category: "General", region: "ON", priceCents: 2500, isActive: true });
  }
}

/**
 * Simulated secured API. Throws error with e.status = 403 on forbidden.
 * @param {string} jobId
 * @returns {Promise<{ priceCents:number, discountCents:number, taxCents:number, totalCents:number, appliedRuleId:string|null, promoActive:boolean }>}
 */
export async function getProLeadPrice(jobId) {
  const me = await User.me().catch(() => null);
  if (!me || me.mickanicRole !== "registered_mickanic") {
    const e = new Error("Forbidden");
    e.status = 403;
    throw e;
  }
  if (!jobId) {
    const e = new Error("Missing jobId");
    e.status = 400;
    throw e;
  }

  // Must have an interest record for this listing (interested/shortlisted/won)
  const ints = await JobInterest.filter({ listingId: jobId, proId: me.id }).catch(() => []);
  const my = Array.isArray(ints) && ints[0] ? ints[0] : null;
  const allowed = my && ["interested", "shortlisted", "won"].includes(my.status);
  if (!allowed) {
    const e = new Error("Forbidden");
    e.status = 403;
    throw e;
  }

  // Upsert seed for (General, ON)
  await ensureGeneralONRule();

  // Load listing
  const lArr = await Listing.filter({ id: jobId }).catch(() => []);
  const listing = Array.isArray(lArr) && lArr[0] ? lArr[0] : null;
  if (!listing) {
    const e = new Error("Listing not found");
    e.status = 404;
    throw e;
  }

  // Promo state for this pro
  const promo = await getActivePromoForPro(me.id).catch(() => null);
  const promoActive = !!(promo && isPromoActive(promo, new Date()));

  // Resolve full pricing with debug logging
  const resolved = await resolveFullPricing(listing, promoActive);

  return {
    priceCents: resolved.priceCents ?? DEFAULT_PRICE_CENTS,
    discountCents: resolved.discountCents ?? 0,
    taxCents: resolved.taxCents ?? 0,
    totalCents: resolved.totalCents ?? (DEFAULT_PRICE_CENTS + 0),
    appliedRuleId: resolved.appliedRuleId || null,
    promoActive,
  };
}