import { ImageResponse } from "next/og";

/*
 * Apple touch icon: the app icon (app/icon.svg) as a 180×180 PNG. iOS rounds
 * the corners itself, so the dark background fills the square.
 */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

// Bar geometry from the 64×64 icon, scaled to 180.
const s = 180 / 64;
const bars = [
  { x: 18, y: 16, w: 28, color: "#F59E0B" },
  { x: 14, y: 28, w: 36, color: "#FFFFFF" },
  { x: 14, y: 40, w: 36, color: "#FFFFFF" },
];

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "#131315",
        }}
      >
        {bars.map((b) => (
          <div
            key={b.y}
            style={{
              position: "absolute",
              left: b.x * s,
              top: b.y * s,
              width: b.w * s,
              height: 8 * s,
              borderRadius: 3 * s,
              background: b.color,
            }}
          />
        ))}
      </div>
    ),
    size,
  );
}
