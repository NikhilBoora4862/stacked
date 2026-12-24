"use client";

import { Button } from "@/components/ui/button";
import { syncLines, type SyncStatus, UNREADABLE } from "@/lib/sync-text";
import { cn } from "@/lib/utils";
import { useStatusTime } from "./sync-store";

/** Synced, syncing, offline or not working, and "Sync now". On a device that syncs. */
export function SyncState({
  status,
  className,
}: {
  status: Extract<SyncStatus, { phase: "on" }>;
  className?: string;
}) {
  const { title, text } = syncLines(status, useStatusTime());
  const trouble = !status.syncing && status.problem !== null && status.problem !== "offline";
  return (
    <div className={className}>
      <div role="status">
        <p className={cn("text-sm font-semibold", trouble && "text-red")}>{title}</p>
        <p className="mt-0.5 text-sm text-muted">{text}</p>
        {status.unreadable && <p className="mt-2 text-sm text-muted">{UNREADABLE}</p>}
      </div>
      <Button
        variant="outline"
        size="lg"
        className="mt-4 w-full"
        onClick={() => void import("./start-sync").then((m) => m.syncRunner().syncNow())}
      >
        Sync now
      </Button>
    </div>
  );
}
