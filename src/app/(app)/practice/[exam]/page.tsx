// Exam page — lists the skills for one exam (each → a runner) plus its timed mock(s)
// (RR-444: from MOCK_FORMS, at /mock/<form>). Reading/Listening are free. RR-399 A5: Writing/Speaking carry an honest badge
// (the free AI check in the 48 hours, then "Unlock"), never "Pro"; paid users see none.

import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { FreeTimeBanner } from "@/components/FreeTimeBanner";
import { hasPaidAccess } from "@/lib/billing/plans";
import { isTasteActive } from "@/lib/billing/taste";
import { aiBadge } from "@/lib/billing/ai-badge";
import { countAiScored } from "@/lib/sv/free-ai-used";
import { examBySlug, SKILL_LABELS, TRACKS } from "@/lib/sv/registry";
import { PackMockList } from "@/components/sv/PackMockList";
import { packForExam } from "@/lib/sv/pack-2026";
import { MOCK_FORMS } from "@/lib/sv/mocks";
import { isFreeSkill } from "@/lib/sv/types";
import type { SwedishSkill, SwedishTrack } from "@/lib/sv/types";

// Derived from TRACKS so the tree and these labels can never drift apart.
const TRACK_LABEL: Record<SwedishTrack, string> = Object.fromEntries(
  TRACKS.map((t) => [t.track, `${t.label} — ${t.requires}`]),
) as Record<SwedishTrack, string>;

export default async function ExamPage({
  params,
}: {
  params: Promise<{ exam: string }>;
}) {
  const user = await requireUser();
  const { exam: examSlug } = await params;
  const exam = examBySlug(examSlug);
  if (!exam) notFound();

  // RR-399 A5: the honest Writing/Speaking badge. The used count (the AI route's own ledger count) is read only inside the free 48 hours.
  const paid = hasPaidAccess(user);
  const tasteActive = !paid && isTasteActive(user);
  const [usedWriting, usedSpeaking] = tasteActive
    ? await Promise.all([countAiScored(user.id, "WRITING"), countAiScored(user.id, "SPEAKING")])
    : [0, 0];
  const badgeFor = (skill: SwedishSkill) =>
    skill === "WRITING" || skill === "SPEAKING"
      ? aiBadge({ paid, tasteActive, kind: skill, used: skill === "WRITING" ? usedWriting : usedSpeaking })
      : null;

  return (
    <div className="space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          <Link href="/practice" className="hover:underline">
            Choose a test
          </Link>{" "}
          · {TRACK_LABEL[exam.track]}
        </p>
        <div className="mt-1 flex flex-wrap items-baseline gap-3">
          <h1 className="text-3xl font-semibold text-almi-ink">{exam.name}</h1>
          <span className="rounded-full bg-almi-teal/15 px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-almi-teal">
            {exam.cefr}
          </span>
        </div>
        <p className="mt-2 max-w-2xl text-sm text-almi-text">{exam.blurb}</p>
      </header>

      {/* RR-397: hours left in the free 48 hours (no card), or the honest unlock line; nothing for paying users */}
      <FreeTimeBanner user={user} />

      <section>
        <h2 className="text-lg font-semibold text-almi-ink">Practise by skill</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {exam.skills.map((skill: SwedishSkill) => {
            const free = isFreeSkill(skill);
            const label = SKILL_LABELS[skill];
            const badge = badgeFor(skill);
            return (
              <Link
                key={skill}
                href={`/practice/${exam.slug}/${skill.toLowerCase()}`}
                className="flex flex-col rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 shadow-sm transition hover:border-almi-coral"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="text-base font-semibold text-almi-ink">{label.en}</h3>
                  {free ? (
                    <span className="rounded-full bg-almi-teal/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-almi-teal">
                      Free
                    </span>
                  ) : badge ? (
                    <span
                      data-ai-badge={badge.tone}
                      className={
                        badge.tone === "free"
                          ? "rounded-full bg-almi-teal/15 px-2 py-0.5 text-right text-[11px] font-bold text-almi-teal"
                          : "rounded-full bg-almi-coral px-2 py-0.5 text-right text-[11px] font-bold text-almi-ink"
                      }
                    >
                      {badge.label}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-sm text-almi-text-muted">{label.sv}</p>
                <p className="mt-3 text-sm font-semibold text-almi-coral">Practise →</p>
              </Link>
            );
          })}
        </div>
      </section>

      {packForExam(exam.slug).length ? (
        <section>
          <h2 className="text-lg font-semibold text-almi-ink">Complete timed mocks</h2>
          <p className="mt-1 text-sm text-almi-text">With reasons, transcripts and model answers after you finish. Part of the $12/month plan.</p>
          <PackMockList mocks={packForExam(exam.slug)} />
        </section>
      ) : null}

      {MOCK_FORMS.filter((f) => f.examSlug === exam.slug).map((f) => (
        <Link
          key={f.slug}
          href={`/mock/${f.slug}`}
          className="block rounded-2xl border border-almi-coral/40 bg-almi-coral/10 p-6 shadow-sm transition hover:border-almi-coral"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span aria-hidden className="text-xl">🏁</span>
                <h2 className="text-lg font-semibold text-almi-ink">{f.name}</h2>
                <span className="rounded-full bg-almi-coral px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-almi-ink">
                  Pro
                </span>
              </div>
              <p className="mt-2 max-w-xl text-sm text-almi-text">
                {f.sections.map((s) => `${s.label} ${s.minutes} min`).join(" · ")}, with a visible countdown; at zero your
                answers are submitted. Raw results at the end, never an official UHR result.
              </p>
            </div>
            <span className="text-sm font-semibold text-almi-coral">Start the mock →</span>
          </div>
        </Link>
      ))}

      <p className="text-xs text-almi-text-muted">
        Original to AlmiSwedish — never copied from official test material. Every readout is a
        practice estimate.
      </p>
    </div>
  );
}
