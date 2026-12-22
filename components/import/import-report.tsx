"use client";

import { Collapse } from "@/components/collapse";
import { PresenceList } from "@/components/presence-list";
import { RowButton } from "@/components/row-button";
import { SubscriptionAvatar } from "@/components/subscriptions/subscription-card";
import {
  ACTION_LABELS,
  coverageText,
  dismissedText,
  findingAction,
  type AnyFinding,
  type FindingAction,
} from "@/lib/import-report";
import type { ISODate } from "@/lib/types";
import { reportSummary, SECTION_TITLES, type FindingSection, type WatchdogReport } from "@/lib/watchdog";

/** The sections, in the order the report shows them. */
const ORDER: FindingSection[] = ["untracked", "hikes", "trials", "look", "bnpl", "loans"];

/**
 * The report: a summary line, then each section in order. Each finding
 * shows the merchant, the amounts and dates, one plain sentence, and what
 * can be done about it. A finding that goes (added, paid, marked normal)
 * closes its row.
 */
export function ImportReport({
  report,
  today,
  sample,
  onAction,
  onNormal,
}: {
  report: WatchdogReport;
  today: ISODate;
  /** The sample statement: nothing from it is stored. */
  sample: boolean;
  onAction: (action: FindingAction, finding: AnyFinding) => void;
  onNormal: (finding: AnyFinding) => void;
}) {
  const coverage = coverageText(report, today);
  const hidden = dismissedText(report.dismissedCount);
  return (
    <section aria-labelledby="report-title" className="flex flex-col gap-4">
      <div className="surface p-5 lg:p-[22px]">
        <h2 id="report-title" className="text-[17px] font-bold">
          {sample ? "The sample statement" : "What your statements show"}
        </h2>
        <p className="mt-1.5 text-[15px] font-medium">{reportSummary(report)}</p>
        {(coverage || hidden || sample) && (
          <p className="mt-1 text-sm text-muted">
            {[sample ? "A made-up statement; nothing from it is saved." : null, coverage, hidden]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
      </div>

      {ORDER.map((section) => {
        const findings = report[section] as AnyFinding[];
        return (
          <section
            key={section}
            aria-labelledby={`section-${section}`}
            className="surface px-5 pt-4 pb-2 lg:px-[22px]"
          >
            <h3 id={`section-${section}`} className="text-[15px] font-bold">
              {SECTION_TITLES[section]}{" "}
              <span className="ml-1 font-semibold text-muted tabular-nums">{findings.length}</span>
            </h3>
            <Collapse open={findings.length === 0}>
              <p className="pt-1 pb-2.5 text-sm text-muted">None in these statements.</p>
            </Collapse>
            <ul>
              <PresenceList items={findings} keyOf={(f) => f.id}>
                {(f, leaving) => (
                  <li className="border-t border-line first:border-t-0">
                    <Collapse open={!leaving} speed="medium">
                      <FindingRow
                        finding={f}
                        action={findingAction(f, report, today)}
                        onAction={onAction}
                        onNormal={onNormal}
                      />
                    </Collapse>
                  </li>
                )}
              </PresenceList>
            </ul>
          </section>
        );
      })}
    </section>
  );
}

function FindingRow({
  finding: f,
  action,
  onAction,
  onNormal,
}: {
  finding: AnyFinding;
  action: FindingAction | null;
  onAction: (action: FindingAction, finding: AnyFinding) => void;
  onNormal: (finding: AnyFinding) => void;
}) {
  return (
    <div className="flex items-start gap-3 py-3.5">
      <SubscriptionAvatar name={f.title} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <p className="font-semibold">{f.title}</p>
          <p className="text-sm font-semibold tabular-nums">{f.detail}</p>
        </div>
        <p className="mt-0.5 text-sm text-muted">{f.sentence}</p>
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2">
          {action && (
            <RowButton aria-label={`${ACTION_LABELS[action.kind]}: ${f.title}`} onClick={() => onAction(action, f)}>
              {ACTION_LABELS[action.kind]}
            </RowButton>
          )}
          <RowButton
            variant="ghost"
            // Alone in its row, the ghost button's text lines up with the sentence.
            className={action ? undefined : "-ml-[11px]"}
            aria-label={`This is normal: ${f.title}`}
            onClick={() => onNormal(f)}
          >
            This is normal
          </RowButton>
        </div>
      </div>
    </div>
  );
}
