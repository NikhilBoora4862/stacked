import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function BackLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "-ml-2 inline-flex h-11 max-w-full items-center gap-1 rounded-md px-2 text-sm font-semibold text-muted hover:text-ink",
        className,
      )}
    >
      <ChevronLeftIcon aria-hidden className="size-4 shrink-0" strokeWidth={1.8} />
      <span className="truncate">{label}</span>
    </Link>
  );
}
