"use client";

import React, { useState } from "react";
import { OwnerPropertyFormState, Room } from "./types";
import {
  BedDouble,
  Plus,
  Trash2,
  Edit2,
  ImagePlus,
  X,
  Loader2,
} from "lucide-react";

interface Step4Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

const EMPTY_ROOM: Room = {
  id: "",
  type: "",
  price: 0,
  originalPrice: 0,
  maxGuests: 2,
  bedType: "Double Bed",
  size: 250,
  amenities: ["Free WiFi", "Attached Bathroom"],
  images: [],
  availability: 5,
  cancellationPolicy: "Free cancellation up to 24 hours before check-in",
  mealPlan: "None",
  roomView: "",
};

const COMMON_ROOM_AMENITIES = [
  "Free WiFi",
  "Air Conditioning",
  "Television",
  "Attached Bathroom",
  "Hot Water / Geyser",
  "Balcony",
  "Electric Kettle",
  "Mini Fridge",
  "Work Desk",
  "Room Heater",
  "Toiletries",
];

export default function Step4Rooms({ formData, setFormData }: Step4Props) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [roomState, setRoomState] = useState<Room>(EMPTY_ROOM);
  const [uploadingRoomPhoto, setUploadingRoomPhoto] = useState(false);

  const openAddRoom = () => {
    setEditingIndex(null);
    setRoomState({ ...EMPTY_ROOM, id: `${Date.now()}` });
    setModalOpen(true);
  };

  const openEditRoom = (index: number) => {
    setEditingIndex(index);
    setRoomState({ ...formData.rooms[index] });
    setModalOpen(true);
  };

  const deleteRoom = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      rooms: prev.rooms.filter((_, i) => i !== index),
    }));
  };

  const saveRoom = () => {
    if (!roomState.type.trim()) {
      alert("Please enter a room category name.");
      return;
    }
    if (!roomState.price || roomState.price <= 0) {
      alert("Please enter a valid nightly room rate.");
      return;
    }

    setFormData((prev) => {
      const nextRooms = [...prev.rooms];
      const finalizedRoom = {
        ...roomState,
        id: roomState.id || `${Date.now()}`,
      };

      if (editingIndex !== null) {
        nextRooms[editingIndex] = finalizedRoom;
      } else {
        nextRooms.push(finalizedRoom);
      }

      // Automatically recalculate property starting rate from min room price
      const validPrices = nextRooms.map((r) => r.price).filter((p) => p > 0);
      const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : prev.price;

      return {
        ...prev,
        rooms: nextRooms,
        price: minPrice,
      };
    });

    setModalOpen(false);
  };

  const toggleRoomAmenity = (amenity: string) => {
    setRoomState((prev) => {
      const exists = prev.amenities.includes(amenity);
      return {
        ...prev,
        amenities: exists
          ? prev.amenities.filter((a) => a !== amenity)
          : [...prev.amenities, amenity],
      };
    });
  };

  const handleRoomPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setUploadingRoomPhoto(true);
    try {
      const uploadFormData = new FormData();
      Array.from(files).forEach((file) => uploadFormData.append("file", file));

      const res = await fetch("/api/upload", {
        method: "POST",
        body: uploadFormData,
      });

      if (res.ok) {
        const json = await res.json();
        const urls: string[] = [];
        if (json.url) urls.push(json.url);
        else if (Array.isArray(json.files)) {
          json.files.forEach((f: { url?: string }) => {
            if (f.url) urls.push(f.url);
          });
        }
        setRoomState((prev) => ({
          ...prev,
          images: [...prev.images, ...urls],
        }));
      }
    } catch (err) {
      console.error("Room photo upload failed:", err);
    } finally {
      setUploadingRoomPhoto(false);
    }
  };

  const removeRoomPhoto = (idx: number) => {
    setRoomState((prev) => ({
      ...prev,
      images: prev.images.filter((_, i) => i !== idx),
    }));
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900 tracking-tight">
            Step 4: Rooms & Accommodation Units
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure room types, nightly base tariffs, maximum guest capacities, and room inventory.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddRoom}
          className="px-4 py-2 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Add Room Category</span>
        </button>
      </div>

      {/* Room Category Cards */}
      {formData.rooms.length === 0 ? (
        <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
            <BedDouble className="w-6 h-6" />
          </div>
          <p className="text-sm font-bold text-slate-800">
            No room categories defined yet
          </p>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Every property must have at least one room configuration (e.g. Deluxe Room or Entire Place) to be bookable by guests.
          </p>
          <button
            type="button"
            onClick={openAddRoom}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white font-semibold text-xs hover:bg-slate-800 transition-colors"
          >
            Create First Room
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {formData.rooms.map((room, idx) => (
            <div
              key={room.id || idx}
              className="p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow flex flex-col justify-between"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-slate-900 text-sm">
                      {room.type}
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      ID: {room.id}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="text-base font-extrabold text-slate-900">
                      ₹{room.price.toLocaleString("en-IN")}
                    </span>
                    <span className="text-[10px] text-slate-400 block -mt-0.5">
                      / night
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 pt-2 border-t border-slate-100">
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 font-medium text-[11px]">
                    👥 Max {room.maxGuests} Guests
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 font-medium text-[11px]">
                    🛏️ {room.bedType}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-semibold text-[11px]">
                    📦 {room.availability} Units Available
                  </span>
                  {room.mealPlan && room.mealPlan !== "None" && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-medium text-[11px]">
                      🍽️ {room.mealPlan}
                    </span>
                  )}
                </div>

                {room.amenities.length > 0 && (
                  <p className="text-[11px] text-slate-500 truncate">
                    ✨ {room.amenities.slice(0, 4).join(" • ")}
                    {room.amenities.length > 4 && ` +${room.amenities.length - 4} more`}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 mt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => openEditRoom(idx)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:text-blue-600 text-xs font-semibold flex items-center gap-1 hover:bg-slate-50 transition-colors"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => deleteRoom(idx)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-rose-600 text-xs font-semibold flex items-center gap-1 hover:bg-rose-50 transition-colors"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ROOM ADD / EDIT MODAL */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 shadow-2xl space-y-5 my-8 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-base">
                {editingIndex !== null ? "Edit Room Configuration" : "Add Room Configuration"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Room Type Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                  Room Category / Type Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={roomState.type}
                  onChange={(e) =>
                    setRoomState((prev) => ({ ...prev, type: e.target.value }))
                  }
                  placeholder="e.g., Deluxe Valley View Room, Executive Suite"
                  className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
                />
              </div>

              {/* Price, Original Price, Availability */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Price (₹ / night) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={roomState.price || ""}
                    onChange={(e) =>
                      setRoomState((prev) => ({
                        ...prev,
                        price: Number(e.target.value),
                      }))
                    }
                    placeholder="2500"
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Original Price (₹)
                  </label>
                  <input
                    type="number"
                    value={roomState.originalPrice || ""}
                    onChange={(e) =>
                      setRoomState((prev) => ({
                        ...prev,
                        originalPrice: Number(e.target.value),
                      }))
                    }
                    placeholder="Strikethrough discount"
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Room Inventory Units <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={roomState.availability}
                    onChange={(e) =>
                      setRoomState((prev) => ({
                        ...prev,
                        availability: Number(e.target.value),
                      }))
                    }
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
                  />
                </div>
              </div>

              {/* Max Guests, Bed Type, Size */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Max Guests
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    value={roomState.maxGuests}
                    onChange={(e) =>
                      setRoomState((prev) => ({
                        ...prev,
                        maxGuests: Number(e.target.value),
                      }))
                    }
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Bed Configuration
                  </label>
                  <select
                    value={roomState.bedType}
                    onChange={(e) =>
                      setRoomState((prev) => ({ ...prev, bedType: e.target.value }))
                    }
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="King Bed">King Bed</option>
                    <option value="Queen Bed">Queen Bed</option>
                    <option value="Double Bed">Double Bed</option>
                    <option value="Twin Beds">Twin Beds</option>
                    <option value="Single Bed">Single Bed</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Size (Sq Ft)
                  </label>
                  <input
                    type="number"
                    value={roomState.size || ""}
                    onChange={(e) =>
                      setRoomState((prev) => ({
                        ...prev,
                        size: Number(e.target.value),
                      }))
                    }
                    placeholder="250"
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 font-medium"
                  />
                </div>
              </div>

              {/* Meal Plan & Room View */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Meal Inclusions
                  </label>
                  <select
                    value={roomState.mealPlan || "None"}
                    onChange={(e) =>
                      setRoomState((prev) => ({ ...prev, mealPlan: e.target.value }))
                    }
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="None">None (Room Only - EP)</option>
                    <option value="Breakfast">Breakfast Included (CP)</option>
                    <option value="Half Board">Half Board - Breakfast & Dinner (MAP)</option>
                    <option value="Full Board">Full Board - All Meals (AP)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Room View
                  </label>
                  <select
                    value={roomState.roomView || ""}
                    onChange={(e) =>
                      setRoomState((prev) => ({ ...prev, roomView: e.target.value }))
                    }
                    className="w-full px-4 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                  >
                    <option value="">No specific view</option>
                    <option value="Mountain View">Mountain View</option>
                    <option value="Valley View">Valley View</option>
                    <option value="Garden View">Garden View</option>
                    <option value="River View">River View</option>
                    <option value="City View">City View</option>
                    <option value="Pool View">Pool View</option>
                  </select>
                </div>
              </div>

              {/* Room Amenities Checklist */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                  Room Amenities
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {COMMON_ROOM_AMENITIES.map((am) => {
                    const checked = roomState.amenities.includes(am);
                    return (
                      <button
                        type="button"
                        key={am}
                        onClick={() => toggleRoomAmenity(am)}
                        className={`px-3 py-2 rounded-xl text-left text-xs font-medium border transition-all ${
                          checked
                            ? "bg-blue-50 border-blue-400 text-blue-700 font-semibold"
                            : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                        }`}
                      >
                        {am}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Room Photos */}
              <div className="pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Room Photos
                  </label>
                  <label className="text-xs text-blue-600 font-semibold cursor-pointer inline-flex items-center gap-1 hover:text-blue-700">
                    {uploadingRoomPhoto ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5" />
                    )}
                    <span>Add Room Photos</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      onChange={handleRoomPhotoUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {roomState.images.length > 0 && (
                  <div className="flex gap-2 overflow-x-auto py-1">
                    {roomState.images.map((img, idx) => (
                      <div
                        key={idx}
                        className="relative w-20 h-20 rounded-xl overflow-hidden border border-slate-200 shrink-0 group"
                      >
                        <img
                          src={img}
                          alt="Room photo"
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() => removeRoomPhoto(idx)}
                          className="absolute top-1 right-1 p-1 rounded-md bg-black/70 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveRoom}
                className="px-6 py-2.5 rounded-xl bg-[#0066CC] hover:bg-blue-600 text-white text-xs font-semibold shadow-xs"
              >
                Save Room
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
