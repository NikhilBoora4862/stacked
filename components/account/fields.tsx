"use client";

import { EyeIcon, EyeOffIcon } from "lucide-react";
import { useState } from "react";
import { describedBy, Field } from "@/components/form-field";
import { Input } from "@/components/ui/input";

/** A password or passphrase, with a button to show what's been typed. */
export function PasswordField({
  id,
  label,
  kind = "password",
  value,
  onChange,
  error,
  hint,
  autoComplete,
}: {
  id: string;
  label: string;
  kind?: "password" | "passphrase";
  value: string;
  onChange: (value: string) => void;
  error?: string;
  hint?: string;
  autoComplete: "current-password" | "new-password";
}) {
  const [shown, setShown] = useState(false);
  const Eye = shown ? EyeOffIcon : EyeIcon;
  return (
    <Field id={id} label={label} error={error} hint={hint}>
      <div className="relative">
        <Input
          id={id}
          type={shown ? "text" : "password"}
          className="pr-12"
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          value={value}
          aria-invalid={!!error}
          aria-describedby={describedBy(id, { error, hint })}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          aria-label={`Show ${kind}`}
          aria-pressed={shown}
          onClick={() => setShown((s) => !s)}
          className="press absolute inset-y-0 right-0 grid size-11 place-items-center rounded-lg text-muted hover:text-ink"
        >
          <Eye aria-hidden className="size-[18px]" strokeWidth={1.8} />
        </button>
      </div>
    </Field>
  );
}

export function EmailField({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <Field id={id} label="Email" error={error}>
      <Input
        id={id}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        value={value}
        aria-invalid={!!error}
        aria-describedby={describedBy(id, { error })}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}
