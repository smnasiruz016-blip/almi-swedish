import type { Metadata } from "next";
import Link from "next/link";
import { CHECKED_ON, DECIDES, FEE, LANGUAGE_CHECKED_ON, LANGUAGE_NOW, LANGUAGE_TEST, NEXT_TEST, OUR_MOCK_FORMAT, PASS_MARK, SOCIETY_PROOFS, SRC, SWEDEX, SWEDISH_PROOFS } from "@/lib/sv/exam-facts";
import { PACK_COUNTS, packGroup } from "@/lib/sv/pack-2026";
import { PackMockList } from "@/components/sv/PackMockList";

// Honest requirements explainer for Sweden's NEW citizenship test. This page's
// whole job is to be the one place that does not overclaim: official facts come from lib/sv/exam-facts.ts, media
// figures are called media figures. Framed as honest preparation, never as beating or getting around
// Migrationsverket.
//
// Cost rule: cache indefinitely; the facts only change on redeploy.
export const revalidate = false;

const PATH = "/requirements/sweden/medborgarskapsprov";

export const metadata: Metadata = {
  title: { absolute: "Sweden's Citizenship Test (Medborgarskapsprovet): What Is Actually Known" },
  description:
    "Sweden's citizenship test: what happened at the first sitting in August 2026, the next civics test in spring 2027, the fee, and which other proofs count. Official sources, plus original practice.",
  alternates: { canonical: PATH },
  openGraph: {
    title: "Medborgarskapsprovet — an honest guide to Sweden's new citizenship test",
    description:
      "What UHR has actually published about Medborgarskapsprovet, what is still unknown, and how to prepare fairly. Confirm current requirements with UHR and Migrationsverket.",
  },
};

const FAQ = [
  {
    q: "What is Medborgarskapsprovet?",
    a: "It is Sweden's new citizenship test. Under rules in force since 6 June 2026, applicants for Swedish citizenship aged 16–66 must demonstrate knowledge of Swedish society and of Swedish. UHR (Universitets- och högskolerådet) develops, administers and marks the test; Migrationsverket assesses citizenship applications and instructs applicants to register. So far only the civics test exists, and you take it only if you have no other accepted proof.",
  },
  {
    q: "What score do I need to pass?",
    a: `${PASS_MARK} ${NEXT_TEST}`,
  },
  {
    q: "Is there a Swedish language test for citizenship?",
    a: `Not yet. ${LANGUAGE_TEST} ${LANGUAGE_NOW} ${SWEDEX}`,
  },
  {
    q: "What does the society test cover, and what format is it?",
    a: `It is a paper test in Swedish, with four options per question. The content comes from UHR's own free study book, Sverige i fokus, which has 13 chapters: from how Sweden is governed and how elections work to law and rights, the labour market, welfare, modern history, media, religion and traditions. ${OUR_MOCK_FORMAT} ${NEXT_TEST}`,
  },
  {
    q: "Is passing the test enough for citizenship?",
    a: "No — it is one requirement, not the whole application. Since 6 June 2026 the main rule for habitual residence is eight years, and there is a self-sufficiency requirement as well. There are no transitional arrangements: Migrationsverket assesses cases not decided before 6 June 2026 under the new rules. Only Migrationsverket can tell you which conditions apply to your situation.",
  },
  {
    q: "How does AlmiSwedish help — and is it official?",
    a: "It is not official. AlmiSwedish is not affiliated with UHR, and UHR has said plainly that it does not stand behind unofficial practice tests found online and that their quality is not checked by UHR. That includes ours. Our questions are original practice on the 13 chapters of Sverige i fokus, each with its page; they are not UHR's question bank, and no score here is an official result. Use UHR's free material as your source of truth and use us to find your gaps.",
  },
] as const;

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
};

// The honest core of this page: separating published fact from open question.
const KNOWN = [
  { k: "Who runs it", v: "UHR develops, administers and marks the test. Migrationsverket assesses citizenship applications and instructs applicants to register." },
  { k: "Who takes it", v: `Applicants for Swedish citizenship aged 16–66 who have no other accepted proof. ${SOCIETY_PROOFS}` },
  { k: "First sitting", v: "15 August 2026, in Stockholm: a try-out (utprövningsprov), free of charge." },
  { k: "Format", v: "On paper, in Swedish, multiple-choice questions with four options and one right answer." },
  { k: "Result of the try-out", v: PASS_MARK },
  { k: "Next civics test", v: NEXT_TEST },
  { k: "Fee", v: FEE },
  { k: "Source material", v: "UHR's own study material Sverige i fokus — free as a PDF and as audio — in 13 chapters after a short introduction. Corrected edition of 10 August 2026." },
  { k: "Residence rule", v: "Eight years' habitual residence as the main rule, since 6 June 2026, with no transitional arrangements." },
];

const UNKNOWN = [
  { k: "The official pass mark", v: "UHR shows it only in each candidate's results account. The 28 of 40 figure comes from the media, so we call our own 70 % line a practice guide line." },
  { k: "The language test", v: LANGUAGE_TEST },
  { k: "The next format", v: "UHR has not announced the number of questions or the time for the next civics test." },
];

function Fact({ k, v }: { k: string; v: string }) {
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 sm:grid-cols-[11rem_1fr]">
      <div className="text-sm font-semibold text-almi-ink">{k}</div>
      <div className="text-sm text-almi-text sm:col-span-1 col-span-2">{v}</div>
    </div>
  );
}

export default function Page() {
  return (
    <main className="bg-almi-bg text-almi-text">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }} />

      <div className="mx-auto max-w-3xl px-6 py-12">
        <nav aria-label="Breadcrumb" className="mb-6 text-xs text-almi-text-muted">
          <ol className="flex flex-wrap items-center gap-1">
            <li><Link href="/" className="hover:text-almi-coral">Home</Link></li>
            <li className="flex items-center gap-1"><span aria-hidden>/</span><Link href="/exams" className="hover:text-almi-coral">Swedish exams</Link></li>
            <li className="flex items-center gap-1"><span aria-hidden>/</span><span>Medborgarskapsprovet</span></li>
          </ol>
        </nav>

        <header>
          <p className="text-sm font-bold uppercase tracking-widest text-almi-accent-deep">Requirements · Sweden</p>
          <h1 className="mt-2 text-3xl font-semibold leading-tight text-almi-ink sm:text-4xl">
            Sweden&apos;s new citizenship test: what is actually known.
          </h1>
          <p className="mt-3 text-base text-almi-text">
            Since <strong>6 June 2026</strong>, Swedish citizenship has required <strong>eight years&apos; habitual
            residence</strong> as the main rule, <strong>self-sufficiency</strong>, and — for applicants aged{" "}
            <strong>16–66</strong> — knowledge of Swedish and of Swedish society. The civics test, <strong>Medborgarskapsprovet</strong>, is developed, administered and marked
            by <strong>UHR</strong> (Universitets- och högskolerådet); applications are assessed by{" "}
            <strong>Migrationsverket</strong>.
          </p>
          <p className="mt-3 text-base text-almi-text">
            The test is genuinely new, and a lot of what is written about it online is invented. This page separates what
            UHR has actually published from what nobody knows yet.
          </p>
        </header>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">What UHR has published</h2>
          <div className="mt-4 space-y-3">
            {KNOWN.map((f) => <Fact key={f.k} {...f} />)}
          </div>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">What is not known — and what we refuse to invent</h2>
          <div className="mt-4 space-y-3">
            {UNKNOWN.map((f) => <Fact key={f.k} {...f} />)}
          </div>
          <p className="mt-4 text-xs text-almi-text-muted">
            This is general information about the requirement, not advice about your citizenship application.
          </p>
        </section>

        <section className="mt-10 rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
          <h2 className="text-xl font-semibold text-almi-ink">There is no language test yet</h2>
          <p className="mt-3 text-base text-almi-text">{LANGUAGE_TEST} {LANGUAGE_NOW}</p>
          <p className="mt-3 text-base text-almi-text">Proofs of Swedish that count until further notice:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-base text-almi-text">{SWEDISH_PROOFS.map((p) => <li key={p}>{p}</li>)}</ul>
          <p className="mt-3 text-base text-almi-text">
            {DECIDES}{" "}
            <Link href="/requirements/sweden/citizenship-checker" className="font-semibold text-almi-coral-deep underline">Check what you still need</Link>
          </p>
          <p className="mt-3 text-sm text-almi-text">
            Sources: <a href={SRC.moved} target="_blank" rel="noopener noreferrer" className="underline">Migrationsverket</a> ·{" "}
            <a href={SRC.uhrTest} target="_blank" rel="noopener noreferrer" className="underline">UHR</a> ·{" "}
            <a href={SRC.uhrFaq} target="_blank" rel="noopener noreferrer" className="underline">UHR questions and answers</a> ·{" "}
            <a href={SRC.regulation} target="_blank" rel="noopener noreferrer" className="underline">SFS 2026:451</a> · media:{" "}
            <a href={SRC.radio} target="_blank" rel="noopener noreferrer" className="underline">Sveriges Radio</a>. Checked {CHECKED_ON}; the language test {LANGUAGE_CHECKED_ON}.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">The test is only one part</h2>
          <p className="mt-3 text-base text-almi-text">
            Passing the society test addresses <strong>one</strong> requirement. Citizenship also depends on{" "}
            <strong>eight years&apos; habitual residence</strong> (the main rule) and <strong>self-sufficiency</strong>, and
            those are assessed by <strong>Migrationsverket</strong>. The rules changed on 6 June 2026{" "}
            <strong>without transitional arrangements</strong>, which means applications not decided before that date are
            assessed under the new rules. Check your own situation directly with Migrationsverket rather than assuming.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">How to prepare — honestly</h2>
          <p className="mt-3 text-base text-almi-text">
            Start with UHR&apos;s own material: <strong>Sverige i fokus</strong> is free, comes from UHR, and is the source
            the test is drawn from. Then use practice to find your gaps. AlmiSwedish gives you original questions written
            on the same 13 chapters, marked at once, with the reason and the page in the book. The complete mocks also show our practice
            guide line of 70 %, which is <strong>not an official pass mark</strong>.
          </p>
          <p className="mt-3 text-base text-almi-text">
            We help you prepare fairly. We don&apos;t claim to shortcut the process, and we couldn&apos;t if we wanted to.
          </p>
        </section>

        <section className="mt-10 rounded-2xl border border-almi-bg-peach bg-almi-paper p-6 text-center shadow-sm">
          <p className="text-base font-semibold text-almi-ink">Practise the society questions — honestly.</p>
          <Link
            href="/practice/medborgarskapsprov"
            className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-full bg-almi-coral px-7 py-3 text-base font-semibold text-almi-ink hover:bg-almi-coral-deep"
          >
            Try the free practice questions
          </Link>
          <p className="mt-3 text-xs text-almi-text-muted">Society practice is free · no card needed</p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">{PACK_COUNTS.civics} complete society mocks</h2>
          <p className="mt-2 text-base text-almi-text">{OUR_MOCK_FORMAT} No question comes back in another mock. Part of the $15/month plan.</p>
          <PackMockList mocks={packGroup("civics")} />
        </section>

        <section className="mt-10 rounded-2xl border border-almi-accent/40 bg-almi-accent/10 p-5">
          <p className="text-sm text-almi-ink">
            <strong>AlmiSwedish is not affiliated with UHR, and UHR does not endorse this site.</strong>{" "}UHR has stated
            that it does not stand behind unofficial practice tests found online and that their quality is not checked by
            UHR — that includes ours. Use UHR&apos;s free material as your source of truth, and confirm your own
            requirement with UHR and Migrationsverket. Only the official authorities can tell you which conditions apply
            to your situation.
          </p>
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-semibold text-almi-ink">Questions</h2>
          <dl className="mt-4 space-y-4">
            {FAQ.map((f) => (
              <div key={f.q} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
                <dt className="font-semibold text-almi-ink">{f.q}</dt>
                <dd className="mt-1 text-sm text-almi-text">{f.a}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-10">
          <h2 className="text-lg font-semibold text-almi-ink">Related</h2>
          <ul className="mt-3 flex flex-wrap gap-2">
            <li><Link href="/exams/medborgarskapsprov" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">Medborgarskapsprovet guide</Link></li>
            <li><Link href="/exams/tisus" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">Tisus — university admission</Link></li>
            <li><Link href="/exams/sfi-cd" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">SFI Courses C–D guide</Link></li>
            <li><Link href="/exams" className="inline-block rounded-full border border-almi-bg-peach bg-almi-paper px-3 py-1.5 text-sm text-almi-ink hover:border-almi-coral">All Swedish exams</Link></li>
          </ul>
        </section>
      </div>
    </main>
  );
}
