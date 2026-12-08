"use client";

/**
 * TrackingUnavailableState — Empty/unavailable state with NTES fallback
 */
export const LIVE_STATUS_UNAVAILABLE = "Live information for this train is currently unavailable on Yatra Expertz. Check the latest official train running status through NTES.";

interface TrackingUnavailableStateProps {
  message: string;
  ntesUrl: string;
}

export default function TrackingUnavailableState({ message, ntesUrl }: TrackingUnavailableStateProps) {
  return (
    <div
      style={{
        maxWidth: 1240,
        margin: "0 auto",
        padding: "60px 24px",
        textAlign: "center",
      }}
    >
      <span style={{ fontSize: 48 }}>⚠️</span>
      <h2
        style={{
          fontSize: 24,
          fontWeight: 700,
          color: "#142338",
          marginTop: 16,
          marginBottom: 8,
        }}
      >
        Live Status Unavailable
      </h2>
      <p
        style={{
          fontSize: 14,
          color: "#687B90",
          marginBottom: 24,
          maxWidth: 480,
          margin: "0 auto 24px",
        }}
      >
        {message}
      </p>
      <div style={{ display: "flex", gap: 12, justifyContent: "center", flexWrap: "wrap" }}>
        <a
          href={ntesUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-flex",
            alignItems: "center",
            padding: "12px 24px",
            fontSize: 14,
            fontWeight: 600,
            color: "#FFFFFF",
            background: "#0769C9",
            borderRadius: 8,
            textDecoration: "none",
          }}
        >
          CHECK OFFICIAL LIVE STATUS
        </a>
      </div>
    </div>
  );
}
