
import React, { useState, useEffect, useRef } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ServiceCategory } from "@/api/entities";
import { JobApplication } from "@/api/entities";
import { JobInterest } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { LeadCharge } from "@/api/entities";
import { ArchivedShortlist } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue } from
"@/components/ui/select";
import {
  Search,
  MapPin,
  Calendar,
  DollarSign,
  Filter,
  CheckCircle,
  MessageCircle,
  Navigation,
  AlertTriangle,
  Archive } from
"lucide-react";
import { format } from "date-fns";
import { formatElapsed } from "@/components/utils/time";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";
import { getCache, setCache } from "@/components/utils/cache";
import { getLeadFeeForListing } from "@/components/services/LeadFeeService";
import { getActivePromoForPro } from "@/components/services/PromoService";
import { geocode } from "@/api/functions";

export default function ProDashboard() {
  const [user, setUser] = useState(null);

  // All open listings (used for the "Available Jobs" list)
  const [listings, setListings] = useState([]);

  // NEW: Only shortlisted jobs for this pro (replaces "accepted jobs" section)
  const [shortlistedListingIds, setShortlistedListingIds] = useState([]);
  const [shortlistedJobs, setShortlistedJobs] = useState([]);

  const [archivedListingIds, setArchivedListingIds] = useState([]);

  const [categories, setCategories] = useState([]);
  const [filteredListings, setFilteredListings] = useState([]);
  const [userSpecialties, setUserSpecialties] = useState([]);
  const [missingSpecialties, setMissingSpecialties] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const listingsSnoozeUntilRef = useRef(0);
  const [myCoords, setMyCoords] = useState(null);
  const [distances, setDistances] = useState({});
  const [rateLimited, setRateLimited] = useState(false);

  // NEW: cache of lead prices keyed by listingId
  const [leadPrices, setLeadPrices] = useState({});

  const [paidListings, setPaidListings] = useState({});
  const [appliedListingIds, setAppliedListingIds] = useState({});

  const [feeMap, setFeeMap] = useState({});

  useEffect(() => {
    loadDashboard();
  }, []);

  // NEW: refresh user credits on focus/visibility to reflect deductions after checkout
  useEffect(() => {
    const refreshUserCredits = async () => {
      const me = await User.me().catch(() => null);
      if (me && typeof me.leadCreditCents !== "undefined") {
        // Merge to preserve any local fields we rely on
        setUser((prev) => ({ ...(prev || {}), ...me }));
      }
    };
    const onFocus = () => refreshUserCredits();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshUserCredits();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  // Suppress noisy lead price fetch errors (safe to remove later)
  useEffect(() => {
    const original = console.error;
    console.error = function (...args) {
      try {
        const first = args?.[0] ? String(args[0]).toLowerCase() : "";
        if (first.includes("error fetching lead price")) {
          return; // swallow specific noisy error
        }
      } catch (e) {
        // Fallback in case string conversion fails
        if (typeof args[0] === 'string' && args[0].toLowerCase().includes("error fetching lead price")) {
          return;
        }
      }
      return original.apply(console, args);
    };
    return () => {
      console.error = original;
    };
  }, []);

  useEffect(() => {
    filterListings();
  }, [listings, userSpecialties]);

  // Helper: geocode a text query with caching (now via backend function)
  const geocodeQuery = async (query, cacheKey, ttlMs = 24 * 60 * 60 * 1000) => {
    if (!query) return null;
    const cached = getCache(cacheKey);
    if (cached && typeof cached.lat === "number" && typeof cached.lng === "number") {
      return cached;
    }
    if (Date.now() < listingsSnoozeUntilRef.current) return null;

    try {
      const { data } = await geocode({ q: query });
      if (data && data.ok && typeof data.lat === "number" && typeof data.lng === "number") {
        const coords = { lat: data.lat, lng: data.lng };
        setCache(cacheKey, coords, ttlMs);
        return coords;
      } else {
        // Soft backoff on repeated failures to reduce pressure
        listingsSnoozeUntilRef.current = Date.now() + 60_000;
        return null;
      }
    } catch (e) {
      console.error(`Error geocoding query "${query}":`, e);
      // Backoff on any fetch error
      listingsSnoozeUntilRef.current = Date.now() + 60_000;
      return null;
    }
  };

  // FIX: robust haversine that supports both lng and lon keys
  const haversineKm = (a, b) => {
    if (!a || !b) return null;
    const toRad = (v) => v * Math.PI / 180;

    const aLng = typeof a.lng === "number" ? a.lng : typeof a.lon === "number" ? a.lon : null;
    const bLng = typeof b.lng === "number" ? b.lng : typeof b.lon === "number" ? b.lon : null;
    if (aLng == null || bLng == null || typeof a.lat !== "number" || typeof b.lat !== "number") return null;

    const R = 6371;
    const dLat = toRad(b.lat - a.lat);
    const dLon = toRad(bLng - aLng);
    const lat1 = toRad(a.lat);
    const lat2 = toRad(b.lat);
    const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  };

  // Build a best-effort location query string from a listing
  const listingLocationQuery = (l) => {
    if (!l) return "";
    if (l.location) return l.location;
    const parts = [l.postalCode, l.city, l.province, l.country].filter(Boolean);
    return parts.join(", ");
  };

  // Helper: fetch multiple listings by id with cache + 429 backoff + low concurrency
  const fetchListingsByIds = async (ids) => {
    if (!Array.isArray(ids) || ids.length === 0) return [];
    if (Date.now() < listingsSnoozeUntilRef.current) return [];

    const out = [];
    const missing = [];
    const TTL = 5 * 60 * 1000;

    ids.forEach((id) => {
      const cached = getCache(`listing_${id}`);
      if (cached) out.push(cached);else
      missing.push(id);
    });

    // NEW: hard cap per run to avoid 429s on large shortlists
    const MAX_PER_RUN = 8;
    let processed = 0;

    for (const id of missing) {
      if (Date.now() < listingsSnoozeUntilRef.current) {
        break;
      }
      if (processed >= MAX_PER_RUN) {
        break;
      }
      try {
        const arr = await Listing.filter({ id });
        const rec = Array.isArray(arr) && arr[0] ? arr[0] : null;
        if (rec) {
          out.push(rec);
          setCache(`listing_${id}`, rec, TTL);
        }
        processed += 1;
      } catch (e) {
        const msg = e && (e.message || e.toString()) || "";
        const status = e?.response?.status;
        if (status === 429 || /429|rate limit/i.test(msg)) {
          // NEW: snooze longer to reduce pressure
          listingsSnoozeUntilRef.current = Date.now() + 180_000; // 3 minutes
          setRateLimited(true);
          break;
        }
        console.error(`Error fetching listing ${id}:`, e);
      }
    }
    return out;
  };

  const loadDashboard = async () => {
    try {
      setRateLimited(false); // Reset rate limit flag at the start of a new load
      const currentUser = await User.me();
      setUser(currentUser);

      // NEW: load archived shortlist ids for this pro (id then fallback to email)
      let archived = [];
      try {
        const byId = await ArchivedShortlist.filter({ proId: currentUser.id }).catch(() => []);
        archived = Array.isArray(byId) ? byId : [];
        if (archived.length === 0 && currentUser.email) {
          const byEmail = await ArchivedShortlist.filter({ proId: currentUser.email }).catch(() => []);
          archived = Array.isArray(byEmail) ? byEmail : [];
        }
      } catch (e) {
        console.warn("Could not fetch archived shortlists:", e);
      }
      const archivedIds = [...new Set((archived || []).map((r) => r.listingId).filter(Boolean))];
      setArchivedListingIds(archivedIds);


      // Load open listings (for "Available Jobs")
      const OPEN_LISTINGS_CACHE_KEY = "open_listings_v1";
      const OPEN_TTL = 5 * 60 * 1000; // was 2 minutes -> increase to 5 minutes
      let openListings = [];
      const cachedOpen = getCache(OPEN_LISTINGS_CACHE_KEY);

      if (Date.now() < listingsSnoozeUntilRef.current) {
        openListings = Array.isArray(cachedOpen) ? cachedOpen : [];
      } else {
        try {
          const freshListings = await Listing.filter({ status: "open" }, "-created_date");

          if (Array.isArray(freshListings)) {
            openListings = freshListings;
            // Only update cache if the new data isn't empty. This avoids a temporary API glitch
            // that returns [] from wiping a good, existing cache.
            if (freshListings.length > 0) {
              setCache(OPEN_LISTINGS_CACHE_KEY, freshListings, OPEN_TTL);
            }
          } else {
            // API returned something invalid (not an array), so fall back to cache.
            openListings = Array.isArray(cachedOpen) ? cachedOpen : [];
          }
        } catch (e) {
          // On ANY fetch error, fall back to cached data to prevent a blank screen.
          openListings = Array.isArray(cachedOpen) ? cachedOpen : [];

          const msg = e && (e.message || e.toString()) || "";
          const status = e?.response?.status;
          if (status === 429 || /429|rate limit/i.test(msg)) {
            listingsSnoozeUntilRef.current = Date.now() + 180_000; // 3 minutes
            setRateLimited(true);
          }
        }
      }

      // A final fallback: If the API successfully returned an empty list, but we have a valid
      // cache, prefer the cached list. This makes the UI more stable during temporary issues.
      if ((!openListings || openListings.length === 0) && Array.isArray(cachedOpen) && cachedOpen.length > 0) {
        openListings = cachedOpen;
      }

      setListings(Array.isArray(openListings) ? openListings : []);

      // Load shortlisted jobs for this pro with minimal API calls + caching
      const shortlistIdsCacheKey = `shortlist_ids_${currentUser.id}`;
      const cachedShortIds = getCache(shortlistIdsCacheKey);

      // Source A: JobInterest (fetch by user.id; fallback to email only if empty)
      let interestsAll = [];
      try {
        const byId = await JobInterest.filter({ proId: currentUser.id }).catch(() => []);
        interestsAll = Array.isArray(byId) ? byId : [];
        if (interestsAll.length === 0 && currentUser.email) {
          const byEmail = await JobInterest.filter({ proId: currentUser.email }).catch(() => []);
          interestsAll = Array.isArray(byEmail) ? byEmail : [];
        }
      } catch (e) {
        const msg = e && (e.message || e.toString()) || "";
        const status = e?.response?.status;
        if (status === 429 || /429|rate limit/i.test(msg)) {
          listingsSnoozeUntilRef.current = Date.now() + 60000;
          setRateLimited(true); // Indicate rate limit
        } else {
          console.error("JobInterest fetch failed:", e);
        }
      }
      const interestsFiltered = (Array.isArray(interestsAll) ? interestsAll : []).filter(
        (i) => i && (i.status === "shortlisted" || i.status === "won")
      );

      // Source B: JobApplication (fetch by professionalId; fallback to email only if empty)
      let appsAll = [];
      try {
        const byId = await JobApplication.filter({ professionalId: currentUser.id }).catch(() => []);
        appsAll = Array.isArray(byId) ? byId : [];
        if (appsAll.length === 0 && currentUser.email) {
          const byEmail = await JobApplication.filter({ professionalId: currentUser.email }).catch(() => []);
          appsAll = Array.isArray(byEmail) ? byEmail : [];
        }
      } catch (e) {
        const msg = e && (e.message || e.toString()) || "";
        const status = e?.response?.status;
        if (status === 429 || /429|rate limit/i.test(msg)) {
          listingsSnoozeUntilRef.current = Date.now() + 60000;
          setRateLimited(true); // Indicate rate limit
        } else {
          console.error("JobApplication fetch failed:", e);
        }
      }
      // NEW: Map all applied listings for this pro (any status)
      const appliedMap = {};
      (Array.isArray(appsAll) ? appsAll : []).forEach((a) => {
        if (a && a.listingId) appliedMap[a.listingId] = true;
      });
      setAppliedListingIds(appliedMap);

      const appsFiltered = (Array.isArray(appsAll) ? appsAll : []).filter(
        (a) => a && (a.status === "shortlisted" || a.status === "selected" || a.status === "accepted")
      );

      // Combine listing IDs from both sources
      let shortIds = [
      ...new Set([
      ...interestsFiltered.map((i) => i && i.listingId).filter(Boolean),
      ...appsFiltered.map((a) => a && a.listingId).filter(Boolean)]
      )];


      // Keep shortlisted visible if checkout was started or completed:
      try {
        let charges = await LeadCharge.filter({ proId: currentUser.id }).catch(() => []);
        if ((!charges || charges.length === 0) && currentUser.email) {
          const byEmail = await LeadCharge.filter({ proId: currentUser.email }).catch(() => []);
          charges = Array.isArray(byEmail) ? byEmail : [];
        }
        // NEW: include 'paid' as well so credit/unlocks appear immediately
        const keepStatuses = new Set(["pending", "failed", "paid"]);
        const chargeIds = (Array.isArray(charges) ? charges : []).
        filter((c) => keepStatuses.has(c.status)).
        map((c) => c.listingId).
        filter(Boolean);
        if (chargeIds.length > 0) {
          shortIds = [...new Set([...(shortIds || []), ...chargeIds])];
        }
      } catch (e) {
        console.warn("Could not fetch LeadCharges for shortlist boost:", e);
      }

      // NEW: remove archived from shortlist
      if (archivedIds.length > 0) {
        const blocked = new Set(archivedIds);
        shortIds = shortIds.filter((id) => !blocked.has(id));
      }

      // Cache-aware handling
      if ((!Array.isArray(shortIds) || shortIds.length === 0) && Array.isArray(cachedShortIds)) {
        shortIds = cachedShortIds;
      } else if (Array.isArray(shortIds)) {
        setCache(shortlistIdsCacheKey, shortIds, 2 * 60 * 1000); // cache for 2 minutes
      }

      setShortlistedListingIds(shortIds);

      // NEW: hydrate from already loaded open listings as a fallback to avoid empty UI when rate-limited
      const fromOpen = (Array.isArray(openListings) ? openListings : []).filter((l) => (shortIds || []).includes(l.id));

      const fetchedShortlisted = await fetchListingsByIds(shortIds);
      // Merge and dedupe by id, prefer fetched details over open snapshot
      const mapById = new Map();
      (fromOpen || []).forEach((l) => {if (l?.id) mapById.set(l.id, l);});
      (Array.isArray(fetchedShortlisted) ? fetchedShortlisted : []).forEach((l) => {if (l?.id) mapById.set(l.id, l);});

      const combinedShortlisted = Array.from(mapById.values());
      setShortlistedJobs(combinedShortlisted);

      // Categories (for badges)
      const serviceCategories = await fetchServiceCategories();
      setCategories(serviceCategories);

      // Load pro specialties (mandatory filter for Available Jobs)
      const profCacheKey = `prof_${currentUser.id}`;
      let profile = getCache(profCacheKey);
      if (!profile) {
        const profArr = await ProfessionalProfile.filter({ userId: currentUser.id }).catch(() => []);
        profile = Array.isArray(profArr) && profArr[0] ? profArr[0] : null;
        if (profile) setCache(profCacheKey, profile, 10 * 60 * 1000);
      }
      const specs = Array.isArray(profile?.specialties) ? profile.specialties : [];
      setUserSpecialties(specs);
      setMissingSpecialties(specs.length === 0);

      // Geocode pro's service area
      if (profile?.location) {
        const meCoords = await geocodeQuery(profile.location, `prof_coords_${currentUser.id}`);
        if (meCoords) setMyCoords(meCoords);
      } else {
        setMyCoords(null);
      }
    } catch (error) {
      console.error("Error loading dashboard:", error);
    }
    setIsLoading(false);
  };

  const filterListings = () => {
    if (!Array.isArray(listings)) {
      setFilteredListings([]);
      return;
    }
    if (!userSpecialties || userSpecialties.length === 0) {
      setFilteredListings([]);
      return;
    }
    const filtered = listings.filter((l) => userSpecialties.includes(l.serviceCategory));
    setFilteredListings(filtered);
  };

  const getCategoryName = (categoryId) => {
    const c = categories.find((x) => x.id === categoryId);
    return c ? c.name : "Unknown Category";
  };

  // Compute distances for shortlisted jobs when myCoords and data are ready
  useEffect(() => {
    const computeDistances = async () => {
      if (!myCoords || !Array.isArray(shortlistedJobs) || shortlistedJobs.length === 0) return;
      const updates = {};
      for (const job of shortlistedJobs) {
        const query = listingLocationQuery(job);
        const coords = await geocodeQuery(query, `geo_short_${job.id}`);
        const d = haversineKm(myCoords, coords);
        if (typeof d === "number") updates[job.id] = Math.round(d * 10) / 10;
      }
      if (Object.keys(updates).length > 0) {
        setDistances((prev) => ({ ...prev, ...updates }));
      }
    };
    computeDistances();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCoords, shortlistedJobs]);

  // Compute distances for currently displayed jobs (SHORTLISTED + AVAILABLE) - existing effect
  useEffect(() => {
    const run = async () => {
      if (!myCoords) return;
      const list = [
      ...(Array.isArray(shortlistedJobs) ? shortlistedJobs : []),
      ...(Array.isArray(filteredListings) ? filteredListings : [])];

      const unique = [];
      const seen = new Set();
      for (const l of list) {
        if (l && l.id && !seen.has(l.id)) {
          seen.add(l.id);
          unique.push(l);
        }
      }
      const maxGeocodePerRun = 8;
      let usedGeocodes = 0;
      const updates = {};

      for (const l of unique) {
        if (typeof distances[l.id] === "number") continue;

        const cachedCoords = getCache(`listing_coords_${l.id}`);
        let coords = cachedCoords || null;

        if (!coords && usedGeocodes < maxGeocodePerRun) {
          const query = listingLocationQuery(l);
          if (!query) continue;
          coords = await geocodeQuery(query, `listing_coords_${l.id}`, 24 * 60 * 60 * 1000);
          if (coords) {
            usedGeocodes += 1;
          }
        }

        if (coords) {
          const d = haversineKm(myCoords, coords);
          if (typeof d === "number" && !isNaN(d)) {
            updates[l.id] = Math.round(d);
          }
        }
      }
      if (Object.keys(updates).length) {
        setDistances((prev) => ({ ...prev, ...updates }));
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myCoords, shortlistedJobs, filteredListings]);

  // ===== Lead price computation (pro-only, all relevant listings) =====
  const formatCents = (cents) => {
    if (typeof cents !== "number" || isNaN(cents)) return null;
    return (cents / 100).toLocaleString("en-CA", { style: "currency", currency: "CAD" });
  };

  // Compute lead prices for shortlisted listings using LeadFeeService
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const all = Array.isArray(shortlistedJobs) ? shortlistedJobs : [];
      const map = {};
      // Warm promo cache once to avoid burst calls
      if (user?.id) {
        await getActivePromoForPro(user.id);
      }
      await Promise.all(all.map(async (l) => {
        if (!l?.id) return;
        try {
          const p = await getLeadFeeForListing(l, user?.id);
          if (p) map[l.id] = p;
        } catch (error) {
          console.error(`Error computing fee for shortlisted listing ${l.id} using LeadFeeService:`, error);
          map[l.id] = { priceCents: 1500, discountCents: 0, taxCents: 0, totalCents: 1500 };
        }
      }));
      if (!cancelled) setLeadPrices(map);
    };
    run();
    return () => {cancelled = true;};
  }, [user?.id, JSON.stringify((shortlistedJobs || []).map((l) => l.id))]);

  // NEW: Compute fees for "Available Jobs" using LeadFeeService
  useEffect(() => {
    let cancelled = false;

    async function computeFees() {
      if (!user) return;
      const listingsToProcess = (Array.isArray(filteredListings) ? filteredListings : []).slice(0, 100);
      const out = {};
      // Warm promo cache once to avoid burst calls across many listings
      await getActivePromoForPro(user.id);
      await Promise.all(
        listingsToProcess.map(async (l) => {
          try {
            const f = await getLeadFeeForListing(l, user.id);
            out[l.id] = f;
          } catch (e) {
            console.error(`Error computing fee for listing ${l.id} using LeadFeeService:`, e);
            out[l.id] = { priceCents: 1500, discountCents: 0, taxCents: 0, totalCents: 1500 }; // Fallback
          }
        })
      );
      if (!cancelled) setFeeMap(out);
    }

    if (Array.isArray(filteredListings) && filteredListings.length > 0) {
      computeFees();
    } else {
      setFeeMap({});
    }

    return () => {cancelled = true;};
  }, [filteredListings, user]);


  // NEW: Fetch paid status for shortlisted jobs (with cache + 429 backoff)
  useEffect(() => {
    const run = async () => {
      if (!user || !Array.isArray(shortlistedJobs) || shortlistedJobs.length === 0) return;
      const updates = {};
      let used = 0;
      const MAX_FETCH = 10;

      for (const job of shortlistedJobs) {
        if (!job?.id) continue;
        // Use cached decision if available
        const cacheKey = `lead_paid_${job.id}_${user.id}`;
        const cached = getCache(cacheKey);
        if (typeof cached?.paid === "boolean") {
          updates[job.id] = cached.paid;
          continue;
        }

        if (Date.now() < listingsSnoozeUntilRef.current) continue;
        if (used >= MAX_FETCH) continue;

        try {
          let charges = await LeadCharge.filter({ listingId: job.id, proId: user.id }).catch(() => []);
          if ((!charges || charges.length === 0) && user.email) {
            const byEmail = await LeadCharge.filter({ listingId: job.id, proId: user.email }).catch(() => []);
            charges = Array.isArray(byEmail) ? byEmail : [];
          }
          // Consider access granted if any charge is paid OR credits were actually deducted
          const hasAccess = Array.isArray(charges) && charges.some((c) => c?.status === "paid" || c?.creditsDeducted === true);

          updates[job.id] = hasAccess;
          // Cache positives longer; negatives short to allow quick refresh post-purchase
          const ttl = hasAccess ? 15 * 60 * 1000 : 30 * 1000;
          setCache(cacheKey, { paid: hasAccess }, ttl);
          used += 1;
        } catch (e) {
          const msg = e && (e.message || String(e)) || "";
          const status = e?.response?.status;
          if (status === 429 || /429|rate limit/i.test(msg)) {
            listingsSnoozeUntilRef.current = Date.now() + 60000;
            setRateLimited(true);
            break;
          }
          console.error("LeadCharge fetch failed:", e);
        }
      }

      if (Object.keys(updates).length > 0) {
        setPaidListings((prev) => ({ ...prev, ...updates }));
      }
    };
    run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, JSON.stringify(shortlistedJobs?.map((j) => j.id))]);

  // NEW: archive handler
  const archiveJob = async (job) => {
    if (!user?.id || !job?.id) return;
    try {
      await ArchivedShortlist.create({
        listingId: job.id,
        proId: user.id,
        reason: "manual"
      });
      // Update local state optimistically
      setArchivedListingIds((prev) => [...new Set([...prev, job.id])]);
      setShortlistedJobs((prev) => Array.isArray(prev) ? prev.filter((j) => j.id !== job.id) : []);
      setShortlistedListingIds((prev) => Array.isArray(prev) ? prev.filter((id) => id !== job.id) : []);
    }
    catch (error) {
      console.error("Error archiving job:", error);
      // Optionally, revert state or show an error message
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen p-6 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading dashboard...</p>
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
          <p className="text-gray-600">Find and accept service requests from customers</p>
          {/* Credits banner */}
          <div className="mt-3 flex items-center gap-4">
            <Link to={createPageUrl("ProWallet")}>
              <div className="inline-flex items-center gap-2 rounded-md border border-green-200 bg-green-50 px-3 py-1.5 text-sm text-green-800 hover:bg-green-100 transition-colors">
                <DollarSign className="w-4 h-4" />
                <span>Credits available:</span>
                <strong>{formatCents(Number(user?.leadCreditCents || 0))}</strong>
                <span className="underline">Manage</span>
              </div>
            </Link>
            {archivedListingIds.length > 0 &&
            <Link to={createPageUrl("ArchivedJobs")}>
                <Button variant="outline" size="sm" className="inline-flex items-center gap-2">
                  <Archive className="w-4 h-4" />
                  Archived Jobs ({archivedListingIds.length})
                </Button>
              </Link>
            }
          </div>
        </div>

        {/* Rate limit banner */}
        {rateLimited &&
        <Card className="border-amber-200 bg-amber-50 mb-6">
            <CardContent className="p-3 text-amber-800 text-sm flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4" />
                We're temporarily rate-limited. Showing cached data; please try again soon.
              </div>
              <Button
              variant="outline"
              size="sm"
              onClick={() => {
                setRateLimited(false);
                listingsSnoozeUntilRef.current = 0; // Clear the snooze timer
                loadDashboard(); // Retry loading the dashboard
              }}>

                Retry now
              </Button>
            </CardContent>
          </Card>
        }

        {/* Main content: Shortlisted jobs and available jobs */}
        <div className="space-y-8">
          {/* If no specialties are set, show required-setup banner */}
          {missingSpecialties &&
          <Card className="border-amber-200 bg-amber-50">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h3 className="font-semibold text-amber-900">Choose your service specialties</h3>
                    <p className="text-sm text-amber-800">
                      To see available jobs, select at least one specialty in your profile.
                    </p>
                  </div>
                  <Link to={createPageUrl("EditProfile")}>
                    <Button className="bg-amber-600 hover:bg-amber-700">Edit Specialties</Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          }

          {/* SHORTLISTED JOBS (always visible above Available Jobs) */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <CheckCircle className="w-5 h-5 text-blue-600" />
                  Shortlisted Jobs
                  {typeof shortlistedJobs?.length === "number" && shortlistedJobs.length > 0 &&
                  <span className="bg-blue-600 text-slate-50 ml-2 px-1.5 text-base font-semibold inline-flex items-center justify-center h-5 min-w-[1.25rem] rounded-full">
                      {shortlistedJobs.length}
                    </span>
                  }
                </CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              {!Array.isArray(shortlistedJobs) || shortlistedJobs.length === 0 ?
              <div className="text-center py-10 text-gray-600">
                  You don't have any shortlisted jobs yet.
                </div> :

              <div className="space-y-4">
                  {shortlistedJobs.map((job) => {
                  // Lead fee values (always available from computeLocalLeadPrice)
                  const lp = leadPrices[job.id]; // Now using `getLeadFeeForListing` result
                  const basePrice = lp?.priceCents;
                  const discount = lp?.discountCents || 0;
                  const tax = lp?.taxCents || 0;
                  const total = lp?.totalCents || 0;

                  return (
                    <div
                      key={job.id} className="bg-sky-100 p-6 border rounded-lg border-sky-100 hover:bg-sky-200 transition-colors">


                        <div className="flex items-start justify-between mb-4">
                          <div>
                            <h3 className="font-semibold text-gray-900 mb-2 text-lg">
                              {job.title}
                            </h3>
                            <div className="flex items-center gap-4 text-sm text-gray-600 mb-2">
                              <div className="flex items-center gap-1">
                                <MapPin className="w-4 h-4" />
                                {`${job.city}, ${job.province}`}
                                {typeof distances[job.id] === "number" &&
                              <span className="inline-flex items-center gap-1 ml-2 text-gray-700">
                                    <Navigation className="w-3 h-3 text-blue-600" />
                                    ~{distances[job.id]} km away
                                  </span>
                              }
                              </div>
                              <div className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                Shortlisted {formatElapsed(job?.updated_date || job?.created_date)}
                              </div>
                            </div>
                            <Badge className="bg-sky-200 text-sky-400 px-2.5 py-0.5 text-xs font-semibold inline-flex items-center rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 border-transparent hover:bg-sky-200">Shortlisted</Badge>
                          </div>
                        </div>

                        <p className="text-gray-700 mb-4 leading-relaxed">
                          {job.description}
                        </p>

                        {/* Lead fees (pro-only) */}
                        <div className="mb-4 rounded-md border border-blue-100 bg-blue-50 p-3">
                          <div className="flex items-center justify-between">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2 text-blue-800 font-medium">
                                <DollarSign className="w-4 h-4" />
                                <span>Lead fees</span>
                              </div>
                              <div className="text-xs text-gray-700">
                                Job Type: <strong>{getCategoryName(job.serviceCategory)}</strong>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-sm text-gray-700">
                                Base: <strong>{formatCents(basePrice)}</strong>
                              </div>
                              {discount > 0 &&
                            <div className="text-sm text-gray-700">
                                  Promo: −<strong>{formatCents(discount)}</strong>
                                </div>
                            }
                              <div className="text-sm text-gray-700">
                                HST: <strong>{formatCents(tax)}</strong>
                              </div>
                              <div className="text-sm text-gray-900">
                                Total: <strong>{formatCents(total)}</strong>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="text-sm text-gray-500">
                            Job ID: #{job.id.slice(-8)}
                          </div>
                          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
                            {paidListings?.[job.id] && user ?
                          <Link to={createPageUrl(`Chat?listingId=${job.id}&professionalId=${user.id}`)}>
                                <Button variant="outline" size="sm" className="w-full sm:w-auto">
                                  <MessageCircle className="w-4 h-4 mr-2" />
                                  Open Chat
                                </Button>
                              </Link> :
                          null}
                            {paidListings[job.id] ?
                          <Link to={createPageUrl(`ListingDetail?id=${job.id}`)}>
                                <Button className="bg-blue-600 text-slate-50 px-3 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-9 rounded-md hover:bg-blue-700 w-full sm:w-auto" size="sm">
                                  View Details
                                </Button>
                              </Link> :

                          <Link to={createPageUrl(`LeadAccessGate?listingId=${job.id}`)}>
                                <Button className="bg-blue-600 text-slate-50 px-3 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-9 rounded-md hover:bg-blue-700 w-full sm:w-auto" size="sm">
                                  Unlock & View
                                </Button>
                              </Link>
                          }
                            <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => archiveJob(job)}
                            className="w-full sm:w-auto">

                              <Archive className="w-4 h-4 mr-2" />
                              Archive
                            </Button>
                          </div>
                        </div>
                      </div>);

                })}
                </div>
              }
            </CardContent>
          </Card>

          {/* Available Jobs (matched to specialties) */}
          <Card>
            <CardHeader>
              <CardTitle>Available Jobs (matching your specialties)</CardTitle>
            </CardHeader>
            <CardContent>
              {filteredListings.length === 0 ?
              <div className="text-center py-12">
                  <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Search className="w-8 h-8 text-gray-400" />
                  </div>
                  <h3 className="text-lg font-medium text-gray-900 mb-2">
                    {missingSpecialties ? "Set specialties to see jobs" : "No matching jobs right now"}
                  </h3>
                  <p className="text-gray-500">
                    {missingSpecialties ?
                  "Choose at least one specialty in your profile." :
                  "New jobs are posted frequently. Check back soon."}
                  </p>
                  {missingSpecialties &&
                <div className="mt-4">
                      <Link to={createPageUrl("EditProfile")}>
                        <Button className="bg-blue-600 hover:bg-blue-700">Edit Specialties</Button>
                      </Link>
                    </div>
                }
                </div> :

              <div className="space-y-4">
                  {filteredListings.map((listing) => {
                  const lp = feeMap[listing.id]; // Using feeMap for available jobs
                  const basePrice = lp?.priceCents;
                  const discount = lp?.discountCents || 0;
                  const tax = lp?.taxCents || 0;
                  const total = lp?.totalCents || 0;

                  const hasApplied = !!appliedListingIds[listing.id];

                  return (
                    <div
                      key={listing.id}
                      className="border rounded-lg p-6 hover:bg-gray-50 transition-colors">

                        <div className="flex items-start justify-between mb-4">
                          <div>
                            <h3 className="font-semibold text-gray-900 mb-2 text-lg">
                              {listing.title}
                            </h3>
                            <div className="flex items-center gap-4 text-sm text-gray-600 mb-2">
                              <div className="flex items-center gap-1">
                                <MapPin className="w-4 h-4" />
                                {`${listing.city}, ${listing.province}`}
                                {typeof distances[listing.id] === "number" &&
                              <span className="inline-flex items-center gap-1 ml-2 text-gray-700">
                                    <Navigation className="w-3 h-3 text-blue-600" />
                                    ~{distances[listing.id]} km away
                                  </span>
                              }
                              </div>
                              <div className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                Posted {formatElapsed(listing?.created_date)}
                              </div>
                            </div>
                            <Badge variant="secondary" className="bg-blue-50 text-blue-700">
                              {getCategoryName(listing.serviceCategory)}
                            </Badge>
                          </div>
                        </div>

                        <p className="text-gray-700 mb-4 leading-relaxed">
                          {listing.description}
                        </p>

                        {/* Lead fees (pro-only) */}
                        <div className="mb-4 rounded-md border border-blue-100 bg-blue-50 p-3">
                          <div className="flex items-center justify-between">
                            <div className="flex flex-col gap-1">
                              <div className="flex items-center gap-2 text-blue-800 font-medium">
                                <DollarSign className="w-4 h-4" />
                                <span>Lead fees</span>
                              </div>
                              <div className="text-xs text-gray-700">
                                Job Type: <strong>{getCategoryName(listing.serviceCategory)}</strong>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-sm text-gray-700">
                                Base: <strong>{formatCents(basePrice)}</strong>
                              </div>
                              {discount > 0 &&
                            <div className="text-sm text-gray-700">
                                  Promo: −<strong>{formatCents(discount)}</strong>
                                </div>
                            }
                              <div className="text-sm text-gray-700">
                                HST: <strong>{formatCents(tax)}</strong>
                              </div>
                              <div className="text-sm text-gray-900">
                                Total: <strong>{formatCents(total)}</strong>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                          <div className="text-sm text-gray-500">
                            Job ID: #{listing.id.slice(-8)}
                          </div>
                          <Link to={createPageUrl(`JobDetail?id=${listing.id}`)}>
                            <Button className="bg-blue-600 text-slate-50 px-3 text-sm font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0 h-9 hover:bg-blue-700 w-full sm:w-auto" size="sm">
                              {hasApplied ? "View Details" : "View Details & Apply"}
                            </Button>
                          </Link>
                        </div>
                      </div>);

                })}
                </div>
              }
            </CardContent>
          </Card>
        </div>
      </div>
    </div>);

}
