import React, { useEffect, useMemo, useState } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, CheckCircle2, CreditCard, DollarSign, Lock, Navigation, RefreshCw } from "lucide-react";
import { createLeadCheckoutSession } from "@/components/services/PaymentsService";
import { getLeadFeeForListing } from "@/components/services/LeadFeeService";
import { createPageUrl } from "@/utils";

function cents(n) {
  return (Number(n || 0) / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD" });
}

export default function LeadAccessGate() {
  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [leadCharge, setLeadCharge] = useState(null);
  const [fee, setFee] = useState(null);
  const [unlockResult, setUnlockResult] = useState(null);

  const urlParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const listingId = urlParams.get("listingId");

  useEffect(() => {
    const init = async () => {
      setLoading(true);
      setError("");
      try {
        const user = await User.me();
        setMe(user);

        // Load listing
        let l = null;
        if (listingId) {
          const arr = await Listing.filter({ id: listingId });
          l = Array.isArray(arr) && arr[0] ? arr[0] : null;
        }
        if (!l) {
          setError("Listing not found.");
          setLoading(false);
          return;
        }
        setListing(l);

        // Compute fees (base + promo + tax); credits applied at backend function
        const computed = await getLeadFeeForListing(l, user.id);
        setFee(computed);

        // Find existing pending charge for this listing/pro (reuse if present)
        let lc = null;
        const existing = await LeadCharge.filter({ listingId: l.id, proId: user.id });
        if (Array.isArray(existing) && existing.length > 0) {
          // Pick the latest
          lc = existing.sort((a, b) => new Date(b.updated_date || b.created_date) - new Date(a.updated_date || a.created_date))[0];
        }

        // Create a fresh charge if none, or if previous is refunded/failed
        if (!lc || (lc.status && ["refunded", "failed"].includes(lc.status))) {
          const base = Number(computed?.priceCents || 0);
          const discount = Number(computed?.discountCents || 0);
          const tax = Number(computed?.taxCents || 0);
          const final = Math.max(0, base - discount + tax);
          lc = await LeadCharge.create({
            listingId: l.id,
            proId: user.id,
            priceCents: base,
            discountCents: discount,
            taxCents: tax,
            finalCents: final,
            status: "pending",
          });
        }

        setLeadCharge(lc);
      } catch (e) {
        setError("Unable to prepare checkout.");
      }
      setLoading(false);
    };
    init();
  }, [listingId]);

  const handleUnlock = async () => {
    if (!me || !listing || !leadCharge) return;
    setSubmitting(true);
    setError("");
    setUnlockResult(null);
    try {
      // Build success/cancel URLs (full URLs required)
      const successUrl = new URL(createPageUrl(`ProPaymentResult?listingId=${listing.id}`), window.location.origin).toString();
      const cancelUrl = new URL(createPageUrl(`LeadAccessGate?listingId=${listing.id}`), window.location.origin).toString();

      // Call backend to apply credits first; if fully covered -> zero unlock and deduct credits
      const res = await createLeadCheckoutSession({
        leadChargeId: leadCharge.id,
        listingId: listing.id,
        proId: me.id,
        successUrl,
        cancelUrl,
      });

      if (!res.ok) {
        setError(res.reason || "Checkout failed");
        setSubmitting(false);
        return;
      }

      // If fully covered by credits, backend already marked paid and deducted credits
      if (res.zero || res.alreadyPaid) {
        // Refresh my user to reflect updated credit balance immediately
        const refreshed = await User.me().catch(() => null);
        if (refreshed) setMe(refreshed);

        setUnlockResult({ status: "unlocked" });
        // Redirect straight to listing details
        window.location.href = createPageUrl(`ListingDetail?id=${listing.id}`);
        return;
      }

      // Otherwise redirect to Stripe Checkout
      if (res.url) {
        window.location.href = res.url;
        return;
      }

      setError("Unexpected response from checkout.");
    } catch (e) {
      setError("Something went wrong during unlock.");
    }
    setSubmitting(false);
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-3 text-blue-600" />
          <p className="text-gray-600">Preparing unlock...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <Card className="max-w-md w-full border-red-200 bg-red-50">
          <CardHeader>
            <CardTitle className="text-red-800">Unable to proceed</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-start gap-2 text-red-700">
              <AlertTriangle className="w-5 h-5 mt-0.5" />
              <p>{error}</p>
            </div>
            <div className="flex justify-end">
              <a href={createPageUrl("ProDashboard")}>
                <Button variant="outline">Back to Dashboard</Button>
              </a>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  const credits = Math.max(0, Number(me?.leadCreditCents || 0));
  const base = Number(fee?.priceCents || 0);
  const promo = Number(fee?.discountCents || 0);
  const tax = Number(fee?.taxCents || 0);
  const final = Math.max(0, base - promo + tax);
  const willUseCredits = Math.min(credits, final);
  const cardPortion = Math.max(0, final - willUseCredits);

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-xl mx-auto">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="w-5 h-5 text-blue-600" />
              Unlock Lead Access
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-1">
              <div className="text-sm text-gray-600">Listing</div>
              <div className="font-semibold text-gray-900">{listing?.title || "Job"}</div>
            </div>

            <div className="rounded-md border border-blue-100 bg-blue-50 p-3">
              <div className="flex items-center justify-between">
                <div className="text-blue-800 font-medium flex items-center gap-2">
                  <DollarSign className="w-4 h-4" />
                  Lead fees
                </div>
                <div className="text-right text-sm text-gray-800">
                  <div>Base: <strong>{cents(base)}</strong></div>
                  {promo > 0 && <div>Promo: −<strong>{cents(promo)}</strong></div>}
                  <div>HST: <strong>{cents(tax)}</strong></div>
                  <div>Total: <strong>{cents(final)}</strong></div>
                </div>
              </div>
            </div>

            <div className="rounded-md border p-3">
              <div className="flex items-center justify-between">
                <div className="text-sm text-gray-700">Credits available</div>
                <div className="text-sm font-semibold">{cents(credits)}</div>
              </div>
              <div className="mt-2 text-xs text-gray-600">
                We will automatically apply your credits first. If credits cover the full amount, you will unlock immediately without paying by card.
              </div>
            </div>

            <div className="rounded-md border p-3 bg-gray-50">
              <div className="flex items-center justify-between text-sm">
                <div>Credits applied</div>
                <div className="font-medium">− {cents(willUseCredits)}</div>
              </div>
              <div className="flex items-center justify-between text-sm mt-1">
                <div>Card payment required</div>
                <div className="font-semibold">{cents(cardPortion)}</div>
              </div>
            </div>

            {unlockResult?.status === "unlocked" ? (
              <div className="flex items-center gap-2 text-green-700 bg-green-50 border border-green-200 rounded-md p-2">
                <CheckCircle2 className="w-4 h-4" />
                Unlocked with credits — redirecting...
              </div>
            ) : (
              <div className="flex justify-end gap-2">
                <a href={createPageUrl("ProDashboard")}>
                  <Button variant="outline">Cancel</Button>
                </a>
                <Button onClick={handleUnlock} disabled={submitting} className="bg-blue-600 hover:bg-blue-700">
                  {submitting ? (
                    <>
                      <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                      Processing...
                    </>
                  ) : cardPortion > 0 ? (
                    <>
                      <CreditCard className="w-4 h-4 mr-2" />
                      Unlock & Pay
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 mr-2" />
                      Unlock with Credits
                    </>
                  )}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}