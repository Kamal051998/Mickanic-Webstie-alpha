
import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle } from
"@/components/ui/dialog";
import { Wrench, Shield, CreditCard, User as UserIcon, RefreshCw, LogOut } from "lucide-react";
import { createPageUrl } from "@/utils";

export default function CompleteProfilePage() {
  const [user, setUser] = useState(null);
  const [selectedRole, setSelectedRole] = useState("");
  const [formData, setFormData] = useState({
    phone: "",
    firstName: "",
    lastName: "",
    cardNumber: "",
    expiryDate: "",
    cvv: "",
    billingAddress: ""
  });
  const [waiverAccepted, setWaiverAccepted] = useState(false);
  const [showWaiver, setShowWaiver] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [checkingUser, setCheckingUser] = useState(true);
  const [showMobileTip, setShowMobileTip] = useState(false); // Added new state

  useEffect(() => {
    checkUser();
  }, []);

  const checkUser = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);

      // If user already has a role, redirect to appropriate dashboard
      if (currentUser.mickanicRole && (currentUser.mickanicRole === "registered_mickanic" || currentUser.mickanicRole === "mickanic_customer")) {
        const dashboardPage = currentUser.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard";
        window.location.href = createPageUrl(dashboardPage);
        return;
      }

      // Pre-populate form with existing data
      const nameParts = currentUser.full_name ? currentUser.full_name.split(' ') : ['', ''];
      const firstName = nameParts[0] || '';
      const lastName = nameParts.slice(1).join(' ') || '';

      setFormData((prev) => ({
        ...prev,
        firstName: currentUser.firstName || firstName,
        lastName: currentUser.lastName || lastName,
        phone: currentUser.phone || "",
        cardNumber: currentUser.billingProfile?.cardNumber || "",
        expiryDate: currentUser.billingProfile?.expiryDate || "",
        cvv: currentUser.billingProfile?.cvv || "",
        billingAddress: currentUser.billingProfile?.billingAddress || ""
      }));

      setWaiverAccepted(currentUser.waiverAccepted || false);

    } catch (error) {
      // User not logged in
      setUser(null);
    }
    setCheckingUser(false);
  };

  const handleLogin = async () => {
    try {
      await User.loginWithRedirect(window.location.origin + createPageUrl("CompleteProfile"));
    } catch (error) {
      console.error("Login error:", error);
      // Show mobile tip if login fails (likely due to embedded browser)
      setShowMobileTip(true);
    }
  };

  const handleDirectLogin = () => {
    // For now, just show the mobile tip since we don't have access to env variables
    setShowMobileTip(true);
  };

  const handleLogout = async () => {
    try {
      await User.logout();
      setUser(null);
      // Stay on the same page to show the login screen
    } catch (error) {
      console.error("Logout error:", error);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: "" }));
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!selectedRole) newErrors.role = "Please select your role";
    if (!formData.phone.trim()) newErrors.phone = "Phone number is required";
    if (!formData.firstName.trim()) newErrors.firstName = "First name is required";
    if (!formData.lastName.trim()) newErrors.lastName = "Last name is required";
    if (!waiverAccepted) newErrors.waiver = "You must accept the waiver to continue";

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) return;

    setIsLoading(true);
    try {
      // Try updating fields one by one to identify the problem
      console.log("Starting profile update...");

      // First, try updating just the role
      await User.updateMyUserData({ mickanicRole: selectedRole });
      console.log("Role updated successfully");

      // Then first name
      await User.updateMyUserData({ firstName: formData.firstName.trim() });
      console.log("First name updated successfully");

      // Then last name
      await User.updateMyUserData({ lastName: formData.lastName.trim() });
      console.log("Last name updated successfully");

      // Then phone
      await User.updateMyUserData({ phone: formData.phone.trim() });
      console.log("Phone updated successfully");

      // Finally waiver
      await User.updateMyUserData({ waiverAccepted: true });
      console.log("Waiver updated successfully");

      // Redirect based on role
      const dashboardPage = selectedRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard";
      window.location.href = createPageUrl(dashboardPage);

    } catch (error) {
      console.error("Profile completion error:", error);
      console.error("Error details:", error.response?.data);

      let errorMessage = "Failed to complete profile. ";
      if (error.response?.data?.message) {
        errorMessage += error.response.data.message;
      } else if (error.message) {
        errorMessage += error.message;
      } else {
        errorMessage += "Please try again.";
      }

      setErrors({ general: errorMessage });
    }
    setIsLoading(false);
  };

  const waiverText = `
MICKANIC SERVICE WAIVER AND RELEASE

By checking this box, I acknowledge and agree to the following:

1. ASSUMPTION OF RISK: I understand that vehicle and equipment services involve inherent risks, including but not limited to property damage, personal injury, and mechanical failures.

2. RELEASE OF LIABILITY: I release Mickanic, its platform, and all service providers from any claims, damages, or losses arising from services provided through this platform.

3. SERVICE PROVIDER RESPONSIBILITY: I understand that all services are provided by independent contractors, and Mickanic acts solely as a marketplace platform.

4. INSURANCE AND WARRANTIES: I acknowledge that service providers maintain their own insurance and warranties, and I will verify credentials before engaging services.

5. DISPUTE RESOLUTION: Any disputes will be resolved through binding arbitration according to the laws of the applicable jurisdiction.

I have read and understood this waiver and voluntarily agree to its terms.
  `;

  if (checkingUser) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-4 text-blue-600" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>);

  }

  // If no user, show welcome screen with login option
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 flex items-center justify-center px-4">
        <div className="max-w-md w-full">
          <div className="text-center mb-8">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-600 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-6">
              <Wrench className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-4xl font-bold text-gray-900 mb-3">Welcome to Mickanic</h1>
            <p className="text-gray-600 text-lg">Professional vehicle and equipment services marketplace</p>
          </div>

          {showMobileTip && // Conditional rendering for mobile tip
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <div className="flex items-start gap-3">
                <div className="w-5 h-5 bg-amber-400 rounded-full flex items-center justify-center mt-0.5">
                  <span className="text-white text-xs font-bold">!</span>
                </div>
                <div className="text-sm">
                  <p className="font-medium text-amber-800 mb-2">Having trouble signing in?</p>
                  <p className="text-amber-700 mb-3">
                    If you're using an app like Messenger, WhatsApp, or Instagram, try these steps:
                  </p>
                  <ol className="list-decimal list-inside text-amber-700 space-y-1 text-xs">
                    <li>Copy this page's URL</li>
                    <li>Open your phone's web browser (Safari, Chrome)</li>
                    <li>Paste the URL and try signing in from there</li>
                  </ol>
                  <p className="text-amber-600 text-xs mt-2">
                    Or tap "Open in Browser" if you see that option.
                  </p>
                </div>
              </div>
            </div>
          }

          <Card className="shadow-lg">
            <CardContent className="p-8">
              <div className="space-y-6">
                <div className="text-center">
                  <h2 className="text-xl font-semibold text-gray-900 mb-2">Get Started</h2>
                  <p className="text-gray-600">Sign in to access your dashboard or create a new account</p>
                </div>

                <Button
                  size="lg"
                  className="w-full bg-blue-600 hover:bg-blue-700"
                  onClick={handleLogin}>

                  Sign In with Google
                </Button>

                {showMobileTip && // Conditional rendering for share/copy button
                <div className="text-center">
                    <p className="text-sm text-gray-500 mb-2">Still having issues?</p>
                    <button
                    type="button" // Added type to prevent accidental form submission if within a form
                    onClick={() => {
                      const url = window.location.href;
                      if (navigator.share) {
                        navigator.share({
                          title: 'Open Mickanic in Browser',
                          url: url
                        });
                      } else {
                        // Fallback: copy to clipboard
                        navigator.clipboard.writeText(url).then(() => {
                          alert('URL copied! Paste it in your web browser.');
                        }).catch((err) => {
                          console.error('Failed to copy URL: ', err);
                          alert('Could not copy URL. Please copy it manually from your browser\'s address bar.');
                        });
                      }
                    }}
                    className="text-blue-600 underline text-sm hover:text-blue-800">

                      Share/Copy Page URL
                    </button>
                  </div>
                }

                <div className="pt-4 border-t border-gray-200">
                  <div className="grid grid-cols-2 gap-4 text-center">
                    <div className="p-4 bg-green-50 rounded-lg">
                      <UserIcon className="w-8 h-8 text-green-600 mx-auto mb-2" />
                      <h3 className="font-medium text-green-800">For Customers</h3>
                      <p className="text-xs text-green-600 mt-1">Post service requests</p>
                    </div>
                    <div className="p-4 bg-blue-50 rounded-lg">
                      <Wrench className="w-8 h-8 text-blue-600 mx-auto mb-2" />
                      <h3 className="font-medium text-blue-800">For Professionals</h3>
                      <p className="text-xs text-blue-600 mt-1">Find and complete jobs</p>
                    </div>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>);

  }

  // User is logged in but needs to complete profile
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        <div className="text-center mb-8">
          <div className="w-20 h-20 bg-gradient-to-br from-blue-600 to-orange-500 rounded-2xl flex items-center justify-center mx-auto mb-4">
            <Wrench className="w-10 h-10 text-white" />
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Complete Your Profile</h1>
          <p className="text-gray-600">Welcome to Mickanic! Please select your role to get started</p>

          {/* Show logged in user info with logout button */}
          <div className="mt-4 p-3 bg-white/50 rounded-lg inline-flex items-center gap-3">
            <p className="text-sm text-gray-600">Signed in as: <span className="font-medium">{user.email}</span></p>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleLogout}
              className="text-gray-500 hover:text-gray-700 h-8">

              <LogOut className="w-4 h-4 mr-1" />
              Sign Out
            </Button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errors.general &&
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
              {errors.general}
            </div>
          }

          {/* Role Selection */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserIcon className="w-5 h-5" />
                Select Your Role
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => setSelectedRole("mickanic_customer")}
                  className={`p-6 rounded-xl border-2 transition-all text-left ${
                  selectedRole === "mickanic_customer" ?
                  "border-blue-500 bg-blue-50" :
                  "border-gray-200 hover:border-gray-300"}`
                  }>

                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                      <UserIcon className="w-5 h-5 text-green-600" />
                    </div>
                    <h3 className="font-semibold">Mickanic Customer</h3>
                  </div>
                  <p className="text-sm text-gray-600">
                    Need vehicle or equipment services? Post requests and connect with certified professionals.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedRole("registered_mickanic")} className="p-6 rounded-xl border-2 transition-all text-left border-gray-200 hover:border-gray-300">






                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center">
                      <Wrench className="w-5 h-5 text-blue-600" />
                    </div>
                    <h3 className="font-semibold">Registered Mickanic</h3>
                  </div>
                  <p className="text-sm text-gray-600">
                    Professional service provider? Browse jobs, showcase your skills, and grow your business.
                  </p>
                </button>
              </div>
              {errors.role && <p className="text-red-600 text-sm">{errors.role}</p>}
            </CardContent>
          </Card>

          {/* Personal Information */}
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    value={formData.firstName}
                    onChange={(e) => handleInputChange("firstName", e.target.value)}
                    className={errors.firstName ? "border-red-300" : ""}
                    disabled // firstName input disabled
                  />
                  {errors.firstName && <p className="text-red-600 text-sm mt-1">{errors.firstName}</p>}
                </div>
                <div>
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    value={formData.lastName}
                    onChange={(e) => handleInputChange("lastName", e.target.value)}
                    className={errors.lastName ? "border-red-300" : ""}
                    disabled // lastName input disabled
                  />
                  {errors.lastName && <p className="text-red-600 text-sm mt-1">{errors.lastName}</p>}
                </div>
              </div>

              <div>
                <Label htmlFor="phone">Phone Number</Label>
                <Input
                  id="phone"
                  type="tel"
                  value={formData.phone}
                  onChange={(e) => handleInputChange("phone", e.target.value)}
                  className={errors.phone ? "border-red-300" : ""} />

                {errors.phone && <p className="text-red-600 text-sm mt-1">{errors.phone}</p>}
              </div>
            </CardContent>
          </Card>

          {/* Waiver */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="w-5 h-5" />
                Legal Agreement
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-start gap-3">
                <Checkbox
                  id="waiver"
                  checked={waiverAccepted}
                  onCheckedChange={setWaiverAccepted}
                  className={errors.waiver ? "border-red-300" : ""} />

                <div className="flex-1">
                  <Label htmlFor="waiver" className="text-sm leading-relaxed cursor-pointer">
                    I have read and agree to the{" "}
                    <button
                      type="button"
                      onClick={() => setShowWaiver(true)}
                      className="text-blue-600 hover:text-blue-800 underline">

                      Service Waiver and Release Agreement
                    </button>
                  </Label>
                  {errors.waiver && <p className="text-red-600 text-sm mt-1">{errors.waiver}</p>}
                </div>
              </div>
            </CardContent>
          </Card>

          <Button
            type="submit"
            size="lg" className="bg-blue-600 text-slate-50 w-full hover:bg-blue-700 h-11"
            disabled={isLoading}>

            {isLoading ? "Setting up your profile..." : "Get Started"}
          </Button>
        </form>

        <Dialog open={showWaiver} onOpenChange={setShowWaiver}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Service Waiver and Release Agreement</DialogTitle>
              <DialogDescription>
                Please read this agreement carefully before proceeding.
              </DialogDescription>
            </DialogHeader>
            <div className="whitespace-pre-line text-sm text-gray-700 leading-relaxed">
              {waiverText}
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <Button variant="outline" onClick={() => setShowWaiver(false)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  setWaiverAccepted(true);
                  setShowWaiver(false);
                }}
                className="bg-blue-600 hover:bg-blue-700">

                Accept Agreement
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>);

}
