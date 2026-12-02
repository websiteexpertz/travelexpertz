"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  MapPin,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
} from "lucide-react";

export type ExperienceCategory =
  | "things_to_do"
  | "cafes_restaurants"
  | "attractions"
  | "shopping";

export interface ExperienceFormDestination {
  destinationLevel: "state" | "city";
  countryName: string;
  stateId: string;
  stateName: string;
  cityId: string | null;
  cityName: string | null;
}

export interface InitialExperienceData {
  _id: string;
  destinationLevel: "state" | "city";
  countryName: string;
  stateId: string;
  stateName: string;
  cityId: string | null;
  cityName: string | null;
  category: ExperienceCategory;
  title: string;
  coverImage: string;
  galleryImages: string[];
  shortDescription: string;
  detailedDescription: string;
  address: string;
  googleMapsUrl: string;
  categoryDetails: Record<string, string>;
  displayOrder: number;
  isFeatured: boolean;
  status: "draft" | "published";
}

interface ExperienceFormProps {
  mode: "create" | "edit";
  destination: ExperienceFormDestination;
  initialCategory?: ExperienceCategory;
  initialData?: InitialExperienceData | null;
}

const CATEGORY_OPTIONS: Array<{
  id: ExperienceCategory;
  label: string;
  titleLabel: string;
}> = [
  {
    id: "things_to_do",
    label: "Things to Do",
    titleLabel: "Activity Name",
  },
  {
    id: "cafes_restaurants",
    label: "Famous Cafés & Restaurants",
    titleLabel: "Café / Restaurant Name",
  },
  {
    id: "attractions",
    label: "Famous Attractions",
    titleLabel: "Attraction Name",
  },
  {
    id: "shopping",
    label: "Shopping",
    titleLabel: "Market / Shopping Place Name",
  },
];

export default function ExperienceForm({
  mode,
  destination,
  initialCategory = "things_to_do",
  initialData,
}: ExperienceFormProps) {
  const router = useRouter();

  const [category, setCategory] = useState<ExperienceCategory>(
    initialData?.category || initialCategory,
  );
  const [title, setTitle] = useState(initialData?.title || "");
  const [coverImage, setCoverImage] = useState(initialData?.coverImage || "");
  const [galleryImages, setGalleryImages] = useState<string[]>(
    initialData?.galleryImages || [],
  );
  const [shortDescription, setShortDescription] = useState(
    initialData?.shortDescription || "",
  );
  const [detailedDescription, setDetailedDescription] = useState(
    initialData?.detailedDescription || "",
  );
  const [address, setAddress] = useState(initialData?.address || "");
  const [googleMapsUrl, setGoogleMapsUrl] = useState(
    initialData?.googleMapsUrl || "",
  );
  const [categoryDetails, setCategoryDetails] = useState<Record<string, string>>(
    initialData?.categoryDetails || {},
  );
  const [displayOrder, setDisplayOrder] = useState<string>(
    initialData?.displayOrder ? String(initialData.displayOrder) : "1",
  );
  const [status, setStatus] = useState<"draft" | "published">(
    initialData?.status || "draft",
  );
  const [isFeatured, setIsFeatured] = useState<boolean>(
    Boolean(initialData?.isFeatured),
  );

  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const activeCategoryMeta =
    CATEGORY_OPTIONS.find((c) => c.id === category) || CATEGORY_OPTIONS[0];

  const handleCategoryChange = (nextCat: ExperienceCategory) => {
    setCategory(nextCat);
    setCategoryDetails({});
  };

  const setDetailField = (key: string, value: string) => {
    setCategoryDetails((prev) => ({ ...prev, [key]: value }));
  };

  const uploadSingleFile = async (file: File): Promise<string> => {
    const fd = new FormData();
    fd.append("file", file);
    const res = await fetch("/api/upload", {
      method: "POST",
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) {
      throw new Error(data.error || "Image upload failed");
    }
    return data.url;
  };

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    setUploadingCover(true);
    try {
      const url = await uploadSingleFile(file);
      setCoverImage(url);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to upload cover image.");
    } finally {
      setUploadingCover(false);
      e.target.value = "";
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorMsg("");
    setUploadingGallery(true);
    try {
      const uploaded = await Promise.all(files.map((f) => uploadSingleFile(f)));
      setGalleryImages((prev) => [...prev, ...uploaded].slice(0, 10));
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to upload gallery image(s).");
    } finally {
      setUploadingGallery(false);
      e.target.value = "";
    }
  };

  const backHref = `/admin/destinations/explore?level=${destination.destinationLevel}&country=${encodeURIComponent(
    destination.countryName,
  )}&stateId=${encodeURIComponent(destination.stateId)}${
    destination.cityId ? `&cityId=${encodeURIComponent(destination.cityId)}` : ""
  }&category=${encodeURIComponent(category)}`;

  const handleSubmit = async (targetStatus: "draft" | "published") => {
    setErrorMsg("");
    setSuccessMsg("");

    if (!title.trim() || title.trim().length < 2) {
      setErrorMsg(`${activeCategoryMeta.titleLabel} is required.`);
      return;
    }

    if (targetStatus === "published") {
      if (!coverImage.trim()) {
        setErrorMsg("Cover image is required before publishing.");
        return;
      }
      if (!shortDescription.trim() || shortDescription.trim().length < 5) {
        setErrorMsg("Short description is required before publishing.");
        return;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        destinationLevel: destination.destinationLevel,
        countryName: destination.countryName,
        stateId: destination.stateId,
        cityId: destination.cityId,
        category,
        title: title.trim(),
        coverImage: coverImage.trim(),
        galleryImages,
        shortDescription: shortDescription.trim(),
        detailedDescription: detailedDescription.trim(),
        address: address.trim(),
        googleMapsUrl: googleMapsUrl.trim(),
        categoryDetails,
        displayOrder: Number(displayOrder) || 1,
        isFeatured,
        status: targetStatus,
      };

      const url =
        mode === "create"
          ? "/api/admin/destination-experiences"
          : `/api/admin/destination-experiences/${initialData?._id}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.error || "Unable to save destination content.");
        return;
      }

      setStatus(targetStatus);
      setSuccessMsg(
        targetStatus === "published"
          ? "Published successfully! Redirecting..."
          : "Saved as draft! Redirecting...",
      );
      setTimeout(() => {
        router.push(backHref);
      }, 700);
    } catch {
      setErrorMsg("Network error while saving content.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <Link
        href={backHref}
        style={{ textDecoration: "none" }}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#475569] hover:text-[#0066CC]"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back to Explore Destinations</span>
      </Link>

      <div className="bg-white rounded-[14px] border border-[#E2E8F0] p-6 sm:p-7 space-y-6 shadow-2xs">
        <div>
          <h2 style={{ margin: 0, fontSize: "22px", fontWeight: 700, color: "#0F172A" }}>
            {mode === "create"
              ? "Add New Destination Content"
              : "Edit Destination Content"}
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "14px", color: "#475569" }}>
            Create an experience or recommendation for the selected destination.
          </p>
        </div>

        {/* Selected Destination Summary */}
        <div className="p-4 rounded-xl bg-[#EFF6FF] border border-blue-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <MapPin className="w-5 h-5 text-[#0066CC] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#0066CC] m-0">
                Selected Destination:{" "}
                {destination.destinationLevel === "city"
                  ? destination.cityName
                  : destination.stateName}
              </p>
              <p className="text-xs text-[#475569] m-0 mt-0.5">
                {destination.countryName} / {destination.stateName}
                {destination.destinationLevel === "city" && destination.cityName
                  ? ` / ${destination.cityName}`
                  : ""}{" "}
                ·{" "}
                {destination.destinationLevel === "city"
                  ? "City-level content"
                  : "State-level content"}
              </p>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-[#DC2626]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#15803D]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Category & Title */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              Category <span className="text-[#DC2626]">*</span>
            </label>
            <select
              value={category}
              onChange={(e) => handleCategoryChange(e.target.value as ExperienceCategory)}
              className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] bg-white focus:outline-none focus:border-[#0066CC]"
            >
              {CATEGORY_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
              {activeCategoryMeta.titleLabel} <span className="text-[#DC2626]">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`Enter ${activeCategoryMeta.titleLabel.toLowerCase()}`}
              maxLength={140}
              className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:border-[#0066CC]"
            />
          </div>
        </div>

        {/* Cover Image Upload (16:9 preview + GridFS /api/upload) */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#0F172A]">
            Cover Image <span className="text-[#DC2626]">*</span>{" "}
            <span className="text-[#64748B] font-normal">(Recommended 16:9)</span>
          </label>

          {coverImage ? (
            <div className="relative rounded-xl overflow-hidden border border-[#E2E8F0] bg-slate-100 max-w-md aspect-video">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={coverImage}
                alt="Cover preview"
                className="w-full h-full object-cover"
              />
              <div className="absolute bottom-2.5 right-2.5 flex gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-slate-900/80 text-white text-xs font-semibold cursor-pointer hover:bg-slate-900">
                  {uploadingCover ? "Uploading..." : "Replace Cover"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleCoverUpload}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setCoverImage("")}
                  className="px-2.5 py-1.5 rounded-lg bg-red-600/90 text-white text-xs font-semibold hover:bg-red-700"
                >
                  Remove
                </button>
              </div>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center p-7 rounded-xl border-2 border-dashed border-[#CBD5E1] bg-slate-50/70 hover:bg-slate-50 cursor-pointer transition-colors">
              {uploadingCover ? (
                <Loader2 className="w-6 h-6 animate-spin text-[#0066CC] mb-2" />
              ) : (
                <Upload className="w-6 h-6 text-[#0066CC] mb-2" />
              )}
              <span className="text-sm font-semibold text-[#0066CC]">
                {uploadingCover ? "Uploading cover image..." : "Upload Cover Photograph"}
              </span>
              <span className="text-xs text-[#64748B] mt-0.5">JPG, PNG or WebP</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleCoverUpload}
                className="hidden"
              />
            </label>
          )}
        </div>

        {/* Additional Gallery Images */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#0F172A]">
            Additional Images (Optional)
          </label>
          <div className="flex flex-wrap gap-3">
            {galleryImages.map((img, idx) => (
              <div
                key={`${img}-${idx}`}
                className="relative w-28 h-20 rounded-lg overflow-hidden border border-[#E2E8F0] bg-slate-100"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() =>
                    setGalleryImages((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="absolute top-1 right-1 p-1 rounded-full bg-red-600 text-white hover:bg-red-700"
                  aria-label="Remove gallery image"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}

            {galleryImages.length < 10 && (
              <label className="w-28 h-20 rounded-lg border-2 border-dashed border-[#CBD5E1] flex flex-col items-center justify-center text-xs font-semibold text-[#475569] hover:border-[#0066CC] hover:text-[#0066CC] cursor-pointer">
                {uploadingGallery ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4 mb-0.5" />
                )}
                <span>{uploadingGallery ? "Uploading" : "Add Image"}</span>
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleGalleryUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {/* Descriptions */}
        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
            Short Description <span className="text-[#DC2626]">*</span>
          </label>
          <textarea
            rows={2}
            value={shortDescription}
            onChange={(e) => setShortDescription(e.target.value)}
            placeholder="Short description displayed on the website card"
            maxLength={400}
            className="w-full px-3.5 py-2.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:border-[#0066CC]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
            Detailed Description
          </label>
          <textarea
            rows={4}
            value={detailedDescription}
            onChange={(e) => setDetailedDescription(e.target.value)}
            placeholder="Enter complete destination information shown when visitors click Explore More"
            maxLength={3000}
            className="w-full px-3.5 py-2.5 rounded-[8px] border border-[#CBD5E1] text-sm text-[#0F172A] focus:outline-none focus:border-[#0066CC]"
          />
        </div>

        <hr className="border-[#E2E8F0]" />

        {/* Dynamic Category-Specific Additional Information */}
        <div className="space-y-4">
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0F172A" }}>
            Additional Information
          </h3>

          {category === "things_to_do" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Activity Duration
                </label>
                <input
                  type="text"
                  value={categoryDetails.duration || ""}
                  onChange={(e) => setDetailField("duration", e.target.value)}
                  placeholder="Optional (e.g., 2–3 hours)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Best Time to Visit
                </label>
                <input
                  type="text"
                  value={categoryDetails.bestTimeToVisit || ""}
                  onChange={(e) => setDetailField("bestTimeToVisit", e.target.value)}
                  placeholder="Optional (e.g., Morning / Oct–Mar)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Approximate Cost (₹)
                </label>
                <input
                  type="text"
                  value={categoryDetails.approximateCost || ""}
                  onChange={(e) => setDetailField("approximateCost", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Activity Type
                </label>
                <input
                  type="text"
                  value={categoryDetails.activityType || ""}
                  onChange={(e) => setDetailField("activityType", e.target.value)}
                  placeholder="Optional (e.g., Sightseeing, Heritage Walk)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
            </div>
          )}

          {category === "cafes_restaurants" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Cuisine
                </label>
                <input
                  type="text"
                  value={categoryDetails.cuisine || ""}
                  onChange={(e) => setDetailField("cuisine", e.target.value)}
                  placeholder="Optional (e.g., North Indian, Café)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Approximate Cost for Two (₹)
                </label>
                <input
                  type="text"
                  value={categoryDetails.costForTwo || ""}
                  onChange={(e) => setDetailField("costForTwo", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Opening Hours
                </label>
                <input
                  type="text"
                  value={categoryDetails.openingHours || ""}
                  onChange={(e) => setDetailField("openingHours", e.target.value)}
                  placeholder="Optional (e.g., 8:00 AM – 10:30 PM)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Food Speciality
                </label>
                <input
                  type="text"
                  value={categoryDetails.foodSpeciality || ""}
                  onChange={(e) => setDetailField("foodSpeciality", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
            </div>
          )}

          {category === "attractions" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Opening Hours
                </label>
                <input
                  type="text"
                  value={categoryDetails.openingHours || ""}
                  onChange={(e) => setDetailField("openingHours", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Entry Fee (₹)
                </label>
                <input
                  type="text"
                  value={categoryDetails.entryFee || ""}
                  onChange={(e) => setDetailField("entryFee", e.target.value)}
                  placeholder="Optional (leave blank if unspecified)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Recommended Visit Duration
                </label>
                <input
                  type="text"
                  value={categoryDetails.visitDuration || ""}
                  onChange={(e) => setDetailField("visitDuration", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Best Time to Visit
                </label>
                <input
                  type="text"
                  value={categoryDetails.bestTimeToVisit || ""}
                  onChange={(e) => setDetailField("bestTimeToVisit", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
            </div>
          )}

          {category === "shopping" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Famous For
                </label>
                <input
                  type="text"
                  value={categoryDetails.famousFor || ""}
                  onChange={(e) => setDetailField("famousFor", e.target.value)}
                  placeholder="Optional (e.g., Handicrafts, Textiles)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Market Timings
                </label>
                <input
                  type="text"
                  value={categoryDetails.marketTimings || ""}
                  onChange={(e) => setDetailField("marketTimings", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Price Range
                </label>
                <input
                  type="text"
                  value={categoryDetails.priceRange || ""}
                  onChange={(e) => setDetailField("priceRange", e.target.value)}
                  placeholder="Optional"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                  Shopping Category
                </label>
                <input
                  type="text"
                  value={categoryDetails.shoppingCategory || ""}
                  onChange={(e) => setDetailField("shoppingCategory", e.target.value)}
                  placeholder="Optional (e.g., Local Market, Mall)"
                  className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Address / Location
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter address or area"
                className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Google Maps Link (Optional)
              </label>
              <input
                type="url"
                value={googleMapsUrl}
                onChange={(e) => setGoogleMapsUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
              />
            </div>
          </div>
        </div>

        <hr className="border-[#E2E8F0]" />

        {/* Display Settings */}
        <div className="space-y-4">
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700, color: "#0F172A" }}>
            Display Settings
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Display Order
              </label>
              <input
                type="number"
                min={1}
                value={displayOrder}
                onChange={(e) => setDisplayOrder(e.target.value)}
                className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0F172A] mb-1.5">
                Current Publication Status
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as "draft" | "published")}
                className="w-full h-[44px] px-3.5 rounded-[8px] border border-[#CBD5E1] text-sm bg-white"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer text-sm font-medium text-[#0F172A]">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="accent-[#0066CC] w-4 h-4 rounded"
            />
            <span>Mark as Featured</span>
          </label>
        </div>

        <hr className="border-[#E2E8F0]" />

        {/* Form Actions */}
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-3">
          <Link
            href={backHref}
            style={{ textDecoration: "none" }}
            className="inline-flex items-center justify-center px-5 h-[42px] rounded-[10px] border border-[#CBD5E1] text-sm font-semibold text-[#334155] hover:bg-slate-50"
          >
            Cancel
          </Link>

          <button
            type="button"
            disabled={submitting || uploadingCover || uploadingGallery}
            onClick={() => handleSubmit("draft")}
            className="inline-flex items-center justify-center gap-2 px-5 h-[42px] rounded-[10px] border border-[#0066CC] text-sm font-semibold text-[#0066CC] bg-white hover:bg-blue-50 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>Save as Draft</span>
          </button>

          <button
            type="button"
            disabled={submitting || uploadingCover || uploadingGallery}
            onClick={() => handleSubmit("published")}
            className="inline-flex items-center justify-center gap-2 px-6 h-[42px] rounded-[10px] bg-[#0066CC] hover:bg-blue-700 text-sm font-semibold text-white disabled:opacity-50"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{mode === "create" ? "Publish" : "Save & Publish"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
