
import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { UploadFile } from "@/api/integrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowLeft, Upload, User as UserIcon, Camera, Building, Image, X } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";

export default function EditProfilePage() {
  const [user, setUser] = useState(null);
  const [professionalProfile, setProfessionalProfile] = useState(null);
  const [formData, setFormData] = useState({
    firstName: "",
    lastName: "",
    phone: "",
    profilePicture: "",
    description: "",
    companyName: "",
    workPhotos: [],
    // NEW pro fields
    logoUrl: "",
    yearsExperience: "",
    location: "",
    specialties: [],
  });
  const [uploading, setUploading] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [categories, setCategories] = useState([]); // NEW
  const [uploadingLogo, setUploadingLogo] = useState(false); // NEW

  useEffect(() => {
    loadUserData();
  }, []);

  const loadUserData = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);
      
      const baseData = {
        firstName: currentUser.firstName || "",
        lastName: currentUser.lastName || "",
        phone: currentUser.phone || "",
        profilePicture: currentUser.profilePicture || "",
        description: currentUser.description || "",
        companyName: "",
        workPhotos: [],
        logoUrl: "",
        yearsExperience: "",
        location: "",
        specialties: [],
      };

      if (currentUser.mickanicRole === "registered_mickanic") {
        const profiles = await ProfessionalProfile.filter({ userId: currentUser.id });
        if (profiles.length > 0) {
          const profile = profiles[0];
          setProfessionalProfile(profile);
          baseData.companyName = profile.companyName || "";
          baseData.workPhotos = profile.workPhotos || [];
          baseData.logoUrl = profile.logoUrl || "";
          baseData.yearsExperience = profile.yearsExperience ?? "";
          baseData.location = profile.location || "";
          baseData.specialties = Array.isArray(profile.specialties) ? profile.specialties : [];
          // Ensure the description shown is the professional one if available
          baseData.description = profile.description || baseData.description;
        }
        // Load categories for specialties
        const cats = await fetchServiceCategories().catch(() => []);
        setCategories(Array.isArray(cats) ? cats : []);
      }
      
      setFormData(baseData);
    } catch (error) {
      console.error("Error loading user data:", error);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: "" }));
    }
  };

  const handleProfilePictureUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      const result = await UploadFile({ file });
      setFormData(prev => ({ ...prev, profilePicture: result.file_url }));
    } catch (error) {
      console.error("Error uploading profile picture:", error);
      setErrors({ profilePicture: "Failed to upload profile picture" });
    }
    setUploading(false);
  };

  const handleLogoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const result = await UploadFile({ file });
      setFormData(prev => ({ ...prev, logoUrl: result.file_url }));
    } catch (error) {
      console.error("Error uploading logo:", error);
      setErrors(prev => ({ ...prev, logoUrl: "Failed to upload logo" }));
    }
    setUploadingLogo(false);
  };

  const handleWorkPhotoUpload = async (event) => {
    const files = Array.from(event.target.files);
    if (!files.length) return;

    setUploadingPhotos(true);
    try {
      const uploadPromises = files.map(file => UploadFile({ file }));
      const results = await Promise.all(uploadPromises);
      const newUrls = results.map(result => result.file_url);
      setFormData(prev => ({ ...prev, workPhotos: [...prev.workPhotos, ...newUrls] }));
    } catch (error) {
      console.error("Error uploading work photos:", error);
      setErrors({ workPhotos: "Failed to upload photos" });
    }
    setUploadingPhotos(false);
  };

  const removeWorkPhoto = (indexToRemove) => {
    setFormData(prev => ({
      ...prev,
      workPhotos: prev.workPhotos.filter((_, index) => index !== indexToRemove),
    }));
  };

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.firstName.trim()) newErrors.firstName = "First name is required";
    if (!formData.lastName.trim()) newErrors.lastName = "Last name is required";
    if (!formData.phone.trim()) newErrors.phone = "Phone number is required";
    if (user?.mickanicRole === "registered_mickanic" && !formData.companyName.trim()) {
      newErrors.companyName = "Company name is required";
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSpecialtyToggle = (categoryId) => {
    setFormData(prev => {
      const exists = prev.specialties.includes(categoryId);
      return {
        ...prev,
        specialties: exists
          ? prev.specialties.filter(id => id !== categoryId)
          : [...prev.specialties, categoryId],
      };
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsLoading(true);
    try {
      await User.updateMyUserData({
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        phone: formData.phone.trim(),
        profilePicture: formData.profilePicture || null,
        description: formData.description.trim() || null
      });

      if (user.mickanicRole === "registered_mickanic") {
        const profileData = {
          userId: user.id,
          companyName: formData.companyName.trim(),
          workPhotos: formData.workPhotos,
          description: formData.description.trim(), // Sync description
          // NEW fields
          logoUrl: formData.logoUrl || null,
          yearsExperience: formData.yearsExperience === "" ? null : Number(formData.yearsExperience),
          location: formData.location?.trim() || null,
          specialties: Array.isArray(formData.specialties) ? formData.specialties : [],
        };

        if (professionalProfile) {
          await ProfessionalProfile.update(professionalProfile.id, profileData);
        } else {
          await ProfessionalProfile.create(profileData);
        }
      }
      
      const dashboardPage = user.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard";
      window.location.href = createPageUrl(dashboardPage);
      
    } catch (error) {
      console.error("Error updating profile:", error);
      setErrors({ general: "Failed to update profile. Please try again." });
    }
    setIsLoading(false);
  };

  const getDashboardUrl = () => {
    return user?.mickanicRole === "registered_mickanic" ? "ProDashboard" : "CustomerDashboard";
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl(getDashboardUrl())}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Edit Profile</h1>
            <p className="text-gray-600">Update your personal and professional information</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errors.general && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
              {errors.general}
            </div>
          )}

          {/* Profile Picture */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Camera className="w-5 h-5" />
                Profile Picture
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-6">
                <div className="w-24 h-24 bg-gray-100 rounded-full flex items-center justify-center overflow-hidden">
                  {formData.profilePicture ? (
                    <img 
                      src={formData.profilePicture} 
                      alt="Profile" 
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <UserIcon className="w-12 h-12 text-gray-400" />
                  )}
                </div>
                <div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleProfilePictureUpload}
                    className="hidden"
                    id="profile-picture-upload"
                  />
                  <Label
                    htmlFor="profile-picture-upload"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50"
                  >
                    <Upload className="w-4 h-4" />
                    {uploading ? "Uploading..." : "Change Picture"}
                  </Label>
                  <p className="text-sm text-gray-500 mt-1">
                    This is your personal photo, not your company logo.
                  </p>
                </div>
              </div>
              {errors.profilePicture && <p className="text-red-600 text-sm">{errors.profilePicture}</p>}
            </CardContent>
          </Card>

          {/* Personal Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserIcon className="w-5 h-5" />
                Personal Information
              </CardTitle>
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
                  className={errors.phone ? "border-red-300" : ""}
                />
                {errors.phone && <p className="text-red-600 text-sm mt-1">{errors.phone}</p>}
              </div>

              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  rows={4}
                  placeholder="Tell others about yourself, your interests, or what you do..."
                  value={formData.description}
                  onChange={(e) => handleInputChange("description", e.target.value)}
                />
                <p className="text-sm text-gray-500 mt-1">
                  This can be your personal bio or your professional summary.
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Professional Information - Conditional */}
          {user?.mickanicRole === "registered_mickanic" && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building className="w-5 h-5" />
                  Professional Information
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <Label htmlFor="companyName">Company Name</Label>
                  <Input
                    id="companyName"
                    value={formData.companyName}
                    onChange={(e) => handleInputChange("companyName", e.target.value)}
                    className={errors.companyName ? "border-red-300" : ""}
                    placeholder="e.g., Smith's Auto Repair"
                  />
                  {errors.companyName && <p className="text-red-600 text-sm mt-1">{errors.companyName}</p>}
                </div>

                {/* NEW: Company Logo */}
                <div>
                  <Label>Company Logo (optional)</Label>
                  <div className="mt-2 flex items-center gap-4">
                    <div className="w-16 h-16 rounded-lg bg-gray-100 border overflow-hidden flex items-center justify-center">
                      {formData.logoUrl ? (
                        <img src={formData.logoUrl} alt="Company Logo" className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-xs text-gray-400">No logo</span>
                      )}
                    </div>
                    <div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                        id="company-logo-upload"
                      />
                      <Label
                        htmlFor="company-logo-upload"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50"
                      >
                        <Upload className="w-4 h-4" />
                        {uploadingLogo ? "Uploading..." : (formData.logoUrl ? "Change Logo" : "Upload Logo")}
                      </Label>
                      {formData.logoUrl && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleInputChange("logoUrl", "")}
                          className="ml-3 text-red-600 hover:text-red-800"
                        >
                          Remove
                        </Button>
                      )}
                    </div>
                  </div>
                  {errors.logoUrl && <p className="text-red-600 text-sm mt-1">{errors.logoUrl}</p>}
                </div>

                {/* NEW: Years of Experience and Service Area */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="yearsExperience">Years of Experience (optional)</Label>
                    <Input
                      id="yearsExperience"
                      type="number"
                      min="0"
                      value={formData.yearsExperience}
                      onChange={(e) => handleInputChange("yearsExperience", e.target.value)}
                      placeholder="e.g., 10"
                    />
                  </div>
                  <div>
                    <Label htmlFor="location">Service Area (optional)</Label>
                    <Input
                      id="location"
                      value={formData.location}
                      onChange={(e) => handleInputChange("location", e.target.value)}
                      placeholder="e.g., Toronto, ON"
                    />
                  </div>
                </div>

                {/* NEW: Specialties */}
                <div>
                  <Label className="mb-2 block">Service Specialties (optional)</Label>
                  {categories.length === 0 ? (
                    <p className="text-sm text-gray-500">No categories available right now.</p>
                  ) : (
                    <div className="grid md:grid-cols-3 gap-3">
                      {categories.map((category) => (
                        <label key={category.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={formData.specialties.includes(category.id)}
                            onCheckedChange={() => handleSpecialtyToggle(category.id)}
                          />
                          <span>{category.name}</span>
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <Label>Photos of Your Work</Label>
                  <div className="mt-2">
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleWorkPhotoUpload}
                      className="hidden"
                      id="work-photos-upload"
                    />
                    <Label
                      htmlFor="work-photos-upload"
                      className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50"
                    >
                      <Image className="w-4 h-4" />
                      {uploadingPhotos ? "Uploading..." : "Upload Photos"}
                    </Label>
                  </div>
                  {errors.workPhotos && <p className="text-red-600 text-sm mt-1">{errors.workPhotos}</p>}

                  {formData.workPhotos.length > 0 && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
                      {formData.workPhotos.map((photoUrl, index) => (
                        <div key={index} className="relative">
                          <img
                            src={photoUrl}
                            alt={`Work photo ${index + 1}`}
                            className="w-full h-24 object-cover rounded-lg border"
                          />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute -top-2 -right-2 w-6 h-6"
                            onClick={() => removeWorkPhoto(index)}
                          >
                            <X className="w-3 h-3" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex justify-end gap-3">
            <Link to={createPageUrl(getDashboardUrl())}>
              <Button variant="outline">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              disabled={isLoading || uploading || uploadingPhotos || uploadingLogo}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isLoading ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
