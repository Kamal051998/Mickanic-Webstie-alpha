
import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ServiceCategory } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { ChatMessage } from "@/api/entities";
import { JobApplication } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { ArrowLeft, MapPin, Calendar, DollarSign, User as UserIcon, CheckCircle, MessageCircle, Users, Lock, Trash2 } from "lucide-react";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";

// Renamed the main component to ListingDetailPageContent as it will be wrapped by a guard
function ListingDetailPageContent() {
  const [user, setUser] = useState(null);
  const [listing, setListing] = useState(null);
  const [categories, setCategories] = useState([]);
  const [assignedPro, setAssignedPro] = useState(null);
  const [assignedProProfile, setAssignedProProfile] = useState(null);
  const [customer, setCustomer] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [chatPartnerId, setChatPartnerId] = useState(null);

  // New: Delete action state (replaces prior "close listing" banner logic)
  const [bannerListing, setBannerListing] = useState(null); // This state is still used by canDelete, which is used for a remaining delete button
  const [canDelete, setCanDelete] = useState(false);
  // 'deleting' state and its related handler 'handleBannerDeleteListing' are removed
  // as the header delete button (their only consumer) is removed.

  // The paywall guard logic has been moved to the wrapper component (ListingDetailPageWrapper)

  useEffect(() => {
    loadListingDetail();
  }, []);

  // Find a chat partner from messages if assignedPro is missing (works even if job is closed/deleted)
  useEffect(() => {
    const loadPartner = async () => {
      try {
        // Ensure user and listing are loaded before attempting to find chat partner
        if (!user || !listing?.id) {
          return;
        }

        const listingId = listing.id;

        // Need current user's ID and email to compute the "other" participant
        const myKeys = [user.id, user.email].filter(Boolean);
        if (myKeys.length === 0) return; // Cannot determine "other" if current user's info is missing

        const msgs = await ChatMessage.filter({ listingId });
        const arr = Array.isArray(msgs) ? msgs : [];

        // Prefer a message not authored by me; otherwise infer from receiver of the first message
        let other = null;
        const nonMine = arr.find((m) => !myKeys.includes(m.senderId));
        if (nonMine) {
          other = nonMine.senderId;
        } else if (arr.length > 0) {
          // If all messages are from the current user, the other participant must be the receiver of the first message
          other = myKeys.includes(arr[0].senderId) ? arr[0].receiverId : arr[0].senderId;
        }

        if (other) {
          setChatPartnerId(other);
        } else {
          setChatPartnerId(null); // Clear chat partner if none found
        }
      } catch (error) {








        // console.error("Error loading chat partner:", error); // For debugging purposes
        // ignore
      }};loadPartner();}, [user, listing?.id]); // Re-run when user or listing ID changes
  // New: Effect for delete-listing banner logic (replaces former close-listing banner logic)
  useEffect(() => {const initBannerLogic = async () => {try {const me = await User.me();const urlParams = new URLSearchParams(window.location.search);
          const listingId = urlParams.get("id");
          if (!listingId) return;

          // Load listing fresh for banner logic (won't interfere with existing page state if main listing is still loading)
          const arr = await Listing.filter({ id: listingId });
          const lst = Array.isArray(arr) && arr[0] ? arr[0] : null;
          if (!lst) return;

          // Ownership checks (id, email, or fallback to created_by)
          const isOwner = me && (
          lst.customer === me.id ||
          lst.customer === me.email ||
          lst.created_by && lst.created_by === me.email);


          // Check for shortlisted/selected applications
          const [shorts, selected] = await Promise.all([
          JobApplication.filter({ listingId, status: "shortlisted" }),
          JobApplication.filter({ listingId, status: "selected" })]
          );

          const hasAnyShortlisted =
          Array.isArray(shorts) && shorts.length > 0 ||
          Array.isArray(selected) && selected.length > 0;

          // Can delete if owner and has shortlisted/selected applicants
          setBannerListing(lst);
          setCanDelete(Boolean(isOwner && hasAnyShortlisted));
        } catch (error) {
          console.error("Error initializing banner logic:", error);
        }
      };

      initBannerLogic();
    }, []); // Run once on component mount, like other initial loaders

  const loadListingDetail = async () => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const listingId = urlParams.get('id');

      if (!listingId) {
        window.location.href = createPageUrl("CustomerDashboard");
        return;
      }

      const currentUser = await User.me();
      setUser(currentUser);

      const listingData = await Listing.filter({ id: listingId });
      if (listingData.length === 0) {
        window.location.href = createPageUrl("CustomerDashboard");
        return;
      }

      const currentListing = listingData[0];
      setListing(currentListing);

      // Load assigned professional if exists
      if (currentListing.assignedPro) {
        const proData = await User.filter({ id: currentListing.assignedPro });
        if (proData.length > 0) {
          setAssignedPro(proData[0]);

          // Load professional profile
          const profiles = await ProfessionalProfile.filter({ userId: currentListing.assignedPro });
          if (profiles.length > 0) {
            setAssignedProProfile(profiles[0]);
          }
        }
      }

      // Load customer data if current user is a pro
      if (currentUser.mickanicRole === "registered_mickanic") {
        const customerData = await User.filter({ id: currentListing.customer });
        if (customerData.length > 0) {
          setCustomer(customerData[0]);
        }
      }

      // Load categories
      const serviceCategories = await fetchServiceCategories();
      setCategories(serviceCategories);

    } catch (error) {
      console.error("Error loading listing detail:", error);
    }
    setIsLoading(false);
  };

  const handleMarkCompleted = async () => {
    if (!listing) return;

    setActionLoading(true);
    try {
      await Listing.update(listing.id, {
        status: "completed"
      });

      // Reload the listing to show updated status
      await loadListingDetail();

    } catch (error) {
      console.error("Error marking as completed:", error);
    }
    setActionLoading(false);
  };

  const handleTogglePaid = async (isPaid) => {
    if (!listing) return;

    try {
      await Listing.update(listing.id, {
        isPaid: isPaid
      });

      setListing((prev) => ({ ...prev, isPaid }));

    } catch (error) {
      console.error("Error updating payment status:", error);
    }
  };

  const handleDeleteListing = async () => {
    if (!listing) return;
    const confirmDelete = window.confirm("Are you sure you want to delete this listing? This action cannot be undone.");
    if (!confirmDelete) return;
    setDeleteLoading(true);
    try {
      await Listing.delete(listing.id);
      const redirect = user?.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard";
      window.location.href = createPageUrl(redirect);
    } catch (error) {
      console.error("Error deleting listing:", error);
      setDeleteLoading(false);
    }
  };

  const getCategoryName = (categoryId) => {
    const category = categories.find((c) => c.id === categoryId);
    return category ? category.name : "Unknown Category";
  };

  const getStatusColor = (status) => {
    switch (status) {
      case "open":
        return "bg-blue-100 text-blue-800";
      case "accepted":
        return "bg-orange-100 text-orange-800";
      case "completed":
        return "bg-green-100 text-green-800";
      case "shortlisting":
        return "bg-yellow-100 text-yellow-800";
      case "closed":
        return "bg-gray-200 text-gray-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading listing details...</p>
        </div>
      </div>);

  }

  if (!listing) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-gray-900 mb-2">Listing not found</h2>
          <p className="text-gray-600 mb-4">This listing may have been removed or doesn't exist.</p>
          <Link to={createPageUrl("CustomerDashboard")}>
            <Button>Back to Dashboard</Button>
          </Link>
        </div>
      </div>);

  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl(user?.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard")}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Listing Details</h1>
            <p className="text-gray-600">
              {user?.mickanicRole === "registered_mickanic" ? "Job details and information" : "Manage your service request"}
            </p>
          </div>
        </div>
      </div>

      {/* Removed header delete button per request */}

      <div className="max-w-4xl mx-auto">
        <div className="grid lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-6">
            {/* Listing Details */}
            <Card>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div>
                    <CardTitle className="text-2xl mb-2">{listing.title}</CardTitle>
                    <div className="flex items-center gap-4 text-sm text-gray-600">
                      <div className="flex items-center gap-1">
                        <MapPin className="w-4 h-4" />
                        {`${listing.city}, ${listing.province}`}
                      </div>
                      <div className="flex items-center gap-1">
                        <Calendar className="w-4 h-4" />
                        Posted {format(new Date(listing.created_date), "MMM d, yyyy")}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <Badge className={getStatusColor(listing.status)}>
                      {listing.status.charAt(0).toUpperCase() + listing.status.slice(1)}
                    </Badge>
                    {listing.estimatedPrice &&
                    <div className="flex items-center gap-1 text-lg font-semibold text-green-600">
                        <DollarSign className="w-5 h-5" />
                        ${listing.estimatedPrice}
                      </div>
                    }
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
                    <p>
                      {listing.city}, {listing.province}, {listing.country}<br />
                      {listing.postalCode}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="font-semibold mb-2">Vehicle/Equipment Information</h3>
                  <div className="bg-gray-50 p-4 rounded-lg">
                    <p className="text-lg font-medium text-gray-900">
                      {listing.vehicleYear} {listing.vehicleMake} {listing.vehicleModel}
                    </p>
                  </div>
                </div>

                {/* Add Photos section */}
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

            {/* Customer Information (for pros) */}
            {user?.mickanicRole === "registered_mickanic" && customer &&
            <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <UserIcon className="w-5 h-5" />
                    Customer Information
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center">
                      <UserIcon className="w-6 h-6 text-gray-600" />
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {customer.firstName} {customer.lastName}
                      </p>
                      <p className="text-sm text-gray-600">{customer.email}</p>
                      {customer.phone &&
                    <p className="text-sm text-gray-600">{customer.phone}</p>
                    }
                    </div>
                  </div>

                  {/* Chat button for professional - retained for contextual placement */}
                  <div className="mt-4 pt-4 border-t">
                    <Link to={createPageUrl(`Chat?listingId=${listing.id}&professionalId=${user.id}`)}>
                      <Button variant="outline" className="w-full">
                        <MessageCircle className="w-4 h-4 mr-2" />
                        Chat with Customer
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            }

            {/* Assigned Professional (for customers) */}
            {user?.mickanicRole === "mickanic_customer" && assignedPro &&
            <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <UserIcon className="w-5 h-5" />
                    Assigned Professional
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-4">
                    <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                      {assignedProProfile?.logoUrl ?
                    <img src={assignedProProfile.logoUrl} alt="Logo" className="w-12 h-12 rounded-full object-cover" /> :

                    <UserIcon className="w-6 h-6 text-blue-600" />
                    }
                    </div>
                    <div>
                      <p className="font-medium text-gray-900">
                        {assignedProProfile?.companyName || `${assignedPro.firstName} ${assignedPro.lastName}`}
                      </p>
                      <p className="text-sm text-gray-600">{assignedPro.email}</p>
                      {assignedPro.phone &&
                    <p className="text-sm text-gray-600">{assignedPro.phone}</p>
                    }
                      <Badge variant="secondary" className="mt-2 bg-blue-50 text-blue-700">
                        Registered Mickanic
                      </Badge>
                    </div>
                  </div>

                  {/* Chat button for customer - retained for contextual placement */}
                  <div className="mt-4 pt-4 border-t">
                    <Link to={createPageUrl(`Chat?listingId=${listing.id}&professionalId=${assignedPro.id}`)}>
                      <Button variant="outline" className="w-full">
                        <MessageCircle className="w-4 h-4 mr-2" />
                        Chat with Professional
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            }
          </div>

          {/* Action Panel */}
          <div className="lg:col-span-1">
            <Card className="sticky top-6">
              <CardHeader>
                <CardTitle>
                  {user?.mickanicRole === "registered_mickanic" ? "Job Actions" : "Listing Actions"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Open Chat works even if listing is completed/closed; falls back to last conversation partner */}
                {(() => {
                  let chatProfessionalIdForLink = null;
                  if (user?.mickanicRole === "mickanic_customer") {
                    // For a customer, the professionalId in the link should be the actual professional's ID
                    chatProfessionalIdForLink = listing?.assignedPro || chatPartnerId;
                  } else if (user?.mickanicRole === "registered_mickanic") {
                    // For a professional, the professionalId in the link should be *their own* ID,
                    // provided they are assigned or there is any chat history related to this listing.
                    if (listing?.assignedPro === user.id || chatPartnerId) {
                      chatProfessionalIdForLink = user.id;
                    }
                  }

                  const showChatButton = !!chatProfessionalIdForLink;

                  return showChatButton ?
                  <Link to={createPageUrl(`Chat?listingId=${listing?.id}&professionalId=${chatProfessionalIdForLink}`)}>
                      <Button variant="outline" className="w-full">
                        <MessageCircle className="w-4 h-4 mr-2" />
                        Open Chat
                      </Button>
                    </Link> :
                  null;
                })()}

                {/* Customer Actions */}
                {user?.mickanicRole === "mickanic_customer" &&
                <>
                    {(listing.status === "open" || listing.status === "shortlisting") &&
                  <div className="space-y-4">
                        <Link to={createPageUrl(`ViewApplicants?listingId=${listing.id}`)}>
                          <Button size="lg" className="bg-blue-500 text-slate-50 px-8 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-11 rounded-md w-full hover:bg-blue-600">
                            <Users className="w-5 h-5 mr-2" />
                            View Applications
                          </Button>
                        </Link>
                        <p className="text-xs text-gray-500 text-center">
                          Review professionals who have applied for your job.
                        </p>
                      </div>
                  }

                    {listing.status === "accepted" &&
                  <div>
                        <Button
                      onClick={handleMarkCompleted}
                      disabled={actionLoading}
                      size="lg"
                      className="w-full bg-green-600 hover:bg-green-700">

                          <CheckCircle className="w-5 h-5 mr-2" />
                          {actionLoading ? "Updating..." : "Mark as Completed"}
                        </Button>
                        <p className="text-xs text-gray-500 mt-2 text-center">
                          Mark this when the service has been completed
                        </p>
                      </div>
                  }

                    {listing.status === "completed" &&
                  <div className="text-center py-4">
                        <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-3" />
                        <h3 className="font-semibold text-green-800 mb-2">Job Completed!</h3>
                        <p className="text-sm text-gray-600">
                          This service has been marked as completed.
                        </p>
                        {listing.isPaid && // This delete button only appears if listing is paid and completed
                    <div className="mt-4">
                            <Button
                        variant="destructive"
                        className="w-full"
                        onClick={handleDeleteListing}
                        disabled={deleteLoading}>

                              {deleteLoading ? "Deleting..." : "Delete Listing"}
                            </Button>
                            <p className="text-xs text-gray-500 mt-2">
                              Permanently remove this listing.
                            </p>
                          </div>
                    }
                      </div>
                  }

                    {listing.status === "completed" &&
                  <div className="mt-4">
                        <Link to={createPageUrl(`LeaveReview?listingId=${listing.id}`)}>
                          <Button className="w-full bg-blue-600 hover:bg-blue-700">
                            Leave a Review
                          </Button>
                        </Link>
                      </div>
                  }

                    {listing.status === "closed" &&
                  <div className="text-center py-4">
                        <Lock className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                        <h3 className="font-semibold text-gray-800 mb-2">Listing Closed</h3>
                        <p className="text-sm text-gray-600">
                          This listing has been closed and is no longer accepting applications.
                        </p>
                        {listing.isPaid && // This delete button only appears if listing is paid and closed
                    <div className="mt-4">
                            <Button
                        variant="destructive"
                        className="w-full"
                        onClick={handleDeleteListing}
                        disabled={deleteLoading}>

                              {deleteLoading ? "Deleting..." : "Delete Listing"}
                            </Button>
                            <p className="text-xs text-gray-500 mt-2">
                              Permanently remove this listing.
                            </p>
                          </div>
                    }
                      </div>
                  }

                    {listing.status === "closed" &&
                  <div className="mt-4">
                        <Link to={createPageUrl(`LeaveReview?listingId=${listing.id}`)}>
                          <Button className="w-full bg-blue-600 hover:bg-blue-700">
                            Leave a Review
                          </Button>
                        </Link>
                      </div>
                  }

                    {/* Removed: Payment Toggle slider */}

                    {/* Delete action appears here for the owner if they have shortlisted/selected any pro */}
                    {canDelete &&
                  <div className="mt-4 flex justify-end">
                        <Button
                      onClick={handleDeleteListing}
                      disabled={deleteLoading} // Fixed: Was 'deleting', now uses 'deleteLoading'
                      variant="destructive"
                      className="bg-red-600 hover:bg-red-700">

                          <Trash2 className="w-4 h-4 mr-2" />
                          {deleteLoading ? "Deleting..." : "Delete Listing"} {/* Fixed: Was 'deleting', now uses 'deleteLoading' */}
                        </Button>
                      </div>
                  }
                  </>
                }

                {/* Professional Actions */}
                {user?.mickanicRole === "registered_mickanic" &&
                <>
                    {listing.status === "open" && listing.assignedPro !== user?.id &&
                  <div className="text-center py-4">
                        <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-3">
                          <UserIcon className="w-6 h-6 text-blue-600" />
                        </div>
                        <h3 className="font-semibold text-blue-800 mb-2">Job Available</h3>
                        <p className="text-sm text-gray-600 mb-4">
                          This job is open for applications.
                        </p>
                        <Link to={createPageUrl(`JobDetail?id=${listing.id}`)}>
                          <Button className="bg-blue-600 hover:bg-blue-700">
                            View & Apply
                          </Button>
                        </Link>
                      </div>
                  }

                    {listing.status === "accepted" && listing.assignedPro === user?.id &&
                  <div className="text-center py-4">
                        <CheckCircle className="w-12 h-12 text-green-600 mx-auto mb-3" />
                        <h3 className="font-semibold text-green-800 mb-2">Job Accepted!</h3>
                        <p className="text-sm text-gray-600">
                          You've been assigned this job. Contact the customer to coordinate.
                        </p>
                      </div>
                  }

                    {(listing.status === "completed" || listing.status === "closed") &&
                  <div className="text-center py-4">
                        {listing.status === "completed" ?
                    <CheckCircle className="w-12 h-12 text-gray-500 mx-auto mb-3" /> :

                    <Lock className="w-12 h-12 text-gray-500 mx-auto mb-3" />
                    }
                        <h3 className="font-semibold text-gray-800 mb-2">Job {listing.status === "completed" ? "Completed" : "Closed"}</h3>
                        <p className="text-sm text-gray-600">
                          This job has been marked as {listing.status === "completed" ? "completed" : "closed"}.
                        </p>
                        {listing.isPaid &&
                    <div className="mt-4">
                            <Button
                        variant="destructive"
                        className="w-full"
                        onClick={handleDeleteListing}
                        disabled={deleteLoading}>

                              {deleteLoading ? "Deleting..." : "Delete Job"}
                            </Button>
                            <p className="text-xs text-gray-500 mt-2">
                              Permanently remove this job from your list.
                            </p>
                          </div>
                    }
                      </div>
                  }
                  </>
                }

                <div className="pt-4 border-t text-center">
                  <p className="text-xs text-gray-500">
                    {user?.mickanicRole === "registered_mickanic" ? "Job" : "Listing"} ID: #{listing.id.slice(-8)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>);

}

// This is the new wrapper component that enforces the paywall guard
export default function ListingDetailPageWrapper() {
  // New state for hasPaid
  const [hasPaid, setHasPaid] = useState(false);

  // Effect to check payment status and enforce paywall redirect
  useEffect(() => {
    let cancelled = false;

    async function checkLeadStatusAndRedirect() {
      const params = new URLSearchParams(window.location.search);
      const listingId = params.get("id") || params.get("listingId");
      if (!listingId) {
        setHasPaid(false); // No listing ID, no payment relevant
        return;
      }

      const me = await User.me().catch(() => null);
      if (!me || me.mickanicRole !== "registered_mickanic") {
        setHasPaid(false); // `hasPaid` is only relevant for registered pros regarding "apply" actions
        return;
      }

      // 1. Check payment status for "hasPaid" state (to hide apply actions)
      let charges = await LeadCharge.filter({ listingId, proId: me.id }).catch(() => []);
      if ((!charges || charges.length === 0) && me.email) {
        const byEmail = await LeadCharge.filter({ listingId, proId: me.email }).catch(() => []);
        charges = Array.isArray(byEmail) ? byEmail : [];
      }
      const paidForLead = Array.isArray(charges) && charges.some((c) => c.status === "paid");
      setHasPaid(paidForLead); // Set hasPaid based on lead charge status

      // 2. Paywall guard (original logic)
      // Detect shortlisted via JobInterest or JobApplication
      let shortlisted = false;
      const ints = await JobInterest.filter({ listingId, proId: me.id }).catch(() => []);
      if (Array.isArray(ints) && ints.some((i) => i.status === "shortlisted" || i.status === "won")) {
        shortlisted = true;
      } else {
        let aShort = await JobApplication.filter({ listingId, professionalId: me.id, status: "shortlisted" }).catch(() => []);
        let aSel = await JobApplication.filter({ listingId, professionalId: me.id, status: "selected" }).catch(() => []);
        if ((aShort?.length || 0) + (aSel?.length || 0) === 0 && me.email) {
          aShort = await JobApplication.filter({ listingId, professionalId: me.email, status: "shortlisted" }).catch(() => []);
          aSel = await JobApplication.filter({ listingId, professionalId: me.email, status: "selected" }).catch(() => []);
        }
        shortlisted = Array.isArray(aShort) && aShort.length > 0 || Array.isArray(aSel) && aSel.length > 0;
      }

      // If pro is shortlisted AND has NOT paid, redirect to paywall
      if (shortlisted && !paidForLead) {
        if (!cancelled) {
          window.location.href = createPageUrl(`LeadAccessGate?listingId=${listingId}`);
        }
      }
    }

    checkLeadStatusAndRedirect();
    return () => {cancelled = true;};
  }, []); // Run once on component mount

  // Effect to hide apply controls based on hasPaid state
  useEffect(() => {
    if (!hasPaid) return; // Only run if hasPaid is true

    const hideApplyControls = () => {
      // Select buttons and links
      const elementsToHide = Array.from(document.querySelectorAll("button, a"));
      elementsToHide.forEach((el) => {
        const txt = (el.textContent || "").trim().toLowerCase();
        if (
        /apply/i.test(txt) ||
        /i'm interested/i.test(txt) ||
        /express interest/i.test(txt))
        {
          el.style.display = "none";
        }
      });
      // Also hide containers marked with data-apply or class/id apply-actions if present
      Array.from(document.querySelectorAll("[data-apply], .apply-actions, #apply-actions")).
      forEach((el) => {el.style.display = "none";});
    };

    // Run once immediately
    hideApplyControls();

    // Run again after a short delay in case content loads asynchronously
    const timeoutId = setTimeout(hideApplyControls, 300);

    return () => clearTimeout(timeoutId); // Clean up timeout on unmount or if hasPaid changes
  }, [hasPaid]); // Re-run when hasPaid changes

  return (
    <ListingDetailPageContent />);

}