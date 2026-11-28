"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronRight,
  ChevronLeft,
  Save,
  CheckCircle2,
  Loader2,
} from "lucide-react";

import {
  OwnerPropertyFormState,
  INITIAL_PROPERTY_STATE,
} from "../components/types";
import WizardNavigation, {
  WIZARD_STEPS,
} from "../components/WizardNavigation";

import Step1BasicInfo from "../components/Step1BasicInfo";
import Step2Location from "../components/Step2Location";
import Step3Media from "../components/Step3Media";
import Step4Rooms from "../components/Step4Rooms";
import Step5PricingAvailability from "../components/Step5PricingAvailability";
import Step6Amenities from "../components/Step6Amenities";
import Step7Policies from "../components/Step7Policies";
import Step8Review from "../components/Step8Review";

function PropertyWizardInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get("edit");
  const stepParam = searchParams.get("step");

  const [currentStep, setCurrentStep] = useState<number>(1);
  const [formData, setFormData] =
    useState<OwnerPropertyFormState>(INITIAL_PROPERTY_STATE);
  const [loadingProperty, setLoadingProperty] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [savingDraft, setSavingDraft] = useState<boolean>(false);
  const [successBanner, setSuccessBanner] = useState<{
    status: string;
    message: string;
  } | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  // Hydrate step from query param if provided
  useEffect(() => {
    if (stepParam) {
      const parsed = parseInt(stepParam, 10);
      if (!isNaN(parsed) && parsed >= 1 && parsed <= 8) {
        setCurrentStep(parsed);
      }
    }
  }, [stepParam]);

  const preloadHostInfo = useCallback(() => {
    try {
      const stored =
        localStorage.getItem("owner") || localStorage.getItem("user");
      if (stored) {
        const parsed = JSON.parse(stored);
        setFormData((prev) => ({
          ...prev,
          hostName: prev.hostName || parsed.ownerName || parsed.name || "",
          hostEmail: prev.hostEmail || parsed.email || "",
          hostPhone: prev.hostPhone || parsed.phone || parsed.mobile || "",
        }));
      }
    } catch (e) {
      console.error("Error preloading host info:", e);
    }
  }, []);

  const fetchExistingProperty = useCallback(async (id: string) => {
    setLoadingProperty(true);
    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {};
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const res = await fetch(`/api/owner/properties/${id}`, {
        headers,
        credentials: "include",
      });

      if (!res.ok) {
        alert("Failed to load property details for editing.");
        router.push("/owner/properties");
        return;
      }

      const json = await res.json();
      const p = json.property;

      setFormData({
        _id: p._id,
        name: p.name || "",
        type: p.type || "hotel",
        propertyType: p.propertyType || "hotel",
        description: p.description || "",
        starCategory: p.starCategory || 3,

        state: p.state || "",
        city: p.city || "",
        location: p.location || "",
        address: p.address || "",
        pinCode: p.pinCode || p.pincode || "",
        landmark: p.landmark || "",
        latitude: p.latitude || 0,
        longitude: p.longitude || 0,
        mapUrl: p.mapUrl || "",

        image: p.image || p.images?.[0] || "",
        images: Array.isArray(p.images) ? p.images : [],

        rooms: Array.isArray(p.rooms) ? p.rooms : [],
        price: p.price || 0,

        amenities: Array.isArray(p.amenities) ? p.amenities : [],
        nearbyPlaces: Array.isArray(p.nearbyPlaces) ? p.nearbyPlaces : [],

        checkInTime: p.checkInTime || "2:00 PM",
        checkOutTime: p.checkOutTime || "11:00 AM",
        policies: p.policies || {
          cancellation: "Free cancellation up to 24 hours before check-in",
          checkIn: "Check-in from 2:00 PM with valid government ID",
          checkOut: "Check-out by 11:00 AM",
          pets: "Pets not allowed",
        },
        hostName: p.hostName || "",
        hostEmail: p.hostEmail || "",
        hostPhone: p.hostPhone || "",
        customFields: p.customFields || {},
        status: p.status || "draft",
        rejectionReason: p.rejectionReason,
      });
    } catch (err) {
      console.error("Error fetching property:", err);
      alert("Error loading property");
    } finally {
      setLoadingProperty(false);
    }
  }, [router]);

  // Load existing property if in edit mode, or preload host details
  useEffect(() => {
    if (editId) {
      fetchExistingProperty(editId);
    } else {
      preloadHostInfo();
    }
  }, [editId, fetchExistingProperty, preloadHostInfo]);

  const validateStep = (step: number): string | null => {
    if (step === 1) {
      if (!formData.name.trim() || formData.name.trim().length < 3) {
        return "Please enter a valid property name (minimum 3 characters).";
      }
      if (!formData.description.trim() || formData.description.trim().length < 20) {
        return "Please enter a property description (minimum 20 characters).";
      }
    } else if (step === 2) {
      if (!formData.state) return "Please select a state.";
      if (!formData.city) return "Please select a city.";
      if (!formData.address.trim()) return "Please provide the complete street address.";
    } else if (step === 3) {
      if (!formData.image && formData.images.length === 0) {
        return "Please upload a primary cover photo.";
      }
    } else if (step === 4) {
      if (formData.rooms.length === 0) {
        return "Please configure at least one room category.";
      }
    } else if (step === 6) {
      if (formData.amenities.length === 0) {
        return "Please select at least one property amenity.";
      }
    } else if (step === 7) {
      if (!formData.hostName.trim()) return "Please enter host name.";
      if (!formData.hostPhone.trim() || formData.hostPhone.length < 10) {
        return "Please enter a valid 10-digit host mobile number.";
      }
    }
    return null;
  };

  const handleNext = () => {
    const error = validateStep(currentStep);
    if (error) {
      alert(error);
      return;
    }
    setCurrentStep((s) => Math.min(s + 1, 8));
  };

  const handlePrevious = () => {
    setCurrentStep((s) => Math.max(s - 1, 1));
  };

  const handleSubmit = async (asDraft: boolean) => {
    // If submitting for approval, perform full validation across all steps
    if (!asDraft) {
      const errors: string[] = [];
      if (!formData.name.trim() || formData.name.trim().length < 3) {
        errors.push("Step 1: Property name is required (min 3 characters).");
      }
      if (!formData.description.trim() || formData.description.trim().length < 20) {
        errors.push("Step 1: Property description is required (min 20 characters).");
      }
      if (!formData.state || !formData.city) {
        errors.push("Step 2: State and City selection are required.");
      }
      if (!formData.address.trim()) {
        errors.push("Step 2: Complete street address is required.");
      }
      if (!formData.image) {
        errors.push("Step 3: Cover image is required.");
      }
      if (formData.images.length < 3) {
        errors.push("Step 3: At least 3 gallery photos are required for public review.");
      }
      if (formData.rooms.length === 0) {
        errors.push("Step 4: At least one room category is required.");
      }
      if (formData.amenities.length === 0) {
        errors.push("Step 6: At least one amenity must be selected.");
      }
      if (!formData.hostName.trim() || !formData.hostPhone.trim() || formData.hostPhone.length < 10) {
        errors.push("Step 7: Valid host name and 10-digit mobile number are required.");
      }

      if (errors.length > 0) {
        setValidationErrors(errors);
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
    }

    setValidationErrors([]);
    if (asDraft) {
      setSavingDraft(true);
    } else {
      setSubmitting(true);
    }

    try {
      const token =
        localStorage.getItem("ownerToken") || localStorage.getItem("token");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (token) headers["Authorization"] = `Bearer ${token}`;

      const payload = {
        ...formData,
        status: asDraft ? "draft" : "pending",
        submitForApproval: !asDraft,
      };

      const url = editId
        ? `/api/owner/properties/${editId}`
        : "/api/owner/properties";
      const method = editId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers,
        credentials: "include",
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || "Submission failed");
      }

      setSuccessBanner({
        status: asDraft ? "draft" : "pending",
        message: asDraft
          ? "Property draft saved successfully. You can return and complete this listing at any time."
          : "Property submitted for administrative review! The Super Admin team will verify your listing before it is published.",
      });

      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error saving property";
      alert("Error saving property: " + msg);
    } finally {
      setSubmitting(false);
      setSavingDraft(false);
    }
  };

  if (loadingProperty) {
    return (
      <div className="py-24 text-center space-y-3">
        <Loader2 className="w-8 h-8 animate-spin text-[#0066CC] mx-auto" />
        <p className="text-xs font-semibold text-slate-500">
          Loading property details into wizard...
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-16">
      {/* Top Header & Back Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/owner/properties"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to My Properties</span>
          </Link>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {editId ? `Edit Property: ${formData.name || "Draft"}` : "List Your Property"}
          </h1>
          <p className="text-xs text-slate-500">
            Complete the 8-step listing wizard to publish your hotel or homestay across Yatra Expertz.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleSubmit(true)}
            disabled={savingDraft || submitting}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs inline-flex items-center gap-2 transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-slate-400" />
            <span>{savingDraft ? "Saving..." : "Save Draft"}</span>
          </button>
        </div>
      </div>

      {/* Success Notification Banner */}
      {successBanner && (
        <div className="p-6 rounded-[14px] bg-emerald-50 border border-emerald-200 text-emerald-900 shadow-xs space-y-3">
          <div className="flex items-center gap-2 font-bold text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            <span>{successBanner.message}</span>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <Link
              href="/owner/properties"
              className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-semibold text-xs hover:bg-emerald-800 transition-colors"
            >
              View My Properties
            </Link>
            <Link
              href="/owner/dashboard"
              className="px-5 py-2 rounded-xl bg-white border border-emerald-300 text-emerald-800 font-semibold text-xs hover:bg-emerald-100/50 transition-colors"
            >
              Back to Dashboard
            </Link>
          </div>
        </div>
      )}

      {/* Main Two-Column Wizard Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Column: Step Navigation */}
        <div className="lg:col-span-1 lg:sticky lg:top-24">
          <WizardNavigation
            currentStep={currentStep}
            onStepClick={(s) => setCurrentStep(s)}
            onSaveDraft={() => handleSubmit(true)}
            savingDraft={savingDraft}
            isEditMode={Boolean(editId)}
          />
        </div>

        {/* Right Column: Active Step Card */}
        <div className="lg:col-span-3 space-y-6">
          <div className="bg-white rounded-[14px] p-6 sm:p-8 border border-slate-200/90 shadow-xs">
            {currentStep === 1 && (
              <Step1BasicInfo formData={formData} setFormData={setFormData} />
            )}
            {currentStep === 2 && (
              <Step2Location formData={formData} setFormData={setFormData} />
            )}
            {currentStep === 3 && (
              <Step3Media formData={formData} setFormData={setFormData} />
            )}
            {currentStep === 4 && (
              <Step4Rooms formData={formData} setFormData={setFormData} />
            )}
            {currentStep === 5 && (
              <Step5PricingAvailability
                formData={formData}
                setFormData={setFormData}
              />
            )}
            {currentStep === 6 && (
              <Step6Amenities formData={formData} setFormData={setFormData} />
            )}
            {currentStep === 7 && (
              <Step7Policies formData={formData} setFormData={setFormData} />
            )}
            {currentStep === 8 && (
              <Step8Review
                formData={formData}
                goToStep={(s) => setCurrentStep(s)}
                onSubmit={handleSubmit}
                submitting={submitting}
                validationErrors={validationErrors}
              />
            )}

            {/* Bottom Step Navigation Controls (Steps 1 through 7) */}
            {currentStep < 8 && (
              <div className="pt-6 mt-6 border-t border-slate-100 flex items-center justify-between">
                <button
                  type="button"
                  onClick={handlePrevious}
                  disabled={currentStep === 1}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors disabled:opacity-30 inline-flex items-center gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>Previous</span>
                </button>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleSubmit(true)}
                    disabled={savingDraft}
                    className="hidden sm:inline-flex px-4 py-2.5 rounded-xl border border-slate-200 text-slate-600 text-xs font-semibold hover:bg-slate-50"
                  >
                    <span>Save Draft</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-6 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white text-xs font-bold transition-all shadow-md shadow-blue-900/30 inline-flex items-center gap-1.5"
                  >
                    <span>Next: {WIZARD_STEPS[currentStep]?.label || "Next"}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OwnerAddPropertyPage() {
  return (
    <Suspense
      fallback={
        <div className="py-24 text-center text-xs text-slate-400">
          Loading listing wizard...
        </div>
      }
    >
      <PropertyWizardInner />
    </Suspense>
  );
}
