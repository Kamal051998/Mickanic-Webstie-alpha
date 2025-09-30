
import React, { useEffect, useState } from "react";
import { User } from "@/api/entities";
import { ChatMessage } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { JobApplication } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { MessageCircle, ArrowLeft, Calendar, ChevronRight, Lock, Eye, MapPin } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatElapsed } from "@/components/utils/time";
import { useClockTick } from "@/components/utils/clock";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function Messages() {
  const { clockTick } = useClockTick();
  const [me, setMe] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileConv, setProfileConv] = useState(null);

  useEffect(() => {loadConversations();}, []);

  const loadConversations = async () => {
    setLoading(true);
    try {
      const user = await User.me();
      setMe(user);

      const meKeys = [user.id, user.email].filter(Boolean);

      const RECENT_MESSAGES_LIMIT_PER_QUERY = 100;
      let rawAll = [];
      try {
        const sentByIdPromise = ChatMessage.filter({ senderId: user.id }, "-created_date", RECENT_MESSAGES_LIMIT_PER_QUERY);
        const receivedByIdPromise = ChatMessage.filter({ receiverId: user.id }, "-created_date", RECENT_MESSAGES_LIMIT_PER_QUERY);
        const [sent, received] = await Promise.all([sentByIdPromise, receivedByIdPromise]);

        let combined = [...(Array.isArray(sent) ? sent : []), ...(Array.isArray(received) ? received : [])];

        if (combined.length === 0 && user.email) {
          const sentByEmailPromise = ChatMessage.filter({ senderId: user.email }, "-created_date", RECENT_MESSAGES_LIMIT_PER_QUERY);
          const receivedByEmailPromise = ChatMessage.filter({ receiverId: user.email }, "-created_date", RECENT_MESSAGES_LIMIT_PER_QUERY);
          const [sent2, received2] = await Promise.all([sentByEmailPromise, receivedByEmailPromise]);
          combined = [...(Array.isArray(sent2) ? sent2 : []), ...(Array.isArray(received2) ? received2 : [])];
        }
        rawAll = combined;
      } catch (e) {
        console.error("Error fetching recent chat messages:", e);
        rawAll = [];
      }

      const byId = new Map();
      rawAll.forEach((m) => {if (m && m.id) byId.set(m.id, m);});
      const all = [...byId.values()].sort((a, b) =>
      new Date(b.created_date || b.createdAt || 0) - new Date(a.created_date || a.createdAt || 0)
      );

      const convMap = new Map();
      for (const m of all) {
        const isMine = meKeys.includes(m.senderId);
        const otherKey = isMine ? m.receiverId : m.senderId;
        const fallbackKey = `${m.listingId || 'no-listing'}__${otherKey}`;
        const key = m.threadId || fallbackKey;
        if (!convMap.has(key)) convMap.set(key, { threadId: m.threadId || null, listingId: m.listingId, otherUserId: otherKey, last: m });
      }
      const convs = [...convMap.values()];

      const unreadByKey = new Map();
      let allReceivedUnread = [];
      try {
        const byIdUnread = await ChatMessage.filter({ receiverId: user.id, isRead: false }, "-created_date", 500);
        allReceivedUnread = Array.isArray(byIdUnread) ? byIdUnread : [];
        if (allReceivedUnread.length === 0 && user.email) {
          const byEmailUnread = await ChatMessage.filter({ receiverId: user.email, isRead: false }, "-created_date", 500);
          allReceivedUnread = Array.isArray(byEmailUnread) ? byEmailUnread : [];
        }
      } catch (e) {
        console.error("Error fetching unread chat messages:", e);
      }

      allReceivedUnread.
      forEach((m) => {
        const k = m.threadId || `${m.listingId || 'no-listing'}__${m.senderId}`;
        unreadByKey.set(k, (unreadByKey.get(k) || 0) + 1);
      });

      const listingIds = [...new Set(convs.map((c) => c.listingId).filter(Boolean))];
      const userIdsOrEmails = [...new Set(convs.map((c) => c.otherUserId).filter(Boolean))];
      const userIds = userIdsOrEmails.filter((k) => k && !String(k).includes('@'));
      const userEmails = userIdsOrEmails.filter((k) => k && String(k).includes('@'));

      const [
      listingsData,
      usersByIdData,
      usersByEmailData,
      profilesData,
      shortlistedAppsData,
      paidChargesData] =
      await Promise.all([
      listingIds.length > 0 ? Listing.filter({ id: listingIds }).catch(() => []) : Promise.resolve([]),
      userIds.length > 0 ? User.filter({ id: userIds }).catch(() => []) : Promise.resolve([]),
      userEmails.length > 0 ? User.filter({ email: userEmails }).catch(() => []) : Promise.resolve([]),
      userIds.length > 0 ? ProfessionalProfile.filter({ userId: userIds }).catch(() => []) : Promise.resolve([]),
      user.mickanicRole === "registered_mickanic" ? JobApplication.filter({ professionalId: user.id, status: "shortlisted" }).catch(() => []) : Promise.resolve([]),
      user.mickanicRole === "registered_mickanic" ? LeadCharge.filter({ proId: user.id, status: "paid" }).catch(() => []) : Promise.resolve([])]
      ).catch((err) => {
        console.error("Batch data fetch failed:", err);
        // Return empty arrays on failure to prevent crash for individual promises
        return [[], [], [], [], [], []];
      });

      const listingMap = new Map((Array.isArray(listingsData) ? listingsData : []).map((l) => [l.id, l]));

      const userMap = new Map();
      (Array.isArray(usersByIdData) ? usersByIdData : []).forEach((u) => {if (u?.id) userMap.set(u.id, u);});
      (Array.isArray(usersByEmailData) ? usersByEmailData : []).forEach((u) => {if (u?.email) userMap.set(u.email, u);});

      const profileMap = new Map();
      (Array.isArray(profilesData) ? profilesData : []).forEach((p) => {
        if (p.userId) profileMap.set(p.userId, p);
      });

      const shortlistSet = new Set((Array.isArray(shortlistedAppsData) ? shortlistedAppsData : []).map((a) => a.listingId).filter(Boolean));
      const paidSet = new Set((Array.isArray(paidChargesData) ? paidChargesData : []).map((c) => c.listingId).filter(Boolean));

      const blurLockedListings = new Set([...shortlistSet].filter((id) => !paidSet.has(id)));

      const hydrated = convs.map((c) => {
        const inferredOther =
        c.otherUserId ||
        (() => {
          const last = c.last;
          if (!last) return null;
          const mine = meKeys.includes(last.senderId);
          return mine ? last.receiverId : last.senderId;
        })();
        const k = c.threadId || `${c.listingId || 'no-listing'}__${inferredOther || 'unknown'}`;
        const otherUserInfo = inferredOther ? userMap.get(inferredOther) : null;

        return {
          key: k,
          threadId: c.threadId || null,
          listing: c.listingId ? listingMap.get(c.listingId) || null : null,
          listingId: c.listingId || null,
          other: otherUserInfo || null,
          otherUserId: inferredOther || null,
          profile: otherUserInfo ? profileMap.get(otherUserInfo.id) || null : null,
          lastMessage: c.last,
          unreadCount: unreadByKey.get(k) || 0,
          blurLocked: user.mickanicRole === "registered_mickanic" && c.listingId ? blurLockedListings.has(c.listingId) : false
        };
      });

      setConversations(hydrated);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>);

  }

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Button variant="outline" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="w-4 h-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Messages</h1>
            <p className="text-gray-600">All your conversations in one place</p>
          </div>
        </div>

        {conversations.length === 0 ?
        <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5" />
                No Messages Yet
              </CardTitle>
            </CardHeader>
            <CardContent className="text-gray-600">
              Start a conversation from a job details page or when a job is accepted.
            </CardContent>
          </Card> :

        <div className="space-y-3">
            {conversations.map((c) => {
            const listingId = c.listingId;
            const otherId = c.otherUserId;

            const chatHref = c.threadId ?
            `/Chat?threadId=${c.threadId}` :
            listingId ?
            `/Chat?listingId=${listingId}${otherId ? `&professionalId=${otherId}` : ""}` :
            otherId ? `/Chat?professionalId=${encodeURIComponent(otherId)}` : null;

            const rowHref = c.blurLocked && listingId ?
            `/LeadAccessGate?listingId=${listingId}` :
            chatHref;

            return rowHref ?
            <Link to={rowHref} key={c.key} className="block">
                  <Card className="hover:bg-gray-50 transition-colors">
                    <CardContent className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <Avatar className="h-12 w-12 border">
                          <AvatarImage
                        src={c.profile?.logoUrl || c.other?.profilePicture}
                        alt={c.profile?.companyName || c.other?.firstName || "U"} />

                          <AvatarFallback>
                            {(c.profile?.companyName ||
                        [c.other?.firstName, c.other?.lastName].filter(Boolean).join(" ") || (
                        typeof c.other?.email === "string" ? c.other.email.split("@")[0] : "U")).
                        charAt(0)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <div className="font-semibold text-gray-900">
                            {c.listing?.title || "Conversation"}
                          </div>
                          <div className="text-sm text-gray-600">
                            {c.profile?.companyName ||
                        [c.other?.firstName, c.other?.lastName].filter(Boolean).join(" ").trim() ||
                        c.other?.full_name || (
                        typeof c.other?.email === "string" ? c.other.email.split("@")[0] : "—")}
                          </div>
                          <div className="text-xs text-gray-500 flex items-center gap-1 mt-1">
                            <Calendar className="w-3 h-3" />
                            {formatElapsed(c.lastMessage?.created_date || c.lastMessage?.createdAt, clockTick)}
                          </div>

                          <div className={`relative mt-1 ${c.blurLocked ? "select-none" : ""}`}>
                            <div className={`text-sm text-gray-700 line-clamp-1 ${c.blurLocked ? "blur-sm" : ""}`}>
                              {c.lastMessage?.message}
                            </div>
                            {c.blurLocked &&
                        <div className="absolute inset-0 flex items-center justify-center">
                                <Button
                            size="sm"
                            variant="outline"
                            className="pointer-events-none bg-amber-100/90 border-amber-300 text-amber-800 hover:bg-amber-100 hover:text-amber-900 shadow-sm">

                                  <Lock className="w-3.5 h-3.5 mr-1" />
                                  Unlock to view
                                </Button>
                              </div>
                        }
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {c.other &&
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setProfileConv(c);
                        setProfileOpen(true);
                      }}>

                            <Eye className="w-4 h-4 mr-1" />
                            Profile
                          </Button>
                    }
                        {c.unreadCount > 0 &&
                    <span
                      aria-label={`${c.unreadCount} unread message${c.unreadCount > 1 ? "s" : ""}`} className="bg-sky-400 text-slate-50 px-1 font-semibold inline-flex items-center justify-center h-5 min-w-[1.1rem] rounded-full">


                            {c.unreadCount > 99 ? "99+" : c.unreadCount}
                          </span>
                    }
                        <ChevronRight className="w-5 h-5 text-gray-400" />
                      </div>
                    </CardContent>
                  </Card>
                </Link> :

            <Card key={c.key}>
                  <CardContent className="p-4 text-gray-600">
                    Conversation missing participant – can’t open.
                  </CardContent>
                </Card>;

          })}
          </div>
        }
      </div>

      <Dialog open={profileOpen} onOpenChange={setProfileOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Profile</DialogTitle>
            <DialogDescription>Details about the person you’re chatting with</DialogDescription>
          </DialogHeader>

          {profileConv &&
          <div className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar className="h-12 w-12">
                  <AvatarImage
                  src={profileConv.profile?.logoUrl || profileConv.other?.profilePicture}
                  alt={profileConv.profile?.companyName || profileConv.other?.firstName || "User"} />

                  <AvatarFallback>
                    {(profileConv.profile?.companyName || profileConv.other?.firstName || "U").charAt(0)}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <div className="font-semibold text-gray-900">
                    {profileConv.profile?.companyName ||
                  `${profileConv.other?.firstName || ""} ${profileConv.other?.lastName || ""}`.trim() ||
                  "User"}
                  </div>
                  {(profileConv.profile?.location || profileConv.other?.city) &&
                <div className="text-sm text-gray-600 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {profileConv.profile?.location || profileConv.other?.city}
                    </div>
                }
                  {typeof profileConv.profile?.yearsExperience === "number" &&
                <div className="text-xs text-gray-500">
                      {profileConv.profile.yearsExperience} years experience
                    </div>
                }
                </div>
              </div>

              {profileConv.profile?.description &&
            <p className="text-sm text-gray-700">{profileConv.profile.description}</p>
            }

              {Array.isArray(profileConv.profile?.workPhotos) && profileConv.profile.workPhotos.length > 0 &&
            <div>
                  <div className="text-sm font-medium mb-2">Recent work</div>
                  <div className="grid grid-cols-3 gap-2">
                    {profileConv.profile.workPhotos.slice(0, 6).map((url, idx) =>
                <img key={idx} src={url} alt={`Work ${idx + 1}`} className="w-full h-20 object-cover rounded border" />
                )}
                  </div>
                </div>
            }

              <div className="flex flex-wrap gap-2">
                {profileConv.otherUserId &&
              <Link
                to={
                profileConv.listingId ?
                createPageUrl(`ProProfile?userId=${encodeURIComponent(profileConv.otherUserId)}&listingId=${profileConv.listingId}`) :
                createPageUrl(`ProProfile?userId=${encodeURIComponent(profileConv.otherUserId)}`)
                }
                onClick={() => setProfileOpen(false)}>

                    <Button variant="outline" size="sm">View Full Profile</Button>
                  </Link>
              }
                {(() => {
                const listingId = profileConv.listingId;
                const otherId = profileConv.otherUserId;
                const chatHref = profileConv.threadId ?
                `/Chat?threadId=${profileConv.threadId}` :
                listingId ?
                `/Chat?listingId=${listingId}${otherId ? `&professionalId=${otherId}` : ""}` :
                otherId ? `/Chat?professionalId=${encodeURIComponent(otherId)}` : null;
                return chatHref ?
                <Link to={chatHref} onClick={() => setProfileOpen(false)}>
                      <Button size="sm">Open Chat</Button>
                    </Link> :
                null;
              })()}
                {profileConv.blurLocked && profileConv.listingId &&
              <Link to={createPageUrl(`LeadAccessGate?listingId=${profileConv.listingId}`)} onClick={() => setProfileOpen(false)}>
                    <Button variant="secondary" size="sm">Unlock Lead</Button>
                  </Link>
              }
              </div>
            </div>
          }
        </DialogContent>
      </Dialog>
    </div>);

}