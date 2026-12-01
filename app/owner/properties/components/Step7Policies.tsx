"use client";

import React, { useEffect, useState } from "react";
import { OwnerPropertyFormState } from "./types";
import { Clock, Phone, Mail, User, ShieldAlert } from "lucide-react";

interface CancellationPolicyView {
  title: string;
  cancellationRules: Array<{ label: string; chargePercentage: number }>;
  conditions: string[];
}

const DEFAULT_POLICY: CancellationPolicyView = {
  title: "Yatra Expertz Cancellation Policy",
  cancellationRules: [
    { label: "Before 24 hours of Check-In", chargePercentage: 100 },
    { label: "Within 24 hours of Check-In", chargePercentage: 50 },
  ],
  conditions: [
    "Cancellations are permitted only before the scheduled Check-In Time.",
    "No cancellation requests will be accepted after the Check-In Time.",
    "Cancellation requests must be submitted through the official Yatra Expertz website or customer support channels.",
    "The cancellation time will be calculated based on the scheduled Check-In Time mentioned in the booking confirmation.",
    "Once a cancellation is confirmed, applicable refunds will be processed according to the refund policy.",
  ],
};

interface Step7Props {
  formData: OwnerPropertyFormState;
  setFormData: React.Dispatch<React.SetStateAction<OwnerPropertyFormState>>;
}

export default function Step7Policies({ formData, setFormData }: Step7Props) {
  const [policy, setPolicy] = useState<CancellationPolicyView>(DEFAULT_POLICY);

  useEffect(() => {
    let active = true;
    fetch("/api/cancellation-policy", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setPolicy(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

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

        {/* Cancellation Policy — centralized, read-only */}
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 text-blue-600 mt-0.5 shrink-0" />
            <div>
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                Cancellation & Refund Policy
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                This cancellation policy is automatically applied to all properties by Yatra Expertz.
              </p>
            </div>
          </div>

          <div className="text-xs font-semibold text-slate-800">{policy.title}</div>

          <div className="overflow-hidden rounded-xl border border-slate-200">
            <table className="w-full text-[11px]">
              <thead className="bg-slate-100 text-slate-600">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Cancellation Time</th>
                  <th className="text-right px-3 py-2 font-semibold">Cancellation Charges</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {policy.cancellationRules.map((rule, idx) => (
                  <tr key={idx} className="bg-white">
                    <td className="px-3 py-2 text-slate-700">{rule.label}</td>
                    <td className="px-3 py-2 text-right font-medium text-slate-900">
                      {rule.chargePercentage}% of Booking Charges
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <ul className="space-y-1.5">
            {policy.conditions.map((condition, idx) => (
              <li key={idx} className="text-[11px] text-slate-600 flex gap-1.5">
                <span className="text-slate-400">•</span>
                <span>{condition}</span>
              </li>
            ))}
          </ul>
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

        {/* Must Read Rules — per-property guest rules shown on booking review */}
        <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
          <div>
            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Must Read Rules
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Property-specific guest rules displayed to travellers on the booking review page.
              Leave a field blank to show &quot;Not specified by the property.&quot; The platform
              rule requiring the primary guest to be at least 18 years old always applies.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(
              [
                ["guestProfile", "Guest Profile Rules", "e.g. Minimum stay rules, guest conduct requirements"],
                ["idProof", "ID Proof Requirements", "e.g. Additional ID conditions beyond standard accepted proofs"],
                ["smoking", "Smoking Rules", "e.g. Smoking allowed only in designated areas"],
                ["alcohol", "Alcohol Consumption Rules", "e.g. Alcohol permitted in rooms / not allowed on premises"],
                ["accessibility", "Property Accessibility", "e.g. Wheelchair access, step-free entry, accessible bathroom"],
                ["infantPolicy", "Infant Policy", "e.g. Infants below 2 years stay free, no extra bed"],
                ["childPolicy", "Child Policy", "e.g. Children above 5 years charged as extra guest"],
                ["extraBedPolicy", "Extra Bed Policy", "e.g. Extra bed charges per night"],
                ["otherRules", "Other Rules", "e.g. Quiet hours, no parties, visitor policy"],
              ] as const
            ).map(([key, label, placeholder]) => (
              <div key={key}>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {label}
                </label>
                <input
                  type="text"
                  value={formData.policies[key] || ""}
                  onChange={(e) =>
                    setFormData((prev) => ({
                      ...prev,
                      policies: { ...prev.policies, [key]: e.target.value },
                    }))
                  }
                  placeholder={placeholder}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white font-medium"
                />
              </div>
            ))}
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
