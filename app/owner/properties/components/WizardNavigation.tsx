"use client";

import React from "react";
import {
  Building2,
  MapPin,
  Image as ImageIcon,
  BedDouble,
  IndianRupee,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Save,
} from "lucide-react";

interface WizardNavProps {
  currentStep: number;
  onStepClick: (step: number) => void;
  onSaveDraft: () => void;
  savingDraft: boolean;
  isEditMode: boolean;
}

export const WIZARD_STEPS = [
  { step: 1, label: "Basic Information", icon: Building2 },
  { step: 2, label: "Location & Address", icon: MapPin },
  { step: 3, label: "Property Media", icon: ImageIcon },
  { step: 4, label: "Rooms & Accommodation", icon: BedDouble },
  { step: 5, label: "Pricing & Availability", icon: IndianRupee },
  { step: 6, label: "Amenities & Facilities", icon: Sparkles },
  { step: 7, label: "Property Policies", icon: ShieldCheck },
  { step: 8, label: "Review & Submit", icon: CheckCircle2 },
];

export default function WizardNavigation({
  currentStep,
  onStepClick,
  onSaveDraft,
  savingDraft,
}: WizardNavProps) {
  const progressPercent = Math.round((currentStep / WIZARD_STEPS.length) * 100);

  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-xs space-y-5">
      {/* Header & Progress */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Listing Progress
          </span>
          <span className="text-xs font-bold text-blue-600">
            Step {currentStep} of {WIZARD_STEPS.length} ({progressPercent}%)
          </span>
        </div>
        <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
          <div
            style={{ width: `${progressPercent}%` }}
            className="h-full bg-[#0066CC] rounded-full transition-all duration-300"
          />
        </div>
      </div>

      {/* Steps List */}
      <nav className="space-y-1" aria-label="Listing wizard steps">
        {WIZARD_STEPS.map((s) => {
          const isActive = currentStep === s.step;
          const isPassed = currentStep > s.step;

          return (
            <button
              key={s.step}
              type="button"
              onClick={() => onStepClick(s.step)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs transition-all ${
                isActive
                  ? "bg-blue-50 border border-blue-200 text-[#0066CC] font-bold shadow-2xs"
                  : isPassed
                  ? "text-slate-700 hover:bg-slate-50 font-medium"
                  : "text-slate-400 hover:text-slate-600 hover:bg-slate-50 font-normal"
              }`}
            >
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 ${
                  isActive
                    ? "bg-[#0066CC] text-white"
                    : isPassed
                    ? "bg-emerald-100 text-emerald-700"
                    : "bg-slate-100 text-slate-400"
                }`}
              >
                {isPassed ? "✓" : s.step}
              </div>

              <div className="min-w-0 flex-1 truncate">
                <span className="block truncate">{s.label}</span>
              </div>
            </button>
          );
        })}
      </nav>

      {/* Save Draft Action */}
      <div className="pt-3 border-t border-slate-100">
        <button
          type="button"
          onClick={onSaveDraft}
          disabled={savingDraft}
          className="w-full py-2.5 px-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{savingDraft ? "Saving Draft..." : "Save Progress as Draft"}</span>
        </button>
      </div>
    </div>
  );
}
