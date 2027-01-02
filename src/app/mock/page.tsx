// RR-444 · the list of AlmiSwedish timed mocks: Medborgarskapsprovet-style A and B, and one short timed mock per
// language exam. Public page (no sign-in needed to read it). The mocks themselves are part of the paid plan.
import Link from "next/link";
import type { Metadata } from "next";
import { PackMockList } from "@/components/sv/PackMockList";
import { OUR_MOCK_FORMAT } from "@/lib/sv/exam-facts";
import { PACK_LINE, packGroup } from "@/lib/sv/pack-2026";
import { MOCK_FORMS, mockItemsOf } from "@/lib/sv/mocks";
import { CourseLink } from "@/components/CourseLink";

export const metadata: Metadata = {
  alternates: { canonical: "/mock" },
  title: "Swedish mock tests: SFI course D, the citizenship test and Tisus",
  description: `${PACK_LINE}. Recorded Swedish voices, model answers and AI feedback. Original AlmiSwedish material, not an official test.`,
};

const GROUPS = [
  ["sfi-d", "SFI course D", "All four parts of the national test: Läsa, Höra, Skriva and Tala. A pass in course D is an accepted proof of Swedish for citizenship.", "sfid"],
  ["society", "The society test (Medborgarskapsprovet)", `${OUR_MOCK_FORMAT} Every mock covers all 13 chapters of UHR's study book, and no question comes back in another mock.`, "civics"],
  ["tisus", "Tisus", "Reading, a text of about 400 words and an oral part, in the shape Stockholm University describes.", "tisus"],
  ["chapters", "One chapter at a time", "The same society questions, sorted by chapter. After a mock we show which chapter to practise.", "chapter"],
] as const;

export default function MockListPage() {
  return (
    <div className="flex flex-1 flex-col bg-almi-bg">
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">Mock tests</p>
        <h1 className="mt-2 text-3xl font-semibold text-almi-ink">Swedish mock tests</h1>
        <p className="mt-3 text-sm text-almi-text">
          {PACK_LINE}. Each part has a visible countdown that keeps running if you reload or leave; if a part runs out while you
          are away, you choose whether to submit what you had or start it again. At the end you see the right answers with reasons,
          the transcripts and the model answers. All material is original AlmiSwedish content: practice, not an official result.
          The mocks are part of the $15/month plan.
        </p>
        <div className="mt-5">
          <CourseLink />
        </div>
        {GROUPS.map(([id, title, text, group]) => (
          <section key={id} id={id} className="mt-10 scroll-mt-32">
            <h2 className="text-xl font-semibold text-almi-ink">{title}</h2>
            <p className="mt-1 text-sm text-almi-text">{text}</p>
            <PackMockList mocks={packGroup(group)} />
          </section>
        ))}
        <h2 className="mt-10 text-xl font-semibold text-almi-ink">More timed practice</h2>
        <p className="mt-1 text-sm text-almi-text">
          Two more society tests, and short mocks built from the practice bank, so you may have seen their tasks in practice.
          Listening clips play once here, and speaking answers are typed and graded as text.
        </p>
        <div className="mt-4 space-y-4">
          {MOCK_FORMS.map((f) => {
            const its = mockItemsOf(f);
            const q = its.reduce((n, i) => n + (i.questions?.length ?? 0), 0);
            const t = its.filter((i) => !i.questions).length;
            return (
              <Link key={f.slug} href={`/mock/${f.slug}`} className="block rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 shadow-sm transition hover:border-almi-coral">
                <p className="font-semibold text-almi-ink">{f.name}</p>
                <p className="mt-1 text-sm text-almi-text">
                  {q ? `${q} questions` : ""}
                  {q && t ? " + " : ""}
                  {t ? `${t} writing and speaking tasks` : ""} · {f.sections.map((s) => `${s.label} ${s.minutes} min`).join(" · ")}
                </p>
              </Link>
            );
          })}
        </div>
      </main>
    </div>
  );
}
