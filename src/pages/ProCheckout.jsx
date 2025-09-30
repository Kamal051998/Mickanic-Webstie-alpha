
import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { DEFAULT_PRICE_CENTS } from "@/components/services/PricingService";
import { getProLeadPrice } from "@/components/services/ProLeadPriceService";
import { DollarSign, CreditCard, AlertTriangle } from "lucide-react";
import { createPageUrl } from "@/utils";

function cents(n) { return `$${((Number(n) || 0) / 100).toFixed(2)}`; }

export default function ProCheckout() {
  const params = new URLSearchParams(window.location.search);
  const jobId = params.get("jobId") || params.get("listingId") || params.get("id");
  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [guardMsg, setGuardMsg] = useState(null);
  const [baseCents, setBaseCents] = useState(null);
  const [discountCents, setDiscountCents] = useState(0);
  const [subtotalCents, setSubtotalCents] = useState(0);
  const [taxCents, setTaxCents] = useState(0);
  const [totalCents, setTotalCents] = useState(0);
  const [promoActive, setPromoActive] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);

  useEffect(() => {
    const load = async () => {
      const u = await User.me().catch(() => null);
      setMe(u);
      if (!u || u.mickanicRole !== "registered_mickanic") {
        setGuardMsg("Only registered pros can access checkout.");
        return;
      }
      const lArr = await Listing.filter({ id: jobId }).catch(() => []);
      const l = Array.isArray(lArr) && lArr[0] ? lArr[0] : null;
      setListing(l);

      // Access control: must be shortlisted
      const ints = await JobInterest.filter({ listingId: jobId, proId: u.id }).catch(() => []);
      const myInt = Array.isArray(ints) && ints[0] ? ints[0] : null;
      if (!myInt || myInt.status !== "shortlisted") {
        setGuardMsg("You must be shortlisted for this job to unlock contact.");
        return;
      }

      // Call guarded pro-only price API
      try {
        const res = await getProLeadPrice(jobId);
        setBaseCents(res.priceCents);
        setDiscountCents(res.discountCents);
        const sub = (res.priceCents || 0) - (res.discountCents || 0);
        setSubtotalCents(sub);
        setTaxCents(res.taxCents);
        setTotalCents(res.totalCents);
        setPromoActive(!!res.promoActive);
        setUsedFallback(!res.appliedRuleId);
      } catch (e) {
        console.warn("Lead price API failed; using fallback", e);
        const base = DEFAULT_PRICE_CENTS;
        setBaseCents(base);
        setDiscountCents(0);
        setSubtotalCents(base);
        setTaxCents(195); // 13% of 1500
        setTotalCents(1695);
        setPromoActive(false);
        setUsedFallback(true);
      }
    };
    load();
  }, [jobId]);

  const simulatePay = async () => {
    // Create a pending LeadCharge, then immediately mark paid and redirect to result page (test mode)
    if (!me?.id || !listing?.id) return;
    const pending = await LeadCharge.create({
      listingId: listing.id,
      proId: me.id,
      priceCents: baseCents,
      discountCents,
      taxCents,
      finalCents: totalCents,
      status: "pending",
    });
    // Simulate success
    await LeadCharge.update(pending.id, { status: "paid" });
    window.location.href = createPageUrl(`ProPaymentResult?status=success&listingId=${listing.id}`);
  };

  if (guardMsg) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-amber-700 bg-amber-50 border border-amber-200 rounded p-4 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4" />
          {guardMsg}
        </div>
      </div>
    );
  }

  if (baseCents == null) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center text-gray-600">
        Loading pricing…
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-md mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Unlock Contact</h1>
          {listing && <p className="text-gray-600">{listing.title}</p>}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Base</span>
              <span className="font-medium">{cents(baseCents)}</span>
            </div>
            {promoActive && (
              <div className="flex justify-between text-green-700">
                <span>Promo (50% off)</span>
                <span>-{cents(discountCents)}</span>
              </div>
            )}
            <Separator />
            <div className="flex justify-between">
              <span className="text-gray-600">Subtotal</span>
              <span className="font-medium">{cents(subtotalCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">HST</span>
              <span className="font-medium">{cents(taxCents)}</span>
            </div>
            <div className="flex justify-between text-base">
              <span className="font-semibold">Total</span>
              <span className="font-semibold">{cents(totalCents)}</span>
            </div>
            {usedFallback && (
              <div className="text-[11px] text-gray-500 mt-1">
                Pricing fallback used — check /admin/pricing.
              </div>
            )}
          </CardContent>
        </Card>

        <Button onClick={simulatePay} className="w-full bg-blue-600 hover:bg-blue-700">
          <CreditCard className="w-4 h-4 mr-2" />
          Pay to Unlock (Test Mode)
        </Button>
      </div>
    </div>
  );
}
