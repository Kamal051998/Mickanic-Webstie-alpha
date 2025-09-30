
import React, { useState, useEffect } from "react";
import { User } from "@/api/entities";
import { Listing } from "@/api/entities";
import { ServiceCategory } from "@/api/entities";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Plus, MapPin } from "lucide-react"; // DollarSign removed
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { fetchServiceCategories } from "@/components/utils/serviceCategories";
import { UploadFile } from "@/api/integrations";
import { notifyMatchingListings } from "@/api/functions"; // Added import

export default function PostListingPage() {
  const [user, setUser] = useState(null);
  const [categories, setCategories] = useState([]);
  const [formData, setFormData] = useState({
    description: "",
    postalCode: "",
    city: "",
    province: "",
    country: "",
    serviceCategory: "",
    vehicleYear: "",
    vehicleMake: "",
    vehicleModel: "",
    photos: []
  });
  const [errors, setErrors] = useState({});
  const [isLoading, setIsLoading] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const currentUser = await User.me();
      setUser(currentUser);
      
      const serviceCategories = await fetchServiceCategories();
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

  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setUploadingPhotos(true);
    try {
      const uploads = await Promise.all(files.map((file) => UploadFile({ file })));
      const urls = uploads.map((u) => u.file_url).filter(Boolean);
      setFormData((prev) => ({ ...prev, photos: [...prev.photos, ...urls] }));
    } catch (error) {
      console.error("Error uploading photos:", error);
      setErrors((prev) => ({ ...prev, photos: "Failed to upload photos." }));
    } finally {
      setUploadingPhotos(false);
      // Clear the input value so that the same file can be selected again
      e.target.value = null; 
    }
  };

  const removePhoto = (idx) => {
    setFormData((prev) => ({
      ...prev,
      photos: prev.photos.filter((_, i) => i !== idx),
    }));
  };

  const validateForm = () => {
    const newErrors = {};
    
    // Removed title validation
    if (!formData.description.trim()) newErrors.description = "Description is required";
    if (!formData.postalCode.trim()) newErrors.postalCode = "Postal code is required";
    if (!formData.city.trim()) newErrors.city = "Town/City is required";
    if (!formData.province.trim()) newErrors.province = "Province/State is required";
    if (!formData.country.trim()) newErrors.country = "Country is required";
    if (!formData.serviceCategory) newErrors.serviceCategory = "Service category is required";
    if (!formData.vehicleYear.trim()) newErrors.vehicleYear = "Vehicle year is required";
    if (!formData.vehicleMake.trim()) newErrors.vehicleMake = "Vehicle make is required";
    if (!formData.vehicleModel.trim()) newErrors.vehicleModel = "Vehicle model is required";
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) return;
    
    setIsLoading(true);
    try {
      // Derive the title from the selected service category name
      const cat = categories.find((c) => c.id === formData.serviceCategory);
      const autoTitle = cat?.name || "Service Request";

      const listingData = {
        title: autoTitle, // auto-set title from service type
        description: formData.description.trim(),
        postalCode: formData.postalCode.trim(),
        city: formData.city.trim(),
        province: formData.province.trim(),
        country: formData.country.trim(),
        serviceCategory: formData.serviceCategory,
        vehicleYear: formData.vehicleYear.trim(),
        vehicleMake: formData.vehicleMake.trim(),
        vehicleModel: formData.vehicleModel.trim(),
        customer: user.id,
        status: "open",
        photos: formData.photos || []
      };
      
      // Removed optional estimatedPrice injection
      
      const created = await Listing.create(listingData); // Store the created listing
      
      // Trigger notifications for matching pros (fire-and-forget style; do not block UX)
      if (created?.id) {
        notifyMatchingListings({ listingId: created.id }).catch(() => {});
      }

      // Redirect to customer dashboard
      window.location.href = createPageUrl("CustomerDashboard");
      
    } catch (error) {
      console.error("Error creating listing:", error);
      setErrors({ general: "Failed to create listing. Please try again." });
    }
    setIsLoading(false);
  };

  return (
    <div className="min-h-screen p-6">
      <div className="max-w-3xl mx-auto">
        <div className="flex items-center gap-4 mb-8">
          <Link to={createPageUrl("CustomerDashboard")}>
            <Button variant="outline" size="icon">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Post New Listing</h1>
            <p className="text-gray-600">Describe the service you need and connect with professionals</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          {errors.general && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-700">
              {errors.general}
            </div>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Service Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Removed custom Title input block */}

              <div>
                <Label htmlFor="serviceCategory">Service Category</Label>
                <Select
                  value={formData.serviceCategory}
                  onValueChange={(value) => handleInputChange("serviceCategory", value)}
                >
                  <SelectTrigger className={errors.serviceCategory ? "border-red-300" : ""}>
                    <SelectValue placeholder="Select a service category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((category) => (
                      <SelectItem key={category.id} value={category.id}>
                        {category.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {errors.serviceCategory && <p className="text-red-600 text-sm mt-1">{errors.serviceCategory}</p>}
                {/* Hint: auto-named title */}
                <p className="text-xs text-gray-500 mt-2">
                  Job name will be set to:{" "}
                  <span className="font-medium text-gray-700">
                    {categories.find((c) => c.id === formData.serviceCategory)?.name || "—"}
                  </span>
                </p>
              </div>

              {/* New Vehicle/Equipment Information section */}
              <div>
                <Label className="text-base font-medium">Vehicle/Equipment Information</Label>
                <div className="grid md:grid-cols-3 gap-4 mt-2">
                  <div>
                    <Label htmlFor="vehicleYear">Year</Label>
                    <Input
                      id="vehicleYear"
                      placeholder="e.g., 2019"
                      value={formData.vehicleYear}
                      onChange={(e) => handleInputChange("vehicleYear", e.target.value)}
                      className={errors.vehicleYear ? "border-red-300" : ""}
                    />
                    {errors.vehicleYear && <p className="text-red-600 text-sm mt-1">{errors.vehicleYear}</p>}
                  </div>
                  <div>
                    <Label htmlFor="vehicleMake">Make</Label>
                    <Input
                      id="vehicleMake"
                      placeholder="e.g., Honda"
                      value={formData.vehicleMake}
                      onChange={(e) => handleInputChange("vehicleMake", e.target.value)}
                      className={errors.vehicleMake ? "border-red-300" : ""}
                    />
                    {errors.vehicleMake && <p className="text-red-600 text-sm mt-1">{errors.vehicleMake}</p>}
                  </div>
                  <div>
                    <Label htmlFor="vehicleModel">Model</Label>
                    <Input
                      id="vehicleModel"
                      placeholder="e.g., Civic"
                      value={formData.vehicleModel}
                      onChange={(e) => handleInputChange("vehicleModel", e.target.value)}
                      className={errors.vehicleModel ? "border-red-300" : ""}
                    />
                    {errors.vehicleModel && <p className="text-red-600 text-sm mt-1">{errors.vehicleModel}</p>}
                  </div>
                </div>
              </div>
              {/* End new section */}

              <div>
                <Label htmlFor="description">Description</Label>
                <Textarea
                  id="description"
                  rows={4}
                  placeholder="Provide detailed information about the service you need, including any specific requirements, timing preferences, or special considerations..."
                  value={formData.description}
                  onChange={(e) => handleInputChange("description", e.target.value)}
                  className={errors.description ? "border-red-300" : ""}
                />
                {errors.description && <p className="text-red-600 text-sm mt-1">{errors.description}</p>}
              </div>

              {/* Optional Photos */}
              <div>
                <Label className="text-base font-medium">Photos (optional)</Label>
                <div className="mt-2 flex items-center gap-3">
                  <input
                    id="listing-photos-upload"
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handlePhotoUpload}
                    className="hidden"
                  />
                  <Label
                    htmlFor="listing-photos-upload"
                    className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-md cursor-pointer hover:bg-gray-50"
                  >
                    {uploadingPhotos ? "Uploading..." : "Upload Photos"}
                  </Label>
                  {formData.photos.length > 0 && (
                    <span className="text-sm text-gray-600">{formData.photos.length} photo(s) added</span>
                  )}
                  {errors.photos && <p className="text-red-600 text-sm mt-1">{errors.photos}</p>}
                </div>
                {formData.photos.length > 0 && (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3">
                    {formData.photos.map((url, idx) => (
                      <div key={idx} className="relative group">
                        <img src={url} alt={`Listing Photo ${idx + 1}`} className="w-full h-24 object-cover rounded-lg border" />
                        <button
                          type="button"
                          onClick={() => removePhoto(idx)}
                          className="absolute top-1 right-1 text-xs bg-red-500 text-white px-2 py-0.5 rounded opacity-0 group-hover:opacity-100 transition"
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Location Fields */}
              <div>
                <Label className="text-base font-medium flex items-center gap-2 mb-2">
                  <MapPin className="w-5 h-5" />
                  Service Location
                </Label>
                <div className="space-y-4 rounded-lg border p-4">
                  <div className="grid md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="city">Town/City</Label>
                      <Input
                        id="city"
                        placeholder="e.g., Toronto"
                        value={formData.city}
                        onChange={(e) => handleInputChange("city", e.target.value)}
                        className={errors.city ? "border-red-300" : ""}
                      />
                      {errors.city && <p className="text-red-600 text-sm mt-1">{errors.city}</p>}
                    </div>
                    <div>
                      <Label htmlFor="province">Province/State</Label>
                      <Input
                        id="province"
                        placeholder="e.g., Ontario"
                        value={formData.province}
                        onChange={(e) => handleInputChange("province", e.target.value)}
                        className={errors.province ? "border-red-300" : ""}
                      />
                      {errors.province && <p className="text-red-600 text-sm mt-1">{errors.province}</p>}
                    </div>
                  </div>
                  <div className="grid md:grid-cols-2 gap-4">
                     <div>
                      <Label htmlFor="postalCode">Postal Code</Label>
                      <Input
                        id="postalCode"
                        placeholder="e.g., M5V 2L9"
                        value={formData.postalCode}
                        onChange={(e) => handleInputChange("postalCode", e.target.value)}
                        className={errors.postalCode ? "border-red-300" : ""}
                      />
                      {errors.postalCode && <p className="text-red-600 text-sm mt-1">{errors.postalCode}</p>}
                    </div>
                    <div>
                      <Label htmlFor="country">Country</Label>
                      <Input
                        id="country"
                        placeholder="e.g., Canada"
                        value={formData.country}
                        onChange={(e) => handleInputChange("country", e.target.value)}
                        className={errors.country ? "border-red-300" : ""}
                      />
                      {errors.country && <p className="text-red-600 text-sm mt-1">{errors.country}</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Removed Estimated Budget field */}
            </CardContent>
          </Card>

          <div className="flex justify-end gap-3">
            <Link to={createPageUrl("CustomerDashboard")}>
              <Button variant="outline">
                Cancel
              </Button>
            </Link>
            <Button
              type="submit"
              disabled={isLoading}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {isLoading ? "Creating..." : (
                <>
                  <Plus className="w-4 h-4 mr-2" />
                  Post Listing
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
