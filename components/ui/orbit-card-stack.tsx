"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";

/*
 * Orbit Card Stack, ported from Componentry (MIT, componentry.dev/docs).
 *
 * A small stack of cards that fans out along an arc. Kept from the
 * original: the closed stack's slight offsets, the arc when open, the
 * active card lifting to the front, arrow keys and Escape. Changed: no
 * portraits, gradients or shadows of its own (the cards are ours); the
 * spread is worked out from the width it has, so it never overflows a
 * phone; the curve and duration are the shared ones (--motion-medium);
 * reduced motion is the CSS tokens, not a Framer Motion hook, so it adds
 * no dependency.
 *
 * Opens on hover only with a mouse on a device that hovers, on keyboard
 * focus, or on a tap. A tap outside closes it, so nothing stays fanned out
 * on a phone. Every card is in the DOM and read in order either way.
 */

/** How far apart neighbouring cards sit when fanned, at most. */
const MAX_SPREAD = 150;
/** The open arc: degrees of turn and px of drop per step from the middle. */
const OPEN_TURN = 4;
const OPEN_DROP = 10;
/** The closed stack: px across, px down and degrees per card behind. */
const STACK_X = 10;
const STACK_Y = 5;
const STACK_TURN = 2.5;
/** How far the active card rises when open. */
const LIFT = 14;

export function OrbitCardStack<T>({
  items,
  itemKey,
  itemLabel,
  renderCard,
  label,
  cardWidth = 208,
  className,
}: {
  items: T[];
  itemKey: (item: T) => string;
  /** The card's accessible name: "Netflix, tomorrow, $15.49". */
  itemLabel: (item: T) => string;
  renderCard: (item: T) => ReactNode;
  /** The list's accessible name. */
  label: string;
  cardWidth?: number;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [width, setWidth] = useState(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const n = items.length;
  const midpoint = (n - 1) / 2;

  // The width it has decides the spread: the fan always fits.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);
  const spread =
    n > 1 ? Math.max(0, Math.min(MAX_SPREAD, (width - cardWidth) / (n - 1))) : 0;

  // A tap or click anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (stageRef.current?.contains(e.target as Node)) return;
      setOpen(false);
      setActive(0);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function activate(index: number) {
    setOpen(true);
    setActive(Math.min(Math.max(0, index), n - 1));
  }
  function close() {
    setOpen(false);
    setActive(0);
  }
  /** Hover opens it only with a real mouse on a device that hovers. */
  const hovers = (e: React.PointerEvent) =>
    e.pointerType === "mouse" && window.matchMedia("(hover: hover)").matches;

  function onKeyDown(e: KeyboardEvent<HTMLElement>, index: number) {
    const step =
      e.key === "ArrowRight" || e.key === "ArrowDown"
        ? 1
        : e.key === "ArrowLeft" || e.key === "ArrowUp"
          ? -1
          : 0;
    if (step) {
      e.preventDefault();
      const next = (index + step + n) % n;
      activate(next);
      stageRef.current
        ?.querySelectorAll<HTMLElement>("[role=listitem]")
        [next]?.focus();
    } else if (e.key === "Escape") {
      e.currentTarget.blur();
      close();
    }
  }

  return (
    <div
      ref={stageRef}
      role="list"
      aria-label={label}
      className={cn("relative", className)}
      onPointerLeave={(e) => hovers(e) && close()}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
    >
      {items.map((item, index) => {
        const orbit = index - midpoint;
        // Closed, the first card is on top and the rest step back behind it.
        const x = open ? orbit * spread : index * STACK_X - (n - 1) * STACK_X * 0.5;
        const y = open
          ? Math.abs(orbit) * OPEN_DROP - (index === active ? LIFT : 0)
          : index * STACK_Y;
        const turn = open ? orbit * OPEN_TURN : index * STACK_TURN;
        const style: CSSProperties = {
          width: cardWidth,
          zIndex: open ? (index === active ? n + 1 : n - Math.abs(index - active)) : n - index,
          transform: `translateX(-50%) translate(${x}px, ${y}px) rotate(${turn}deg)`,
        };
        return (
          <div
            key={itemKey(item)}
            role="listitem"
            tabIndex={0}
            // Hover fans the stack out (onPointerEnter), in script.
            data-hover="js"
            aria-label={itemLabel(item)}
            aria-current={open && index === active ? "true" : undefined}
            className="absolute top-0 left-1/2 origin-bottom cursor-pointer rounded-xl outline-none transition-transform duration-(--motion-medium) ease-motion focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-amber-text"
            style={style}
            onPointerEnter={(e) => hovers(e) && activate(index)}
            // Keyboard focus opens it; a click's focus leaves it to onClick.
            onFocus={(e) => e.currentTarget.matches(":focus-visible") && activate(index)}
            onClick={() => {
              if (!open || index !== active) activate(index);
              // A second tap on the front card closes it (touch only: a
              // mouse closes it by leaving).
              else if (!window.matchMedia("(hover: hover)").matches) close();
            }}
            onKeyDown={(e) => onKeyDown(e, index)}
          >
            {renderCard(item)}
          </div>
        );
      })}
    </div>
  );
}
