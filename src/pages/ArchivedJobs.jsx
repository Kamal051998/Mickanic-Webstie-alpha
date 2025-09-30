import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { ArchivedShortlist } from "@/api/entities";
import { Listing } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Archive, RotateCcw, MapPin, Calendar, ArrowLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { formatElapsed } from "@/components/utils/time";

const LISTING_CACHE = new Map(); // id -> { value, ttl }
const TTL = 10 * 60 * 1000;
let SNOOZE_UNTIL = 0;
const SNOOZE_MS = 60 * 1000;

function getCached(id) {
  const e = LISTING_CACHE.get(id);
  if (!e) return null;
  if (e.ttl && Date.now() > e.ttl) return null;
  return e.value;
}
function setCached(id, value) {
  LISTING_CACHE.set(id, { value, ttl: Date.now() + TTL });
}

export default function ArchivedJobs() {
  const [me, setMe] = useState(null);
  const [rows, setRows] = useState([]); // [{archive, listing}]
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    try {
      const u = await User.me();
      setMe(u);
      let records = await ArchivedShortlist.filter({ proId: u.id }, "-created_date").catch(() => []);
      if ((!records || records.length === 0) && u.email) {
        records = await ArchivedShortlist.filter({ proId: u.email }, "-created_date").catch(() => []);
      }
      records = Array.isArray(records) ? records : [];
      const out = [];
      for (const a of records) {
        const id = a.listingId;
        if (!id) continue;
        let listing = getCached(id);
        if (!listing && Date.now() > SNOOZE_UNTIL) {
          try {
            const arr = await Listing.filter({ id });
            listing = Array.isArray(arr) && arr[0] ? arr[0] : null;
            if (listing) setCached(id, listing);
          } catch (e) {
            const msg = (e && (e.message || "")) || "";
            const status = e?.response?.status;
            if (status === 429 || /429|rate limit/i.test(msg)) {
              SNOOZE_UNTIL = Date.now() + SNOOZE_MS;
            }
          }
        }
        out.push({ archive: a, listing });
      }
      setRows(out);
    } finally {
      setLoading(false);
    }
  };

  const restore = async (a) => {
    await ArchivedShortlist.delete(a.id).catch(() => {});
    setRows((prev) => prev.filter((r) => r.archive.id !== a.id));
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-gray-600">Loading archived jobs…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-5xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Link to={createPageUrl("ProDashboard")}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Archived Jobs</h1>
            <p className="text-gray-600">Shortlisted jobs you’ve archived</p>
          </div>
        </div>

        {rows.length === 0 ? (
          <Card>
            <CardHeader>
              <CardTitle>No archived jobs</CardTitle>
            </CardHeader>
            <CardContent className="text-gray-600">
              Archived jobs will appear here. Go to your dashboard to archive a shortlisted job.
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {rows.map(({ archive, listing }) => (
              <div key={archive.id} className="border rounded-lg p-6 hover:bg-gray-50 transition-colors">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900 mb-1 text-lg">
                      {listing?.title || `Listing #${String(archive.listingId).slice(-8)}`}
                    </h3>
                    <div className="flex items-center gap-3 text-sm text-gray-600">
                      <span className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {listing ? (listing.location || `${listing.city || ""}${listing.province ? `, ${listing.province}` : ""}`) : "—"}
                      </span>
                      <span className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Archived {formatElapsed(archive.created_date)}
                      </span>
                    </div>
                    {archive.reason && (
                      <div className="text-xs text-gray-500 mt-1">
                        Reason: <span className="italic">{archive.reason}</span>
                      </div>
                    )}
                  </div>
                  <Badge variant="secondary" className="bg-gray-100 text-gray-700">
                    Archived
                  </Badge>
                </div>

                {listing?.description && (
                  <p className="text-gray-700 mb-4 line-clamp-2">{listing.description}</p>
                )}

                <div className="flex flex-wrap gap-2 justify-end">
                  {listing && (
                    <Link to={createPageUrl(`ListingDetail?id=${listing.id}`)}>
                      <Button variant="outline" size="sm">View Details</Button>
                    </Link>
                  )}
                  <Button variant="outline" size="sm" onClick={() => restore(archive)}>
                    <RotateCcw className="w-4 h-4 mr-2" />
                    Restore
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}