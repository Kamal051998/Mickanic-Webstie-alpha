
import React, { useEffect, useState, useRef } from "react";
import { User } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Listing } from "@/api/entities";
import { Receipt } from "@/api/entities";
import { getActivePromoForPro, isPromoActive } from "@/components/services/PromoService";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { FileText } from "lucide-react";

function cents(n) { return `$${((Number(n) || 0) / 100).toFixed(2)}`; }

// NEW: simple in-memory listing cache with TTL + 429 backoff
const LISTING_CACHE = new Map(); // id -> { value, ttl }
const LISTING_TTL_MS = 10 * 60 * 1000; // 10 minutes
let LISTING_SNOOZE_UNTIL = 0;
const LISTING_SNOOZE_MS = 3 * 60 * 1000;

function getCachedListing(id) {
  const entry = LISTING_CACHE.get(id);
  if (!entry) return null;
  if (entry.ttl && Date.now() > entry.ttl) return null;
  return entry.value;
}
function setCachedListing(id, value) {
  LISTING_CACHE.set(id, { value, ttl: Date.now() + LISTING_TTL_MS });
}

export default function ProWallet() {
  const [me, setMe] = useState(null);
  const [charges, setCharges] = useState([]);
  const [listingMap, setListingMap] = useState({});
  const [promoText, setPromoText] = useState("");

  useEffect(() => {
    const load = async () => {
      const u = await User.me().catch(() => null);
      setMe(u);
      if (!u?.id) return;

      const list = await LeadCharge.filter({ proId: u.id }).catch(() => []);
      const sorted = (Array.isArray(list) ? list : []).sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
      setCharges(sorted);

      // Build listing map with cache and sequential fetch to avoid 429s
      const ids = [...new Set(sorted.map(c => c.listingId).filter(Boolean))];
      const map = {};
      const missing = [];

      // First fill from cache
      ids.forEach((id) => {
        const cached = getCachedListing(id);
        if (cached) {
          map[id] = cached;
        } else {
          missing.push(id);
        }
      });

      // Fetch remaining sequentially; stop on 429 and keep what we have
      for (const id of missing) {
        if (Date.now() < LISTING_SNOOZE_UNTIL) break; // skip network if snoozed
        try {
          const arr = await Listing.filter({ id });
          const found = Array.isArray(arr) && arr[0] ? arr[0] : null;
          if (found) {
            map[id] = found;
            setCachedListing(id, found);
          }
        } catch (e) {
          const msg = (e && (e.message || "")) || "";
          const status = e?.response?.status;
          if (status === 429 || /429|rate limit/i.test(msg)) {
            LISTING_SNOOZE_UNTIL = Date.now() + LISTING_SNOOZE_MS;
            break; // stop fetching further to reduce pressure
          }
          // ignore other errors; keep showing listingId
        }
      }

      setListingMap(map);

      // Promo banner (this function already has internal caching/backoff)
      const p = await getActivePromoForPro(u.id).catch(() => null);
      if (p && isPromoActive(p, new Date())) {
        const end = p.endDate ? format(new Date(p.endDate), "MMM d, yyyy") : "";
        setPromoText(`New pro promo active until ${end} — 50% off lead connects.`);
      } else {
        setPromoText("");
      }
    };
    load();
  }, []);

  const downloadCSV = () => {
    const header = ["Date","Listing","Base","Discount","Tax","Total","Status"];
    const rows = (charges || []).map(c => [
      new Date(c.created_date).toISOString(),
      listingMap[c.listingId]?.title || c.listingId,
      (Number(c.priceCents)||0)/100,
      (Number(c.discountCents)||0)/100,
      (Number(c.taxCents)||0)/100,
      (Number(c.finalCents)||0)/100,
      c.status
    ]);
    const csv = [header, ...rows].map(r => r.map(x => `"${String(x).replace(/"/g,'""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "lead_charges.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  const openReceipt = async (c) => {
    const recs = await Receipt.filter({ leadChargeId: c.id }).catch(() => []);
    const r = Array.isArray(recs) && recs[0] ? recs[0] : null;
    if (r?.externalUrlOrPdfPath) {
      window.open(r.externalUrlOrPdfPath, "_blank", "noopener");
      return;
    }
    // Generate simple internal PDF-like text and open as blob
    const l = listingMap[c.listingId];
    const text = `Receipt
Date: ${new Date(c.created_date).toLocaleString()}
Item: Lead connect fee
Listing: ${l?.title || c.listingId}
Base: ${cents(c.priceCents)}
Discount: -${cents(c.discountCents)}
Tax: ${cents(c.taxCents)}
Total: ${cents(c.finalCents)}
Status: ${c.status}`;
    const blob = new Blob([text], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <h1 className="text-2xl font-bold mb-2">Wallet</h1>
        <p className="text-gray-600">Charges, receipts, and export tools.</p>
        {promoText && (
          <div className="rounded-md border border-green-200 bg-green-50 text-green-800 px-4 py-3 text-sm">
            {promoText}
          </div>
        )}

        <div className="flex justify-end">
          <Button onClick={downloadCSV}>Export CSV</Button>
        </div>

        <div className="space-y-3">
          {(charges || []).length === 0 ? (
            <div className="text-gray-600">No charges yet.</div>
          ) : (
            charges.map(c => {
              const promoCredit = Number(c.discountCents || 0) + Number(c.creditAppliedCents || 0);
              return (
                <div key={c.id} className="border rounded-md p-3 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{listingMap[c.listingId]?.title || c.listingId}</div>
                    <div className="text-xs text-gray-500">{new Date(c.created_date).toLocaleString()} • {c.status}</div>
                    <div className="text-sm text-gray-700 flex flex-wrap gap-3 mt-1">
                      <span>Base: {cents(c.priceCents)}</span>
                      <span>Promo/Credit: -{cents(promoCredit)}</span>
                      <span>Tax: {cents(c.taxCents)}</span>
                      <span>Total: <strong>{cents(c.finalCents)}</strong></span>
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => openReceipt(c)}>
                    <FileText className="w-4 h-4 mr-2" /> Receipt
                  </Button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
