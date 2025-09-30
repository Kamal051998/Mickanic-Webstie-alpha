
import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobApplication } from "@/api/entities"; // Added JobApplication import
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Plus, Eye, MapPin, Calendar, MessageCircle } from "lucide-react"; // removed DollarSign
import { format } from "date-fns";
import { formatElapsed } from "@/components/utils/time"; // Changed import to formatElapsed
import { useClockTick } from "@/components/utils/clock";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function CustomerDashboard() {
  const { clockTick } = useClockTick();
  const [user, setUser] = useState(null);
  const [listings, setListings] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedProByListing, setSelectedProByListing] = useState({}); // New state for selected pro
  const [applicantCounts, setApplicantCounts] = useState({}); // New state for applicant counts
  // nowTick state removed as formatElapsed handles its own updates

  useEffect(() => {
    loadDashboard();
  }, []);

  // Removed useEffect for nowTick as it's no longer needed for formatElapsed
  // useEffect(() => {
  //   const id = setInterval(() => setNowTick(Date.now()), 60_000);
  //   return () => clearInterval(id);
  // }, []);

  const loadDashboard = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);

      const userListings = await Listing.filter({
        customer: currentUser.id
      }, "-created_date");
      setListings(userListings);

      const listingIds = (Array.isArray(userListings) ? userListings : []).map((l) => l.id);

      // Fetch applicant counts for all listings
      if (listingIds.length > 0) {
        const allApps = await JobApplication.filter({ listingId: listingIds });
        const counts = {};
        if (Array.isArray(allApps)) {
          allApps.forEach((app) => {
            counts[app.listingId] = (counts[app.listingId] || 0) + 1;
          });
        }
        setApplicantCounts(counts);
      }

      // build map of selected pro per listing (customer selected an application)
      const entries = await Promise.all(
        listingIds.map(async (id) => {
          try {
            const apps = await JobApplication.filter({ listingId: id, status: "selected" });
            const proId = Array.isArray(apps) && apps[0] ? apps[0].professionalId : null;
            return [id, proId];
          } catch (error) {
            console.error(`Error fetching selected pro for listing ${id}:`, error);
            return [id, null];
          }
        })
      );
      const map = {};
      entries.forEach(([id, proId]) => {if (proId) map[id] = proId;});
      setSelectedProByListing(map);

    } catch (error) {
      console.error("Error loading dashboard:", error);
    }
    setIsLoading(false);
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "open":
        return "bg-blue-100 text-blue-800 border-blue-200";
      case "accepted":
        return "bg-orange-100 text-orange-800 border-orange-200";
      case "completed":
        return "bg-green-100 text-green-800 border-green-200";
      default:
        return "bg-gray-100 text-gray-800 border-gray-200";
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading your dashboard...</p>
        </div>
      </div>);

  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">
            Welcome back, {user?.firstName}!
          </h1>
          <p className="text-gray-600">Manage your service requests and connect with professionals</p>
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Quick Actions */}
          <div className="lg:col-span-1">
            <Card className="bg-gradient-to-br from-blue-50 to-indigo-100 border-blue-200">
              <CardHeader>
                <CardTitle className="text-blue-900">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <Link to={createPageUrl("PostListing")} className="block">
                  <Button size="lg" className="bg-blue-600 text-slate-50 px-8 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-11 rounded-md w-full hover:bg-blue-700">
                    <Plus className="w-5 h-5 mr-2" />
                    Post New Listing
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>

          {/* Recent Listings */}
          <div className="lg:col-span-2">
            <Card>
              <CardHeader>
                <CardTitle>Recent Listings</CardTitle>
              </CardHeader>
              <CardContent>
                {listings.length === 0 ?
                <div className="text-center py-12">
                    <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                      <Plus className="w-8 h-8 text-gray-400" />
                    </div>
                    <h3 className="text-lg font-medium text-gray-900 mb-2">No listings yet</h3>
                    <p className="text-gray-500 mb-4">Start by posting your first service request</p>
                    <Link to={createPageUrl("PostListing")}>
                      <Button className="bg-blue-600 hover:bg-blue-700">
                        Create First Listing
                      </Button>
                    </Link>
                  </div> :

                <div className="space-y-4">
                    {listings.slice(0, 5).map((listing) => {
                    // Using nowTick to trigger re-render and update timeAgoStrict (now removed)
                    const proIdForChat = listing.assignedPro || selectedProByListing[listing.id];
                    const applicantCount = applicantCounts[listing.id] || 0;
                    return (
                      <div
                        key={listing.id}
                        className="border rounded-lg p-4 hover:bg-gray-50 transition-colors">

                          <div className="flex items-start justify-between mb-3">
                            <div>
                              <h3 className="font-semibold text-gray-900 mb-1">
                                {listing.title}
                              </h3>
                              <div className="flex items-center gap-4 text-sm text-gray-600">
                                <div className="flex items-center gap-1">
                                  <MapPin className="w-4 h-4" />
                                  {listing.location || `${listing.city}, ${listing.province}`}
                                </div>
                                <div className="flex items-center gap-1">
                                  <Calendar className="w-4 h-4" />
                                  Posted {listing?.created_date ? formatElapsed(listing.created_date, clockTick) : "—"}
                                </div>
                              </div>
                            </div>
                            <Badge className={getStatusColor(listing.status)}>
                              {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                            </Badge>
                          </div>
                          
                          <p className="text-gray-600 text-sm mb-3 line-clamp-2">
                            {listing.description}
                          </p>
                          
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                            <div className="flex items-center gap-4">
                              {/* removed Estimated Budget display */}
                              {listing.isPaid &&
                            <Badge variant="outline" className="bg-green-50 text-green-700">
                                  Paid
                                </Badge>
                            }
                            </div>
                            <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                              {(listing.status === "open" || listing.status === "shortlisting") &&
                            <Link to={createPageUrl(`ViewApplicants?listingId=${listing.id}`)}>
                                  <Button variant="outline" size="sm" className="bg-blue-500 text-slate-50 px-3 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 border hover:text-accent-foreground h-9 rounded-md border-sky-200 hover:bg-blue-600 w-full sm:w-auto relative">
                                    View Applicants
                                    {applicantCount > 0 &&
                                <span className="bg-blue-600 text-slate-50 px-1.5 font-semibold absolute -top-2 -right-2 flex items-center justify-center h-5 min-w-[1.25rem] rounded-full">
                                        {applicantCount}
                                      </span>
                                }
                                  </Button>
                                </Link>
                            }
                             {/* NEW: Open Chat button like pro side: show if assigned OR customer has selected a pro */}
                             {proIdForChat &&
                            <>
                                 <Link to={createPageUrl(`Chat?listingId=${listing.id}&professionalId=${proIdForChat}`)}>
                                   <Button variant="outline" size="sm" className="w-full sm:w-auto">
                                     <MessageCircle className="w-4 h-4 mr-2" />
                                     Open Chat
                                   </Button>
                                 </Link>
                                 <Link to={createPageUrl(`ProProfile?userId=${proIdForChat}&listingId=${listing.id}`)}>
                                   <Button variant="ghost" size="sm" className="w-full sm:w-auto">
                                     <Eye className="w-4 h-4 mr-2" />
                                     View Profile
                                   </Button>
                                 </Link>
                               </>
                            }
                              <Link to={createPageUrl(`ListingDetail?id=${listing.id}`)}>
                                <Button variant="ghost" size="sm" className="w-full sm:w-auto">
                                  View Details
                                </Button>
                              </Link>
                            </div>
                          </div>
                        </div>);

                  })}
                    
                    {listings.length > 5 &&
                  <div className="text-center pt-4">
                        <Link to={createPageUrl("MyListings")}>
                          <Button variant="outline">
                            View All {listings.length} Listings
                          </Button>
                        </Link>
                      </div>
                  }
                  </div>
                }
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>);

}