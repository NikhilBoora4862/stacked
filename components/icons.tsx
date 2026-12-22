import type { ReactNode, SVGProps } from "react";

/*
 * Line icons drawn like the Round 5 mockups: 24px grid, 1.8px stroke, round
 * caps and joins. Decorative by default (aria-hidden); the text next to an
 * icon, or the control's label, carries the meaning.
 */

/** `strokeWidth`: the mockups use 1.8, 2 inside stat chips, 2.2 for plus. */
type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
};

function Icon({
  size = 17,
  strokeWidth = 1.8,
  children,
  ...props
}: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

const HOME = "M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z";

/** Filled when `solid` (the active tab in the phone nav). */
export function HomeIcon({ solid, ...props }: IconProps & { solid?: boolean }) {
  return (
    <Icon {...props} fill={solid ? "currentColor" : "none"}>
      <path d={HOME} />
    </Icon>
  );
}

export function PlansIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 13 9 5 9-5" />
    </Icon>
  );
}

export function CalendarIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </Icon>
  );
}

/** Two crossing curves: money flowing from a paycheck. */
export function FlowIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 6h5c4 0 4 12 8 12h5" />
      <path d="M3 18h5c4 0 4-12 8-12h5" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Icon>
  );
}

/** Subscriptions: a charge that comes round again. */
export function RepeatIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4.5 11a7.5 7.5 0 0 1 13-4.6L19.5 8.5" />
      <path d="M19.5 4v4.5H15" />
      <path d="M19.5 13a7.5 7.5 0 0 1-13 4.6L4.5 15.5" />
      <path d="M4.5 20v-4.5H9" />
    </Icon>
  );
}

/** A bank's front: loans, cards and bills. */
export function LoansIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 9.5 12 4l8 5.5z" />
      <path d="M6.5 13v4M12 13v4M17.5 13v4M4 20.5h16" />
    </Icon>
  );
}

export function DataIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <ellipse cx="12" cy="5.5" rx="8" ry="2.5" />
      <path d="M4 5.5v13c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-13" />
      <path d="M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5" />
    </Icon>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 19.5V5a2 2 0 0 1 2-2h12v15H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h12" />
    </Icon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </Icon>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6 16v-5a6 6 0 1 1 12 0v5l2 2H4z" />
      <path d="M10 21h4" />
    </Icon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M12 4v11m-4-4 4 4 4-4M5 20h14" />
    </Icon>
  );
}

export function PlusIcon({ strokeWidth = 2.2, ...props }: IconProps) {
  return (
    <Icon strokeWidth={strokeWidth} {...props}>
      <path d="M12 5v14M5 12h14" />
    </Icon>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7.5v5.5M12 16.5h.01" />
    </Icon>
  );
}

export function WalletIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 7.5V6a2 2 0 0 1 2-2h11" />
      <rect x="3" y="7" width="18" height="13" rx="3" />
      <path d="M16.5 13.5h1.5" />
    </Icon>
  );
}
