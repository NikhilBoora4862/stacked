/*
 * When a plan link may morph into the plan page with the View Transitions
 * API (components/plan-link.tsx). Anything else is an ordinary navigation:
 * a browser without the API, reduced motion, or a click that opens a new
 * tab or window.
 */
export interface MorphClick {
  /** document.startViewTransition exists. */
  supported: boolean;
  /** motionDuration("base") is 0 (prefers-reduced-motion). */
  reducedMotion: boolean;
  button: number;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
  defaultPrevented: boolean;
}

export function shouldMorph(click: MorphClick): boolean {
  return (
    click.supported &&
    !click.reducedMotion &&
    !click.defaultPrevented &&
    click.button === 0 &&
    !click.metaKey &&
    !click.ctrlKey &&
    !click.shiftKey &&
    !click.altKey
  );
}

/** The view-transition-name for a morphing part ("avatar", "amount"). */
export function morphName(part: string): string {
  return `plan-${part}`;
}
