"use client";

import React from "react";
import { OwnerPropertyFormState } from "./types";
import { Clock, Phone, Mail, User } from "lucide-react";

interface Step7Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step7Policies({ formData, setFormData }: Step7Props) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Step 7: Property Policies & Host Contact
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Establish check-in schedules, guest cancellation terms, and verified host contact numbers.
        </p>
      </div>

      <div className="space-y-5">
        {/* Check-in and Checkout Timings */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>Standard Check-in Time</span> <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.checkInTime}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, checkInTime: e.target.value }))
              }
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="11:00 AM">11:00 AM</option>
              <option value="12:00 PM">12:00 PM (Noon)</option>
              <option value="1:00 PM">1:00 PM</option>
              <option value="2:00 PM">2:00 PM (Standard)</option>
              <option value="3:00 PM">3:00 PM</option>
              <option value="4:00 PM">4:00 PM</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600" />
              <span>Standard Checkout Time</span> <span className="text-rose-500">*</span>
            </label>
            <select
              value={formData.checkOutTime}
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, checkOutTime: e.target.value }))
              }
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="10:00 AM">10:00 AM</option>
              <option value="11:00 AM">11:00 AM (Standard)</option>
              <option value="12:00 PM">12:00 PM (Noon)</option>
              <option value="1:00 PM">1:00 PM</option>
            </select>
          </div>
        </div>

        {/* Cancellation Policy */}
        <div>
          <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
            Cancellation & Refund Policy <span className="text-rose-500">*</span>
          </label>
          <select
            value={formData.policies.cancellation}
            onChange={(e) =>
              setFormData((prev) => ({
                ...prev,
                policies: { ...prev.policies, cancellation: e.target.value },
              }))
            }
            className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="Free cancellation up to 24 hours before check-in">
              Flexible — Free cancellation up to 24 hours before check-in
            </option>
            <option value="Free cancellation up to 48 hours before check-in">
              Moderate — Free cancellation up to 48 hours before check-in
            </option>
            <option value="50% refund up to 7 days before check-in">
              Semi-Flexible — 50% refund up to 7 days before check-in
            </option>
            <option value="Non-refundable">
              Strict — 100% Non-refundable upon booking confirmation
            </option>
          </select>
        </div>

        {/* Pet Policy & House Rules */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Pet Policy
            </label>
            <select
              value={formData.policies.pets}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  policies: { ...prev.policies, pets: e.target.value },
                }))
              }
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="Pets not allowed">Pets not allowed</option>
              <option value="Pets allowed with prior approval">
                Pets allowed with prior approval
              </option>
              <option value="Pets welcome">Pets welcome (Pet friendly)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Check-in Instructions & House Rules
            </label>
            <input
              type="text"
              value={formData.policies.checkIn}
              onChange={(e) =>
                setFormData((prev) => ({
                  ...prev,
                  policies: { ...prev.policies, checkIn: e.target.value },
                }))
              }
              placeholder="e.g. Valid government ID required. Quiet hours after 10 PM."
              className="w-full px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-900"
            />
          </div>
        </div>

        {/* Host Contact Information Card */}
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Property Host & Emergency Contact Person
              </h3>
              <span className="text-[10px] text-blue-600 font-semibold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                Printed on Guest Vouchers
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              This contact information will be dispatched in arrival reminder SMS/WhatsApp notifications and PDF vouchers so guests can reach you directly upon arrival.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <User className="w-3 h-3 text-slate-400" />
                <span>Host Full Name</span> <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.hostName}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, hostName: e.target.value }))
                }
                placeholder="e.g., Rajesh Sharma"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Phone className="w-3 h-3 text-slate-400" />
                <span>Host Mobile Number</span> <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                maxLength={10}
                value={formData.hostPhone}
                onChange={(e) =>
                  setFormData((prev) => ({
                    ...prev,
                    hostPhone: e.target.value.replace(/\D/g, ""),
                  }))
                }
                placeholder="e.g., 9876543210"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1 flex items-center gap-1">
                <Mail className="w-3 h-3 text-slate-400" />
                <span>Host Email</span>
              </label>
              <input
                type="email"
                value={formData.hostEmail}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, hostEmail: e.target.value }))
                }
                placeholder="host@example.com"
                className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
