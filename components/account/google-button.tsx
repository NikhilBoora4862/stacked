"use client";

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { googleButtonOn, googleReady, type OnToken } from "./google-identity";
import { GoogleMark } from "./google-mark";

/**
 * Google draws its button 40px tall and up to 400px wide. Ours are 44px and
 * as wide as the card, so it's enlarged to match: a little more if that's
 * what it takes to reach the edges.
 */
const HEIGHT = 40;
const MAX_WIDTH = 400;
const scaleFor = (space: number) => Math.min(1.15, Math.max(1.1, space / MAX_WIDTH));

/**
 * "Continue with Google": Google's own button, which opens a small window.
 * Ours takes its place, and goes to Google's full page and back, when
 * Google's can't be had: no client ID, blocked, offline, or an app on an
 * iPhone's Home Screen.
 */
export function GoogleButton({
  working,
  disabled,
  onToken,
  onPage,
}: {
  /** What it's doing, once Google or its button has been used. */
  working: string | null;
  disabled: boolean;
  onToken: OnToken;
  onPage: () => void;
}) {
  const [theirs, setTheirs] = useState(googleButtonOn);
  const [pressed, setPressed] = useState(false);

  if (working || !theirs) {
    return (
      <Button variant="outline" size="lg" className="w-full" disabled={disabled} onClick={onPage}>
        <GoogleMark /> {working ?? "Continue with Google"}
      </Button>
    );
  }
  return (
    <div inert={disabled} className={disabled ? "opacity-50" : undefined}>
      <TheirButton
        onToken={onToken}
        onPress={() => setPressed(true)}
        onUnavailable={() => setTheirs(false)}
      />
      {/* A blocked window, or an address Google doesn't know, never tells us. */}
      {pressed && (
        <button
          type="button"
          className="link-draw-host mt-1 inline-flex min-h-11 items-center text-sm font-semibold text-amber-text"
          onClick={onPage}
        >
          <span className="link-draw link-draw-rest">Nothing opened? Use Google&apos;s full page</span>
        </button>
      )}
    </div>
  );
}

function TheirButton({
  onToken,
  onPress,
  onUnavailable,
}: {
  onToken: OnToken;
  onPress: () => void;
  onUnavailable: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const spot = useRef<HTMLDivElement>(null);
  const space = useWidth(frame);
  const scale = scaleFor(space);
  const width = Math.min(MAX_WIDTH, Math.floor(space / scale));
  const dark = useDark();
  const [drawn, setDrawn] = useState(false);
  const answered = useEffectEvent(onToken);
  const unavailable = useEffectEvent(onUnavailable);
  const press = useEffectEvent(onPress);

  // It can't be resized or recoloured, only drawn again.
  useEffect(() => {
    if (!width) return;
    let current = true;
    googleReady((token, nonce) => answered(token, nonce))
      .then((google) => {
        if (!current || !spot.current) return;
        const place = document.createElement("div");
        spot.current.replaceChildren(place);
        google.renderButton(place, {
          type: "standard",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "center",
          locale: "en",
          theme: dark ? "outline_dark" : "outline",
          width,
          click_listener: () => press(),
        });
        setDrawn(true);
      })
      .catch(() => current && unavailable());
    return () => {
      current = false;
    };
  }, [width, dark]);

  return (
    <div ref={frame} className="relative min-h-11" style={{ height: HEIGHT * scale }}>
      {!drawn && (
        <Button variant="outline" size="lg" className="w-full" disabled>
          <GoogleMark /> Continue with Google
        </Button>
      )}
      <div
        ref={spot}
        // Its page is a light one: told otherwise, the browser paints white behind it.
        className="absolute top-0 left-1/2 origin-top scheme-light"
        style={{ width, height: HEIGHT, transform: `translateX(-50%) scale(${scale})` }}
      />
    </div>
  );
}

/** How wide `ref` is, settled after a resize. 0 until measured. */
function useWidth(ref: React.RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current!;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    let timer: ReturnType<typeof setTimeout> | undefined;
    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(measure, 150);
    });
    measure();
    observer.observe(element);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
  }, [ref]);
  return width;
}

/** Whether the page is dark now, however that was chosen (lib/theme.ts). */
function useDark(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const observer = new MutationObserver(changed);
      observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
      return () => observer.disconnect();
    },
    () => document.documentElement.dataset.theme === "dark",
    () => false,
  );
}
