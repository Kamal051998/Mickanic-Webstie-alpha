import Layout from "./Layout.jsx";

import CustomerDashboard from "./CustomerDashboard";

import ProDashboard from "./ProDashboard";

import PostListing from "./PostListing";

import JobDetail from "./JobDetail";

import ListingDetail from "./ListingDetail";

import CompleteProfile from "./CompleteProfile";

import MyListings from "./MyListings";

import CreateProfile from "./CreateProfile";

import Chat from "./Chat";

import EditProfile from "./EditProfile";

import ViewApplicants from "./ViewApplicants";

import Messages from "./Messages";

import ProProfile from "./ProProfile";

import PostJob from "./PostJob";

import JobSharedView from "./JobSharedView";

import ProApplicants from "./ProApplicants";

import ProShortlist from "./ProShortlist";

import ProCheckout from "./ProCheckout";

import ProPaymentResult from "./ProPaymentResult";

import ProWallet from "./ProWallet";

import AdminLeadCharges from "./AdminLeadCharges";

import LegalTerms from "./LegalTerms";

import LegalWaiver from "./LegalWaiver";

import Admin from "./Admin";

import Readme from "./Readme";

import HotfixSeed from "./HotfixSeed";

import LeadAccessGate from "./LeadAccessGate";

import LeaveReview from "./LeaveReview";

import AdminPricing from "./AdminPricing";

import ArchivedJobs from "./ArchivedJobs";

import Notifications from "./Notifications";

import About from "./About";

import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';

const PAGES = {
    
    CustomerDashboard: CustomerDashboard,
    
    ProDashboard: ProDashboard,
    
    PostListing: PostListing,
    
    JobDetail: JobDetail,
    
    ListingDetail: ListingDetail,
    
    CompleteProfile: CompleteProfile,
    
    MyListings: MyListings,
    
    CreateProfile: CreateProfile,
    
    Chat: Chat,
    
    EditProfile: EditProfile,
    
    ViewApplicants: ViewApplicants,
    
    Messages: Messages,
    
    ProProfile: ProProfile,
    
    PostJob: PostJob,
    
    JobSharedView: JobSharedView,
    
    ProApplicants: ProApplicants,
    
    ProShortlist: ProShortlist,
    
    ProCheckout: ProCheckout,
    
    ProPaymentResult: ProPaymentResult,
    
    ProWallet: ProWallet,
    
    AdminLeadCharges: AdminLeadCharges,
    
    LegalTerms: LegalTerms,
    
    LegalWaiver: LegalWaiver,
    
    Admin: Admin,
    
    Readme: Readme,
    
    HotfixSeed: HotfixSeed,
    
    LeadAccessGate: LeadAccessGate,
    
    LeaveReview: LeaveReview,
    
    AdminPricing: AdminPricing,
    
    ArchivedJobs: ArchivedJobs,
    
    Notifications: Notifications,
    
    About: About,
    
}

function _getCurrentPage(url) {
    if (url.endsWith('/')) {
        url = url.slice(0, -1);
    }
    let urlLastPart = url.split('/').pop();
    if (urlLastPart.includes('?')) {
        urlLastPart = urlLastPart.split('?')[0];
    }

    const pageName = Object.keys(PAGES).find(page => page.toLowerCase() === urlLastPart.toLowerCase());
    return pageName || Object.keys(PAGES)[0];
}

// Create a wrapper component that uses useLocation inside the Router context
function PagesContent() {
    const location = useLocation();
    const currentPage = _getCurrentPage(location.pathname);
    
    return (
        <Layout currentPageName={currentPage}>
            <Routes>            
                
                    <Route path="/" element={<CustomerDashboard />} />
                
                
                <Route path="/CustomerDashboard" element={<CustomerDashboard />} />
                
                <Route path="/ProDashboard" element={<ProDashboard />} />
                
                <Route path="/PostListing" element={<PostListing />} />
                
                <Route path="/JobDetail" element={<JobDetail />} />
                
                <Route path="/ListingDetail" element={<ListingDetail />} />
                
                <Route path="/CompleteProfile" element={<CompleteProfile />} />
                
                <Route path="/MyListings" element={<MyListings />} />
                
                <Route path="/CreateProfile" element={<CreateProfile />} />
                
                <Route path="/Chat" element={<Chat />} />
                
                <Route path="/EditProfile" element={<EditProfile />} />
                
                <Route path="/ViewApplicants" element={<ViewApplicants />} />
                
                <Route path="/Messages" element={<Messages />} />
                
                <Route path="/ProProfile" element={<ProProfile />} />
                
                <Route path="/PostJob" element={<PostJob />} />
                
                <Route path="/JobSharedView" element={<JobSharedView />} />
                
                <Route path="/ProApplicants" element={<ProApplicants />} />
                
                <Route path="/ProShortlist" element={<ProShortlist />} />
                
                <Route path="/ProCheckout" element={<ProCheckout />} />
                
                <Route path="/ProPaymentResult" element={<ProPaymentResult />} />
                
                <Route path="/ProWallet" element={<ProWallet />} />
                
                <Route path="/AdminLeadCharges" element={<AdminLeadCharges />} />
                
                <Route path="/LegalTerms" element={<LegalTerms />} />
                
                <Route path="/LegalWaiver" element={<LegalWaiver />} />
                
                <Route path="/Admin" element={<Admin />} />
                
                <Route path="/Readme" element={<Readme />} />
                
                <Route path="/HotfixSeed" element={<HotfixSeed />} />
                
                <Route path="/LeadAccessGate" element={<LeadAccessGate />} />
                
                <Route path="/LeaveReview" element={<LeaveReview />} />
                
                <Route path="/AdminPricing" element={<AdminPricing />} />
                
                <Route path="/ArchivedJobs" element={<ArchivedJobs />} />
                
                <Route path="/Notifications" element={<Notifications />} />
                
                <Route path="/About" element={<About />} />
                
            </Routes>
        </Layout>
    );
}

export default function Pages() {
    return (
        <Router>
            <PagesContent />
        </Router>
    );
}