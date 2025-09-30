
import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { Review } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Building, ArrowLeft, MessageCircle, Image as ImageIcon, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";
import { format } from "date-fns";

// Utility component to display star ratings
function Stars({ value = 0 }) {
  const v = Math.max(0, Math.min(5, Number(value) || 0));
  return (
    <div className="flex items-center gap-1 text-amber-500">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`w-4 h-4 ${v >= n ? "fill-current" : "fill-transparent"}`} />
      ))}
    </div>
  );
}

export default function ProProfile() {
  const [me, setMe] = useState(null);
  const [profile, setProfile] = useState(null);
  const [proUser, setProUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [reviewers, setReviewers] = useState({});
  const [avgRating, setAvgRating] = useState(0);
  const [loading, setLoading] = useState(true);

  const params = new URLSearchParams(window.location.search);
  const userId = params.get("userId");
  const listingId = params.get("listingId");

  useEffect(() => {
    init();
  }, []);

  const init = async () => {
    setLoading(true);
    try {
      const current = await User.me().catch(() => null);
      setMe(current);

      // Load professional user
      let professionalUser = null; // Use a local variable to ensure it's available for subsequent checks
      if (userId) {
        try {
          const u = await User.filter({ id: userId });
          if (Array.isArray(u) && u[0]) {
            professionalUser = u[0];
            setProUser(u[0]);
          }
        } catch {}
      }

      // Load professional profile (source of truth for description)
      if (userId) {
        const arr = await ProfessionalProfile.filter({ userId });
        if (Array.isArray(arr) && arr[0]) setProfile(arr[0]);
      }

      const cats = await fetchServiceCategories().catch(() => []);
      setCategories(Array.isArray(cats) ? cats : []);
      
      // Determine if the viewed user is a customer *after* proUser is loaded
      // This ensures we have the correct mickanicRole before fetching reviews.
      const isViewedUserCustomer = professionalUser?.mickanicRole === "mickanic_customer";

      // Fetch reviews for this professional if it's not a customer profile
      if (userId && !isViewedUserCustomer) {
        const reviewsArr = await Review.filter({ revieweeUserId: userId, public: true }).catch(() => []);
        const validReviews = Array.isArray(reviewsArr) ? reviewsArr : [];
        setReviews(validReviews.sort((a, b) => new Date(b.created_date) - new Date(a.created_date)));

        if (validReviews.length > 0) {
            const totalRating = validReviews.reduce((sum, r) => sum + (Number(r.rating) || 0), 0);
            setAvgRating(totalRating / validReviews.length);

            const reviewerIds = [...new Set(validReviews.map(r => r.reviewerUserId).filter(Boolean))];
            const reviewerMap = {};
            if (reviewerIds.length > 0) {
                const users = await User.filter({ id: reviewerIds }).catch(() => []);
                if (Array.isArray(users)) {
                    users.forEach(u => { reviewerMap[u.id] = u; });
                }
            }
            setReviewers(reviewerMap);
        }
      }
      
    } finally {
      setLoading(false);
    }
  };

  const getCategoryName = (id) => {
    const c = categories.find((x) => x.id === id);
    return c ? c.name : "Specialty";
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>);

  }

  if (!userId || !profile && !proUser) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="text-center">Professional not found</CardTitle>
          </CardHeader>
          <CardContent className="text-center text-gray-600">
            We couldn’t find a profile for this professional yet.
            <div className="mt-4">
              <Button variant="outline" onClick={() => window.history.back()}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Go Back
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>);

  }

  const displayName =
  profile?.companyName ||
  [proUser?.firstName, proUser?.lastName].filter(Boolean).join(" ") ||
  "Professional";

  const description =
  profile && typeof profile.description === "string" && profile.description.trim() ||
  proUser && typeof proUser.description === "string" && proUser.description.trim() ||
  "";

  const specialties = Array.isArray(profile?.specialties) ? profile.specialties : [];

  // NEW: determine if the viewed profile belongs to a customer (hide pro-only sections in that case)
  const viewedIsCustomer = proUser?.mickanicRole === "mickanic_customer";

  // NEW: only customers can leave reviews; must be viewing someone else; listingId required
  const canLeaveReview =
  !!listingId &&
  !!me &&
  me.mickanicRole === "mickanic_customer" &&
  !!userId && userId !== me.id &&
  !viewedIsCustomer;

  return (
    <div className="min-h-screen p-6 bg-gradient-to-br from-gray-50 to-gray-100">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex items-center gap-4 mb-8">
          <Button variant="outline" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              {viewedIsCustomer ? "Customer Profile" : "Professional Profile"}
            </h1>
            <p className="text-gray-600">Learn more about this service provider</p>
          </div>
          <div className="flex-1" />
          <div className="flex flex-col gap-2">
            {listingId && userId &&
            <Link to={createPageUrl(`Chat?listingId=${listingId}&professionalId=${userId}`)}>
                <Button className="bg-blue-600 text-slate-50 px-4 py-2 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-10 hover:bg-blue-700 w-full">
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Open Chat
                </Button>
              </Link>
            }
            {canLeaveReview &&
            <Link to={createPageUrl(`LeaveReview?listingId=${listingId}&professionalId=${userId}`)}>
                <Button className="bg-amber-600 hover:bg-amber-700 w-full">
                  <Star className="w-4 h-4 mr-2" />
                  Leave Review
                </Button>
              </Link>
            }
          </div>
        </div>

        {/* Header Card */}
        <Card>
          <CardHeader className="flex flex-row items-center gap-4">
            <Avatar className="h-16 w-16">
              <AvatarImage
                src={profile?.logoUrl || proUser?.profilePicture || ""}
                alt={displayName} />

              <AvatarFallback>
                {(displayName?.[0] || "P").toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1">
              <CardTitle className="text-2xl flex items-center gap-2">
                {displayName}
                {profile?.companyName && <Building className="w-4 h-4 text-gray-400" />}
              </CardTitle>
              {proUser?.email &&
              <div className="text-sm text-gray-500">{proUser.email}</div>
              }
            </div>
          </CardHeader>
        </Card>

        {/* About */}
        <Card>
          <CardHeader>
            <CardTitle>About</CardTitle>
          </CardHeader>
          <CardContent>
            {description ?
            <p className="text-gray-800 leading-relaxed whitespace-pre-wrap">
                {description}
              </p> :

            <p className="text-gray-500">No description provided yet.</p>
            }
          </CardContent>
        </Card>

        {/* Specialties - hidden when viewing a customer */}
        {!viewedIsCustomer &&
        <Card>
            <CardHeader>
              <CardTitle>Specialties</CardTitle>
            </CardHeader>
            <CardContent>
              {specialties.length > 0 ?
            <div className="flex flex-wrap gap-2">
                  {specialties.map((s, i) =>
              <Badge key={`${s}-${i}`} variant="secondary" className="bg-blue-50 text-blue-700">
                      {getCategoryName(s)}
                    </Badge>
              )}
                </div> :

            <p className="text-gray-500">No specialties listed.</p>
            }
            </CardContent>
          </Card>
        }

        {/* Work Photos - hidden when viewing a customer */}
        {!viewedIsCustomer &&
        <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5" />
                Work Photos
              </CardTitle>
            </CardHeader>
            <CardContent>
              {Array.isArray(profile?.workPhotos) && profile.workPhotos.length > 0 ?
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  {profile.workPhotos.map((url, idx) =>
              <img
                key={idx}
                src={url}
                alt={`Work photo ${idx + 1}`}
                className="w-full h-32 object-cover rounded-lg border" />

              )}
                </div> :

            <p className="text-gray-500">No photos uploaded yet.</p>
            }
            </CardContent>
          </Card>
        }
        
        {/* Reviews Section */}
        {!viewedIsCustomer && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Star className="w-5 h-5 text-amber-500" />
                  Reviews
                </div>
                {reviews.length > 0 && (
                  <div className="flex items-center gap-2">
                    <span className="text-lg font-bold">{avgRating.toFixed(1)}</span>
                    <span className="text-sm text-gray-500">({reviews.length} reviews)</span>
                  </div>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reviews.length > 0 ? (
                <div className="space-y-6">
                  {reviews.map((review) => {
                    const reviewer = reviewers[review.reviewerUserId];
                    const reviewerName = reviewer ? `${reviewer.firstName || ''} ${reviewer.lastName || ''}`.trim() : "A customer";
                    return (
                      <div key={review.id} className="flex items-start gap-4">
                        <Avatar className="h-10 w-10">
                          <AvatarImage src={reviewer?.profilePicture} alt={reviewerName} />
                          <AvatarFallback>{reviewerName.charAt(0).toUpperCase()}</AvatarFallback>
                        </Avatar>
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-semibold">{reviewerName}</p>
                              <p className="text-xs text-gray-500">
                                {format(new Date(review.created_date), "MMMM d, yyyy")}
                              </p>
                            </div>
                            <Stars value={review.rating} />
                          </div>
                          <p className="text-sm text-gray-700 mt-2 whitespace-pre-wrap">{review.comment}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-gray-500">No reviews have been submitted for this professional yet.</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>);

}
