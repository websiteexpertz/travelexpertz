"use client";

import React, { useEffect, useState } from "react";
import { OwnerPropertyFormState } from "./types";

interface Step2Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step2Location({ formData, setFormData }: Step2Props) {
  const [statesList, setStatesList] = useState<string[]>([]);
  const [citiesList, setCitiesList] = useState<string[]>([]);
  const [loadingStates, setLoadingStates] = useState(false);
  const [loadingCities, setLoadingCities] = useState(false);

  // Load States on mount
  useEffect(() => {
    async function loadStates() {
      try {
        setLoadingStates(true);
        const res = await fetch("/api/hotels/cities-states");
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.states)) {
            setStatesList(json.states.filter(Boolean));
          }
        }
      } catch (err) {
        console.error("Failed to load states:", err);
      } finally {
        setLoadingStates(false);
      }
    }
    loadStates();
  }, []);

  // Load Cities when state changes
  useEffect(() => {
    if (!formData.state) {
      setCitiesList([]);
      return;
    }

    async function loadCities() {
      try {
        setLoadingCities(true);
        const res = await fetch(
          `/api/hotels/cities-states?state=${encodeURIComponent(formData.state)}`
        );
        if (res.ok) {
          const json = await res.json();
          if (Array.isArray(json.cities)) {
            setCitiesList(json.cities.filter(Boolean));
          }
        }
      } catch (err) {
        console.error("Failed to load cities for state:", err);
      } finally {
        setLoadingCities(false);
      }
    }
    loadCities();
  }, [formData.state]);

  const handleStateSelect = (selectedState: string) => {
    setFormData((prev) => ({
      ...prev,
      state: selectedState,
      city: "", // Invalidate child city selection when state changes
      location: selectedState ? `${prev.city ? prev.city + ", " : ""}${selectedState}` : "",
    }));
  };

  const handleCitySelect = (selectedCity: string) => {
    setFormData((prev) => ({
      ...prev,
      city: selectedCity,
      location: `${selectedCity}, ${prev.state}`.trim(),
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 2: Location & Address
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Accurate location details ensure your property appears in destination searches and GPS navigation for guests.
        </p>
      </div>

      <div className="space-y-5">
        {/* Dependent Dropdowns: State & City */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              State / Union Territory <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.state}
              onChange={(e) => handleStateSelect(e.target.value)}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">
                {loadingStates ? "Loading states..." : "Select State"}
              </option>
              {statesList.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
              {/* Fallback for states not in DB yet */}
              {!statesList.includes(formData.state) && formData.state && (
                <option value={formData.state}>{formData.state}</option>
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              City / Destination <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.city}
              onChange={(e) => handleCitySelect(e.target.value)}
              disabled={!formData.state}
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white disabled:bg-slate-100 disabled:text-slate-400"
            >
              <option value="">
                {!formData.state
                  ? "Select a State first"
                  : loadingCities
                  ? "Loading cities..."
                  : "Select City"}
              </option>
              {citiesList.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              {/* Fallback option if city was manually specified */}
              {!citiesList.includes(formData.city) && formData.city && (
                <option value={formData.city}>{formData.city}</option>
              )}
            </select>
          </div>
        </div>

        {/* Display Location */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Display Location / Area Summary <span className="text-rose-500">*</span>
          </label>
          <input
            type="text"
            value={formData.location}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, location: e.target.value }))
            }
            placeholder="e.g., Old Manali, Himachal Pradesh"
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          <p className="text-[11px] text-slate-400 mt-1">
            Short location tag displayed on search cards and property headers.
          </p>
        </div>

        {/* Street Address */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Complete Street Address <span className="text-rose-500">*</span>
          </label>
          <textarea
            rows={3}
            value={formData.address}
            onChange={(e) =>
              setFormData((prev) => ({ ...prev, address: e.target.value }))
            }
            placeholder="Door No, Street Name, Lane, Locality, Ward..."
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* PIN Code & Landmark */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Postal PIN Code
            </label>
            <input
              type="text"
              maxLength={6}
              value={formData.pinCode}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  pinCode: e.target.value.replace(/\D/g, ""),
                }))
              }
              placeholder="e.g., 175131"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Prominent Landmark
            </label>
            <input
              type="text"
              value={formData.landmark}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, landmark: e.target.value }))
              }
              placeholder="e.g., Near Hadimba Temple"
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </div>

        {/* Google Map URL & Coordinates */}
        <div className="pt-2 border-t border-slate-100 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Google Maps Location Link
            </label>
            <input
              type="url"
              value={formData.mapUrl}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, mapUrl: e.target.value }))
              }
              placeholder="https://maps.google.com/?q=..."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Sent to guests in confirmation emails, booking vouchers, and arrival WhatsApp alerts.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Latitude (Optional)
              </label>
              <input
                type="number"
                step="any"
                value={formData.latitude || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    latitude: Number(e.target.value),
                  }))
                }
                placeholder="e.g., 32.2432"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Longitude (Optional)
              </label>
              <input
                type="number"
                step="any"
                value={formData.longitude || ""}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    longitude: Number(e.target.value),
                  }))
                }
                placeholder="e.g., 77.1892"
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-medium text-slate-900"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
