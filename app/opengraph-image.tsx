import { ImageResponse } from "next/og";

/*
 * Link-preview card (LinkedIn, iMessage, X, ...): the Stacked logo, the
 * headline and the pitch on black. No provider names, logos or colors.
 */
export const alt =
  "Stacked: all your Buy Now, Pay Later plans in one place.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const AMBER = "#F59E0B";

// Bar geometry from the 64×64 app icon (app/icon.svg).
const BARS = [
  { x: 18, y: 16, w: 28, color: AMBER },
  { x: 14, y: 28, w: 36, color: "#FFFFFF" },
  { x: 14, y: 40, w: 36, color: "#FFFFFF" },
];

function Logo({ size: px }: { size: number }) {
  const s = px / 64;
  return (
    <div
      style={{
        width: px,
        height: px,
        display: "flex",
        position: "relative",
        borderRadius: 14 * s,
        background: "#0A0A0A",
        // Faint edge so the near-black square reads on the black card.
        boxShadow: "0 0 0 2px #262626",
      }}
    >
      {BARS.map((b) => (
        <div
          key={b.y}
          style={{
            position: "absolute",
            left: b.x * s,
            top: b.y * s,
            width: b.w * s,
            height: 8 * s,
            borderRadius: 4 * s,
            background: b.color,
          }}
        />
      ))}
    </div>
  );
}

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
          background: "#000000",
          color: "#FFFFFF",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
          <Logo size={96} />
          <div style={{ fontSize: 64, letterSpacing: -1 }}>Stacked</div>
        </div>
        {/* Explicit lines: Satori wraps the amber span as its own block. */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 56,
            fontSize: 72,
            lineHeight: 1.1,
            letterSpacing: -2,
          }}
        >
          <div>All your Buy Now, Pay Later</div>
          <div style={{ display: "flex" }}>
            plans in&nbsp;<span style={{ color: AMBER }}>one place.</span>
          </div>
        </div>
        <div
          style={{
            marginTop: 36,
            fontSize: 34,
            lineHeight: 1.35,
            color: "#A3A3A3",
            maxWidth: 960,
          }}
        >
          See what you owe, when it&apos;s due, and how much of your next
          paycheck it takes.
        </div>
      </div>
    ),
    size,
  );
}
