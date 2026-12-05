import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { ReactNode } from "react";
import { ImageResponse } from "next/og";

/*
 * Link-preview card (LinkedIn, iMessage, X, ...), in the dark theme from
 * DESIGN.md: the logo and wordmark, a bold Manrope headline, and three stat
 * tiles with the sample data's numbers on Dec 1, 2026. No provider logos.
 */
export const alt =
  "Stacked: all your Buy Now, Pay Later plans in one place. Sample tiles show $1,740.15 owed, $35.00 overdue and $811.52 left from Friday's check.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Dark-mode tokens (app/globals.css), as the hex fallbacks written beside
// them: the image renderer doesn't read OKLCH. LINE is the white-at-8% edge
// as it looks on a card.
const PAGE = "#0A0A0B";
const SURFACE = "#141416";
const SURFACE_2 = "#1C1C1F";
const LINE = "#272729";
const INK = "#F5F5F7";
const MUTED = "#98989F";
const AMBER = "#F59E0B";
const RED = "#FF6B6B";
const RED_BG = "#2E1718";
const SAGE = "#8FA27C";
const SAGE_BG = "#1C2418";

/** The logo (components/logo-mark.tsx): 36×32 units, 3-unit corners. */
function Logo({ scale }: { scale: number }) {
  const bars = [
    { x: 4, y: 0, w: 28, color: AMBER },
    { x: 0, y: 12, w: 36, color: INK },
    { x: 0, y: 24, w: 36, color: INK },
  ];
  return (
    <div
      style={{
        width: 36 * scale,
        height: 32 * scale,
        display: "flex",
        position: "relative",
      }}
    >
      {bars.map((b) => (
        <div
          key={b.y}
          style={{
            position: "absolute",
            left: b.x * scale,
            top: b.y * scale,
            width: b.w * scale,
            height: 8 * scale,
            borderRadius: 3 * scale,
            background: b.color,
          }}
        />
      ))}
    </div>
  );
}

/** A 24-unit line icon at 1.8 stroke, as in components/icons.tsx. */
function Icon({ color, children }: { color: string; children: ReactNode }) {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  );
}

const TILES = [
  {
    label: "Total owed",
    amount: "$1,740.15",
    amountColor: INK,
    context: "Across 5 active plans",
    chipBg: SURFACE_2,
    icon: (
      <Icon color={INK}>
        <path d="m12 3 9 5-9 5-9-5 9-5Z" />
        <path d="m3 13 9 5 9-5" />
      </Icon>
    ),
  },
  {
    label: "Overdue",
    amount: "$35.00",
    amountColor: RED,
    context: "Nike, since Nov 25",
    chipBg: RED_BG,
    icon: (
      <Icon color={RED}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7.5v5.5M12 16.5h.01" />
      </Icon>
    ),
  },
  {
    label: "Left from Friday's check",
    amount: "$811.52",
    amountColor: INK,
    context: "of $1,150.00 after BNPL",
    chipBg: SAGE_BG,
    icon: (
      <Icon color={SAGE}>
        <path d="M4 7.5V6a2 2 0 0 1 2-2h11" />
        <rect x="3" y="7" width="18" height="13" rx="3" />
        <path d="M16.5 13.5h1.5" />
      </Icon>
    ),
  },
];

const fontsDir = join(process.cwd(), "assets/fonts");

export default async function OpengraphImage() {
  const [medium, bold, extraBold] = await Promise.all([
    readFile(join(fontsDir, "Manrope-Medium.woff")),
    readFile(join(fontsDir, "Manrope-Bold.woff")),
    readFile(join(fontsDir, "Manrope-ExtraBold.woff")),
  ]);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 56,
        padding: "0 72px",
        background: PAGE,
        color: INK,
        fontFamily: "Manrope",
        fontWeight: 500,
      }}
    >
      {/* Left: brand, headline, pitch */}
      <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <Logo scale={1.5} />
          <div style={{ fontSize: 40, fontWeight: 800, letterSpacing: -0.8 }}>
            Stacked
          </div>
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 44,
            fontSize: 66,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: -1.6,
          }}
        >
          <div>All your Buy Now,</div>
          <div>Pay Later plans</div>
          <div>in one place.</div>
        </div>
        <div
          style={{
            marginTop: 26,
            fontSize: 26,
            lineHeight: 1.45,
            color: MUTED,
            maxWidth: 560,
          }}
        >
          See what you owe, when it&apos;s due, and how much of your next
          paycheck it takes.
        </div>
      </div>

      {/* Right: three of the dashboard's stat tiles */}
      <div
        style={{
          width: 400,
          display: "flex",
          flexDirection: "column",
          gap: 16,
        }}
      >
        {TILES.map((tile) => (
          <div
            key={tile.label}
            style={{
              display: "flex",
              flexDirection: "column",
              padding: "22px 26px 20px",
              borderRadius: 24,
              background: SURFACE,
              border: `2px solid ${LINE}`,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
              }}
            >
              <div style={{ fontSize: 21, fontWeight: 700, color: MUTED }}>
                {tile.label}
              </div>
              <div
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: 12,
                  background: tile.chipBg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {tile.icon}
              </div>
            </div>
            <div
              style={{
                marginTop: -4,
                fontSize: 44,
                fontWeight: 800,
                letterSpacing: -0.9,
                color: tile.amountColor,
              }}
            >
              {tile.amount}
            </div>
            <div style={{ marginTop: 2, fontSize: 19, color: MUTED }}>
              {tile.context}
            </div>
          </div>
        ))}
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Manrope", data: medium, weight: 500, style: "normal" },
        { name: "Manrope", data: bold, weight: 700, style: "normal" },
        { name: "Manrope", data: extraBold, weight: 800, style: "normal" },
      ],
    },
  );
}
