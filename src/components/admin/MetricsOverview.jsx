import React, { useEffect, useMemo, useState } from "react";
import { Listing } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

function centsToCurrency(cents) {
  const n = Number(cents || 0) / 100;
  return `$${n.toFixed(2)}`;
}

export default function MetricsOverview() {
  const [listings, setListings] = useState([]);
  const [interests, setInterests] = useState([]);
  const [charges, setCharges] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const l = await Listing.list("-created_date", 500).catch(() => []);
      const i = await JobInterest.list("-created_date", 1000).catch(() => []);
      const c = await LeadCharge.list("-created_date", 1000).catch(() => []);
      setListings(Array.isArray(l) ? l : []);
      setInterests(Array.isArray(i) ? i : []);
      setCharges(Array.isArray(c) ? c : []);
      setLoading(false);
    };
    load();
  }, []);

  const listingMap = useMemo(() => {
    const m = {};
    (listings || []).forEach((x) => (m[x.id] = x));
    return m;
  }, [listings]);

  const agg = useMemo(() => {
    const byListing = {};
    const totals = {
      interested: 0,
      shortlisted: 0,
      paid: 0,
      refunds: 0,
      revenueCents: 0
    };

    (interests || []).forEach((i) => {
      const lId = i.listingId;
      if (!byListing[lId]) byListing[lId] = { interested: 0, shortlisted: 0, paid: 0, refunds: 0 };
      if (i.status === "interested") byListing[lId].interested += 1;
      if (i.status === "shortlisted") byListing[lId].shortlisted += 1;
      if (i.status === "won") byListing[lId].paid += 1; // treat won as paid/unlocked
      totals.interested += i.status === "interested" ? 1 : 0;
      totals.shortlisted += i.status === "shortlisted" ? 1 : 0;
      totals.paid += i.status === "won" ? 1 : 0;
    });

    (charges || []).forEach((c) => {
      const lId = c.listingId;
      if (!byListing[lId]) byListing[lId] = { interested: 0, shortlisted: 0, paid: 0, refunds: 0 };
      if (c.status === "paid") {
        byListing[lId].paid += 1;
        totals.revenueCents += Number(c.finalCents || 0);
      }
      if (c.status === "refunded") {
        byListing[lId].refunds += 1;
        totals.refunds += 1;
      }
    });

    // Revenue by category/region
    const revenueByCatRegion = {};
    (charges || []).forEach((c) => {
      if (c.status !== "paid") return;
      const l = listingMap[c.listingId];
      const cat = (l?.category || l?.serviceCategory || "Unknown").toString();
      const reg = (l?.locationRegion || l?.province || "NA").toString();
      const key = `${cat} | ${reg}`;
      revenueByCatRegion[key] = (revenueByCatRegion[key] || 0) + Number(c.finalCents || 0);
    });

    const conversion = totals.interested > 0 ? Math.round((totals.paid / totals.interested) * 100) : 0;
    const refundRate = totals.paid > 0 ? Math.round((totals.refunds / totals.paid) * 100) : 0;

    return { byListing, totals, revenueByCatRegion, conversion, refundRate };
  }, [interests, charges, listingMap]);

  if (loading) {
    return <div className="text-gray-600">Loading metrics…</div>;
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card><CardContent className="p-4"><div className="text-xs text-gray-500">Interested</div><div className="text-2xl font-bold">{agg.totals.interested}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-gray-500">Shortlisted</div><div className="text-2xl font-bold">{agg.totals.shortlisted}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-gray-500">Paid connects</div><div className="text-2xl font-bold">{agg.totals.paid}</div></CardContent></Card>
        <Card><CardContent className="p-4"><div className="text-xs text-gray-500">Revenue</div><div className="text-2xl font-bold">{centsToCurrency(agg.totals.revenueCents)}</div></CardContent></Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Conversion & Refunds</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <div className="text-sm text-gray-600 mb-1">Conversion to paid</div>
            <div className="text-3xl font-bold">{agg.conversion}%</div>
          </div>
          <div>
            <div className="text-sm text-gray-600 mb-1">Refund rate</div>
            <div className="text-3xl font-bold">{agg.refundRate}%</div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Revenue by Category / Region</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {Object.keys(agg.revenueByCatRegion).length === 0 ? (
            <div className="text-gray-600">No revenue yet.</div>
          ) : (
            Object.entries(agg.revenueByCatRegion).map(([key, cents]) => (
              <div key={key} className="flex items-center justify-between border rounded-md p-2">
                <div className="text-sm">{key}</div>
                <Badge variant="secondary">{centsToCurrency(cents)}</Badge>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}