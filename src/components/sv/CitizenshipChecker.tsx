"use client";

// RR-488 · "What do I still need for Swedish citizenship?" Every rule comes from lib/sv/exam-facts.ts (Migrationsverket).
import Link from "next/link";
import { useState } from "react";
import { CHECKED_ON, DECIDES, INCOME_RULE, LANGUAGE_NOW, RESIDENCE_YEARS, SRC } from "@/lib/sv/exam-facts";

const FIELD = "mt-1 w-full rounded-xl border border-almi-bg-peach bg-almi-bg px-3 py-2.5 text-base text-almi-ink";
const LINK = "font-semibold text-almi-coral-deep underline";
const LABEL = "text-sm font-medium text-almi-ink";

export function CitizenshipChecker() {
  const [age, setAge] = useState("");
  const [who, setWho] = useState("");
  const [years, setYears] = useState("");
  const [swedish, setSwedish] = useState("");
  const [society, setSociety] = useState("");
  const [income, setIncome] = useState("");
  const rule = RESIDENCE_YEARS.find((r) => r.id === who), lived = years.trim() === "" ? NaN : Number(years);
  const tested = age === "16-66";
  const ready = Boolean(age && rule && Number.isFinite(lived) && lived >= 0 && income && (!tested || (swedish && society)));
  const short = rule ? rule.years - lived : 0;
  const sfiD = swedish === "sfi-d";
  const missing = ready && rule ? [
    short > 0 ? <>Time in Sweden: your group needs <b className="text-almi-ink">{rule.years} years</b>; you have {lived}.</> : null,
    tested && swedish === "none" ? <>A proof of your <b className="text-almi-ink">Swedish</b>: for example SFI course D or Tisus. {LANGUAGE_NOW} <Link href="/mock#sfi-d" className={LINK}>Practise SFI course D</Link></> : null,
    tested && society === "none" ? <>A proof of what you know about <b className="text-almi-ink">Swedish society</b>: a pass in social studies from school or komvux, or the civics test. <Link href="/mock#society" className={LINK}>Practise the society test</Link></> : null,
    income === "no" ? <><b className="text-almi-ink">Your own income</b>. {INCOME_RULE}</> : null,
  ].filter(Boolean) : [];
  const pick = (v: string, set: (s: string) => void, options: readonly (readonly [string, string])[]) => (
    <select value={v} onChange={(e) => set(e.target.value)} className={FIELD}><option value="">Choose…</option>{options.map(([id, t]) => <option key={id} value={id}>{t}</option>)}</select>
  );
  return (
    <section className="rounded-2xl border border-almi-coral/40 bg-almi-paper p-5 sm:p-6" aria-label="Citizenship checker">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={LABEL}>Your age{pick(age, setAge, [["under16", "Under 16"], ["16-66", "16 to 66"], ["67", "67 or older"]])}</label>
        <label className={LABEL}>Your situation{pick(who, setWho, RESIDENCE_YEARS.map((r) => [r.id, r.label] as const))}</label>
        <label className={LABEL}>Full years you have lived in Sweden<input type="number" min={0} max={80} inputMode="numeric" value={years} onChange={(e) => setYears(e.target.value)} className={FIELD} /></label>
        <label className={LABEL}>Do you meet the support rule?{pick(income, setIncome, [["yes", "Yes"], ["no", "No"], ["unsure", "I am not sure"]])}</label>
        {tested ? (
          <>
            <label className={LABEL}>Your best proof of Swedish{pick(swedish, setSwedish, [["none", "None yet"], ["sfi-d", "A pass in SFI course D"], ["school", "School or komvux grades in Swedish"], ["tisus", "Tisus"], ["nordic", "Swedish from a school in another Nordic country"]])}</label>
            <label className={LABEL}>Your proof about Swedish society{pick(society, setSociety, [["none", "None yet"], ["grades", "School, komvux or folk high school"], ["test", "The civics test, passed"]])}</label>
          </>
        ) : null}
      </div>
      <p className="mt-3 text-sm text-almi-text">{INCOME_RULE}</p>
      <div aria-live="polite">
        {ready && rule ? (
          <div className="mt-5 space-y-3 rounded-xl bg-almi-bg p-4 text-base text-almi-text">
            <p className="text-xl font-semibold text-almi-ink">{missing.length ? "You still need:" : "You seem to meet the points asked here."}</p>
            {missing.length ? <ul className="list-disc space-y-2 pl-5">{missing.map((x, i) => <li key={i}>{x}</li>)}</ul> : null}
            {tested && sfiD ? <p>A pass in SFI course D counts for Swedish. It is not on Migrationsverket&apos;s list for Swedish society.</p> : null}
            {tested ? null : <p>The rule on knowledge of Swedish and Swedish society is for people aged 16 to 66.</p>}
            {income === "unsure" ? <p>You were not sure about the support rule, so check it first.</p> : null}
            <p className="text-sm">There are more conditions, such as how you have lived. {DECIDES} This is information, not legal advice. Source: <a href={SRC.rules} target="_blank" rel="noopener noreferrer" className={LINK}>Migrationsverket</a>, checked {CHECKED_ON}.</p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
