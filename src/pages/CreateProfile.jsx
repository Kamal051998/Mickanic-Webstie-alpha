import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { ProfessionalProfile } from "@/api/entities";
import { ServiceCategory } from "@/api/entities";
import { UploadFile } from "@/api/integrations";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ArrowLeft, Upload, X, Building, Camera, Star } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";

export default function CreateProfilePage() {
  const [user, setUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [existingProfile, setExistingProfile] = useState(null);
  const [formData, setFormData] = useState({
    companyName: "",
    description: "",
    yearsExperience: "",
    location: "",
    specialties: []
  });
  const [logoFile, setLogoFile] = useState(null);
  const [logoUrl, setLogoUrl] = useState("");
  const [workPhotos, setWorkPhotos] = useState([]);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);
      
      // Check if profile already exists
      const profiles = await ProfessionalProfile.filter({ userId: currentUser.id });
      if (profiles.length > 0) {
        const profile = profiles[0];
        setExistingProfile(profile);
        setFormData({
          companyName: profile.companyName || "",
          description: profile.description || "",
          yearsExperience: profile.yearsExperience || "",
          location: profile.location || "",
          specialties: profile.specialties || []
        });
        setLogoUrl(profile.logoUrl || "");
        setWorkPhotos(profile.workPhotos || []);
      }
      
      const serviceCategories = await ServiceCategory.list("name");
      setCategories(serviceCategories);
    } catch (error) {
      console.error("Error loading data:", error);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors(prev => ({ ...prev, [field]: "" }));
    }
  };

  const handleSpecialtyToggle = (categoryId) => {
    setFormData(prev => ({
      ...prev,
      specialties: prev.specialties.includes(categoryId)
        ? prev.specialties.filter(id => id !== categoryId)
        : [...prev.specialties, categoryId]
    }));
  };

  const handleLogoUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setUploadingLogo(true);
    try {
      const result = await UploadFile({ file });
      setLogoUrl(result.file_url);
    } catch (error) {
      console.error("Error uploading logo:", error);
      setErrors({ logo: "Failed to upload logo" });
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
      setWorkPhotos(prev => [...prev, ...newUrls]);
    } catch (error) {
      console.error("Error uploading photos:", error);
      setErrors({ photos: "Failed to upload photos" });
    }
    setUploadingPhotos(false);
  };

  const removeWorkPhoto = (indexToRemove) => {
    setWorkPhotos(prev => prev.filter((_, index) => index !== indexToRemove));
  };

  const validateForm = () => {
    const newErrors = {};
    
    if (!formData.companyName.trim()) newErrors.companyName = "Company name is required";
    if (!formData.description.trim()) newErrors.description = "Description is required";
    if (formData.specialties.length === 0) newErrors.specialties = "Please select at least one specialty";
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsLoading(true);
    try {
      const profileData = {
        userId: user.id,
        companyName: formData.companyName.trim(),
        description: formData.description.trim(),
        yearsExperience: formData.yearsExperience ? parseInt(formData.yearsExperience) : null,
        location: formData.location.trim() || null,
        specialties: formData.specialties,
        logoUrl: logoUrl || null,
        workPhotos: workPhotos,
        isActive: true
      };
      
      if (existingProfile) {
        await ProfessionalProfile.update(existingProfile.id, profileData);
      } else {
        await ProfessionalProfile.create(profileData);
      }
      
      // Redirect to pro dashboard
      window.location.href = createPageUrl("ProDashboard");
      
    } catch (error) {
      console.error("Error saving profile:", error);
      setErrors({ general: "Failed to save profile. Please try again." });
    }
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl("ProDashboard")}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">
              {existingProfile ? "Edit Professional Profile" : "Create Professional Profile"}
            </h1>
            <p className="text-gray-600">Showcase your expertise to potential customers</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errors.general && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
              {errors.general}
            </div>
          )}

          {/* Company Information */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building className="w-5 h-5" />
                Company Information
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <Label htmlFor="companyName">Company Name</Label>
                <Input
                  id="companyName"
                  placeholder="e.g., Smith's Auto Repair"
                  value={formData.companyName}
                  onChange={(e) => handleInputChange("companyName", e.target.value)}
                  className={errors.companyName ? "border-red-300" : ""}
                />
                {errors.companyName && <p className="text-red-600 text-sm mt-1">{errors.companyName}</p>}
              </div>

              <div>
                <Label>Company Logo</Label>
                <div className="mt-2">
                  {logoUrl ? (
                    <div className="flex items-center gap-4">
                      <img src={logoUrl} alt="Company Logo" className="w-16 h-16 object-cover rounded-lg border" />
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setLogoUrl("")}
                      >
                        Remove Logo
                      </Button>
                    </div>
                  ) : (
                    <div>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleLogoUpload}
                        className="hidden"
                        id="logo-upload"
                      />
                      <Label
                        htmlFor="logo-upload"
                        className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50"
                      >
                        <Upload className="w-4 h-4" />
                        {uploadingLogo ? "Uploading..." : "Upload Logo"}
                      </Label>
                    </div>
                  )}
                </div>
                {errors.logo && <p className="text-red-600 text-sm mt-1">{errors.logo}</p>}
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="yearsExperience">Years of Experience</Label>
                  <Input
                    id="yearsExperience"
                    type="number"
                    min="0"
                    placeholder="e.g., 10"
                    value={formData.yearsExperience}
                    onChange={(e) => handleInputChange("yearsExperience", e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="location">Service Area</Label>
                  <Input
                    id="location"
                    placeholder="e.g., Toronto, ON"
                    value={formData.location}
                    onChange={(e) => handleInputChange("location", e.target.value)}
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Description */}
          <Card>
            <CardHeader>
              <CardTitle>Professional Description</CardTitle>
            </CardHeader>
            <CardContent>
              <Textarea
                rows={6}
                placeholder="Describe your services, experience, certifications, and what makes you stand out..."
                value={formData.description}
                onChange={(e) => handleInputChange("description", e.target.value)}
                className={errors.description ? "border-red-300" : ""}
              />
              {errors.description && <p className="text-red-600 text-sm mt-1">{errors.description}</p>}
            </CardContent>
          </Card>

          {/* Specialties */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Star className="w-5 h-5" />
                Service Specialties
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid md:grid-cols-3 gap-4">
                {categories.map((category) => (
                  <div key={category.id} className="flex items-center space-x-2">
                    <Checkbox
                      id={`specialty-${category.id}`}
                      checked={formData.specialties.includes(category.id)}
                      onCheckedChange={() => handleSpecialtyToggle(category.id)}
                    />
                    <Label
                      htmlFor={`specialty-${category.id}`}
                      className="text-sm font-normal cursor-pointer"
                    >
                      {category.name}
                    </Label>
                  </div>
                ))}
              </div>
              {errors.specialties && <p className="text-red-600 text-sm mt-1">{errors.specialties}</p>}
            </CardContent>
          </Card>

          {/* Work Photos */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Camera className="w-5 h-5" />
                Photos of Previous Work
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleWorkPhotoUpload}
                  className="hidden"
                  id="photos-upload"
                />
                <Label
                  htmlFor="photos-upload"
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50"
                >
                  <Upload className="w-4 h-4" />
                  {uploadingPhotos ? "Uploading..." : "Upload Work Photos"}
                </Label>
                {errors.photos && <p className="text-red-600 text-sm mt-1">{errors.photos}</p>}
              </div>

              {workPhotos.length > 0 && (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {workPhotos.map((photoUrl, index) => (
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
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Link to={createPageUrl("ProDashboard")}>
              <Button variant="outline">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              disabled={isLoading}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isLoading ? "Saving..." : existingProfile ? "Update Profile" : "Create Profile"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}