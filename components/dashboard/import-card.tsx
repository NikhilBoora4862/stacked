"use client";

import { UploadIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { lastImportText, readLastImport } from "@/lib/last-import";
import type { ISODate } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * The dashboard's Import a statement card. Before the first import it says
 * what an import finds; after, when the last one was. Both link to /import.
 */
export function ImportCard({ today, className }: { today: ISODate; className?: string }) {
  const [last] = useState(() => readLastImport());
  return (
    <section aria-labelledby="import-card" className={cn("surface px-[22px] py-5", className)}>
      <h2 id="import-card" className="text-[17px] font-bold">
        Import a statement
      </h2>
      <p className="mt-1.5 text-sm text-muted">
        {last
          ? lastImportText(last, today)
          : "Find subscriptions you aren't tracking, price rises and fees in a CSV statement from your bank or card. It's read in this browser; nothing is uploaded."}
      </p>
      <Link
        href="/import"
        className={cn(
          buttonVariants({ variant: last ? "outline" : "default" }),
          "mt-4 h-11 w-full gap-[7px] md:w-auto lg:h-[38px]",
        )}
      >
        <UploadIcon aria-hidden strokeWidth={1.8} /> {last ? "Import" : "Import a statement"}
      </Link>
    </section>
  );
}
