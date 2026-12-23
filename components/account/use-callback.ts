"use client";

import { useEffect, useState } from "react";
import { readCallback } from "@/lib/auth";
import { finishSignIn } from "./account-actions";

/**
 * Finishes what an email link or Google started, on the page it came back
 * to: swaps the code in the URL for a session, then takes it out of the
 * URL, so a refresh or a shared link doesn't try it again.
 */
export function useSignInCallback(): { finishing: boolean; problem: string | null } {
  const [callback] = useState(() => readCallback(window.location.href));
  const [finishing, setFinishing] = useState(callback.kind === "code");
  const [problem, setProblem] = useState(callback.kind === "error" ? callback.message : null);

  useEffect(() => {
    if (callback.kind === "none") return;
    window.history.replaceState(window.history.state, "", window.location.pathname);
    if (callback.kind !== "code") return;
    let current = true;
    void finishSignIn(callback.code).then((result) => {
      if (!current) return;
      if (!result.ok) setProblem(result.message);
      setFinishing(false);
    });
    return () => {
      current = false;
    };
  }, [callback]);

  return { finishing, problem };
}
