"use client";

import React from "react";
import { OwnerPropertyFormState } from "./types";
import { Star } from "lucide-react";

interface Step1Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step1BasicInfo({ formData, setFormData }: Step1Props) {
  const handleTypeChange = (category: "hotel" | "homestay" | "villa" | "resort") => {
    let defaultPropertyType = "hotel";
    if (category === "homestay") defaultPropertyType = "Entire Place";
    else if (category === "villa") defaultPropertyType = "Villa";
    else if (category === "resort") defaultPropertyType = "Resort";

    setFormData((prev) => ({
      ...prev,
      type: category,
      propertyType: defaultPropertyType,
    }));
  };

  const homestayTypeOptions = [
    "Entire Place",
    "Private Room",
    "Shared Room",
    "Villa",
    "Flat",
    "Apartment",
    "Cottage",
    "Bungalow",
    "Farmhouse",
    "Penthouse",
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 1: Basic Information
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Provide foundational details about your property name, accommodation classification, and guest overview.
        </p>
      </div>

      <div className="space-y-5">
        {/* Property Category Select */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
            Property Category <span className="text-rose-500">*</span>
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { id: "hotel", label: "Hotel", desc: "Commercial lodging" },
              { id: "homestay", label: "Homestay", desc: "Local hosted stay" },
              { id: "villa", label: "Luxury Villa", desc: "Private standalone" },
              { id: "resort", label: "Resort", desc: "Holiday destination" },
            ].map((cat) => {
              const selected = formData.type === cat.id;
              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() =>
                    handleTypeChange(cat.id as "hotel" | "homestay" | "villa" | "resort")
                  }
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    selected
                      ? "bg-blue-50/80 border-[#0066CC] ring-2 ring-blue-500/20"
                      : "bg-white border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <span
                    className={`block font-bold text-sm ${
                      selected ? "text-[#0066CC]" : "text-slate-900"
                    }`}
                  >
                    {cat.label}
                  </span>
                  <span className="text-[11px] text-slate-400 block mt-0.5">
                    {cat.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Property Name */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Property Name <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={formData.name}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, name: e.target.value }))
            }
            placeholder="e.g., Grand Himalayan Resort & Spa"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Official business or property display name that will appear on booking vouchers and search results.
          </p>
        </div>

        {/* Property Sub-Type (Conditional for Homestay/Villa) */}
        {formData.type === "homestay" && (
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Homestay Type <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.propertyType}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, propertyType: e.target.value }))
              }
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              {homestayTypeOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Star Category (Hotels / Resorts) */}
        {(formData.type === "hotel" || formData.type === "resort") && (
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Star Rating Classification
            </label>
            <div className="flex items-center gap-2 flex-wrap">
              {[1, 2, 3, 4, 5, 7].map((stars) => {
                const selected = formData.starCategory === stars;
                return (
                  <button
                    type="button"
                    key={stars}
                    onClick={() =>
                      setFormData((prev) => ({ ...prev, starCategory: stars }))
                    }
                    className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                      selected
                        ? "bg-amber-500 text-white shadow-xs"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    <span>{stars} Star</span>
                    <Star className="w-3.5 h-3.5 fill-current" />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Description */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Property Description <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={5}
            value={formData.description}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, description: e.target.value }))
            }
            placeholder="Describe your property, atmosphere, proximity to major attractions, scenic views, and hospitality values..."
            className="w-full px-4 py-3 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed"
          />
          <div className="flex justify-between items-center text-[11px] text-slate-400 mt-1">
            <span>Minimum 20 characters recommended for optimal customer engagement.</span>
            <span>{formData.description.length} characters</span>
          </div>
        </div>
      </div>
    </div>
  );
}
