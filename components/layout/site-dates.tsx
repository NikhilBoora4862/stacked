import { formatDateWithYear } from "@/lib/format";
import { PUBLISHED, UPDATED } from "@/lib/site";

/** "Published Dec 4, 2026 · Updated Dec 22, 2026": the footer and About. A line breaks between the two, never inside a date. */
export function SiteDates() {
  return (
    <>
      <span className="whitespace-nowrap">
        Published <time dateTime={PUBLISHED}>{formatDateWithYear(PUBLISHED)}</time>
      </span>
      {" · "}
      <span className="whitespace-nowrap">
        Updated <time dateTime={UPDATED}>{formatDateWithYear(UPDATED)}</time>
      </span>
    </>
  );
}
