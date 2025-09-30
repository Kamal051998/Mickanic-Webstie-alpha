

import React, { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { User } from "@/api/entities";
import { ChatMessage } from "@/api/entities";
import { ProApplicant } from "@/api/entities/ProApplicant"; // Import ProApplicant entity for applicant count
import { Button } from "@/components/ui/button";
import {
  Wrench,
  User as UserIcon,
  LogOut,
  RefreshCw,
  MessageCircle,
  Star,
  Bell,
  Info,
  Users // Import Users icon for applicants
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger } from
"@/components/ui/dropdown-menu";
import { ClockContext } from "@/components/utils/clock";

export default function Layout({ children, currentPageName }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const location = useLocation();
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadApplicantCount, setUnreadApplicantCount] = useState(0); // State for unread applicant count
  const snoozeUntilRef = useRef(0); // backoff on 429
  const [clockTick, setClockTick] = useState(new Date().toISOString()); // Heartbeat

  useEffect(() => {
    checkUser();
    // Re-check on navigation so new pages don't get bounced back
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, currentPageName]);

  // Global heartbeat: update every 5s for testing (change to 60000 later)
  useEffect(() => {
    setClockTick(new Date().toISOString()); // immediate
    const id = setInterval(() => {
      setClockTick(new Date().toISOString());
    }, 5000);
    return () => clearInterval(id);
  }, []);

  const checkUser = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);

      // Pages either role can open directly (not just their dashboard)
      const allowedPages = new Set([
      "PostListing",
      "MyListings",
      "JobDetail",
      "ListingDetail",
      "EditProfile",
      "Chat",
      "Messages",
      "ChatMessages", // in case your messages page is named this
      "ViewApplicants",
      "CompleteProfile",
      "ProProfile",
      "PostJob",
      "LegalTerms",
      "LegalWaiver",
      "ProWallet",
      "AdminPricing",
      "AdminLeadCharges",
      "Admin",
      // Removed "AcceptedJobs"
      "HotfixSeed", // Allow running the hotfix page directly
      "ProApplicants",
      "ProCheckout",
      "ProPaymentResult",
      "LeadAccessGate", // Allow paywall page
      "LeaveReview", // reviews flow
      "ArchivedJobs", // allow archive page
      "Notifications", // allow notifications settings page
      "About" // About & FAQ page
      ]);

      // If they have a role and aren't on CompleteProfile, route to their dashboard
      if (currentUser.mickanicRole && currentPageName !== "CompleteProfile") {
        const dashboardPage =
        currentUser.mickanicRole === "registered_mickanic" ?
        "ProDashboard" :
        "CustomerDashboard";

        const onDashboard = currentPageName === dashboardPage;
        const onAllowed = allowedPages.has(currentPageName);

        if (!onDashboard && !onAllowed) {
          const target = createPageUrl(dashboardPage);
          if (window.location.pathname + window.location.search !== target) {
            window.location.href = target;
            return;
          }
        }
      }

      // If they don’t have a role yet, push them to CompleteProfile
      if (currentUser && !currentUser.mickanicRole && currentPageName !== "CompleteProfile") {
        window.location.href = createPageUrl("CompleteProfile");
        return;
      }
    } catch {
      // Not logged in -> CompleteProfile
      if (currentPageName !== "CompleteProfile") {
        window.location.href = createPageUrl("CompleteProfile");
        return;
      }
      setUser(null);
    }
    setIsLoading(false);
  };

  // Poll unread messages and applicants count for the current user
  useEffect(() => {
    if (!user) {
      setUnreadCount(0);
      setUnreadApplicantCount(0);
      return;
    }

    let isMounted = true;
    const fetchUnread = async () => {
      // Backoff if snoozed due to 429 or network errors
      if (Date.now() < snoozeUntilRef.current) return;

      try {
        // --- Message Polling ---
        // Skip polling on chat-related pages as they have their own logic
        const isChatHeavy = ["Messages", "Chat"].includes(currentPageName);
        if (isChatHeavy) {
          if (isMounted) setUnreadCount(0);
        } else {
          // Capping at 100 is sufficient as the UI badge shows "99+".
          const unreadById = await ChatMessage.filter({ receiverId: user.id, isRead: false }, "-created_date", 100);
          let msgCount = Array.isArray(unreadById) ? unreadById.length : 0;

          if (msgCount === 0 && user.email) {
            // Fallback to email if id-based query returns nothing
            const unreadByEmail = await ChatMessage.filter({ receiverId: user.email, isRead: false }, "-created_date", 100);
            msgCount = Array.isArray(unreadByEmail) ? unreadByEmail.length : 0;
          }
          if (isMounted) setUnreadCount(msgCount);
        }

        // --- Applicant Polling (only for customers) ---
        if (user.mickanicRole === "customer") {
          // Skip polling on applicant-related pages as they show direct counts
          const isApplicantHeavy = ["ViewApplicants", "JobDetail"].includes(currentPageName);
          if (isApplicantHeavy) {
            if (isMounted) setUnreadApplicantCount(0);
          } else {
            // Fetch unviewed applicants for jobs owned by the current user (customer)
            // Assuming ProApplicant entity has jobOwnerId and isOwnerViewed fields
            const newApplicants = await ProApplicant.filter({ jobOwnerId: user.id, isOwnerViewed: false }, "-created_date", 100);
            const applicantCount = Array.isArray(newApplicants) ? newApplicants.length : 0;
            if (isMounted) setUnreadApplicantCount(applicantCount);
          }
        } else {
          if (isMounted) setUnreadApplicantCount(0); // Not a customer, no applicant count
        }

      } catch (error) {
        console.error("Failed to fetch unread counts:", error);

        // Handle generic Network Errors in addition to 429s.
        const errorMsg = (error?.message || "").toLowerCase();
        const isRateLimitOrNetworkError =
        error?.response?.status === 429 ||
        errorMsg.includes("429") ||
        errorMsg.includes("rate limit") ||
        errorMsg.includes("network error");

        if (isRateLimitOrNetworkError) {
          // Snooze for 3 mins on rate limit, 1 min on other network issues.
          snoozeUntilRef.current = Date.now() + (errorMsg.includes("429") ? 180_000 : 60_000);
        }

        if (isMounted) {
          setUnreadCount((prev) => prev); // keep last known message count on error
          setUnreadApplicantCount((prev) => prev); // keep last known applicant count on error
        }
      }
    };

    fetchUnread(); // Initial fetch
    const interval = setInterval(fetchUnread, 60000); // Poll every 60 seconds
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [user, currentPageName]); // Dependency on user and currentPageName

  const handleLogout = async () => {
    await User.logout();
    window.location.href = createPageUrl("CompleteProfile");
  };

  const handleSwitchAccountType = async () => {
    if (!user) return;
    try {
      await User.updateMyUserData({ mickanicRole: null });
      window.location.href = createPageUrl("CompleteProfile");
    } catch (error) {
      console.error("Failed to switch account type:", error);
      window.location.href = createPageUrl("CompleteProfile");
    }
  };

  if (isLoading) {
    return (
      <ClockContext.Provider value={{ clockTick }}>
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
          <div className="text-center">
            <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
            <p className="text-gray-600">Loading Mickanic...</p>
          </div>
          {/* Debug tick */}
          <div className="fixed bottom-1 right-2 text-[10px] text-gray-400 select-none">{clockTick}</div>
        </div>
      </ClockContext.Provider>);

  }

  // CompleteProfile has no header
  if (currentPageName === "CompleteProfile") {
    return (
      <ClockContext.Provider value={{ clockTick }}>
        <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
          <style>{`
            :root {
              --primary: 59 130 246;
              --primary-foreground: 255 255 255;
              --secondary: 249 115 22;
              --secondary-foreground: 255 255 255;
            }
          `}</style>
          <main className="flex-1">{children}</main>
          {/* Debug tick */}
          <div className="fixed bottom-1 right-2 text-[10px] text-gray-400 select-none">{clockTick}</div>
        </div>
      </ClockContext.Provider>);

  }

  return (
    <ClockContext.Provider value={{ clockTick }}>
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
        <style>{`
          :root {
            --primary: 59 130 246;
            --primary-foreground: 255 255 255;
            --secondary: 249 115 22;
            --secondary-foreground: 255 255 255;
          }
        `}</style>

        {user && user.mickanicRole &&
        <header className="bg-black text-white border-b border-black sticky top-0 z-50">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex items-center justify-between h-16">
                <Link
                to={createPageUrl(
                  user.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard"
                )}
                className="flex items-center gap-3">
                  <img
                  src="https://qtrypzzcjebvfcihiynt.supabase.co/storage/v1/object/public/base44-prod/public/a2e321d53_MICKANICAUTOMOTIVECONTRACTORSBGBLACK1.png"
                  alt="Mickanic Logo"
                  className="h-8 w-auto" />
                  <div className="border-l border-gray-600 h-6"></div>
                  <span className="text-xs font-light tracking-widest uppercase block">
                    Automotive<br />Contractors
                  </span>
                </Link>

                <div className="flex items-center gap-4">
                  {/* Messages in top bar with unread badge */}
                  <Link to={createPageUrl("Messages")}>
                    <div className="relative">
                      {/* Desktop/larger screens: labeled button */}
                      <Button
                      variant="outline"
                      size="sm"
                      className="hidden sm:inline-flex bg-black text-white border border-white hover:bg-black/80">

                        <MessageCircle className="w-4 h-4 mr-2" />
                        Messages
                      </Button>
                      {/* Mobile: icon-only button */}
                      <Button
                      variant="outline"
                      size="icon"
                      className="inline-flex sm:hidden bg-black text-white border border-white hover:bg-black/80">

                        <MessageCircle className="w-4 h-4" />
                      </Button>
                      {unreadCount > 0 &&
                    <span className="bg-blue-600 text-[10px] px-1.5 text-lg font-semibold absolute -top-2 -right-2 flex items-center justify-center h-5 min-w-[1.25rem] rounded-full">
                          {unreadCount > 99 ? "99+" : unreadCount}
                        </span>
                    }
                    </div>
                  </Link>

                  {/* Applicants in top bar with unread badge (only for customers) */}
                  {user.mickanicRole === "customer" &&
                <Link to={createPageUrl("ViewApplicants")}>
                      <div className="relative">
                        {/* Desktop/larger screens: labeled button */}
                        <Button
                      variant="outline"
                      size="sm"
                      className="hidden sm:inline-flex bg-black text-white border border-white hover:bg-black/80">

                          <Users className="w-4 h-4 mr-2" />
                          Applicants
                        </Button>
                        {/* Mobile: icon-only button */}
                        <Button
                      variant="outline"
                      size="icon"
                      className="inline-flex sm:hidden bg-black text-white border border-white hover:bg-black/80">

                          <Users className="w-4 h-4" />
                        </Button>
                        {unreadApplicantCount > 0 &&
                    <span className="absolute -top-2 -right-2 flex items-center justify-center h-5 min-w-[1.25rem] px-1.5 rounded-full bg-blue-600 text-slate-50 text-[10px] font-semibold">
                            {unreadApplicantCount > 99 ? "99+" : unreadApplicantCount}
                          </span>
                    }
                      </div>
                    </Link>
                }

                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                      variant="ghost"
                      size="sm"
                      className="flex items-center gap-2 bg-black text-white border border-white hover:bg-black/80">

                        <UserIcon className="w-4 h-4" />
                        <span className="hidden sm:inline">{user.firstName}</span>
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-56">
                      <DropdownMenuLabel>
                        <p className="font-medium">
                          {user.firstName} {user.lastName}
                        </p>
                        <p className="text-sm text-gray-500 font-normal">{user.email}</p>
                        <p className="text-xs text-gray-400 mt-1">
                          {user.mickanicRole === "registered_mickanic" ? "Registered Mickanic" : "Customer"}
                        </p>
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />

                      {user.mickanicRole === "registered_mickanic" &&
                    <>
                          <Link to={createPageUrl("ProWallet")}>
                            <DropdownMenuItem>Wallet</DropdownMenuItem>
                          </Link>
                          <Link to={createPageUrl("ArchivedJobs")}>
                            <DropdownMenuItem>Archived Jobs</DropdownMenuItem>
                          </Link>
                          <DropdownMenuSeparator />
                        </>
                    }
                      {user.role === "admin" &&
                    <>
                          <Link to={createPageUrl("Admin")}>
                            <DropdownMenuItem>Admin</DropdownMenuItem>
                          </Link>
                          <Link to={createPageUrl("AdminLeadCharges")}>
                            <DropdownMenuItem>Lead Charges</DropdownMenuItem>
                          </Link>
                          <DropdownMenuSeparator />
                        </>
                    }
                      <Link to={createPageUrl("EditProfile")}>
                        <DropdownMenuItem>
                          <UserIcon className="w-4 h-4 mr-2" />
                          Edit Profile
                        </DropdownMenuItem>
                      </Link>
                      {/* Notifications menu entry */}
                      <Link to={createPageUrl("Notifications")}>
                        <DropdownMenuItem>
                          <Bell className="w-4 h-4 mr-2" />
                          Notifications
                        </DropdownMenuItem>
                      </Link>
                      {/* Removed "View Reviews" entry from here as per instruction */}
                      {/* About & FAQ entry */}
                      <Link to={createPageUrl("About")}>
                        <DropdownMenuItem>
                          <Info className="w-4 h-4 mr-2" />
                          About & FAQ
                        </DropdownMenuItem>
                      </Link>
                      <DropdownMenuItem onClick={handleSwitchAccountType}>
                        <UserIcon className="w-4 h-4 mr-2" />
                        Switch Account Type
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={handleLogout}>
                        <LogOut className="w-4 h-4 mr-2" />
                        Sign Out
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
            </div>
          </header>
        }

        <main className="flex-1">{children}</main>
        {/* Tiny debug label to see ClockTick moving */}
        <div className="fixed bottom-1 right-2 text-[10px] text-gray-400 select-none">{clockTick}</div>
      </div>
    </ClockContext.Provider>);

}

