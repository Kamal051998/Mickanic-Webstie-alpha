
import React, { useEffect, useMemo, useState } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2, Lock, Unlock, DollarSign } from "lucide-react";
import { DEFAULT_PRICE_CENTS } from "@/components/services/PricingService";
import { getProLeadPrice } from "@/components/services/ProLeadPriceService";
import { createPageUrl } from "@/utils";

function cents(n) {
  return `$${((Number(n) || 0) / 100).toFixed(2)}`;
}

export default function ProApplicants() {
  const params = new URLSearchParams(window.location.search);
  const jobId = params.get("jobId") || params.get("listingId") || params.get("id");
  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [interest, setInterest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [baseCents, setBaseCents] = useState(null);
  const [discountCents, setDiscountCents] = useState(0);
  const [taxCents, setTaxCents] = useState(0);
  const [totalCents, setTotalCents] = useState(0);
  const [promoActive, setPromoActive] = useState(false);
  const [usedFallback, setUsedFallback] = useState(false);
  const [guardMsg, setGuardMsg] = useState(null);

  useEffect(() => {
    const load = async () => {
      const u = await User.me().catch(() => null);
      setMe(u);
      if (!u || u.mickanicRole !== "registered_mickanic") {
        setGuardMsg("Only registered pros can view applicants.");
        setLoading(false);
        return;
      }
      if (!jobId) {
        setGuardMsg("Missing job id.");
        setLoading(false);
        return;
      }
      const lArr = await Listing.filter({ id: jobId }).catch(() => []);
      const l = Array.isArray(lArr) && lArr[0] ? lArr[0] : null;
      setListing(l);

      // Fetch current pro's interest for this listing
      const ints = await JobInterest.filter({ listingId: jobId, proId: u.id }).catch(() => []);
      const myInt = Array.isArray(ints) && ints[0] ? ints[0] : null;
      setInterest(myInt);

      // Only show fee when shortlisted (UI rule), but still keep page usable
      const shortlisted = myInt && myInt.status === "shortlisted";
      if (!shortlisted) {
        setLoading(false);
        return;
      }

      // Fetch guarded pro-only price (simulated API)
      try {
        const res = await getProLeadPrice(jobId);
        setBaseCents(res.priceCents);
        setDiscountCents(res.discountCents);
        setTaxCents(res.taxCents);
        setTotalCents(res.totalCents);
        setPromoActive(!!res.promoActive);
        setUsedFallback(!res.appliedRuleId);
      } catch (e) {
        console.warn("Lead price API failed; using default $15.00", e);
        setBaseCents(DEFAULT_PRICE_CENTS);
        setDiscountCents(0);
        // Fallback HST 13% = 195 on $15.00 for ON as per spec
        setTaxCents(195);
        setTotalCents(DEFAULT_PRICE_CENTS + 195);
        setPromoActive(false);
        setUsedFallback(true);
      }

      setLoading(false);
    };
    load();
  }, [jobId]);

  const goCheckout = () => {
    window.location.href = createPageUrl(`ProCheckout?listingId=${jobId}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center text-gray-600">
        Loading…
      </div>
    );
  }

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

  const isShortlisted = interest?.status === "shortlisted";

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Applicants</h1>
          {listing && <p className="text-gray-600">Job: {listing.title}</p>}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {isShortlisted ? <Unlock className="w-5 h-5 text-green-600" /> : <Lock className="w-5 h-5 text-gray-500" />}
              {isShortlisted ? "Shortlisted — Unlock contact" : "Waiting for shortlist"}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {isShortlisted ? (
              <>
                <Button onClick={goCheckout} className="bg-blue-600 hover:bg-blue-700">
                  Pay to Unlock
                </Button>
                {baseCents != null && (
                  <div className="text-sm text-gray-700">
                    <div className="flex items-center gap-1">
                      <DollarSign className="w-4 h-4 text-gray-500" />
                      Lead fee: {cents(baseCents)} • Promo: -{cents(discountCents)} • Tax: {cents(taxCents)} • Total: <strong>{cents(totalCents)}</strong>
                    </div>
                    {promoActive && <div className="text-green-700">Promo: 50% off for first 3 months</div>}
                    {usedFallback && <div className="text-[11px] text-gray-500">Pricing fallback used — check /admin/pricing.</div>}
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-gray-600">
                You’ll see the unlock option and fee here once the customer shortlists you.
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
