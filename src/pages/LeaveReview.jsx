
import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { JobApplication } from "@/api/entities";
import { Review } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Star, CheckCircle2, AlertTriangle } from "lucide-react";
import { createPageUrl } from "@/utils";
import { Link } from "react-router-dom";
import { ChatMessage } from "@/api/entities"; // Added import

export default function LeaveReview() {
  const params = new URLSearchParams(window.location.search);
  const listingId = params.get("listingId") || params.get("id");
  const proParam = new URLSearchParams(window.location.search).get("professionalId"); // Added proParam

  const [me, setMe] = useState(null);
  const [listing, setListing] = useState(null);
  const [proId, setProId] = useState(null);
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comment, setComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        if (!listingId) {
          setError("Missing listing id");
          setLoading(false);
          return;
        }
        const user = await User.me();
        setMe(user);
        if (user.mickanicRole !== "mickanic_customer") {
          setError("Only customers can leave reviews.");
          setLoading(false);
          return;
        }

        // Load listing and verify ownership
        const lstArr = await Listing.filter({ id: listingId });
        const lst = Array.isArray(lstArr) && lstArr[0] ? lstArr[0] : null;
        if (!lst) {
          setError("Listing not found.");
          setLoading(false);
          return;
        }
        if (lst.customer && lst.customer !== user.id) {
          setError("You can only review professionals for your own listings.");
          setLoading(false);
          return;
        }
        setListing(lst);

        // Determine pro to review: URL > assignedPro > selected/shortlisted app > latest chat participant > any applicant
        let candidatePro = proParam || lst.assignedPro || null;

        if (!candidatePro) {
          // Prefer selected, then shortlisted, then any applicant
          const apps = await JobApplication.filter({ listingId }).catch(() => []);
          const selected = (apps || []).find(a => a.status === "selected");
          const shortlisted = (apps || []).find(a => a.status === "shortlisted");
          const anyApp = (apps || [])[0];
          candidatePro = selected?.professionalId || shortlisted?.professionalId || anyApp?.professionalId || null;
        }

        if (!candidatePro) {
          // Try chat messages to infer the pro
          const msgs = await ChatMessage.filter({ listingId }).catch(() => []);
          if (Array.isArray(msgs) && msgs.length) {
            // Get the most recent message and take the non-me participant
            const sorted = [...msgs].sort((a, b) => new Date(b.created_date) - new Date(a.created_date));
            const last = sorted[0];
            if (last) {
              candidatePro = last.senderId === user.id ? last.receiverId : last.senderId;
            }
          }
        }

        if (!candidatePro) {
          // No hard block: allow user to go back from UI error, but show clear message
          setError("No professional selected or associated with this listing yet. Open the professional's profile and use 'Leave Review'.");
          setLoading(false);
          return;
        }

        setProId(candidatePro);

        // Prevent duplicate review by same customer for this listing and pro
        const existing = await Review.filter({ listingId, reviewerUserId: user.id, revieweeUserId: candidatePro }).catch(() => []);
        if (Array.isArray(existing) && existing.length > 0) {
          setAlreadySubmitted(true);
        }
      } catch (e) {
        setError(e?.message || "Failed to load review page.");
      }
      setLoading(false);
    };
    load();
  }, [listingId, proParam]); // Added proParam to dependencies

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!rating) {
      setError("Please select a rating.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await Review.create({
        listingId,
        reviewerUserId: me.id,
        revieweeUserId: proId,
        rating,
        comment: comment?.trim() || "",
        public: true
      });
      // Go back to listing after submit
      window.location.href = createPageUrl(`ListingDetail?id=${listingId}`);
    } catch (e) {
      setError(e?.message || "Failed to submit review.");
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-3"></div>
          <p className="text-gray-600">Loading…</p>
        </div>
      </div>
    );
  }

  if (alreadySubmitted) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <Card className="max-w-md w-full text-center">
          <CardContent className="p-6">
            <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto mb-2" />
            <div className="font-semibold text-gray-900 mb-1">Review already submitted</div>
            <p className="text-sm text-gray-600 mb-4">Thank you for your feedback!</p>
            <Link to={createPageUrl(`ListingDetail?id=${listingId}`)}>
              <Button>Back to Listing</Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <Card className="max-w-md w-full">
          <CardContent className="p-6">
            <div className="flex items-start gap-2 text-red-700">
              <AlertTriangle className="w-5 h-5 mt-0.5" />
              <div>
                <div className="font-semibold">Unable to leave a review</div>
                <div className="text-sm">{error}</div>
              </div>
            </div>
            <div className="mt-4">
              <Button variant="outline" onClick={() => window.history.back()}>
                <ArrowLeft className="w-4 h-4 mr-2" />
                Go Back
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center gap-3 mb-6">
          <Button variant="outline" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Leave a Review</h1>
            <p className="text-gray-600">Share your experience for “{listing?.title}”.</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Rate your experience</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="flex items-center gap-2">
                {[1,2,3,4,5].map((i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setRating(i)}
                    onMouseEnter={() => setHoverRating(i)}
                    onMouseLeave={() => setHoverRating(0)}
                    className="p-1"
                    aria-label={`${i} star${i>1?"s":""}`}
                  >
                    <Star
                      className={`w-7 h-7 ${ (hoverRating || rating) >= i ? "text-yellow-500 fill-yellow-500" : "text-gray-300" }`}
                    />
                  </button>
                ))}
                <span className="ml-2 text-sm text-gray-600">{rating ? `${rating}/5` : "Select a rating"}</span>
              </div>

              <div>
                <Textarea
                  placeholder="Write a few words about the service (optional)…"
                  rows={5}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                />
                <p className="text-xs text-gray-500 mt-1">Please keep it honest and respectful.</p>
              </div>

              <div className="flex justify-end gap-2">
                <Link to={createPageUrl(`ListingDetail?id=${listingId}`)}>
                  <Button variant="outline">Cancel</Button>
                </Link>
                <Button type="submit" className="bg-blue-600 hover:bg-blue-700" disabled={submitting || !rating}>
                  {submitting ? "Submitting…" : "Submit Review"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
