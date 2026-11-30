import Link from "next/link";
import { ArrowLeftIcon } from "lucide-react";

export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="-ml-2 inline-flex h-11 items-center gap-1 px-2 text-sm text-muted-foreground"
    >
      <ArrowLeftIcon className="size-4" /> {label}
    </Link>
  );
}
