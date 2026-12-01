import { ImageResponse } from "next/og";

/*
 * Link-preview card (LinkedIn, iMessage, X, ...). Deliberately plain: app
 * name, one-line pitch, neutral colors. No provider names, logos or colors.
 */
export const alt =
  "Stacked: all your Buy Now, Pay Later plans in one place.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "0 96px",
          background: "#fafafa",
          color: "#171717",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: 12,
              width: 112,
              height: 112,
              padding: "0 24px",
              borderRadius: 24,
              background: "#171717",
            }}
          >
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                style={{
                  height: 16,
                  borderRadius: 8,
                  background: "#fafafa",
                }}
              />
            ))}
          </div>
          <div style={{ fontSize: 104, fontWeight: 700, letterSpacing: -3 }}>
            Stacked
          </div>
        </div>
        <div
          style={{
            marginTop: 48,
            fontSize: 46,
            lineHeight: 1.25,
            color: "#404040",
          }}
        >
          All your Buy Now, Pay Later plans in one place.
        </div>
      </div>
    ),
    size,
  );
}
