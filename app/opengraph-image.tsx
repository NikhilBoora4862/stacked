import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";

/*
 * Link-preview card (LinkedIn, iMessage, X, ...), in the dark theme from
 * DESIGN.md: the logo and wordmark, the headline in Instrument Serif, and a
 * small "Everything you owe" card with sample numbers. Provider colours are
 * the dark-mode tokens; no provider logos.
 */
export const alt =
  "Stacked: all your Buy Now, Pay Later plans in one place. A card shows $1,740.15 owed across five plans.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Dark-mode tokens (app/globals.css).
const BG = "#0F1412";
const CARD = "#171E1B";
const CARD_BORDER = "#26302B";
const INK = "#EDE6D6";
const MUTED = "#A8A08F";
const AMBER = "#F59E0B";
const STACKED_SURFACE = "#211F11";
const STACKED_BORDER = "#423210";

// The demo data's split of $1,740.15, largest first (dashboard order).
const SEGMENTS = [
  { label: "Affirm", color: "#7FB08A", share: 1289.69 },
  { label: "Zip", color: "#8C7A5C", share: 229.99 },
  { label: "Afterpay", color: "#FB923C", share: 105.0 },
  { label: "Klarna", color: "#E5C07B", share: 67.47 },
  { label: "PayPal", color: "#7393B3", share: 48.0 },
];

// Bar geometry from the 64×64 app icon (app/icon.svg).
const BARS = [
  { x: 18, y: 16, w: 28, color: AMBER },
  { x: 14, y: 28, w: 36, color: INK },
  { x: 14, y: 40, w: 36, color: INK },
];

function LogoBars({ size: px }: { size: number }) {
  const s = px / 64;
  return (
    <div style={{ width: px, height: px, display: "flex", position: "relative" }}>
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

const fontsDir = join(process.cwd(), "assets/fonts");

export default async function OpengraphImage() {
  const [serif, serifItalic, sans, sansMedium] = await Promise.all([
    readFile(join(fontsDir, "InstrumentSerif-Regular.woff")),
    readFile(join(fontsDir, "InstrumentSerif-Italic.woff")),
    readFile(join(fontsDir, "Geist-Regular.woff")),
    readFile(join(fontsDir, "Geist-Medium.woff")),
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          gap: 56,
          padding: "0 72px",
          background: BG,
          color: INK,
          fontFamily: "Geist",
        }}
      >
        {/* Left: brand, headline, pitch */}
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <LogoBars size={60} />
            <div style={{ fontFamily: "Instrument Serif", fontSize: 52 }}>
              Stacked
            </div>
          </div>
          {/* Explicit lines: Satori sets an inline italic span as its own block. */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 40,
              fontFamily: "Instrument Serif",
              fontSize: 76,
              lineHeight: 1.04,
              letterSpacing: -1,
            }}
          >
            <div>All your Buy Now,</div>
            <div>Pay Later plans in</div>
            <div style={{ display: "flex" }}>
              <span style={{ fontStyle: "italic" }}>one place</span>.
            </div>
          </div>
          <div
            style={{
              marginTop: 28,
              fontSize: 27,
              lineHeight: 1.4,
              color: MUTED,
              maxWidth: 560,
            }}
          >
            See what you owe, when it&apos;s due, and how much of your next
            paycheck it takes.
          </div>
        </div>

        {/* Right: a slice of the dashboard */}
        <div
          style={{
            width: 420,
            display: "flex",
            flexDirection: "column",
            gap: 16,
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: 32,
              borderRadius: 28,
              background: CARD,
              border: `2px solid ${CARD_BORDER}`,
            }}
          >
            <div style={{ fontSize: 22, color: MUTED }}>Everything you owe</div>
            <div
              style={{
                marginTop: 6,
                fontFamily: "Instrument Serif",
                fontSize: 88,
                lineHeight: 1,
                letterSpacing: -2,
              }}
            >
              $1,740.15
            </div>
            <div style={{ display: "flex", gap: 4, marginTop: 26, height: 14 }}>
              {SEGMENTS.map((seg) => (
                <div
                  key={seg.label}
                  style={{
                    flexGrow: seg.share,
                    flexBasis: 0,
                    minWidth: 12,
                    height: 14,
                    borderRadius: 7,
                    background: seg.color,
                  }}
                />
              ))}
            </div>
            <div style={{ marginTop: 18, fontSize: 22, color: MUTED }}>
              Across 5 active plans
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "22px 32px",
              borderRadius: 28,
              background: STACKED_SURFACE,
              border: `2px solid ${STACKED_BORDER}`,
            }}
          >
            <div
              style={{
                fontFamily: "Instrument Serif",
                fontSize: 36,
                color: AMBER,
                lineHeight: 1.1,
              }}
            >
              A busy week is coming.
            </div>
            <div style={{ marginTop: 6, fontSize: 22, color: "#E5D2B0" }}>
              3 payments, $280.99, all in one week.
            </div>
          </div>
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Instrument Serif", data: serif, weight: 400, style: "normal" },
        {
          name: "Instrument Serif",
          data: serifItalic,
          weight: 400,
          style: "italic",
        },
        { name: "Geist", data: sans, weight: 400, style: "normal" },
        { name: "Geist", data: sansMedium, weight: 500, style: "normal" },
      ],
    },
  );
}
