import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export default function ProShortlist() {
  const params = new URLSearchParams(window.location.search);
  const jobId = params.get("jobId") || params.get("listingId") || params.get("id");
  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [interests, setInterests] = useState([]);
  const [proMap, setProMap] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    const u = await User.me().catch(() => null);
    setMe(u);
    if (!jobId) { setLoading(false); return; }

    const lArr = await Listing.filter({ id: jobId }).catch(() => []);
    const l = Array.isArray(lArr) && lArr[0] ? lArr[0] : null;
    setListing(l);

    const ints = await JobInterest.filter({ listingId: jobId }).catch(() => []);
    const list = Array.isArray(ints) ? ints : [];
    setInterests(list);

    const ids = [...new Set(list.map(i => i.proId).filter(Boolean))];
    const map = {};
    await Promise.all(ids.map(async (pid) => {
      try {
        const arr = await User.filter({ id: pid });
        if (Array.isArray(arr) && arr[0]) map[pid] = arr[0];
      } catch {}
    }));
    setProMap(map);
    setLoading(false);
  };

  const onShortlist = async (interest) => {
    if (!interest?.id) return;
    await JobInterest.update(interest.id, { status: "shortlisted" });
    load();
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-gray-600">Loading pros…</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Shortlist Pros</h1>
          {listing && <p className="text-gray-600">Job: {listing.title}</p>}
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Interested Professionals</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {interests.length === 0 ? (
              <div className="text-gray-600">No interested pros yet.</div>
            ) : (
              interests.map((i) => {
                const pro = proMap[i.proId];
                const isShortlisted = i.status === "shortlisted";
                return (
                  <div key={i.id} className="flex items-center justify-between border rounded-md p-3">
                    <div>
                      <div className="font-medium">
                        {pro ? `${pro.firstName || ""} ${pro.lastName || ""}`.trim() || pro.email : `Pro ${i.proId}`}
                      </div>
                      {isShortlisted && (
                        <div className="mt-1">
                          <Badge className="bg-amber-100 text-amber-800">Awaiting pro payment</Badge>
                        </div>
                      )}
                    </div>
                    {!isShortlisted ? (
                      <Button onClick={() => onShortlist(i)}>
                        Share contact
                      </Button>
                    ) : (
                      <Button variant="outline" disabled>
                        Shortlisted
                      </Button>
                    )}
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