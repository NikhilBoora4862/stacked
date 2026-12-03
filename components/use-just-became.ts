"use client";

import { useState } from "react";

/**
 * True when `flag` turned true while this component was showing (not when
 * it was already true on first render), so a moment like "paid off" only
 * animates in response to a change, never on page load.
 */
export function useJustBecame(flag: boolean): boolean {
  const [state, setState] = useState({ flag, became: false });
  // Adjusting state during render when the flag changes.
  if (state.flag !== flag) setState({ flag, became: flag });
  return state.became && flag;
}
