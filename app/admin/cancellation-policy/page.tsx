"use client";

import React, { useEffect, useMemo, useState } from "react";

interface CancellationRule {
  thresholdHours: number;
  chargePercentage: number;
  label: string;
}

interface CancellationPolicy {
  _id?: string;
  policyType?: string;
  title: string;
  version: string;
  status?: "published" | "archived";
  cancellationThresholdHours: number;
  cancellationRules: CancellationRule[];
  conditions: string[];
  effectiveFrom?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

type EditableRule = {
  label: string;
  thresholdHours: string;
  chargePercentage: string;
};

const emptyRule: EditableRule = { label: "", thresholdHours: "24", chargePercentage: "0" };

function toEditableRules(policy: CancellationPolicy): EditableRule[] {
  return policy.cancellationRules.map((rule) => ({
    label: rule.label,
    thresholdHours: String(rule.thresholdHours),
    chargePercentage: String(rule.chargePercentage),
  }));
}

function formatDateTime(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminCancellationPolicyPage() {
  const [published, setPublished] = useState<CancellationPolicy | null>(null);
  const [history, setHistory] = useState<CancellationPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [title, setTitle] = useState("");
  const [thresholdHours, setThresholdHours] = useState("24");
  const [rules, setRules] = useState<EditableRule[]>([emptyRule]);
  const [conditions, setConditions] = useState<string[]>([""]);

  const loadPolicy = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/admin/cancellation-policy", {
        cache: "no-store",
        credentials: "include",
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to load the cancellation policy.");
        return;
      }
      setPublished(data.published || null);
      setHistory(Array.isArray(data.history) ? data.history : []);
    } catch {
      setError("Unable to load the cancellation policy.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadPolicy();
  }, []);

  const startEditing = () => {
    if (!published) return;
    setTitle(published.title);
    setThresholdHours(String(published.cancellationThresholdHours));
    setRules(toEditableRules(published));
    setConditions(published.conditions.length > 0 ? [...published.conditions] : [""]);
    setError("");
    setSuccess("");
    setEditing(true);
  };

  const updateRule = (index: number, field: keyof EditableRule, value: string) => {
    setRules((prev) =>
      prev.map((rule, i) => (i === index ? { ...rule, [field]: value } : rule)),
    );
  };

  const updateCondition = (index: number, value: string) => {
    setConditions((prev) => prev.map((item, i) => (i === index ? value : item)));
  };

  const validationError = useMemo(() => {
    if (!title.trim()) return "Policy title is required.";
    const hours = Number(thresholdHours);
    if (!Number.isFinite(hours) || hours <= 0) {
      return "Cancellation threshold must be a positive number of hours.";
    }
    if (rules.length === 0) return "At least one cancellation rule is required.";
    for (const rule of rules) {
      if (!rule.label.trim()) return "Each cancellation rule requires a label.";
      const pct = Number(rule.chargePercentage);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return "Cancellation charge percentages must be between 0 and 100.";
      }
      const thr = Number(rule.thresholdHours);
      if (!Number.isFinite(thr) || thr < 0) {
        return "Cancellation threshold hours must be non-negative.";
      }
    }
    if (conditions.length === 0 || conditions.some((c) => !c.trim())) {
      return "Cancellation conditions cannot be empty.";
    }
    return "";
  }, [title, thresholdHours, rules, conditions]);

  const handleSave = async () => {
    if (validationError) {
      setError(validationError);
      return;
    }
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/admin/cancellation-policy", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          title: title.trim(),
          cancellationThresholdHours: Number(thresholdHours),
          cancellationRules: rules.map((rule) => ({
            label: rule.label.trim(),
            thresholdHours: Number(rule.thresholdHours),
            chargePercentage: Number(rule.chargePercentage),
          })),
          conditions: conditions.map((c) => c.trim()),
        }),
      });
      const data = await response.json();
      if (!response.ok || !data.policy) {
        setError(data.error || "Unable to publish the cancellation policy.");
        return;
      }
      setEditing(false);
      setSuccess(`Published version ${data.policy.version} of the cancellation policy.`);
      await loadPolicy();
    } catch {
      setError("Unable to publish the cancellation policy.");
    } finally {
      setSaving(false);
    }
  };

  const previewPolicy: CancellationPolicy | null = editing
    ? {
        title: title.trim() || "Yatra Expertz Cancellation Policy",
        version: published?.version || "1",
        cancellationThresholdHours: Number(thresholdHours) || 0,
        cancellationRules: rules.map((rule) => ({
          label: rule.label.trim() || "Untitled rule",
          thresholdHours: Number(rule.thresholdHours) || 0,
          chargePercentage: Number(rule.chargePercentage) || 0,
        })),
        conditions: conditions.map((c) => c.trim()).filter(Boolean),
      }
    : published;

  const inputStyle: React.CSSProperties = {
    width: "100%",
    padding: "0.65rem 0.75rem",
    border: "1px solid #d1d5db",
    borderRadius: "8px",
    fontSize: "0.9rem",
    color: "#111827",
    background: "white",
  };
  const labelStyle: React.CSSProperties = {
    display: "block",
    marginBottom: "0.4rem",
    fontWeight: 600,
    fontSize: "0.85rem",
    color: "#374151",
  };
  const cardStyle: React.CSSProperties = {
    background: "white",
    borderRadius: "14px",
    border: "1px solid #e5e7eb",
    padding: "1.5rem",
    boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
  };

  return (
    <div style={{ padding: "2rem", maxWidth: "1180px", margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "1rem",
          flexWrap: "wrap",
          marginBottom: "1.5rem",
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800, color: "#111827" }}>
            Cancellation Policy
          </h1>
          <p style={{ margin: "0.35rem 0 0", color: "#6b7280", fontSize: "0.9rem" }}>
            Centralized Yatra Expertz cancellation policy applied to every hotel and homestay.
            Only Super Admins can publish changes.
          </p>
        </div>
        {!editing && (
          <button
            onClick={startEditing}
            disabled={!published}
            style={{
              padding: "0.65rem 1.25rem",
              background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
              color: "white",
              border: "none",
              borderRadius: "8px",
              fontWeight: 600,
              fontSize: "0.9rem",
              cursor: published ? "pointer" : "not-allowed",
              opacity: published ? 1 : 0.6,
            }}
          >
            Edit &amp; Publish New Version
          </button>
        )}
      </div>

      {/* Business policy flag */}
      <div
        style={{
          background: "#fffbeb",
          border: "1px solid #fde68a",
          borderRadius: "12px",
          padding: "1rem 1.15rem",
          marginBottom: "1.5rem",
          color: "#92400e",
          fontSize: "0.85rem",
          lineHeight: 1.55,
        }}
      >
        <strong>Business approval required before automated refunds.</strong> The supplied
        percentages are cancellation <em>charges</em> (not refunds) and the order is unusual —
        100% charge before 24 hours and 50% within 24 hours. Automated refund enforcement stays
        disabled until the percentages, the exact 24-hour boundary and the definition of
        &ldquo;Booking Charges&rdquo; are explicitly approved.
      </div>

      {error && (
        <div
          role="alert"
          style={{
            background: "#fef2f2",
            border: "1px solid #fecaca",
            color: "#b91c1c",
            borderRadius: "10px",
            padding: "0.75rem 1rem",
            marginBottom: "1.25rem",
            fontSize: "0.85rem",
          }}
        >
          {error}
        </div>
      )}
      {success && (
        <div
          role="status"
          style={{
            background: "#f0fdf4",
            border: "1px solid #bbf7d0",
            color: "#15803d",
            borderRadius: "10px",
            padding: "0.75rem 1rem",
            marginBottom: "1.25rem",
            fontSize: "0.85rem",
          }}
        >
          {success}
        </div>
      )}

      {loading ? (
        <div style={{ ...cardStyle, textAlign: "center", color: "#6b7280" }}>
          Loading the cancellation policy...
        </div>
      ) : editing ? (
        <div style={{ display: "grid", gap: "1.5rem" }}>
          <div style={cardStyle}>
            <h2 style={{ margin: "0 0 1rem", fontSize: "1.1rem", fontWeight: 700 }}>
              Edit Policy
            </h2>
            <div style={{ display: "grid", gap: "1.25rem" }}>
              <div>
                <label style={labelStyle}>Cancellation policy title</label>
                <input
                  style={inputStyle}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Yatra Expertz Cancellation Policy"
                />
              </div>
              <div>
                <label style={labelStyle}>Cancellation time threshold (hours)</label>
                <input
                  style={{ ...inputStyle, maxWidth: "220px" }}
                  type="number"
                  min={1}
                  value={thresholdHours}
                  onChange={(e) => setThresholdHours(e.target.value)}
                />
              </div>

              <div>
                <label style={labelStyle}>Cancellation charges</label>
                <div style={{ display: "grid", gap: "0.75rem" }}>
                  {rules.map((rule, index) => (
                    <div
                      key={index}
                      style={{
                        display: "grid",
                        gridTemplateColumns: "2fr 1fr 1fr auto",
                        gap: "0.5rem",
                        alignItems: "center",
                      }}
                    >
                      <input
                        style={inputStyle}
                        value={rule.label}
                        onChange={(e) => updateRule(index, "label", e.target.value)}
                        placeholder="e.g. Within 24 hours of Check-In"
                      />
                      <input
                        style={inputStyle}
                        type="number"
                        min={0}
                        value={rule.thresholdHours}
                        onChange={(e) => updateRule(index, "thresholdHours", e.target.value)}
                        placeholder="Hours"
                        title="Threshold hours"
                      />
                      <input
                        style={inputStyle}
                        type="number"
                        min={0}
                        max={100}
                        value={rule.chargePercentage}
                        onChange={(e) => updateRule(index, "chargePercentage", e.target.value)}
                        placeholder="Charge %"
                        title="Charge percentage"
                      />
                      <button
                        type="button"
                        onClick={() => setRules((prev) => prev.filter((_, i) => i !== index))}
                        disabled={rules.length <= 1}
                        style={{
                          padding: "0.5rem 0.75rem",
                          border: "1px solid #fecaca",
                          background: "#fef2f2",
                          color: "#b91c1c",
                          borderRadius: "8px",
                          cursor: rules.length <= 1 ? "not-allowed" : "pointer",
                          opacity: rules.length <= 1 ? 0.5 : 1,
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setRules((prev) => [...prev, { ...emptyRule }])}
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.5rem 0.9rem",
                    border: "1px dashed #93c5fd",
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                  }}
                >
                  + Add cancellation rule
                </button>
              </div>

              <div>
                <label style={labelStyle}>Cancellation conditions</label>
                <div style={{ display: "grid", gap: "0.6rem" }}>
                  {conditions.map((condition, index) => (
                    <div key={index} style={{ display: "flex", gap: "0.5rem" }}>
                      <textarea
                        style={{ ...inputStyle, minHeight: "44px", resize: "vertical" }}
                        value={condition}
                        onChange={(e) => updateCondition(index, e.target.value)}
                        placeholder="Cancellation condition"
                      />
                      <button
                        type="button"
                        onClick={() => setConditions((prev) => prev.filter((_, i) => i !== index))}
                        disabled={conditions.length <= 1}
                        style={{
                          padding: "0.5rem 0.75rem",
                          border: "1px solid #fecaca",
                          background: "#fef2f2",
                          color: "#b91c1c",
                          borderRadius: "8px",
                          cursor: conditions.length <= 1 ? "not-allowed" : "pointer",
                          opacity: conditions.length <= 1 ? 0.5 : 1,
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setConditions((prev) => [...prev, ""])}
                  style={{
                    marginTop: "0.75rem",
                    padding: "0.5rem 0.9rem",
                    border: "1px dashed #93c5fd",
                    background: "#eff6ff",
                    color: "#1d4ed8",
                    borderRadius: "8px",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                  }}
                >
                  + Add condition
                </button>
              </div>
            </div>

            <div style={{ display: "flex", gap: "0.75rem", marginTop: "1.5rem" }}>
              <button
                type="button"
                onClick={() => void handleSave()}
                disabled={saving || Boolean(validationError)}
                style={{
                  padding: "0.7rem 1.5rem",
                  background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  cursor: saving || validationError ? "not-allowed" : "pointer",
                  opacity: saving || validationError ? 0.6 : 1,
                }}
              >
                {saving ? "Publishing..." : "Publish new version"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setError("");
                }}
                style={{
                  padding: "0.7rem 1.5rem",
                  background: "white",
                  color: "#374151",
                  border: "1px solid #d1d5db",
                  borderRadius: "8px",
                  fontWeight: 600,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
              {validationError && (
                <span style={{ alignSelf: "center", color: "#b91c1c", fontSize: "0.82rem" }}>
                  {validationError}
                </span>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Policy preview (always visible) */}
      {previewPolicy && (
        <div style={{ ...cardStyle, marginTop: "1.5rem" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "0.75rem",
              flexWrap: "wrap",
              marginBottom: "1rem",
            }}
          >
            <h2 style={{ margin: 0, fontSize: "1.1rem", fontWeight: 700 }}>
              {previewPolicy.title}
            </h2>
            <span
              style={{
                background: "#eff6ff",
                color: "#1d4ed8",
                border: "1px solid #bfdbfe",
                borderRadius: "9999px",
                padding: "0.2rem 0.75rem",
                fontSize: "0.78rem",
                fontWeight: 600,
              }}
            >
              Version {previewPolicy.version}
            </span>
          </div>

          <div style={{ overflow: "hidden", borderRadius: "10px", border: "1px solid #e5e7eb" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.88rem" }}>
              <thead style={{ background: "#f3f4f6" }}>
                <tr>
                  <th style={{ textAlign: "left", padding: "0.65rem 0.9rem", fontWeight: 700 }}>
                    Cancellation Time
                  </th>
                  <th style={{ textAlign: "right", padding: "0.65rem 0.9rem", fontWeight: 700 }}>
                    Cancellation Charges
                  </th>
                </tr>
              </thead>
              <tbody>
                {previewPolicy.cancellationRules.map((rule, index) => (
                  <tr key={index} style={{ borderTop: "1px solid #f0f2f5" }}>
                    <td style={{ padding: "0.65rem 0.9rem", color: "#374151" }}>{rule.label}</td>
                    <td
                      style={{
                        padding: "0.65rem 0.9rem",
                        textAlign: "right",
                        fontWeight: 600,
                        color: "#111827",
                      }}
                    >
                      {rule.chargePercentage}% of Booking Charges
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: "1rem" }}>
            <h3 style={{ margin: "0 0 0.5rem", fontSize: "0.9rem", fontWeight: 700 }}>
              Cancellation Conditions
            </h3>
            <ul style={{ margin: 0, paddingLeft: "1.1rem", color: "#475569", fontSize: "0.85rem" }}>
              {previewPolicy.conditions.map((condition, index) => (
                <li key={index} style={{ marginBottom: "0.35rem" }}>
                  {condition}
                </li>
              ))}
            </ul>
          </div>

          {!editing && (
            <div
              style={{
                marginTop: "1.25rem",
                paddingTop: "1rem",
                borderTop: "1px solid #f0f2f5",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: "0.75rem",
                fontSize: "0.82rem",
                color: "#6b7280",
              }}
            >
              <div>
                <strong style={{ display: "block", color: "#374151" }}>Effective from</strong>
                {formatDateTime(published?.effectiveFrom)}
              </div>
              <div>
                <strong style={{ display: "block", color: "#374151" }}>Last updated</strong>
                {formatDateTime(published?.updatedAt)}
              </div>
              <div>
                <strong style={{ display: "block", color: "#374151" }}>Updated by</strong>
                {published?.updatedBy || "—"}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Version history / audit */}
      {!editing && history.length > 0 && (
        <div style={{ ...cardStyle, marginTop: "1.5rem" }}>
          <h2 style={{ margin: "0 0 1rem", fontSize: "1.1rem", fontWeight: 700 }}>
            Version History &amp; Audit
          </h2>
          <div style={{ display: "grid", gap: "0.6rem" }}>
            {history.map((version) => (
              <div
                key={version._id || version.version}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: "0.75rem",
                  flexWrap: "wrap",
                  padding: "0.7rem 0.9rem",
                  border: "1px solid #eef0f3",
                  borderRadius: "10px",
                  background: version.status === "published" ? "#f0fdf4" : "#fafafa",
                  fontSize: "0.84rem",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
                  <strong>v{version.version}</strong>
                  <span
                    style={{
                      padding: "0.1rem 0.5rem",
                      borderRadius: "9999px",
                      fontSize: "0.72rem",
                      fontWeight: 700,
                      background: version.status === "published" ? "#dcfce7" : "#e5e7eb",
                      color: version.status === "published" ? "#15803d" : "#4b5563",
                    }}
                  >
                    {version.status}
                  </span>
                  <span style={{ color: "#6b7280" }}>{version.title}</span>
                </div>
                <div style={{ color: "#6b7280" }}>
                  {formatDateTime(version.updatedAt)} · {version.updatedBy || "system"}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
