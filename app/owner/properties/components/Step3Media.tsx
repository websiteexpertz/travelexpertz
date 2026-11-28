"use client";

import React, { useState } from "react";
import { OwnerPropertyFormState } from "./types";
import { ImagePlus, Trash2, UploadCloud, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

interface Step3Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step3Media({ formData, setFormData }: Step3Props) {
  const [uploadingCover, setUploadingCover] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handleCoverUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setUploadError("Only image files (JPEG, PNG, WEBP) are supported.");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError("Image size must be less than 10MB.");
      return;
    }

    setUploadingCover(true);
    setUploadError(null);
    try {
      const data = new FormData();
      data.append("file", file);

      const res = await fetch("/api/upload", {
        method: "POST",
        body: data,
      });

      if (!res.ok) throw new Error("Cover upload failed");

      const json = await res.json();
      const imageUrl = json.url;

      setFormData((prev) => ({
        ...prev,
        image: imageUrl,
        images: prev.images.includes(imageUrl) ? prev.images : [imageUrl, ...prev.images],
      }));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to upload cover image.";
      setUploadError(msg);
    } finally {
      setUploadingCover(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingGallery(true);
    setUploadError(null);
    try {
      const data = new FormData();
      Array.from(files).forEach((file) => {
        if (file.type.startsWith("image/") && file.size <= 10 * 1024 * 1024) {
          data.append("file", file);
        }
      });

      const res = await fetch("/api/upload", {
        method: "POST",
        body: data,
      });

      if (!res.ok) throw new Error("Gallery images upload failed");

      const json = await res.json();
      const uploadedUrls: string[] = [];

      if (json.url) {
        uploadedUrls.push(json.url);
      } else if (Array.isArray(json.files)) {
        json.files.forEach((f: { url?: string }) => {
          if (f.url) uploadedUrls.push(f.url);
        });
      }

      setFormData((prev) => {
        const nextImages = [...prev.images];
        uploadedUrls.forEach((url) => {
          if (!nextImages.includes(url)) {
            nextImages.push(url);
          }
        });

        return {
          ...prev,
          image: prev.image || nextImages[0] || "",
          images: nextImages,
        };
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to upload gallery images.";
      setUploadError(msg);
    } finally {
      setUploadingGallery(false);
    }
  };

  const removeGalleryImage = (index: number) => {
    setFormData((prev) => {
      const nextImages = prev.images.filter((_, i) => i !== index);
      return {
        ...prev,
        image: prev.image === prev.images[index] ? nextImages[0] || "" : prev.image,
        images: nextImages,
      };
    });
  };

  const setAsCover = (url: string) => {
    setFormData((prev) => ({ ...prev, image: url }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 3: Property Media
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          High-resolution photos significantly increase booking conversion. Upload your primary banner cover and at least 3 gallery images.
        </p>
      </div>

      {uploadError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}

      {/* Primary Cover Image */}
      <div className="space-y-3">
        <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
          Cover Banner Image <span className="text-rose-500">*</span>
        </label>

        {formData.image ? (
          <div className="relative h-64 rounded-2xl overflow-hidden border border-slate-200 group">
            <img
              src={formData.image}
              alt="Property Cover"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-3">
              <label className="px-4 py-2 rounded-xl bg-white text-slate-800 text-xs font-bold cursor-pointer hover:bg-slate-100 shadow-md">
                <span>Replace Cover</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleCoverUpload}
                  className="hidden"
                />
              </label>
            </div>
            <div className="absolute bottom-3 left-3 bg-black/60 px-2.5 py-1 rounded-lg text-white text-[11px] font-semibold flex items-center gap-1.5 backdrop-blur-xs">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Primary Display Cover</span>
            </div>
          </div>
        ) : (
          <label className="border-2 border-dashed border-slate-300 rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer hover:border-blue-500 hover:bg-blue-50/20 transition-all">
            <input
              type="file"
              accept="image/*"
              onChange={handleCoverUpload}
              className="hidden"
            />
            {uploadingCover ? (
              <div className="flex flex-col items-center gap-2 text-blue-600">
                <Loader2 className="w-8 h-8 animate-spin" />
                <span className="text-xs font-bold">Uploading Cover to GridFS...</span>
              </div>
            ) : (
              <>
                <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mb-3">
                  <UploadCloud className="w-6 h-6" />
                </div>
                <span className="text-sm font-bold text-slate-900">
                  Click to upload main cover image
                </span>
                <span className="text-xs text-slate-400 mt-1">
                  Supports JPG, PNG, WEBP up to 10MB.
                </span>
              </>
            )}
          </label>
        )}
      </div>

      {/* Gallery Images */}
      <div className="space-y-3 pt-4 border-t border-slate-100">
        <div className="flex items-center justify-between">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
              Property Photo Gallery <span className="text-rose-500">*</span>
            </label>
            <span className="text-[11px] text-slate-400">
              {formData.images.length} photo{formData.images.length === 1 ? "" : "s"} uploaded (minimum 3 photos required for public approval)
            </span>
          </div>

          <label className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs cursor-pointer inline-flex items-center gap-2 transition-colors">
            {uploadingGallery ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
            ) : (
              <ImagePlus className="w-4 h-4 text-blue-400" />
            )}
            <span>Add Photos</span>
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleGalleryUpload}
              disabled={uploadingGallery}
              className="hidden"
            />
          </label>
        </div>

        {formData.images.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center">
            <p className="text-xs font-semibold text-slate-500">
              No gallery images uploaded yet. Add photos showcasing rooms, lobby, outdoor surroundings, and scenic views.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {formData.images.map((imgUrl, idx) => {
              const isCover = formData.image === imgUrl;
              return (
                <div
                  key={idx}
                  className="relative rounded-2xl overflow-hidden border border-slate-200 h-36 group bg-slate-100"
                >
                  <img
                    src={imgUrl}
                    alt={`Property photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-2">
                    {!isCover && (
                      <button
                        type="button"
                        onClick={() => setAsCover(imgUrl)}
                        className="px-2.5 py-1 rounded-lg bg-white/90 text-slate-900 text-[10px] font-bold hover:bg-white"
                        title="Set as main cover"
                      >
                        Make Cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => removeGalleryImage(idx)}
                      className="p-1.5 rounded-lg bg-rose-600 text-white text-xs hover:bg-rose-700"
                      title="Delete photo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {isCover && (
                    <span className="absolute top-2 left-2 bg-[#0066CC] text-white text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs">
                      Cover
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
