import React, { useEffect, useState } from "react";
import { Listing } from "@/api/entities";
import { User } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MessageCircle, Lock, Unlock, User as UserIcon } from "lucide-react";
import { createPageUrl } from "@/utils";

export default function JobSharedView() {
  const params = new URLSearchParams(window.location.search);
  const jobId = params.get("jobId") || params.get("listingId") || params.get("id");
  const [listing, setListing] = useState(null);
  const [viewer, setViewer] = useState(null);
  const [customer, setCustomer] = useState(null);
  const [hasPaid, setHasPaid] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const me = await User.me().catch(() => null);
      setViewer(me);
      if (!jobId) { setLoading(false); return; }
      const arr = await Listing.filter({ id: jobId }).catch(() => []);
      const l = Array.isArray(arr) && arr[0] ? arr[0] : null;
      setListing(l);
      if (l?.customer) {
        const cu = await User.filter({ id: l.customer }).catch(() => []);
        setCustomer(Array.isArray(cu) && cu[0] ? cu[0] : null);
      }
      if (me?.mickanicRole === "registered_mickanic" && me?.id) {
        const paid = await LeadCharge.filter({ listingId: jobId, proId: me.id, status: "paid" }).catch(() => []);
        setHasPaid(Array.isArray(paid) && paid.length > 0);
      } else {
        setHasPaid(false);
      }
      setLoading(false);
    };
    load();
  }, [jobId]);

  const goToCheckout = () => {
    window.location.href = createPageUrl(`ProCheckout?jobId=${jobId}`);
  };
  const goToChat = () => {
    if (!listing) return;
    const proId = viewer?.id || "";
    window.location.href = createPageUrl(`Chat?listingId=${listing.id}&professionalId=${proId}`);
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-gray-600">Loading job…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold mb-1">Job Details</h1>
          <p className="text-gray-600">Shared view for job ID: {jobId}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{listing?.title || "Job"}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="text-gray-700">{listing?.description}</div>

            {viewer?.mickanicRole === "registered_mickanic" ? (
              hasPaid ? (
                <div className="rounded-md border p-4 bg-green-50">
                  <div className="flex items-center gap-2 mb-2">
                    <Unlock className="w-4 h-4 text-green-700" />
                    <span className="font-medium text-green-800">Contact unlocked</span>
                  </div>
                  {customer ? (
                    <div className="text-sm">
                      <div className="flex items-center gap-2"><UserIcon className="w-4 h-4" />{customer.firstName} {customer.lastName}</div>
                      <div>Email: {customer.email}</div>
                      {customer.phone && <div>Phone: {customer.phone}</div>}
                    </div>
                  ) : (
                    <div className="text-sm text-gray-600">Contact details unavailable.</div>
                  )}
                  <div className="mt-3">
                    <Button onClick={goToChat}>
                      <MessageCircle className="w-4 h-4 mr-2" />
                      Open chat
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="rounded-md border p-4 bg-amber-50">
                  <div className="flex items-center gap-2 mb-2">
                    <Lock className="w-4 h-4 text-amber-700" />
                    <span className="font-medium text-amber-800">Contact locked</span>
                  </div>
                  <p className="text-sm text-amber-800 mb-3">Unlock customer contact to chat directly.</p>
                  <Button onClick={goToCheckout}>Unlock contact</Button>
                </div>
              )
            ) : (
              <Badge variant="secondary">You’re viewing as a customer</Badge>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}