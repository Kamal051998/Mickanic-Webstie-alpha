
import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ServiceCategory } from "@/api/entities";
import { JobApplication } from "@/api/entities"; // Added JobApplication import
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ArrowLeft, Search, MapPin, Calendar, Plus } from "lucide-react";
import { format } from "date-fns";
import { formatElapsed } from "@/components/utils/time";
import { useClockTick } from "@/components/utils/clock";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";

export default function MyListingsPage() {
  const { clockTick } = useClockTick();
  const [user, setUser] = useState(null);
  const [listings, setListings] = useState([]);
  const [categories, setCategories] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [applicantCounts, setApplicantCounts] = useState({}); // Added applicantCounts state

  useEffect(() => {
    loadListings();
  }, []);

  // Removed the nowTick state and its useEffect as per outline

  useEffect(() => {
    filterListings();
  }, [listings, searchTerm]);

  const loadListings = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);
      
      const userListings = await Listing.filter({
        customer: currentUser.id
      }, "-created_date");
      setListings(userListings);
      
      // Fetch applicant counts
      const listingIds = (Array.isArray(userListings) ? userListings : []).map(l => l.id);
      if (listingIds.length > 0) {
        const allApps = await JobApplication.filter({ listingId: listingIds });
        const counts = {};
        if (Array.isArray(allApps)) {
          allApps.forEach(app => {
            counts[app.listingId] = (counts[app.listingId] || 0) + 1;
          });
        }
        setApplicantCounts(counts);
      }
      
      const serviceCategories = await fetchServiceCategories();
      setCategories(serviceCategories);
    } catch (error) {
      console.error("Error loading listings:", error);
    }
    setIsLoading(false);
  };

  const filterListings = () => {
    let filtered = [...listings];
    
    if (searchTerm) {
      const lowerSearchTerm = searchTerm.toLowerCase();
      filtered = filtered.filter(listing =>
        listing.title.toLowerCase().includes(lowerSearchTerm) ||
        listing.description.toLowerCase().includes(lowerSearchTerm) ||
        (listing.location || '').toLowerCase().includes(lowerSearchTerm) ||
        (listing.city || '').toLowerCase().includes(lowerSearchTerm) ||
        (listing.province || '').toLowerCase().includes(lowerSearchTerm)
      );
    }
    
    setFilteredListings(filtered);
  };

  const getCategoryName = (categoryId) => {
    const category = categories.find(c => c.id === categoryId);
    return category ? category.name : "Unknown Category";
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
          <p className="text-gray-600">Loading your listings...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-7xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl("CustomerDashboard")}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-3xl font-bold text-gray-900">My Listings</h1>
            <p className="text-gray-600">Manage all your service requests</p>
          </div>
          <Link to={createPageUrl("PostListing")}>
            <Button className="bg-blue-600 hover:bg-blue-700">
              <Plus className="w-4 h-4 mr-2" />
              New Listing
            </Button>
          </Link>
        </div>

        {/* Search */}
        <div className="mb-6">
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search listings..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-blue-600 mb-1">
                {listings.length}
              </div>
              <div className="text-sm text-gray-600">Total Listings</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-orange-600 mb-1">
                {listings.filter(l => l.status === "open").length}
              </div>
              <div className="text-sm text-gray-600">Open</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-yellow-600 mb-1">
                {listings.filter(l => l.status === "accepted").length}
              </div>
              <div className="text-sm text-gray-600">In Progress</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6 text-center">
              <div className="text-2xl font-bold text-green-600 mb-1">
                {listings.filter(l => l.status === "completed").length}
              </div>
              <div className="text-sm text-gray-600">Completed</div>
            </CardContent>
          </Card>
        </div>

        {/* Listings */}
        <Card>
          <CardHeader>
            <CardTitle>
              {searchTerm ? `Search Results (${filteredListings.length})` : "All Listings"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {filteredListings.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  {searchTerm ? <Search className="w-8 h-8 text-gray-400" /> : <Plus className="w-8 h-8 text-gray-400" />}
                </div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  {searchTerm ? "No results found" : "No listings yet"}
                </h3>
                <p className="text-gray-500 mb-4">
                  {searchTerm ? "Try adjusting your search terms" : "Start by posting your first service request"}
                </p>
                {!searchTerm && (
                  <Link to={createPageUrl("PostListing")}>
                    <Button className="bg-blue-600 hover:bg-blue-700">
                      Create First Listing
                    </Button>
                  </Link>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredListings.map((listing) => {
                   const applicantCount = applicantCounts[listing.id] || 0;
                   return (
                  <div
                    key={listing.id}
                    className="border rounded-lg p-6 hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="font-semibold text-gray-900 mb-2 text-lg">
                          {listing.title}
                        </h3>
                        <div className="flex items-center gap-4 text-sm text-gray-600 mb-2">
                          <div className="flex items-center gap-1">
                            <MapPin className="w-4 h-4" />
                            {listing.location || `${listing.city}, ${listing.province}`}
                          </div>
                          <div className="flex items-center gap-1">
                            <Calendar className="w-4 h-4" />
                            {formatElapsed(listing?.created_date, clockTick)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge className={getStatusColor(listing.status)}>
                            {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                          </Badge>
                          <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                            {getCategoryName(listing.serviceCategory)}
                          </Badge>
                          {listing.isPaid && (
                            <Badge variant="outline" className="bg-green-50 text-green-700">
                              Paid
                            </Badge>
                          )}
                        </div>
                      </div>
                      {/* removed right-side Estimated Budget block */}
                    </div>
                    
                    <p className="text-gray-700 mb-4 leading-relaxed line-clamp-2">
                      {listing.description}
                    </p>
                    
                    <div className="flex items-center justify-between">
                      <div className="text-sm text-gray-500">
                        Listing ID: #{listing.id.slice(-8)}
                      </div>
                      <div className="flex items-center gap-2"> {/* Added flex container for buttons */}
                        {(listing.status === "open" || listing.status === "shortlisting") && (
                            <Link to={createPageUrl(`ViewApplicants?listingId=${listing.id}`)}>
                                <Button variant="outline" size="sm" className="text-orange-600 border-orange-200 hover:bg-orange-50 w-full sm:w-auto relative">
                                    View Applicants
                                    {applicantCount > 0 && (
                                        <span className="absolute -top-2 -right-2 flex items-center justify-center h-5 min-w-[1.25rem] px-1.5 rounded-full bg-orange-500 text-white text-[10px] font-semibold">
                                            {applicantCount}
                                        </span>
                                    )}
                                </Button>
                            </Link>
                        )}
                        <Link to={createPageUrl(`ListingDetail?id=${listing.id}`)}>
                          <Button variant="outline">
                            View Details
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </div>
                )})}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
