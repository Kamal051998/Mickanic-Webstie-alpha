import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { CheckCircle2, Loader2, XCircle, Eye, ArrowLeft } from "lucide-react";
import { getCheckoutSessionStatus } from "@/api/functions";

export default function ProPaymentResult() {
  const params = new URLSearchParams(window.location.search);
  const sessionId = params.get("session_id"); // set by Stripe
  const leadChargeId = params.get("leadChargeId") || undefined;
  const listingId = params.get("listingId") || params.get("id") || undefined;

  const [loading, setLoading] = useState(true);
  const [paid, setPaid] = useState(false);
  const [status, setStatus] = useState("checking");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    let attempts = 0;

    async function check() {
      try {
        setLoading(true);
        const { data } = await getCheckoutSessionStatus({
          sessionId: sessionId || null,
          leadChargeId: leadChargeId || null,
        });
        if (cancelled) return;

        if (data?.ok) {
          setPaid(!!data.paid);
          setStatus(data.status || (data.paid ? "paid" : "unpaid"));
          setLoading(false);

          // If paid, stop polling and optionally auto-redirect in a moment
          if (data.paid && listingId) {
            setTimeout(() => {
              if (!cancelled) {
                window.location.href = createPageUrl(`ListingDetail?id=${listingId}`);
              }
            }, 1200);
            return;
          }
        } else {
          setError(data?.reason || "Failed to verify payment");
          setLoading(false);
        }

        // Poll up to ~10 times if not paid yet (webhook delay)
        if (!data?.paid && attempts < 10) {
          attempts += 1;
          setTimeout(check, 1500);
        }
      } catch (e) {
        if (cancelled) return;
        setError(e?.message || "Unexpected error");
        setLoading(false);
        if (attempts < 3) {
          attempts += 1;
          setTimeout(check, 1500);
        }
      }
    }

    check();
    return () => { cancelled = true; };
  }, [sessionId, leadChargeId, listingId]);

  return (
    <div className="min-h-screen p-6 flex items-center justify-center">
      <Card className="max-w-md w-full">
        <CardContent className="p-6 text-center space-y-4">
          {loading ? (
            <>
              <Loader2 className="w-10 h-10 animate-spin text-blue-600 mx-auto" />
              <div className="text-gray-700 font-medium">Confirming your payment…</div>
              <div className="text-xs text-gray-500">This can take a moment while we verify with Stripe.</div>
            </>
          ) : paid ? (
            <>
              <CheckCircle2 className="w-12 h-12 text-green-600 mx-auto" />
              <div className="text-lg font-semibold text-gray-900">Payment successful</div>
              <div className="text-sm text-gray-600">
                Your lead is unlocked. {listingId ? "Redirecting to the listing…" : "You can view your unlocked jobs on your dashboard."}
              </div>
              <div className="flex gap-2 justify-center mt-2">
                {listingId && (
                  <Link to={createPageUrl(`ListingDetail?id=${listingId}`)}>
                    <Button className="bg-blue-600 hover:bg-blue-700">
                      <Eye className="w-4 h-4 mr-2" />
                      View Listing
                    </Button>
                  </Link>
                )}
                <Link to={createPageUrl("ProDashboard")}>
                  <Button variant="outline">
                    <ArrowLeft className="w-4 h-4 mr-2" />
                    Go to Dashboard
                  </Button>
                </Link>
              </div>
            </>
          ) : error ? (
            <>
              <XCircle className="w-12 h-12 text-red-600 mx-auto" />
              <div className="text-lg font-semibold text-gray-900">We couldn’t confirm payment</div>
              <div className="text-sm text-gray-600">{error}</div>
              <div className="flex gap-2 justify-center mt-2">
                {listingId && (
                  <Link to={createPageUrl(`LeadAccessGate?listingId=${listingId}`)}>
                    <Button className="bg-blue-600 hover:bg-blue-700">Try Again</Button>
                  </Link>
                )}
                <Link to={createPageUrl("ProDashboard")}>
                  <Button variant="outline">Dashboard</Button>
                </Link>
              </div>
            </>
          ) : (
            <>
              <XCircle className="w-12 h-12 text-amber-600 mx-auto" />
              <div className="text-lg font-semibold text-gray-900">Payment not completed yet</div>
              <div className="text-sm text-gray-600">Status: {status || "unknown"}</div>
              <div className="flex gap-2 justify-center mt-2">
                {listingId && (
                  <Link to={createPageUrl(`LeadAccessGate?listingId=${listingId}`)}>
                    <Button className="bg-blue-600 hover:bg-blue-700">Complete Payment</Button>
                  </Link>
                )}
                <Link to={createPageUrl("ProDashboard")}>
                  <Button variant="outline">Dashboard</Button>
                </Link>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}