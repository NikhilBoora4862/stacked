"use client";

import { useEffect, useState } from "react";
import { exitSampleData, useSampleData } from "@/components/use-sample-data";
import { Button } from "@/components/ui/button";
import type { Account } from "@/lib/auth";
import { STATEMENTS_STAY } from "@/lib/sync-text";
import { JoinSync } from "./join-sync";
import { ManageKeys, type Managing } from "./manage-keys";
import { StepTitle, TextButton } from "./parts";
import { syncRunner } from "./start-sync";
import { SyncState } from "./sync-status";
import { useSyncStatus } from "./sync-store";

/** The Account page's sync card, for someone signed in. */
export default function SyncCard({ account }: { account: Account }) {
  const status = useSyncStatus();
  const sample = useSampleData();
  const [managing, setManaging] = useState<Managing | null>(null);
  /** Back from changing something: the title takes the focus the form had. */
  const [managed, setManaged] = useState(false);
  useEffect(() => void syncRunner(), []);

  if (sample !== "off") {
    return (
      <>
        <StepTitle focus={false}>Sync between devices</StepTitle>
        <p className="mt-1 text-sm text-muted">
          Sample data never syncs. Exit it to sync your own.
        </p>
        <Button
          variant="outline"
          size="lg"
          className="mt-5 w-full"
          disabled={sample === "exiting"}
          onClick={exitSampleData}
        >
          Exit sample data
        </Button>
      </>
    );
  }

  if (status.phase === "on" && managing) {
    return (
      <ManageKeys
        account={account}
        what={managing}
        onDone={() => {
          setManaging(null);
          setManaged(true);
        }}
      />
    );
  }

  if (status.phase === "on") {
    return (
      <>
        <StepTitle focus={managed}>Sync is on</StepTitle>
        <SyncState status={status} className="mt-3" />
        <div className="mt-2 flex flex-wrap gap-x-6">
          <TextButton onClick={() => setManaging("passphrase")}>Change passphrase</TextButton>
          <TextButton onClick={() => setManaging("recovery")}>New recovery key</TextButton>
        </div>
        <p className="mt-2 text-[13px] text-muted">{STATEMENTS_STAY}</p>
      </>
    );
  }

  if (status.phase === "starting") {
    return (
      <div role="status">
        <StepTitle focus={false}>Sync between devices</StepTitle>
        <p className="mt-1 text-sm text-muted">Checking your account…</p>
      </div>
    );
  }

  return (
    <JoinSync
      account={account}
      locked={status.phase === "locked"}
      stopped={status.phase === "off" ? status.problem : null}
      foreign={status.phase === "off" && status.foreign === true}
    />
  );
}
