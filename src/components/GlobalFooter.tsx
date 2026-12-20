// RR-398 · the AlmiWorld family footer (the same columns and links as almiworld.com), from the one generated kit
// (src/lib/almiworld-family.ts + src/components/almiworld/, made by almiworld-site/tools/make-family-kit.mjs). No eBooks, no old
// WordPress links. AlmiSwedish's own links sit in one row under the columns.
import { AlmiWorldFooter } from "@/components/almiworld/AlmiWorldFooter";

export function GlobalFooter() {
  return (
    <AlmiWorldFooter
      own={[
        { label: "AlmiSwedish", href: "/" },
        { label: "Practice", href: "/practice" },
        { label: "Mock tests", href: "/mock" },
        { label: "Citizenship checker", href: "/requirements/sweden/citizenship-checker" },
        { label: "Pricing", href: "/pricing" },
      ]}
    />
  );
}
