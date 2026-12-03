"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { motionDuration } from "@/lib/motion";

/**
 * The paychecks. Phones (under 768px): a deck, one check at a time; swipe
 * sideways (native scroll snapping) or use Previous and Next, with
 * "Paycheck 2 of 6" read out as it changes. Wider: the usual grid.
 */
export function PaycheckDeck({
  count,
  children,
}: {
  count: number;
  children: ReactNode;
}) {
  const listRef = useRef<HTMLOListElement>(null);
  const [index, setIndex] = useState(0);

  function go(next: number) {
    const list = listRef.current;
    const card = list?.children[next] as HTMLElement | undefined;
    if (!list || !card) return;
    list.scrollTo({
      left: card.offsetLeft - list.offsetLeft,
      behavior: motionDuration("base") > 0 ? "smooth" : "auto",
    });
    setIndex(next);
  }

  function onScroll() {
    const list = listRef.current;
    if (!list) return;
    const cards = [...list.children] as HTMLElement[];
    const left = list.scrollLeft + list.offsetLeft;
    let nearest = 0;
    cards.forEach((c, i) => {
      if (Math.abs(c.offsetLeft - left) < Math.abs(cards[nearest].offsetLeft - left)) nearest = i;
    });
    if (nearest !== index) setIndex(nearest);
  }

  return (
    <div>
      <ol
        ref={listRef}
        onScroll={onScroll}
        aria-label="Upcoming paychecks"
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none] *:w-full *:shrink-0 *:snap-start md:grid md:grid-cols-[repeat(auto-fill,minmax(min(300px,100%),1fr))] md:gap-4 md:overflow-visible md:*:w-auto"
      >
        {children}
      </ol>
      {count > 1 && (
        <div className="mt-3 flex items-center justify-between gap-3 md:hidden">
          <Button
            variant="outline"
            className="h-11 px-3"
            disabled={index === 0}
            onClick={() => go(index - 1)}
          >
            <ChevronLeftIcon aria-hidden className="size-4" /> Previous
          </Button>
          <p className="text-sm font-semibold text-muted" aria-live="polite">
            Paycheck {index + 1} of {count}
          </p>
          <Button
            variant="outline"
            className="h-11 px-3"
            disabled={index === count - 1}
            onClick={() => go(index + 1)}
          >
            Next <ChevronRightIcon aria-hidden className="size-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
