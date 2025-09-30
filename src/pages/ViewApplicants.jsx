
import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobApplication } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Eye, Star, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function ViewApplicants() {
  const params = new URLSearchParams(window.location.search);
  const listingId = params.get("listingId") || params.get("id");

  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [apps, setApps] = useState([]);
  const [usersById, setUsersById] = useState({});
  const [profilesByUserId, setProfilesByUserId] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [shortlisting, setShortlisting] = useState({}); // appId -> loading

  useEffect(() => {
    loadPage();
  }, [listingId]);

  const loadPage = async () => {
    setIsLoading(true);
    const current = await User.me().catch(() => null);
    setMe(current);

    if (!listingId) {
      setIsLoading(false);
      return;
    }

    const lstArr = await Listing.filter({ id: listingId }).catch(() => []);
    const lst = Array.isArray(lstArr) && lstArr[0] ? lstArr[0] : null;
    setListing(lst);

    // Load applications for this listing
    const applications = await JobApplication.filter({ listingId }).catch(() => []);
    setApps(Array.isArray(applications) ? applications : []);

    // Fetch applicant users and profiles
    const proIds = [...new Set((applications || []).map((a) => a.professionalId).filter(Boolean))];

    const userMap = {};
    for (const uid of proIds) {
      const arr = await User.filter({ id: uid }).catch(() => []);
      if (Array.isArray(arr) && arr[0]) userMap[uid] = arr[0];
    }
    setUsersById(userMap);

    const profileMap = {};
    for (const uid of proIds) {
      const arr = await ProfessionalProfile.filter({ userId: uid }).catch(() => []);
      if (Array.isArray(arr) && arr[0]) profileMap[uid] = arr[0];
    }
    setProfilesByUserId(profileMap);

    setIsLoading(false);
  };

  const handleShortlist = async (app) => {
    setShortlisting((prev) => ({ ...prev, [app.id]: true }));
    await JobApplication.update(app.id, { status: "shortlisted" });
    // Update local state
    setApps((prev) => prev.map((a) => a.id === app.id ? { ...a, status: "shortlisted" } : a));
    setShortlisting((prev) => ({ ...prev, [app.id]: false }));
  };

  const isOwner = me && listing && listing.customer === me.id;

  if (isLoading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading applicants…</p>
        </div>
      </div>);

  }

  if (!listingId || !listing) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Listing not found</CardTitle>
          </CardHeader>
          <CardContent className="text-gray-600">
            We couldn't find this listing.
            <div className="mt-4">
              <Link to={createPageUrl("CustomerDashboard")}>
                <Button variant="outline">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Dashboard
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>);

  }

  if (!isOwner) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle>Access restricted</CardTitle>
          </CardHeader>
          <CardContent className="text-gray-600">
            You can only view applicants for your own listings.
            <div className="mt-4">
              <Link to={createPageUrl("CustomerDashboard")}>
                <Button variant="outline">
                  <ArrowLeft className="w-4 h-4 mr-2" />
                  Back to Dashboard
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>);

  }

  const title = listing?.title || "Applicants";

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center justify-between gap-3 mb-6">
          <div className="flex items-center gap-3">
            <Link to={createPageUrl(`ListingDetail?id=${listingId}`)}>
              <Button variant="outline" size="icon">
                <ArrowLeft className="w-4 h-4" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
              <p className="text-gray-600">Applicants</p>
            </div>
          </div>
        </div>

        {!apps || apps.length === 0 ?
        <Card>
            <CardHeader>
              <CardTitle>No applicants yet</CardTitle>
            </CardHeader>
            <CardContent className="text-gray-600">
              Check back later. You'll see applicants here once professionals apply.
            </CardContent>
          </Card> :

        <div className="space-y-3">
            {apps.map((app) => {
            const u = usersById[app.professionalId];
            const p = profilesByUserId[app.professionalId];
            const displayName =
            p?.companyName ||
            [u?.firstName, u?.lastName].filter(Boolean).join(" ") ||
            u?.full_name ||
            "Professional";
            const avatarUrl = p?.logoUrl || u?.profilePicture || "";

            const isShortlisted = app.status === "shortlisted" || app.status === "selected";

            return (
              <Card key={app.id} className="hover:bg-gray-50 transition-colors">
                  <CardContent className="p-4">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 border rounded-full overflow-hidden">
                          <Avatar className="h-12 w-12 border">
                            <AvatarImage src={avatarUrl} alt={displayName} />
                            <AvatarFallback>{(displayName?.[0] || "P").toUpperCase()}</AvatarFallback>
                          </Avatar>
                        </div>
                        <div>
                          <div className="font-medium text-gray-900">{displayName}</div>
                          <div className="text-xs text-gray-500">Applicant</div>
                        </div>
                      </div>

                      {/* ACTIONS: mobile-first layout */}
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
                        <Link to={createPageUrl(`ProProfile?userId=${app.professionalId}&listingId=${listingId}`)} className="w-full sm:w-auto">
                          <Button variant="outline" size="sm" className="w-full sm:w-auto">
                            <Eye className="w-4 h-4 mr-2" />
                            View Profile
                          </Button>
                        </Link>

                        <Link to={createPageUrl(`Chat?listingId=${listingId}&professionalId=${app.professionalId}`)} className="w-full sm:w-auto">
                          <Button variant="outline" size="sm" className="w-full sm:w-auto">
                            <MessageCircle className="w-4 h-4 mr-2" />
                            Open Chat
                          </Button>
                        </Link>

                        <Button
                        size="sm" className="bg-blue-600 text-slate-50 hover:bg-blue-700 h-9 px-3 w-full sm:w-auto"
                        onClick={() => handleShortlist(app)}
                        disabled={isShortlisted || shortlisting[app.id]}>

                          <Star className="w-4 h-4 mr-2" />
                          {isShortlisted ? "Shortlisted" : shortlisting[app.id] ? "Shortlisting..." : "Shortlist"}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>);

          })}
          </div>
        }
      </div>
    </div>);

}
