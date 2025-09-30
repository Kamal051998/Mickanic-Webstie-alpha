
import React, { useEffect, useMemo, useState } from "react";
import { LeadCharge } from "@/api/entities";
import { Listing } from "@/api/entities";
import { User } from "@/api/entities";
import { Receipt } from "@/api/entities";
import { AuditLog } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, RotateCw, Search, RefreshCw, CreditCard, FileText, CheckCircle2, AlertTriangle } from "lucide-react";
import { createRefund } from "@/components/services/PaymentsService";

function cents(n) { return `$${((Number(n) || 0) / 100).toFixed(2)}`; }

export default function AdminLeadCharges() {
  const [loading, setLoading] = useState(true);
  const [charges, setCharges] = useState([]);
  const [listings, setListings] = useState({});
  const [users, setUsers] = useState({});
  const [notice, setNotice] = useState(null);

  // Filters
  const [qPro, setQPro] = useState("");
  const [qListing, setQListing] = useState("");
  const [status, setStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await LeadCharge.list("-created_date", 500).catch(() => []);
      const byListing = {};
      const byUser = {};
      // hydrate maps
      const listingIds = [...new Set(list.map(c => c.listingId).filter(Boolean))];
      const proIds = [...new Set(list.map(c => c.proId).filter(Boolean))];
      await Promise.all(listingIds.map(async (id) => {
        try { const r = await Listing.filter({ id }); if (r?.[0]) byListing[id] = r[0]; } catch {}
      }));
      await Promise.all(proIds.map(async (id) => {
        try { const r = await User.filter({ id }); if (r?.[0]) byUser[id] = r[0]; } catch {}
      }));
      setCharges(Array.isArray(list) ? list : []);
      setListings(byListing);
      setUsers(byUser);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { refresh(); }, []);

  const filtered = useMemo(() => {
    const fromTs = dateFrom ? new Date(dateFrom).getTime() : -Infinity;
    const toTs = dateTo ? new Date(dateTo).getTime() + 24 * 60 * 60 * 1000 : Infinity;
    return (charges || []).filter(c => {
      const u = users[c.proId];
      const l = listings[c.listingId];
      const ts = new Date(c.created_date || c.updated_date).getTime();
      const okPro = !qPro || (u && ((u.email || "").toLowerCase().includes(qPro.toLowerCase()) || (u.firstName || "").toLowerCase().includes(qPro.toLowerCase()) || (u.lastName || "").toLowerCase().includes(qPro.toLowerCase())));
      const okListing = !qListing || (l && ((l.title || "").toLowerCase().includes(qListing.toLowerCase()) || (l.id || "").includes(qListing)));
      const okStatus = status === "all" || c.status === status;
      const okDate = ts >= fromTs && ts <= toTs;
      return okPro && okListing && okStatus && okDate;
    });
  }, [charges, users, listings, qPro, qListing, status, dateFrom, dateTo]);

  const issueRefund = async (c) => {
    if (!c?.id) return;
    setNotice({ type: "info", text: "Attempting to refund..." });
    const res = await createRefund({ paymentIntentId: c.stripePaymentIntentId, amountCents: c.finalCents });
    if (res.ok) {
      await LeadCharge.update(c.id, { status: "refunded" });
      await AuditLog.create({ actorUserId: c.proId, action: "LeadRefunded", contextJson: { leadChargeId: c.id, listingId: c.listingId } });
      setNotice({ type: "success", text: "Refund issued." });
    } else {
      setNotice({ type: "warn", text: "Backend required to process Stripe refund. You can mark as refunded manually." });
    }
    await refresh();
  };

  const markRefunded = async (c) => {
    if (!c?.id) return;
    await LeadCharge.update(c.id, { status: "refunded" });
    await AuditLog.create({ actorUserId: c.proId, action: "LeadRefundedManual", contextJson: { leadChargeId: c.id, listingId: c.listingId } });
    await refresh();
  };

  const setCreditForPro = async (proId) => {
    const amount = prompt("Enter credit amount in dollars (e.g. 10.00):", "0.00");
    if (amount == null) return;
    const centsVal = Math.max(0, Math.round(parseFloat(amount || "0") * 100));
    // Fetch current balance, add to it instead of setting directly
    const arr = await User.filter({ id: proId }).catch(() => []);
    const pro = Array.isArray(arr) && arr[0] ? arr[0] : null;
    const current = Math.max(0, Number(pro?.leadCreditCents || 0));
    const newTotal = current + centsVal;

    await User.update(proId, { leadCreditCents: newTotal });
    await AuditLog.create({
      actorUserId: proId,
      action: "LeadCreditAdded",
      contextJson: { proId, addedCents: centsVal, previousCents: current, newTotalCents: newTotal }
    });
    setNotice({ type: "success", text: `Added ${cents(centsVal)} credit. New balance: ${cents(newTotal)}.` });
    await refresh();
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-bold text-gray-900">Lead Charges</h1>
          <Button onClick={refresh}><RefreshCw className="w-4 h-4 mr-2" />Refresh</Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Search & Filters</CardTitle>
          </CardHeader>
          <CardContent className="grid md:grid-cols-5 gap-3">
            <div className="relative md:col-span-2">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
              <Input className="pl-9" placeholder="Pro name or email" value={qPro} onChange={(e) => setQPro(e.target.value)} />
            </div>
            <Input placeholder="Listing title or ID" value={qListing} onChange={(e) => setQListing(e.target.value)} />
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="paid">Paid</SelectItem>
                <SelectItem value="refunded">Refunded</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
              </SelectContent>
            </Select>
            <div className="grid grid-cols-2 gap-2">
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>
          </CardContent>
        </Card>

        {notice && (
          <div className={`rounded-md px-4 py-2 text-sm ${notice.type === "success" ? "bg-green-50 text-green-800" : notice.type === "warn" ? "bg-amber-50 text-amber-800" : "bg-blue-50 text-blue-800"}`}>
            {notice.text}
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle>Results ({filtered.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading ? (
              <div className="flex items-center gap-2 text-gray-600"><RotateCw className="w-4 h-4 animate-spin" /> Loading...</div>
            ) : filtered.length === 0 ? (
              <div className="text-gray-600">No charges found.</div>
            ) : (
              filtered.map((c) => {
                const pro = users[c.proId];
                const l = listings[c.listingId];
                return (
                  <div key={c.id} className="border rounded-md p-3 flex items-center justify-between">
                    <div className="space-y-1">
                      <div className="font-medium">{l?.title || c.listingId}</div>
                      <div className="text-xs text-gray-500">
                        {new Date(c.created_date).toLocaleString()} • Status: <span className="font-medium">{c.status}</span>
                      </div>
                      <div className="text-sm text-gray-700 flex flex-wrap gap-3">
                        <span>Base: {cents(c.priceCents)}</span>
                        <span>Discount: -{cents(c.discountCents)}</span>
                        <span>Tax: {cents(c.taxCents)}</span>
                        <span>Total: <strong>{cents(c.finalCents)}</strong></span>
                      </div>
                      <div className="text-xs text-gray-600">
                        Pro: {pro ? `${pro.firstName || ""} ${pro.lastName || ""} (${pro.email})` : c.proId}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" onClick={() => setCreditForPro(c.proId)}>
                        <DollarSign className="w-4 h-4 mr-1" /> Credit next lead
                      </Button>
                      {c.status === "paid" ? (
                        <Button variant="destructive" onClick={() => issueRefund(c)}>
                          <CreditCard className="w-4 h-4 mr-1" /> Issue refund
                        </Button>
                      ) : c.status === "refunded" ? (
                        <Button variant="outline" disabled>
                          <CheckCircle2 className="w-4 h-4 mr-1" /> Refunded
                        </Button>
                      ) : (
                        <Button variant="outline" onClick={() => markRefunded(c)}>
                          <AlertTriangle className="w-4 h-4 mr-1" /> Mark refunded
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
