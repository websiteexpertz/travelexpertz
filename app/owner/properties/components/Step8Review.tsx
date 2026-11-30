"use client";

import React from "react";
import { OwnerPropertyFormState } from "./types";
import {
  Building2,
  MapPin,
  Image as ImageIcon,
  BedDouble,
  Sparkles,
  ShieldCheck,
  Edit2,
  AlertCircle,
} from "lucide-react";

interface Step8Props {
  formData: OwnerPropertyFormState;
  goToStep: (step: number) => void;
  onSubmit: (asDraft: boolean) => Promise<void>;
  submitting: boolean;
  validationErrors: string[];
}

export default function Step8Review({
  formData,
  goToStep,
  onSubmit,
  submitting,
  validationErrors,
}: Step8Props) {
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 8: Review & Submit for Approval
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Carefully review your property details before sending to the Super Admin team for publication verification.
        </p>
      </div>

      {/* Validation Errors Box if non-draft submission attempted with missing fields */}
      {validationErrors.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>Please complete the following required items before submitting for approval:</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-[11px]">
            {validationErrors.map((err, idx) => (
              <li key={idx}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Section 1: Basic Info */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              1. Basic Information
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(1)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Property Name</span>
            <span className="font-bold text-slate-800">{formData.name || "—"}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Category & Type</span>
            <span className="font-semibold text-slate-800 capitalize">
              {formData.type} ({formData.propertyType})
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Star Rating</span>
            <span className="font-semibold text-amber-600">
              {formData.starCategory} Stars
            </span>
          </div>
        </div>

        <div>
          <span className="text-slate-400 block text-[11px]">Description</span>
          <p className="text-xs text-slate-600 line-clamp-3 mt-0.5 leading-relaxed">
            {formData.description || "—"}
          </p>
        </div>
      </div>

      {/* Section 2: Location & Address */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              2. Location & Address
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(2)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">State</span>
            <span className="font-bold text-slate-800">{formData.state || "—"}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">City / Destination</span>
            <span className="font-bold text-slate-800">{formData.city || "—"}</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Display Location</span>
            <span className="font-semibold text-slate-800">{formData.location || "—"}</span>
          </div>
        </div>

        <div className="text-xs">
          <span className="text-slate-400 block text-[11px]">Complete Address</span>
          <span className="font-medium text-slate-700">
            {formData.address || "—"} {formData.pinCode ? `(PIN: ${formData.pinCode})` : ""}
          </span>
        </div>
      </div>

      {/* Section 3: Media */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-purple-600" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              3. Property Media ({formData.images.length} Photos)
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(3)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>

        <div className="flex gap-2 overflow-x-auto py-1">
          {formData.image && (
            <div className="relative w-24 h-20 rounded-xl overflow-hidden border-2 border-blue-500 shrink-0">
              <img src={formData.image} alt="Cover" className="w-full h-full object-cover" />
              <span className="absolute bottom-1 left-1 bg-[#0066CC] text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                Cover
              </span>
            </div>
          )}
          {formData.images.map((img, i) => (
            <div key={i} className="w-20 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0">
              <img src={img} alt={`Gallery ${i}`} className="w-full h-full object-cover" />
            </div>
          ))}
        </div>
      </div>

      {/* Section 4 & 5: Rooms, Pricing & Capacity */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <BedDouble className="w-4 h-4 text-indigo-600" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              4 & 5. Rooms & Tariffs ({formData.rooms.length} Categories)
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(4)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>

        {formData.rooms.length === 0 ? (
          <p className="text-xs text-rose-600 font-semibold">No room categories defined.</p>
        ) : (
          <div className="divide-y divide-slate-100 text-xs">
            {formData.rooms.map((room, idx) => (
              <div key={room.id || idx} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800">{room.type}</span>
                  <span className="text-[11px] text-slate-400 block">
                    {room.bedType} • Max {room.maxGuests} guests • {room.availability} units
                  </span>
                </div>
                <div className="text-right">
                  <span className="font-extrabold text-slate-900">{formatCurrency(room.price)}</span>
                  <span className="text-[10px] text-slate-400 block">/ night</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Section 6: Amenities */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              6. Amenities ({formData.amenities.length} Selected)
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(6)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {formData.amenities.map((am) => (
            <span
              key={am}
              className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium text-xs"
            >
              {am}
            </span>
          ))}
        </div>
      </div>

      {/* Section 7: Policies & Host */}
      <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600" />
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              7. Policies & Host Contact
            </span>
          </div>
          <button
            type="button"
            onClick={() => goToStep(7)}
            className="text-xs font-semibold text-blue-600 hover:text-blue-700 flex items-center gap-1"
          >
            <Edit2 className="w-3 h-3" />
            <span>Edit</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Check-in / Checkout</span>
            <span className="font-semibold text-slate-800">
              {formData.checkInTime} to {formData.checkOutTime}
            </span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Cancellation Policy</span>
            <span className="font-semibold text-slate-800">Applied automatically by Yatra Expertz</span>
          </div>
          <div>
            <span className="text-slate-400 block text-[11px]">Host Contact</span>
            <span className="font-bold text-slate-800">
              {formData.hostName} ({formData.hostPhone})
            </span>
          </div>
        </div>
      </div>

      {/* Final Action Buttons */}
      <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onSubmit(true)}
          disabled={submitting}
          className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 font-semibold text-xs transition-colors"
        >
          {submitting ? "Saving Draft..." : "Save as Incomplete Draft"}
        </button>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => goToStep(7)}
            disabled={submitting}
            className="px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition-colors"
          >
            Back to Policies
          </button>

          <button
            type="button"
            onClick={() => onSubmit(false)}
            disabled={submitting}
            className="px-7 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-bold text-xs transition-all shadow-lg shadow-blue-900/40 hover:scale-[1.02]"
          >
            {submitting ? "Submitting for Approval..." : "Submit for Approval"}
          </button>
        </div>
      </div>
    </div>
  );
}
