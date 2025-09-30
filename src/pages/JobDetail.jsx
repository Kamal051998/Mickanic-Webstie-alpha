
import React, { useState, useEffect, useRef } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ServiceCategory } from "@/api/entities";
import { JobApplication } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArrowLeft, MapPin, Calendar, DollarSign, User as UserIcon, CheckCircle, XCircle, Send } from "lucide-react";
import { Users } from "lucide-react";
import { Navigation } from "lucide-react";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";
import { ProfessionalProfile } from "@/api/entities";
import { getLeadFeeForListing } from "@/components/services/LeadFeeService";
import 'leaflet/dist/leaflet.css';
import { MapContainer, TileLayer, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import { formatElapsed } from "@/components/utils/time"; // Added import

export default function JobDetailPage() {// Preserving original component name
  const [user, setUser] = useState(null);
  const [listing, setListing] = useState(null);
  const [categories, setCategories] = useState([]);
  const [customer, setCustomer] = useState(null);
  const [hasApplied, setHasApplied] = useState(false);
  const [myApplication, setMyApplication] = useState(null);
  const [isShortlisted, setIsShortlisted] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [coords, setCoords] = useState(null); // {lat, lng}
  const [geocoding, setGeocoding] = useState(false);
  const [myCoords, setMyCoords] = useState(null); // pro's coords from profile.location
  const [distanceKm, setDistanceKm] = useState(null);
  const [applicationsCount, setApplicationsCount] = useState(0); // New state for total applications
  const [otherInterestedCount, setOtherInterestedCount] = useState(0); // New state for other interested professionals
  const [shortlistedCount, setShortlistedCount] = useState(0);
  const [hasPaid, setHasPaid] = useState(false); // New state for lead payment
  const [fees, setFees] = useState(null); // State for lead fees

  useEffect(() => {
    loadJobDetail();
  }, []);

  // Detect if this pro has already paid for this listing
  useEffect(() => {
    (async () => {
      const params = new URLSearchParams(window.location.search);
      const listingId = params.get("id") || params.get("listingId");
      if (!listingId) return;

      const me = await User.me().catch(() => null);
      if (!me || me.mickanicRole !== "registered_mickanic") return;

      let charges = await LeadCharge.filter({ listingId, proId: me.id }).catch(() => []);
      if ((!charges || charges.length === 0) && me.email) {
        const byEmail = await LeadCharge.filter({ listingId, proId: me.email }).catch(() => []);
        charges = Array.isArray(byEmail) ? byEmail : [];
      }
      const isPaid = Array.isArray(charges) && charges.some((c) => c.status === "paid");
      setHasPaid(!!isPaid);
    })();
  }, []);

  // Defensive DOM hide for common "Apply" controls if paid
  useEffect(() => {
    if (!hasPaid) return;

    const hideApplyControls = () => {
      // Hide buttons/links with specific text
      const nodes = Array.from(document.querySelectorAll("button, a"));
      nodes.forEach((el) => {
        const txt = (el.textContent || "").trim().toLowerCase();
        if (
        /apply/i.test(txt) ||
        /i'?m interested/i.test(txt) ||
        /express interest/i.test(txt)) {
          el.style.display = "none";
        }
      });
      // Hide elements with specific data attributes or classes
      Array.from(document.querySelectorAll("[data-apply], .apply-actions, #apply-actions")).
      forEach((el) => {el.style.display = "none";});
    };

    // Apply immediately and then with a slight delay for elements that might render later
    hideApplyControls();
    const t = setTimeout(hideApplyControls, 300);
    return () => clearTimeout(t);
  }, [hasPaid]);

  // Helper: geocode any query with Nominatim
  const geocodeQuery = async (query) => {
    if (!query) return null;
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    const data = await res.json();
    if (Array.isArray(data) && data[0] && data[0].lat && data[0].lon) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    }
    return null;
  };

  // Geocode postal code + city/province/country once listing is loaded
  useEffect(() => {
    const geocode = async () => {
      if (!listing) return;
      const parts = [
      listing.postalCode || "",
      listing.city || "",
      listing.province || "",
      listing.country || ""].
      filter(Boolean);
      if (parts.length === 0 && !listing.location) return;

      const query = listing.location || parts.join(", ");
      setGeocoding(true);
      try {
        const c = await geocodeQuery(query);
        setCoords(c);
      } catch (e) {
        // If geocoding fails, just don't show the map
        console.error("Geocoding error:", e);
        setCoords(null);
      }
      setGeocoding(false);
    };
    geocode();
  }, [listing]);

  // After user loads, geocode pro service area (ProfessionalProfile.location)
  useEffect(() => {
    const geocodeMe = async () => {
      if (!user || user.mickanicRole !== "registered_mickanic") return;
      try {
        const profArr = await ProfessionalProfile.filter({ userId: user.id });
        const profile = Array.isArray(profArr) && profArr[0] ? profArr[0] : null;
        const myLocation = profile?.location || null;
        if (!myLocation) {
          setMyCoords(null);
          return;
        }
        const c = await geocodeQuery(myLocation);
        setMyCoords(c);
      } catch (e) {
        console.error("Failed to geocode pro location:", e);
        setMyCoords(null);
      }
    };
    geocodeMe();
  }, [user]);

  // Compute distance when both coords are ready
  useEffect(() => {
    if (!coords || !myCoords) {
      setDistanceKm(null);
      return;
    }
    const toRad = (v) => v * Math.PI / 180;
    const haversine = (lat1, lon1, lat2, lon2) => {
      const R = 6371; // km
      const dLat = toRad(lat2 - lat1);
      const dLon = toRad(lon2 - lon1);
      const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      return R * c;
    };
    const d = haversine(myCoords.lat, myCoords.lng, coords.lat, coords.lng);
    setDistanceKm(Math.round(d * 10) / 10); // one decimal
  }, [coords, myCoords]);

  // Load lead fees when listing and user are available
  useEffect(() => {
    async function loadFees() {
      if (!listing || !user || user.mickanicRole !== "registered_mickanic") {
        setFees(null); // Reset if conditions not met
        return;
      };
      try {
        const f = await getLeadFeeForListing(listing, user.id);
        setFees(f);
      } catch (error) {
        console.error("Error loading lead fees:", error);
        setFees(null);
      }
    }
    loadFees();
  }, [listing, user]);

  const loadJobDetail = async () => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const listingId = urlParams.get('id');

      if (!listingId) {
        window.location.href = createPageUrl("ProDashboard");
        return;
      }

      const currentUser = await User.me();
      setUser(currentUser);

      const listingData = await Listing.filter({ id: listingId });
      if (listingData.length === 0) {
        window.location.href = createPageUrl("ProDashboard");
        return;
      }

      setListing(listingData[0]);

      // Check if professional has already applied + capture application record
      if (currentUser.mickanicRole === "registered_mickanic") {
        const existingApplications = await JobApplication.filter({
          listingId: listingId,
          professionalId: currentUser.id
        });
        const mine = Array.isArray(existingApplications) && existingApplications[0] ? existingApplications[0] : null;
        setHasApplied((existingApplications?.length || 0) > 0);
        setMyApplication(mine);
        setIsShortlisted(!!mine && mine.status === "shortlisted");
      }

      // Count all applications (interest) for this listing and compute "others"
      const allApplications = await JobApplication.filter({ listingId: listingId }).catch(() => []);
      const total = Array.isArray(allApplications) ? allApplications.length : 0;
      setApplicationsCount(total);
      const others = Array.isArray(allApplications) ?
      allApplications.filter((a) => a?.professionalId && a.professionalId !== currentUser.id).length :
      0;
      setOtherInterestedCount(others);
      const shortlisted = Array.isArray(allApplications) ?
      allApplications.filter((a) => a?.status === "shortlisted").length :
      0;
      setShortlistedCount(shortlisted);

      // Load customer data
      const customerData = await User.filter({ id: listingData[0].customer });
      if (customerData.length > 0) {
        setCustomer(customerData[0]);
      }

      // Load categories
      const serviceCategories = await fetchServiceCategories();
      setCategories(serviceCategories);

    } catch (error) {
      console.error("Error loading job detail:", error);
    }
    setIsLoading(false);
  };

  // NEW: quick-apply that skips the form and just creates a minimal application
  const handleQuickApply = async () => {
    if (!listing || !user) return;
    setActionLoading(true);
    try {
      await JobApplication.create({
        listingId: listing.id,
        professionalId: user.id,
        message: "",
        quotedPrice: null,
        estimatedDuration: null,
        status: "applied"
      });
      setHasApplied(true);
    } catch (error) {
      console.error("Error applying for job:", error);
    }
    setActionLoading(false);
  };

  const handleRejectJob = async () => {
    // For now, just redirect back to dashboard
    window.location.href = createPageUrl("ProDashboard");
  };

  const getCategoryName = (categoryId) => {
    const category = categories.find((c) => c.id === categoryId);
    return category ? category.name : "Unknown Category";
  };

  // Simple custom marker using a DivIcon (avoids image assets)
  const markerIcon = L.divIcon({
    className: "custom-marker",
    html: '<div style="width:14px;height:14px;background:#2563eb;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 3px rgba(37,99,235,.3)"></div>',
    iconSize: [14, 14],
    iconAnchor: [7, 7]
  });

  const formatCents = (cents) => {
    if (typeof cents !== 'number' || isNaN(cents)) return 'N/A';
    return `$${(cents / 100).toFixed(2)}`;
  };

  if (isLoading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading job details...</p>
        </div>
      </div>);

  }

  if (!listing) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Job not found</h2>
          <p className="text-gray-600 mb-4">This job may have been removed or doesn't exist.</p>
          <Link to={createPageUrl("ProDashboard")}>
            <Button>Back to Dashboard</Button>
          </Link>
        </div>
      </div>);

  }

  return (
    <div className="min-h-screen bg-gray-50"> {/* Changed class */}
      <div className="max-w-4xl mx-auto p-4 md:p-6"> {/* Changed class */}
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl("ProDashboard")}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-3xl font-bold text-gray-900">Job Details</h1>
            <p className="text-gray-600">Review and respond to this service request</p>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-lg"> {/* New wrapper div */}
          <div className="grid lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              {/* Job Details */}
              <Card>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div>
                      <CardTitle className="text-2xl mb-2">{listing.title}</CardTitle>
                      <div className="flex flex-wrap items-center gap-4 text-sm text-gray-600">
                        <div className="flex items-center gap-1">
                          <MapPin className="w-4 h-4" />
                          {listing.location || (listing.city && listing.province ? `${listing.city}, ${listing.province}` : 'N/A')}
                        </div>
                        {distanceKm != null &&
                        <div className="flex items-center gap-1">
                            <Navigation className="w-4 h-4" />
                            ~{distanceKm} km away
                          </div>
                        }
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4" />
                          Posted {format(new Date(listing.created_date), "MMM d, yyyy")}
                        </div>
                        <div className="hidden sm:flex flex-col">
                          <div className="flex items-center gap-1">
                            <Users className="w-4 h-4 text-gray-500" />
                            <span className="text-gray-600">
                              {Math.max(0, otherInterestedCount)} others interested
                            </span>
                          </div>
                          <div className="text-blue-600 pl-5 text-xs">
                            Shortlisted: {shortlistedCount}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge
                        className={
                        listing.status === "open" ?
                        "bg-blue-100 text-blue-800" :
                        listing.status === "accepted" ?
                        "bg-orange-100 text-orange-800" :
                        "bg-green-100 text-green-800"
                        }>

                        {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                      </Badge>
                      {isShortlisted &&
                      <Badge className="bg-purple-100 text-purple-800">
                          Shortlisted
                        </Badge>
                      }
                      {/* Removed estimatedPrice display here as per requirements */}
                      <div className="sm:hidden flex flex-col text-sm text-gray-600">
                        <div className="flex items-center gap-1">
                          <Users className="w-4 h-4 text-gray-500" />
                          {Math.max(0, otherInterestedCount)} others interested
                        </div>
                        <div className="text-xs text-purple-700">
                          Shortlisted: {shortlistedCount}
                        </div>
                      </div>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div>
                    <h3 className="font-semibold mb-2">Service Category</h3>
                    <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                      {getCategoryName(listing.serviceCategory)}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">Location Details</h3>
                    <div className="bg-gray-50 p-4 rounded-lg text-gray-700">
                      {listing.location ? <p>{listing.location}</p> :
                      <p>
                          {listing.city ? listing.city : ''}{listing.city && listing.province ? ', ' : ''}{listing.province ? listing.province : ''}{listing.province && listing.country ? ', ' : ''}{listing.country ? listing.country : ''}<br />
                          {listing.postalCode ? listing.postalCode : ''}
                        </p>
                      }
                    </div>
                  </div>

                  {/* New: Map (geocoded from postal code / address) */}
                  {(coords || geocoding) &&
                  <div>
                      <h3 className="font-semibold mb-2">Map</h3>
                      <div className="h-64 w-full rounded-lg overflow-hidden border">
                        {coords ?
                      <MapContainer
                        center={[coords.lat, coords.lng]}
                        zoom={13}
                        scrollWheelZoom={false}
                        style={{ height: "100%", width: "100%" }}
                        className="leaflet-touch">

                            <TileLayer
                          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

                            <Marker position={[coords.lat, coords.lng]} icon={markerIcon}>
                              <Popup>
                                {listing.title}<br />
                                {listing.location || listing.postalCode || ""}
                              </Popup>
                            </Marker>
                          </MapContainer> :

                      <div className="h-full w-full flex items-center justify-center text-sm text-gray-500">
                            {geocoding ? "Finding location on map..." : "Map not available for this address"}
                          </div>
                      }
                      </div>
                    </div>
                  }

                  <div>
                    <h3 className="font-semibold mb-2">Vehicle/Equipment Information</h3>
                    <div className="bg-gray-50 p-4 rounded-lg">
                      <p className="text-lg font-medium text-gray-900">
                        {listing.vehicleYear} {listing.vehicleMake} {listing.vehicleModel}
                      </p>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">Photos</h3>
                    {Array.isArray(listing.photos) && listing.photos.length > 0 ?
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        {listing.photos.map((url, i) =>
                      <img key={i} src={url} alt={`Listing ${i + 1}`} className="w-full h-28 object-cover rounded-lg border" />
                      )}
                      </div> :

                    <p className="text-gray-500">No photos provided.</p>
                    }
                  </div>

                  <div>
                    <h3 className="font-semibold mb-2">Description</h3>
                    <p className="text-gray-700 leading-relaxed">{listing.description}</p>
                  </div>
                </CardContent>
              </Card>

              {/* If I'm shortlisted, show customer contact details */}
              {isShortlisted && customer &&
              <Card className="border-purple-200 bg-purple-50">
                  <CardHeader>
                    <CardTitle className="text-purple-800">You’ve been shortlisted</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm text-purple-900">
                    <p className="mb-1"><span className="font-semibold">Customer:</span> {customer.firstName} {customer.lastName}</p>
                    {customer.phone && <p className="mb-1"><span className="font-semibold">Phone:</span> {customer.phone}</p>}
                    <p className="mb-1"><span className="font-semibold">Email:</span> {customer.email}</p>
                    <p className="text-xs text-purple-700 mt-2">Use these details to coordinate the job with the customer.</p>
                  </CardContent>
                </Card>
              }

              {/* Lead Fees panel */}
              {user?.mickanicRole === "registered_mickanic" && fees &&
              <div className="mt-4 rounded-md border border-blue-100 bg-blue-50 p-3">
                  <div className="flex items-center justify-between">
                    <div className="text-blue-800 font-medium">Lead fees</div>
                    <div className="text-right text-sm">
                      <div>Base: <strong>{formatCents(fees.priceCents)}</strong></div>
                      {fees.discountCents > 0 && <div>Promo: −<strong>{formatCents(fees.discountCents)}</strong></div>}
                      <div>HST: <strong>{formatCents(fees.taxCents)}</strong></div>
                      <div className="text-gray-900">Total: <strong>{formatCents(fees.totalCents)}</strong></div>
                    </div>
                  </div>
                </div>
              }
            </div>

            {/* Action Panel */}
            <div className="lg:col-span-1">
              <Card className="sticky top-6">
                <CardHeader>
                  <CardTitle>Job Actions</CardTitle>
                </CardHeader>
                <CardContent className="p-6"> {/* CardContent class changed */}
                  <div className="p-3 rounded-md bg-gray-50 text-sm text-gray-700">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-gray-500" />
                      <span>
                        {hasApplied ?
                        `${Math.max(0, applicationsCount - 1)} other${applicationsCount - 1 === 1 ? "" : "s"} interested` :
                        `${applicationsCount} pro${applicationsCount === 1 ? "" : "s"} interested`}
                      </span>
                    </div>
                    <div className="text-sky-700 mt-1 text-xs">
                      Shortlisted: {shortlistedCount}
                    </div>
                  </div>

                  <div className="mt-8 pt-6 border-t"> {/* New wrapper for user actions */}
                    <div className="space-y-4"> {/* Original space-y-4 moved here */}
                      {/* Apply for Job (back under Job Actions for open jobs) */}
                      {user?.mickanicRole === "registered_mickanic" && listing.status === "open" && !hasApplied && !hasPaid &&
                      <Button
                        onClick={handleQuickApply}
                        size="lg" className="w-full bg-blue-600 hover:bg-blue-700 text-slate-50 h-11" // Class changed
                        disabled={actionLoading}>

                          <Send className="w-5 h-5 mr-2" />
                          {actionLoading ? "Applying..." : "Quick Apply"} {/* Text changed */}
                        </Button>
                      }

                      {isShortlisted &&
                      <div className="text-center py-3 rounded-md bg-purple-50 border border-purple-200 text-purple-800 text-sm">
                          You were shortlisted. Check the contact details above.
                        </div>
                      }

                      {listing.status === "open" && !hasApplied && !hasPaid &&
                      <Button
                        onClick={handleRejectJob}
                        variant="outline"
                        size="lg"
                        className="w-full"
                        disabled={actionLoading}>

                          <XCircle className="w-5 h-5 mr-2" />
                          Pass on This Job
                        </Button>
                      }

                      {hasApplied && !isShortlisted &&
                      <div className="text-center py-4">
                          <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-3" />
                          <h3 className="font-semibold text-green-800 mb-2">Application Submitted!</h3>
                          <p className="text-sm text-gray-600">
                            Your application has been sent. You’ll be notified if you’re shortlisted.
                          </p>
                        </div>
                      }

                      {listing.status === "accepted" && listing.assignedPro !== user?.id &&
                      <div className="text-center py-4">
                          <XCircle className="w-12 h-12 text-orange-500 mx-auto mb-3" />
                          <h3 className="font-semibold text-orange-800 mb-2">Job Taken</h3>
                          <p className="text-sm text-gray-600">
                            This job has been accepted by another professional.
                          </p>
                        </div>
                      }

                      {listing.status === "completed" &&
                      <div className="text-center py-4">
                          <CheckCircle className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                          <h3 className="font-semibold text-gray-800 mb-2">Job Completed</h3>
                          <p className="text-sm text-gray-600">
                            This job has been marked as completed.
                          </p>
                        </div>
                      }

                      {hasPaid &&
                      <div className="text-center py-4">
                          <CheckCircle className="w-12 h-12 text-blue-600 mx-auto mb-3" />
                          <h3 className="font-semibold text-blue-800 mb-2">Lead Purchased</h3>
                          <p className="text-sm text-gray-600">
                            You have already purchased this lead. Contact the customer directly.
                          </p>
                        </div>
                      }
                    </div>
                  </div>

                  <div className="pt-4 border-t text-center">
                    <p className="text-xs text-gray-500">
                      Job ID: #{listing.id.slice(-8)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </div> {/* End of new wrapper div */}
      </div>
    </div>);
}