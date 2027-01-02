// RR-488 · what is still missing for Swedish citizenship, the accepted proofs, and where the language test stands.
import type { Metadata } from "next";
import Link from "next/link";
import { CitizenshipChecker } from "@/components/sv/CitizenshipChecker";
import { DECIDES, FEE, LANGUAGE_CHECKED_ON, LANGUAGE_NOW, LANGUAGE_TEST, SOCIETY_PROOFS, SRC, SWEDISH_PROOFS } from "@/lib/sv/exam-facts";

export const revalidate = false;
export const metadata: Metadata = {
  title: { absolute: "Swedish citizenship: what do I still need? Checker and accepted proofs | AlmiSwedish" },
  description: "Check the rules in force since 6 June 2026: years in Sweden, income, and proof of Swedish and Swedish society. See which proofs count, such as SFI course D and Tisus.",
  alternates: { canonical: "/requirements/sweden/citizenship-checker" },
};

const H2 = "text-xl font-semibold text-almi-ink", A = "font-semibold text-almi-coral-deep underline";
const Src = ({ href, name }: { href: string; name: string }) => <a href={href} target="_blank" rel="noopener noreferrer" className={A}>{name}</a>;

export default function CheckerPage() {
  return (
    <main className="bg-almi-bg text-almi-text">
      <div className="mx-auto max-w-3xl space-y-8 px-6 py-12 text-base">
        <header>
          <h1 className="text-3xl font-semibold text-almi-ink sm:text-4xl">Swedish citizenship: what do I still need?</h1>
          <p className="mt-3">The rules changed on 6 June 2026. Answer a few questions and see what is missing.</p>
        </header>
        <CitizenshipChecker />
        <section>
          <h2 className={H2}>Proof of Swedish that counts today</h2>
          <p className="mt-2">Until further notice, a pass result or grade in one of these:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">{SWEDISH_PROOFS.map((p) => <li key={p}>{p}</li>)}</ul>
          <p className="mt-2">{DECIDES} <Src href={SRC.moved} name="Migrationsverket, 30 September 2026" /></p>
        </section>
        <section>
          <h2 className={H2}>Proof of Swedish society</h2>
          <p className="mt-2">{SOCIETY_PROOFS} <Src href={SRC.adults} name="Migrationsverket" /></p>
        </section>
        <section className="rounded-2xl border border-almi-accent/50 bg-almi-paper p-5">
          <h2 className={H2}>Language test: where it stands</h2>
          <p className="mt-2">{LANGUAGE_TEST} {LANGUAGE_NOW}</p>
          <p className="mt-2 text-sm">Checked {LANGUAGE_CHECKED_ON}. <Src href={SRC.uhrTest} name="UHR" /> · <Src href={SRC.moved} name="Migrationsverket" /></p>
        </section>
        <section>
          <h2 className={H2}>The fee</h2>
          <p className="mt-2">{FEE} <Src href={SRC.regulation} name="SFS 2026:451" /></p>
        </section>
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/requirements/sweden/medborgarskapsprov" className={A}>More about the citizenship test</Link>
          <Link href="/mock" className={A}>All mock tests</Link>
        </p>
      </div>
    </main>
  );
}
