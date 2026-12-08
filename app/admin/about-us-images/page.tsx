"use client";

import { useEffect, useState, useRef } from "react";
import { Upload, Link as LinkIcon, Save, Image as ImageIcon, Trash2 } from "lucide-react";

type ImageSlot = {
  key: string;
  label: string;
  group: string;
};

const IMAGE_SLOTS: ImageSlot[] = [
  { key: "hero", label: "Hero — Himalayan Landscape", group: "Hero" },
  { key: "meaning-1", label: "Meaning — Himalayan Mountains", group: "Meaning of Travel" },
  { key: "meaning-2", label: "Meaning — Royal Heritage", group: "Meaning of Travel" },
  { key: "meaning-3", label: "Meaning — Indian Beach", group: "Meaning of Travel" },
  { key: "story", label: "Story — Heritage Town / Village", group: "Our Story" },
  { key: "service-1", label: "Service — Accommodation", group: "What We Offer" },
  { key: "service-2", label: "Service — Travel & Transportation", group: "What We Offer" },
  { key: "service-3", label: "Service — Holiday & Experiences", group: "What We Offer" },
  { key: "service-4", label: "Service — Additional Services", group: "What We Offer" },
  { key: "homestay-1", label: "Homestay — Main (large)", group: "Homestay Culture" },
  { key: "homestay-2", label: "Homestay — Bedroom", group: "Homestay Culture" },
  { key: "homestay-3", label: "Homestay — Local Cuisine", group: "Homestay Culture" },
  { key: "destination-1", label: "Destination — Uttarakhand", group: "Expansion" },
  { key: "destination-2", label: "Destination — Uttar Pradesh", group: "Expansion" },
  { key: "destination-3", label: "Destination — Delhi NCR", group: "Expansion" },
  { key: "destination-4", label: "Destination — Jammu & Kashmir", group: "Expansion" },
  { key: "destination-5", label: "Destination — Himachal Pradesh", group: "Expansion" },
  { key: "destination-6", label: "Destination — Madhya Pradesh", group: "Expansion" },
];

type SlotState = {
  url: string;
  draftUrl: string;
  saving: boolean;
  uploading: boolean;
  uploadProgress: number;
};

const pageStyle: React.CSSProperties = {
  padding: "2rem",
  background: "#f8fafc",
  minHeight: "100vh",
};

const headerStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  marginBottom: "1.5rem",
};

const groupHeaderStyle: React.CSSProperties = {
  fontSize: "15px",
  fontWeight: 700,
  color: "#0f172a",
  margin: "2rem 0 0.75rem",
  paddingBottom: "0.5rem",
  borderBottom: "2px solid #0066cc",
  display: "inline-block",
};

const gridStyle: React.CSSProperties = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))",
  gap: "1.25rem",
};

const cardStyle: React.CSSProperties = {
  background: "#ffffff",
  border: "1px solid #e2e8f0",
  borderRadius: "14px",
  padding: "16px",
  display: "flex",
  flexDirection: "column",
  gap: "12px",
};

const previewStyle: React.CSSProperties = {
  width: "100%",
  height: "160px",
  objectFit: "cover",
  borderRadius: "10px",
  background: "#f1f5f9",
  border: "1px solid #e2e8f0",
};

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "0.6rem 0.75rem",
  borderRadius: "8px",
  border: "1px solid #cbd5e1",
  fontSize: "13px",
  boxSizing: "border-box",
};

const buttonStyle: React.CSSProperties = {
  padding: "0.55rem 1rem",
  borderRadius: "8px",
  border: "none",
  cursor: "pointer",
  fontWeight: 600,
  fontSize: "13px",
  display: "inline-flex",
  alignItems: "center",
  gap: "6px",
  flex: 1,
  justifyContent: "center",
};

export default function AboutUsImagesAdmin() {
  const [slots, setSlots] = useState<Record<string, SlotState>>({});
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  useEffect(() => {
    fetchImages();
  }, []);

  const fetchImages = async () => {
    try {
      const res = await fetch("/api/admin/about-us-images", { cache: "no-store" });
      const data = await res.json();
      const map = data.images || {};
      const next: Record<string, SlotState> = {};
      for (const slot of IMAGE_SLOTS) {
        const existing = map[slot.key];
        next[slot.key] = {
          url: existing?.url || "",
          draftUrl: existing?.url || "",
          saving: false,
          uploading: false,
          uploadProgress: 0,
        };
      }
      setSlots(next);
    } catch (error) {
      console.error("Failed to fetch about us images:", error);
    } finally {
      setLoading(false);
    }
  };

  const updateDraft = (key: string, draftUrl: string) => {
    setSlots((prev) => ({
      ...prev,
      [key]: { ...prev[key], draftUrl },
    }));
  };

  const handleSave = async (key: string) => {
    const slot = slots[key];
    if (!slot) return;
    setSlots((prev) => ({
      ...prev,
      [key]: { ...prev[key], saving: true },
    }));
    try {
      const res = await fetch("/api/admin/about-us-images", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, url: slot.draftUrl, label: key }),
      });
      if (res.ok) {
        setSlots((prev) => ({
          ...prev,
          [key]: { ...prev[key], url: slot.draftUrl, saving: false },
        }));
        setMessage(`Saved: ${key}`);
        setTimeout(() => setMessage(null), 2000);
      } else {
        throw new Error("Save failed");
      }
    } catch (error) {
      console.error("Save failed:", error);
      setMessage("Save failed. Please try again.");
      setSlots((prev) => ({
        ...prev,
        [key]: { ...prev[key], saving: false },
      }));
    }
  };

  const handleFileSelect = (key: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);

    setSlots((prev) => ({
      ...prev,
      [key]: { ...prev[key], uploading: true, uploadProgress: 0 },
    }));

    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable) {
        const progress = Math.round((e.loaded / e.total) * 100);
        setSlots((prev) => ({
          ...prev,
          [key]: { ...prev[key], uploadProgress: progress },
        }));
      }
    });
    xhr.addEventListener("load", () => {
      if (xhr.status === 200) {
        const response = JSON.parse(xhr.responseText);
        updateDraft(key, response.url);
      } else {
        alert("Upload failed");
      }
      setSlots((prev) => ({
        ...prev,
        [key]: { ...prev[key], uploading: false },
      }));
    });
    xhr.addEventListener("error", () => {
      alert("Upload failed");
      setSlots((prev) => ({
        ...prev,
        [key]: { ...prev[key], uploading: false },
      }));
    });
    xhr.open("POST", "/api/upload");
    xhr.send(formData);
  };

  const handleClear = (key: string) => {
    updateDraft(key, "");
  };

  if (loading) {
    return <div style={{ padding: "2rem", textAlign: "center" }}>Loading...</div>;
  }

  const groups = Array.from(new Set(IMAGE_SLOTS.map((s) => s.group)));

  return (
    <div style={pageStyle}>
      <div style={headerStyle}>
        <div>
          <h1 style={{ margin: "0 0 0.5rem", color: "#0f172a" }}>
            About Us — Image Management
          </h1>
          <p style={{ margin: 0, color: "#64748b" }}>
            Upload or set image URLs for every photograph on the{" "}
            <a href="/about-us" target="_blank" rel="noreferrer" style={{ color: "#0066cc" }}>
              /about-us
            </a>{" "}
            page. Slots left blank use a fallback image.
          </p>
        </div>
        <button
          onClick={fetchImages}
          style={{
            ...buttonStyle,
            background: "#e2e8f0",
            color: "#0f172a",
            flex: "none",
          }}
        >
          Refresh
        </button>
      </div>

      {message && (
        <div
          style={{
            background: "#dcfce7",
            color: "#166534",
            padding: "0.75rem 1rem",
            borderRadius: "8px",
            marginBottom: "1rem",
            fontWeight: 600,
          }}
        >
          {message}
        </div>
      )}

      {groups.map((group) => (
        <div key={group}>
          <h2 style={groupHeaderStyle}>{group}</h2>
          <div style={gridStyle}>
            {IMAGE_SLOTS.filter((s) => s.group === group).map((slot) => {
              const state = slots[slot.key];
              if (!state) return null;
              const isDirty = state.draftUrl !== state.url;
              return (
                <div key={slot.key} style={cardStyle}>
                  <div style={{ fontWeight: 700, fontSize: "14px", color: "#0f172a" }}>
                    {slot.label}
                  </div>

                  {state.url ? (
                    <img src={state.url} alt={slot.label} style={previewStyle} />
                  ) : (
                    <div
                      style={{
                        ...previewStyle,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        color: "#94a3b8",
                        fontSize: "13px",
                      }}
                    >
                      <ImageIcon size={28} style={{ marginRight: 8 }} />
                      No image set — fallback in use
                    </div>
                  )}

                  <div>
                    <label style={{ display: "block", marginBottom: 4, fontSize: 12, color: "#475569" }}>
                      Image URL
                    </label>
                    <div style={{ display: "flex", gap: 8 }}>
                      <input
                        type="text"
                        value={state.draftUrl}
                        onChange={(e) => updateDraft(slot.key, e.target.value)}
                        placeholder="https://... or /api/files/..."
                        style={inputStyle}
                      />
                      <button
                        onClick={() => fileInputRefs.current[slot.key]?.click()}
                        style={{
                          ...buttonStyle,
                          flex: "none",
                          background: "#eff6ff",
                          color: "#0066cc",
                          padding: "0.55rem 0.8rem",
                        }}
                        title="Upload image"
                      >
                        <Upload size={16} />
                      </button>
                      <input
                        ref={(el) => {
                          fileInputRefs.current[slot.key] = el;
                        }}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileSelect(slot.key, file);
                          e.target.value = "";
                        }}
                      />
                    </div>
                    {state.uploading && (
                      <div
                        style={{
                          marginTop: 6,
                          fontSize: 12,
                          color: "#0066cc",
                        }}
                      >
                        Uploading... {state.uploadProgress}%
                      </div>
                    )}
                  </div>

                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      onClick={() => handleSave(slot.key)}
                      disabled={state.saving || !isDirty}
                      style={{
                        ...buttonStyle,
                        background: isDirty && !state.saving ? "#0066cc" : "#cbd5e1",
                        color: "#ffffff",
                        cursor: isDirty && !state.saving ? "pointer" : "not-allowed",
                      }}
                    >
                      <Save size={15} />
                      {state.saving ? "Saving..." : "Save"}
                    </button>
                    <button
                      onClick={() => handleClear(slot.key)}
                      style={{
                        ...buttonStyle,
                        background: "#fef2f2",
                        color: "#b91c1c",
                        flex: "none",
                        padding: "0.55rem 0.8rem",
                      }}
                      title="Clear URL"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
