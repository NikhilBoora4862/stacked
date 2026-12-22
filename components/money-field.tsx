import type { ReactNode } from "react";
import { describedBy, Field } from "@/components/form-field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** A labelled dollar amount: the $ sits inside the field. */
export function MoneyField({
  id,
  label,
  value,
  onChange,
  error,
  hint,
  shake,
  placeholder = "0.00",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: ReactNode;
  /** useShake's props, for the field that shakes when it can't be saved. */
  shake?: { className?: string };
  placeholder?: string;
}) {
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <div {...shake} className={cn("relative", shake?.className)}>
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted">
          $
        </span>
        <Input
          id={id}
          className="h-11 pl-6 text-base tabular-nums"
          inputMode="decimal"
          placeholder={placeholder}
          autoComplete="off"
          value={value}
          aria-invalid={!!error}
          aria-describedby={describedBy(id, { error, hint })}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    </Field>
  );
}
