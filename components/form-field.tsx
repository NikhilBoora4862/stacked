import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";

/**
 * The aria-describedby value for a Field's control, so screen readers read
 * the hint and error with it. Pass the same `hint`/`error` given to Field.
 */
export function describedBy(
  id: string,
  { error, hint }: { error?: string; hint?: ReactNode },
): string | undefined {
  const ids = [hint ? `${id}-hint` : null, error ? `${id}-error` : null];
  return ids.filter(Boolean).join(" ") || undefined;
}

/** Label + control + inline error, shared by the app's forms. */
export function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  /** Helper text shown under the control. */
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-[13px] font-medium text-red">
          {error}
        </p>
      )}
    </div>
  );
}
