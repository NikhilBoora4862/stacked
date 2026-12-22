"use client";

import { useState, type ReactNode } from "react";
import { HoldToDelete } from "@/components/hold-to-delete";
import { ConfirmDialog } from "@/components/plans/confirm-dialog";
import { SaveLabel, SaveProgressBar, useSaveProgress } from "@/components/save-progress";
import { Button } from "@/components/ui/button";
import { SAVE_FAILED } from "@/lib/messages";

/**
 * The frame the loan and bill forms share: a card of fields, a full-width
 * save with the thin progress bar, and Hold to delete when editing.
 * `submit` returns the save to run, or null when something needs fixing.
 */
export function RecordForm({
  submitLabel,
  submit,
  remove,
  children,
}: {
  submitLabel: string;
  submit: () => ((saved: () => Promise<void>) => Promise<void>) | null;
  remove?: {
    label: string;
    title: string;
    description: string;
    failed: string;
    onDelete: () => Promise<void>;
  };
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const progress = useSaveProgress();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const save = submit();
    if (!save) return;
    setSaving(true);
    progress.begin();
    let saved = false;
    try {
      await save(() => {
        saved = true;
        return progress.saved();
      });
    } catch {
      setError(SAVE_FAILED);
    } finally {
      setSaving(false);
      if (!saved) progress.reset();
    }
  }

  async function handleDelete() {
    setConfirmDelete(false);
    try {
      await remove?.onDelete();
    } catch {
      setError(remove?.failed ?? SAVE_FAILED);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <div className="surface space-y-5 p-5">{children}</div>
      {error && (
        <p role="alert" className="text-sm font-medium text-red">
          {error}
        </p>
      )}
      <div>
        <SaveProgressBar phase={progress.phase} className="mb-2" />
        <Button
          type="submit"
          disabled={saving || progress.phase === "saved"}
          size="lg"
          className="w-full"
        >
          <SaveLabel phase={progress.phase} label={submitLabel} />
        </Button>
      </div>
      {remove && (
        <div className="flex justify-center">
          <HoldToDelete
            label={remove.label}
            onHeld={handleDelete}
            onConfirmRequest={() => setConfirmDelete(true)}
          />
          <ConfirmDialog
            open={confirmDelete}
            onOpenChange={setConfirmDelete}
            title={remove.title}
            description={remove.description}
            confirmLabel={remove.label}
            onConfirm={handleDelete}
          />
        </div>
      )}
    </form>
  );
}
