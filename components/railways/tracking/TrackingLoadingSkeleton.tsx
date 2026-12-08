"use client";

/**
 * TrackingLoadingSkeleton — Loading skeleton matching the tracking page layout
 */
export default function TrackingLoadingSkeleton() {
  return (
    <div style={{ maxWidth: 1240, margin: "0 auto", padding: "0 24px" }}>
      {/* Train Identity Card Skeleton */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E1E7EF",
          padding: "20px 24px",
          marginTop: 16,
          display: "flex",
          gap: 16,
        }}
      >
        <div
          style={{
            width: 50,
            height: 50,
            background: "#F3F6FA",
            borderRadius: 10,
          }}
        />
        <div style={{ flex: 1 }}>
          <div
            style={{
              width: "40%",
              height: 16,
              background: "#F3F6FA",
              borderRadius: 4,
              marginBottom: 8,
            }}
          />
          <div
            style={{
              width: "60%",
              height: 24,
              background: "#F3F6FA",
              borderRadius: 4,
              marginBottom: 8,
            }}
          />
          <div
            style={{
              width: "50%",
              height: 14,
              background: "#F3F6FA",
              borderRadius: 4,
            }}
          />
        </div>
      </div>

      {/* Status Summary Skeleton */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E1E7EF",
          marginTop: 16,
          padding: "20px 24px",
        }}
      >
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, 1fr)",
            gap: 16,
          }}
        >
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <div
                style={{
                  width: "80%",
                  height: 12,
                  background: "#F3F6FA",
                  borderRadius: 4,
                  marginBottom: 8,
                }}
              />
              <div
                style={{
                  width: "60%",
                  height: 16,
                  background: "#F3F6FA",
                  borderRadius: 4,
                  marginBottom: 4,
                }}
              />
              <div
                style={{
                  width: "40%",
                  height: 13,
                  background: "#F3F6FA",
                  borderRadius: 4,
                }}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Journey Progress Skeleton */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E1E7EF",
          marginTop: 16,
          padding: "20px 24px",
        }}
      >
        <div
          style={{
            width: "40%",
            height: 18,
            background: "#F3F6FA",
            borderRadius: 4,
            marginBottom: 16,
          }}
        />
        <div
          style={{
            width: "100%",
            height: 4,
            background: "#F3F6FA",
            borderRadius: 2,
            marginBottom: 16,
          }}
        />
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              width: "20%",
              height: 14,
              background: "#F3F6FA",
              borderRadius: 4,
            }}
          />
          <div
            style={{
              width: "20%",
              height: 14,
              background: "#F3F6FA",
              borderRadius: 4,
            }}
          />
        </div>
      </div>

      {/* Station Table Skeleton */}
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: 12,
          border: "1px solid #E1E7EF",
          marginTop: 16,
          padding: "20px 24px",
        }}
      >
        <div
          style={{
            width: "50%",
            height: 18,
            background: "#F3F6FA",
            borderRadius: 4,
            marginBottom: 16,
          }}
        />
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            style={{
              display: "flex",
              gap: 16,
              padding: "12px 0",
              borderBottom: i < 4 ? "1px solid #F3F6FA" : "none",
            }}
          >
            <div style={{ width: 16, height: 16, background: "#F3F6FA", borderRadius: "50%" }} />
            <div style={{ flex: 1 }}>
              <div
                style={{
                  width: "40%",
                  height: 14,
                  background: "#F3F6FA",
                  borderRadius: 4,
                  marginBottom: 4,
                }}
              />
              <div
                style={{
                  width: "20%",
                  height: 12,
                  background: "#F3F6FA",
                  borderRadius: 4,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
