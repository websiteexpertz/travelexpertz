"use client";

import React, { useState } from "react";
import { OwnerPropertyFormState, STANDARD_AMENITY_CATEGORIES } from "./types";
import { Check, Trash2, MapPin } from "lucide-react";

interface Step6Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step6Amenities({ formData, setFormData }: Step6Props) {
  const [newCustomAmenity, setNewCustomAmenity] = useState("");
  const [newPlaceName, setNewPlaceName] = useState("");
  const [newPlaceDist, setNewPlaceDist] = useState("");

  const toggleAmenity = (amenity: string) => {
    setFormData((prev) => {
      const exists = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((a) => a !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  };

  const addCustomAmenity = () => {
    const trimmed = newCustomAmenity.trim();
    if (!trimmed) return;
    if (!formData.amenities.includes(trimmed)) {
      setFormData((prev) => ({
        ...prev,
        amenities: [...prev.amenities, trimmed],
      }));
    }
    setNewCustomAmenity("");
  };

  const addNearbyPlace = () => {
    const name = newPlaceName.trim();
    const dist = newPlaceDist.trim();
    if (!name) return;

    setFormData((prev) => ({
      ...prev,
      nearbyPlaces: [...prev.nearbyPlaces, { name, distance: dist || "Nearby" }],
    }));
    setNewPlaceName("");
    setNewPlaceDist("");
  };

  const removeNearbyPlace = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      nearbyPlaces: prev.nearbyPlaces.filter((_, i) => i !== index),
    }));
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 6: Amenities & Nearby Attractions
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Select all facilities and experiences available at your property and list popular tourist sights nearby.
        </p>
      </div>

      <div className="space-y-6">
        {/* Categorized Standard Amenities */}
        {STANDARD_AMENITY_CATEGORIES.map((catGroup) => (
          <div key={catGroup.category} className="space-y-2.5">
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              {catGroup.category}
            </h3>
            <div className="flex flex-wrap gap-2">
              {catGroup.items.map((amenity) => {
                const selected = formData.amenities.includes(amenity);
                return (
                  <button
                    type="button"
                    key={amenity}
                    onClick={() => toggleAmenity(amenity)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 ${
                      selected
                        ? "bg-blue-50 border-[#0066CC] text-[#0066CC] font-bold shadow-2xs"
                        : "bg-white border-slate-200 text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                    <span>{amenity}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Custom Amenities Input */}
        <div className="pt-4 border-t border-slate-100">
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
            Add Custom Amenity
          </label>
          <div className="flex gap-2 max-w-md">
            <input
              type="text"
              value={newCustomAmenity}
              onChange={(e) => setNewCustomAmenity(e.target.value)}
              placeholder="e.g., Apple Orchard Walk, Stargazing Telescope"
              className="flex-1 px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addCustomAmenity();
                }
              }}
            />
            <button
              type="button"
              onClick={addCustomAmenity}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white font-semibold text-xs hover:bg-slate-800 transition-colors"
            >
              Add
            </button>
          </div>
        </div>

        {/* Nearby Attractions */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <div>
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
              Nearby Tourist Attractions & Transit Points
            </h3>
            <p className="text-[11px] text-slate-400">
              Help guests plan their stay by listing scenic points, transit hubs, and markets near your property.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={newPlaceName}
              onChange={(e) => setNewPlaceName(e.target.value)}
              placeholder="Place name (e.g. Mall Road, Bus Stand)"
              className="sm:col-span-2 px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={newPlaceDist}
                onChange={(e) => setNewPlaceDist(e.target.value)}
                placeholder="Distance (e.g. 1.2 km)"
                className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 font-medium"
              />
              <button
                type="button"
                onClick={addNearbyPlace}
                className="px-4 py-2 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-semibold text-xs transition-colors shrink-0"
              >
                Add Place
              </button>
            </div>
          </div>

          {formData.nearbyPlaces.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              {formData.nearbyPlaces.map((place, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                    <span className="font-bold text-slate-800">{place.name}</span>
                    <span className="text-slate-400">• {place.distance}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeNearbyPlace(idx)}
                    className="text-slate-400 hover:text-rose-600 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
