"use client";

import React from "react";
import { OwnerPropertyFormState } from "./types";
import { ShieldCheck, CheckCircle2, BedDouble } from "lucide-react";

interface Step5Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step5PricingAvailability({
  formData,
}: Step5Props) {
  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(val || 0);
  };

  const calculatedMinRoomPrice =
    formData.rooms.length > 0
      ? Math.min(
          ...formData.rooms
            .map((r) => r.price)
            .filter((p) => !isNaN(p) && p > 0)
        )
      : formData.price;

  const totalInventoryAcrossRooms = formData.rooms.reduce(
    (acc, r) => acc + (Number(r.availability) || 0),
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 5: Pricing & Availability Logic
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Review your property starting tariff derivation and real-time room capacity controls.
        </p>
      </div>

      <div className="space-y-5">
        {/* Starting Price Overview Card */}
        <div className="p-6 rounded-2xl bg-gradient-to-br from-blue-50/80 to-indigo-50/50 border border-blue-200/80 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-bold text-blue-900 uppercase tracking-wider block">
                Derived Public Starting Price
              </span>
              <div className="text-3xl font-extrabold text-[#0066CC] mt-1">
                {formatCurrency(calculatedMinRoomPrice)}
                <span className="text-xs font-medium text-slate-500 ml-1.5">
                  / night
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-semibold px-3 py-1.5 rounded-xl bg-white border border-blue-200 shadow-2xs text-blue-800 self-start sm:self-auto">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>Auto-Synchronized with Lowest Room Rate</span>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            In compliance with the Yatra Expertz pricing engine, the starting price shown on search cards is derived from the minimum active room rate. Guests select specific room categories during booking with exact base prices.
          </p>
        </div>

        {/* Room Inventory & Capacity Breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="font-bold text-slate-900 text-sm">
              Live Inventory & Concurrency Management
            </h3>
            <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-lg">
              Total Units: {totalInventoryAcrossRooms}
            </span>
          </div>

          {formData.rooms.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 text-center">
              Configure room categories in Step 4 to establish room inventory.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {formData.rooms.map((room, idx) => (
                <div
                  key={room.id || idx}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2">
                    <BedDouble className="w-4 h-4 text-slate-400" />
                    <div>
                      <p className="font-bold text-slate-800">{room.type}</p>
                      <p className="text-[11px] text-slate-400">
                        Max {room.maxGuests} guests • {room.bedType}
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="font-bold text-slate-900 block">
                      {formatCurrency(room.price)} / night
                    </span>
                    <span className="text-[11px] font-semibold text-blue-600">
                      {room.availability} unit{room.availability === 1 ? "" : "s"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* System Protected Guarantees */}
        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
          <div className="flex items-center gap-1.5 font-bold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Overbooking Protection & Booking Integrity</span>
          </div>
          <ul className="list-disc pl-5 space-y-1 text-[11px] leading-relaxed text-slate-500">
            <li>
              When a guest makes a confirmed Cashfree payment, inventory is decremented atomically for the selected date range.
            </li>
            <li>
              Room rates modified here apply exclusively to new bookings and never retroactively alter existing confirmed booking vouchers.
            </li>
            <li>
              Platform commission rates and GST invoicing are governed by authorized Super Admin policies and automatically applied at checkout.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
