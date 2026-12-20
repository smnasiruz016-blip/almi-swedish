"use client";

// RR-444 · the runner for every AlmiSwedish timed mock: Medborgarskapsprovet-style A and B, and the SFI A–B, SFI C–D,
// general Swedish (B1–B2) and Tisus-style language mocks.
//
// - The mock runs part by part, each on its own countdown to a fixed end time (a slow tab cannot stretch it). At 0:00
//   the part closes on its own and the next one opens; after the last part the mock is submitted automatically. The
//   learner may end a part early.
// - RR-465 (the network mock countdown standard, lib/sv/mock-clock.ts): each part's deadline and answers are stored in
//   the browser, so a reload keeps the clock; a stored unfinished attempt asks "Resume mock" / "Start a new mock"; at
//   0:00 while the learner is here the part locks with "Time is up for this section", what was answered is kept and the
//   next part is offered (after the last part the mock is marked); a deadline that passed while the learner was away
//   is never submitted silently: "Submit what I had" / "Start this section again".
// - Listening: each clip plays ONCE after a short reading time (PlayOnceFragment). No transcript during the mock.
// - Speaking answers are TYPED (what you would say) and graded as text, as everywhere in AlmiSwedish. The page says so.
// - Nothing is marked until Finish. Then /api/sv/mock/submit marks the objective questions against server-held keys and
//   returns the review material; each writing/speaking answer goes to the EXISTING AI grader (/api/sv/grade), with its
//   existing limits. No self-rating.
// - The review shows raw results ("x of 60", and per area for Medborgarskapsprovet), every question with the right
//   option and its explanation where the item has one, and transcripts. Never an official result, never a pass or fail.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MockClientItem, MockFormMeta, MockMark, MockReveal } from "@/lib/sv/mocks";
import type { PlayState } from "@/lib/sv/play-once";
import { PlayOnceFragment } from "./PlayOnceFragment";
import { gradeProductive, type AiFeedback } from "./shared";
import { MIN_GRADE_CHARS, countIn, gradableLength, targetLabel, writingTarget } from "@/lib/sv/length";
import {
  AWAY_COPY, RESUME_MOCK, START_AGAIN, START_NEW_MOCK, SUBMIT_WHAT_I_HAD, TIME_UP_COPY,
  hasUnfinished, newDeadline, parseStored, phaseOnLoad, resumeIndex, secondsLeft, storageKey, type StoredSection,
} from "@/lib/sv/mock-clock";

// loading: reading the stored clock · intro: no stored attempt · resume: a stored unfinished attempt (ask first) ·
// running: the section clock runs · timeup: the clock reached 0 while the learner was here (locked, next offered) ·
// away: the deadline passed while the learner was away (ask first) · marking / failed / done: the end of the mock
type Phase = "loading" | "intro" | "resume" | "running" | "timeup" | "away" | "marking" | "failed" | "done";
type AiResult = { status: "graded"; feedback: AiFeedback } | { status: "unavailable" } | { status: "error"; message: string } | { status: "short" } | { status: "empty" };
interface Step { key: string; label: string; seconds: number; items: MockClientItem[] }

const clock = (s: number) => {
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

// RR-465: what a section stores with its deadline (see StoredSection in lib/sv/mock-clock.ts)
const PLAYED = "play:";
function packSection(list: MockClientItem[], answers: Record<string, Record<string, string>>, texts: Record<string, string>, plays: Record<string, PlayState>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const it of list) {
    for (const [q, o] of Object.entries(answers[it.id] ?? {})) out[`${it.id}|${q}`] = o;
    if (!it.objective && texts[it.id]) out[it.id] = texts[it.id];
    if (["starting", "playing", "played"].includes(plays[it.id] ?? "ready")) out[`${PLAYED}${it.id}`] = "played";
  }
  return out;
}
function readStore(key: string): StoredSection | null {
  try { return parseStored(localStorage.getItem(key)); } catch { return null; }
}
function writeStore(key: string, v: StoredSection | null) {
  try {
    if (v) localStorage.setItem(key, JSON.stringify(v));
    else localStorage.removeItem(key);
  } catch { /* storage unavailable: the clock still runs for this visit */ }
}

export function MockFormRunner({ form, items, readSeconds }: { form: MockFormMeta; items: MockClientItem[]; readSeconds: number }) {
  const sections = form.sections;
  const steps = useMemo<Step[]>(
    () =>
      sections.map((s, i) => ({
        key: s.skill,
        label: `${s.labelSv} (${i + 1}/${sections.length})`,
        seconds: s.minutes * 60,
        items: items.filter((it) => it.skill === s.skill),
      })),
    [items, sections],
  );
  const keys = useMemo(() => sections.map((s) => storageKey(form.exam, form.slug, s.skill)), [form.exam, form.slug, sections]);
  const hasListening = sections.some((s) => s.skill === "LISTENING");
  const hasSpeaking = sections.some((s) => s.skill === "SPEAKING");
  const hasProductive = items.some((i) => !i.objective);

  const [phase, setPhase] = useState<Phase>("loading");
  const [idx, setIdx] = useState(0);
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(0);
  const [answers, setAnswers] = useState<Record<string, Record<string, string>>>({});
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [plays, setPlays] = useState<Record<string, PlayState>>({});
  const [marks, setMarks] = useState<MockMark[]>([]);
  const [reveal, setReveal] = useState<Map<string, MockReveal>>(new Map());
  const [ai, setAi] = useState<Record<string, AiResult>>({});
  const [error, setError] = useState<string | null>(null);
  const [lastTimeUp, setLastTimeUp] = useState(false);
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const textsRef = useRef(texts);
  textsRef.current = texts;
  const playsRef = useRef(plays);
  playsRef.current = plays;
  const closing = useRef(false);

  const step = steps[idx];
  const remaining = phase === "running" ? secondsLeft(endsAt, now) : 0;
  const last = idx === steps.length - 1;

  // Read the stored clocks once, in the browser (after the first paint, so the server markup and the first client
  // render agree). A stored, unfinished attempt is never resumed or thrown away without asking.
  useEffect(() => {
    const t = setTimeout(() => setPhase(hasUnfinished(keys.map(readStore)) ? "resume" : "intro"), 0);
    return () => clearTimeout(t);
  }, [keys]);

  // Keep the running section's answers next to its deadline, so a reload loses nothing.
  useEffect(() => {
    if (phase !== "running" || endsAt <= 0) return;
    writeStore(keys[idx], { deadline: endsAt, answers: packSection(steps[idx].items, answers, texts, plays) });
  }, [answers, texts, plays, phase, idx, endsAt, keys, steps]);

  // Open section i with a new clock (first visit, the next section, or "Start this section again").
  const openStep = useCallback(
    (i: number, clear = false) => {
      const d = newDeadline(Date.now(), sections[i].minutes);
      if (clear) {
        const ids = new Set(steps[i].items.map((it) => it.id));
        setAnswers((a) => Object.fromEntries(Object.entries(a).filter(([k]) => !ids.has(k))));
        setTexts((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !ids.has(k))));
      }
      setIdx(i);
      setEndsAt(d);
      setNow(Date.now());
      setPhase("running");
      writeStore(keys[i], { deadline: d, answers: clear ? {} : packSection(steps[i].items, answersRef.current, textsRef.current, playsRef.current) });
      window.scrollTo({ top: 0 });
    },
    [keys, sections, steps],
  );

  // Close section i: what was answered stays stored with it and is sent with the mock at Finish.
  const closeSection = useCallback(
    (i: number) => {
      const prev = readStore(keys[i]);
      writeStore(keys[i], { deadline: prev?.deadline ?? Date.now(), answers: packSection(steps[i].items, answersRef.current, textsRef.current, playsRef.current), done: true });
    },
    [keys, steps],
  );

  const finish = useCallback(async () => {
    setPhase("marking");
    setError(null);
    try {
      const res = await fetch("/api/sv/mock/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ form: form.slug, answers: answersRef.current }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; marks?: MockMark[]; reveal?: MockReveal[] } | null;
      if (!res.ok || !data?.ok) throw new Error(data?.error ?? "The mock could not be marked. Your answers are still here; try again.");
      setMarks(data.marks ?? []);
      setReveal(new Map((data.reveal ?? []).map((r) => [r.itemId, r])));
      setPhase("done");
      for (const k of keys) writeStore(k, null); // the mock is finished: nothing left to resume
      // each writing/speaking answer → the existing AI grader (same route, same limits as practice), a few at a time
      const queue = items.filter((i) => !i.objective);
      const work = async () => {
        for (let it = queue.shift(); it; it = queue.shift()) {
          const id = it.id;
          const text = (textsRef.current[id] ?? "").trim();
          if (!text) { setAi((a) => ({ ...a, [id]: { status: "empty" } })); continue; }
          if (gradableLength(text) < MIN_GRADE_CHARS) { setAi((a) => ({ ...a, [id]: { status: "short" } })); continue; }
          const r = await gradeProductive({
            exam: it.exam,
            skill: it.skill === "SPEAKING" ? "SPEAKING" : "WRITING",
            taskType: it.taskType,
            cefr: it.cefr,
            title: it.title,
            prompt: it.prompt ?? "",
            criteria: it.criteria ?? [],
            response: text,
          });
          setAi((a) => ({ ...a, [id]: r }));
        }
      };
      await Promise.all([work(), work(), work()]);
    } catch (e) {
      // locked, with the answers kept (stored) and a retry: never back to a running clock that has already ended
      setError(e instanceof Error ? e.message : String(e));
      setPhase("failed");
    }
  }, [form.slug, items, keys]);

  // Ends the section: by the learner's click (early), or by the clock at 0:00 while the learner is here.
  const endStep = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    const atZero = Date.now() >= endsAt;
    closeSection(idx);
    if (last) {
      void finish();
      if (atZero) setLastTimeUp(true);
    } else if (atZero) {
      setPhase("timeup"); // locked: "Time is up for this section", the next section is offered
    } else {
      openStep(idx + 1);
    }
    window.scrollTo({ top: 0 });
    setTimeout(() => (closing.current = false), 300);
  }, [closeSection, endsAt, finish, idx, last, openStep]);

  useEffect(() => {
    if (phase !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [phase]);
  // zero while present: when the clock of the part reaches 0 the part closes; after the last part the mock is marked
  useEffect(() => {
    if (phase === "running" && endsAt > 0 && now >= endsAt) endStep();
  }, [endStep, endsAt, now, phase]);

  function start() {
    for (const k of keys) writeStore(k, null);
    setAnswers({});
    setTexts({});
    setPlays({});
    setLastTimeUp(false);
    openStep(0);
  }

  // "Resume mock": restore every stored answer, then the first section not closed: its clock goes on, or, if its
  // deadline passed while the learner was away, ask first (never submitted silently).
  function resume() {
    const stored = keys.map(readStore);
    const a: Record<string, Record<string, string>> = {};
    const x: Record<string, string> = {};
    const p: Record<string, PlayState> = {};
    for (const s of stored)
      for (const [k, v] of Object.entries(s?.answers ?? {})) {
        if (k.startsWith(PLAYED)) p[k.slice(PLAYED.length)] = "played";
        else if (k.includes("|")) { const [it, q] = k.split("|"); a[it] = { ...(a[it] ?? {}), [q]: v }; }
        else x[k] = v;
      }
    answersRef.current = a;
    textsRef.current = x;
    playsRef.current = p;
    setAnswers(a);
    setTexts(x);
    setPlays(p);
    const i = resumeIndex(stored);
    if (i < 0) return start();
    const s = stored[i];
    const ph = phaseOnLoad(s, Date.now());
    if (ph === "fresh" || !s) return openStep(i);
    setIdx(i);
    setEndsAt(s.deadline);
    setNow(Date.now());
    setPhase(ph === "expired-away" ? "away" : "running");
  }

  // "Submit what I had" (away): the section closes with what was stored; the next section is offered, or the mock is
  // marked if it was the last.
  function submitWhatIHad() {
    closeSection(idx);
    if (last) void finish();
    else setPhase("timeup");
  }

  if (phase === "loading" || phase === "intro" || phase === "resume") {
    return (
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · {form.kind}</p>
        <ul className="mt-3 space-y-1 text-sm text-almi-text">
          {sections.map((s) => (
            <li key={s.skill}>
              {s.labelSv} · {s.label}: {countOf(items.filter((i) => i.skill === s.skill))}, {s.minutes} minutes
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-almi-text">
          {sections.length > 1 ? "Each part has its own clock, which starts when the part opens." : "The clock starts when you press Start."}{" "}
          When it reaches 0:00 the part locks and what you answered is kept
          {sections.length > 1 ? "; then the next part is offered, and after the last part " : "; then "}your answers are
          submitted. The clock keeps running if you reload or leave the page; if it ran out while you were away, you choose
          whether to submit what you had or start that part again.{" "}
          {hasListening ? `In Hörförståelse each clip plays once, after ${readSeconds} seconds of reading time, with no replay and no transcript. ` : ""}
          {hasSpeaking ? "Speaking answers are typed: write what you would say. They are graded as text, not as speech. " : ""}
          Nothing is marked until the end. Then you see your raw result{form.byArea ? ", also per area," : ""} with the right answers
          {hasListening ? ", the transcripts" : ""}
          {hasProductive ? " and AI feedback on your writing and speaking" : ""}. This is practice: not an official UHR
          result and not a pass or fail.
        </p>
        {phase === "resume" ? (
          <div className="mt-5 rounded-xl border-2 border-almi-coral p-4" role="alert">
            <p className="text-sm font-semibold text-almi-ink">You have an unfinished attempt at this mock.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <button onClick={resume} className="rounded-full bg-almi-coral px-6 py-2.5 font-semibold text-almi-ink hover:bg-almi-coral-deep">
                {RESUME_MOCK}
              </button>
              <button onClick={start} className="rounded-full border border-almi-bg-peach px-6 py-2.5 font-semibold text-almi-ink hover:border-almi-coral">
                {START_NEW_MOCK}
              </button>
            </div>
          </div>
        ) : (
          <button onClick={start} disabled={phase === "loading"} className="mt-5 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40">
            {phase === "loading" ? "Loading the clock…" : "Start the mock"}
          </button>
        )}
      </div>
    );
  }

  if (phase === "done")
    return (
      <div className="space-y-4">
        {lastTimeUp ? <p className="rounded-xl border-2 border-almi-coral bg-almi-paper p-4 text-sm font-medium text-almi-ink" role="alert">{TIME_UP_COPY}. Your answers were submitted.</p> : null}
        <Review form={form} items={items} marks={marks} reveal={reveal} ai={ai} answers={answers} texts={texts} />
      </div>
    );

  const list = step.items;
  const busy = Object.values(plays).some((s) => s === "reading" || s === "starting" || s === "playing");
  const locked = phase !== "running";
  return (
    <div>
      <div className="sticky top-0 z-10 mb-5 flex items-center justify-between gap-3 rounded-xl border border-almi-bg-peach bg-almi-paper/95 px-4 py-3 backdrop-blur">
        <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">
          {form.name} · {step.label}
        </p>
        <span role="timer" aria-label="Time left in this part" className="font-mono text-lg font-semibold text-almi-ink">
          {phase === "running" ? clock(remaining) : phase === "away" ? "0:00" : "Part closed"}
        </span>
      </div>
      {phase === "timeup" ? (
        <div className="mb-5 rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="font-semibold text-almi-ink">{TIME_UP_COPY}.</p>
          <p className="mt-1 text-sm text-almi-text">Your answers to {sections[idx].labelSv} are kept and will be marked with the mock.</p>
          {!last ? (
            <button onClick={() => openStep(idx + 1)} className="mt-4 rounded-full bg-almi-coral px-6 py-2.5 font-semibold text-almi-ink hover:bg-almi-coral-deep">
              Next part: {sections[idx + 1].labelSv}
            </button>
          ) : null}
        </div>
      ) : null}
      {phase === "away" ? (
        <div className="mb-5 rounded-2xl border-2 border-almi-coral bg-almi-paper p-5" role="alert">
          <p className="font-semibold text-almi-ink">{AWAY_COPY}.</p>
          <p className="mt-1 text-sm text-almi-text">Nothing has been submitted. Your answers to {sections[idx].labelSv} are below as you left them.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button onClick={submitWhatIHad} className="rounded-full bg-almi-coral px-5 py-2 text-sm font-semibold text-almi-ink hover:bg-almi-coral-deep">
              {SUBMIT_WHAT_I_HAD}
            </button>
            <button onClick={() => openStep(idx, true)} className="rounded-full border border-almi-bg-peach px-5 py-2 text-sm font-medium text-almi-ink hover:border-almi-coral">
              {START_AGAIN}
            </button>
          </div>
        </div>
      ) : null}
      {phase === "marking" && lastTimeUp ? (
        <p className="mb-5 rounded-xl border-2 border-almi-coral bg-almi-paper p-4 text-sm font-medium text-almi-ink" role="alert">{TIME_UP_COPY}. Your answers are being marked.</p>
      ) : null}
      <div className="space-y-5">
        {list.map((it, i) => (
          <div key={it.id} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5">
            <p className="mb-2 text-xs text-almi-text-muted">
              {i + 1} / {list.length}
              {form.byArea ? ` · ${it.part}` : ""}
            </p>
            {it.audioUrl ? (
              <PlayOnceFragment
                src={it.audioUrl}
                readSeconds={readSeconds}
                state={plays[it.id] ?? "ready"}
                onState={(s) => setPlays((p) => ({ ...p, [it.id]: s }))}
                otherBusy={busy && !["reading", "starting", "playing"].includes(plays[it.id] ?? "ready")}
              />
            ) : null}
            {it.passage ? <p className="mb-3 whitespace-pre-line rounded-lg bg-almi-bg-peach/30 p-3 text-sm text-almi-text">{it.passage}</p> : null}
            {it.objective ? (
              it.questions?.map((q) => (
                <fieldset key={q.id} className="mb-1">
                  <legend className="text-sm font-medium text-almi-ink">{q.stem}</legend>
                  <div className="mt-2 grid gap-1.5">
                    {q.options.map((o) => (
                      <label key={o.id} className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm ${answers[it.id]?.[q.id] === o.id ? "border-almi-coral" : "border-almi-bg-peach"}`}>
                        <input
                          type="radio"
                          name={`${it.id}:${q.id}`}
                          checked={answers[it.id]?.[q.id] === o.id}
                          disabled={locked}
                          onChange={() => setAnswers((a) => ({ ...a, [it.id]: { ...(a[it.id] ?? {}), [q.id]: o.id } }))}
                        />
                        <span className="text-almi-text">{o.text}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))
            ) : (
              <ProductiveTask it={it} text={texts[it.id] ?? ""} disabled={locked} onText={(t) => setTexts((x) => ({ ...x, [it.id]: t }))} />
            )}
          </div>
        ))}
      </div>
      {error && <p className="mt-5 rounded-xl bg-almi-coral/10 px-4 py-3 text-sm text-almi-coral-deep">{error}</p>}
      {phase === "failed" ? (
        <button onClick={() => void finish()} className="mt-6 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep">
          Try again: mark my mock
        </button>
      ) : phase === "running" || phase === "marking" ? (
        <button
          onClick={() => endStep()}
          disabled={phase !== "running"}
          className="mt-6 rounded-full bg-almi-coral px-7 py-3 font-semibold text-almi-ink hover:bg-almi-coral-deep disabled:opacity-40"
        >
          {phase === "marking" ? "Marking…" : last ? "Finish & see my results" : `End this part · next: ${sections[idx + 1].labelSv}`}
        </button>
      ) : null}
    </div>
  );
}

function countOf(list: MockClientItem[]): string {
  const q = list.reduce((n, i) => n + (i.objective ? (i.questions?.length ?? 0) : 0), 0);
  const t = list.filter((i) => !i.objective).length;
  return q ? `${q} questions` : `${t} tasks`;
}

function ProductiveTask({ it, text, disabled, onText }: { it: MockClientItem; text: string; disabled: boolean; onText: (t: string) => void }) {
  const speaking = it.skill === "SPEAKING";
  // RR-458b: the counter and the target share the exam's official unit (src/lib/sv/length.ts)
  const target = speaking ? null : writingTarget(it.exam);
  const unit = target?.unit ?? "words";
  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-almi-ink">{it.title}</p>
      {it.prompt ? <p className="text-sm text-almi-text">{it.prompt}</p> : null}
      {it.stimulus ? <p className="whitespace-pre-line rounded-lg bg-almi-bg-peach/30 p-3 text-sm text-almi-ink">{it.stimulus}</p> : null}
      {speaking ? (
        <p className="text-xs text-almi-text-muted">
          {it.minSeconds ? `Aim for about ${it.minSeconds} seconds of speech. ` : ""}Type what you would say; it is graded as text, not your pronunciation.
        </p>
      ) : null}
      <textarea
        value={text}
        disabled={disabled}
        onChange={(e) => onText(e.target.value)}
        rows={speaking ? 4 : 8}
        placeholder={speaking ? "Type what you would say" : "Type your answer"}
        className="w-full rounded-lg border border-almi-bg-peach bg-almi-paper p-3 text-sm text-almi-ink"
      />
      <p className="text-xs text-almi-text-muted">
        {countIn(unit, text)} {unit}{target ? ` · aim for ${targetLabel(target)}` : ""}
      </p>
    </div>
  );
}

function Review({
  form,
  items,
  marks,
  reveal,
  ai,
  answers,
  texts,
}: {
  form: MockFormMeta;
  items: MockClientItem[];
  marks: MockMark[];
  reveal: Map<string, MockReveal>;
  ai: Record<string, AiResult>;
  answers: Record<string, Record<string, string>>;
  texts: Record<string, string>;
}) {
  const markOf = (itemId: string, q: string) => marks.find((m) => m.itemId === itemId && m.questionId === q);
  const areas = form.byArea ? [...new Set(items.map((i) => i.part))] : [];
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-6">
        <p className="font-semibold text-almi-ink">{form.name} · your raw results</p>
        <table className="mt-3 w-full text-sm">
          <tbody>
            {form.sections.map((s) => {
              const its = items.filter((i) => i.skill === s.skill);
              if (its.some((i) => i.objective)) {
                const ms = marks.filter((m) => its.some((i) => i.id === m.itemId));
                return (
                  <tr key={s.skill} className="border-t border-almi-bg-peach">
                    <td className="py-2 font-semibold text-almi-ink">{s.labelSv}</td>
                    <td className="py-2 text-right font-mono font-semibold text-almi-ink">
                      {ms.filter((m) => m.correct).length} of {ms.length}
                    </td>
                  </tr>
                );
              }
              const rs = its.map((i) => ai[i.id]);
              const done = rs.filter((r) => r && r.status === "graded") as { status: "graded"; feedback: AiFeedback }[];
              const band = (b: string) => done.filter((r) => r.feedback.band === b).length;
              const waiting = rs.filter((r) => !r).length;
              return (
                <tr key={s.skill} className="border-t border-almi-bg-peach">
                  <td className="py-2 font-semibold text-almi-ink">{s.labelSv}</td>
                  <td className="py-2 text-right text-almi-ink">
                    {waiting ? `AI feedback: ${its.length - waiting} of ${its.length} ready… ` : ""}
                    {done.length ? `CLEAR ${band("CLEAR")} · BORDERLINE ${band("BORDERLINE")} · BELOW ${band("BELOW")}` : waiting ? "" : "no AI feedback"}
                  </td>
                </tr>
              );
            })}
            {areas.map((a) => {
              const ids = new Set(items.filter((i) => i.part === a).map((i) => i.id));
              const ms = marks.filter((m) => ids.has(m.itemId));
              return (
                <tr key={a} className="border-t border-almi-bg-peach/60">
                  <td className="py-1.5 pl-4 text-almi-text">{a}</td>
                  <td className="py-1.5 text-right font-mono text-almi-text">{ms.filter((m) => m.correct).length} of {ms.length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-almi-text-muted">
          Raw practice results{items.some((i) => !i.objective) ? " and AI estimates" : ""} for study: not an official UHR result and not a pass or fail.
        </p>
      </div>

      {items.map((it) => {
        const r = reveal.get(it.id);
        return (
          <div key={it.id} className="rounded-2xl border border-almi-bg-peach bg-almi-paper p-5 text-sm">
            <p className="text-xs font-bold uppercase tracking-wider text-almi-accent-deep">{it.part} · {it.title}</p>
            {it.audioUrl ? <audio controls preload="none" src={it.audioUrl} className="my-2 min-h-[40px] w-full" /> : null}
            {r?.transcript ? (
              <details className="my-2">
                <summary className="cursor-pointer text-almi-text-muted">Transcript</summary>
                <p className="mt-2 whitespace-pre-wrap text-almi-text">{r.transcript}</p>
              </details>
            ) : null}
            {it.objective
              ? it.questions?.map((q) => {
                  const m = markOf(it.id, q.id);
                  const ex = r?.questions?.find((x) => x.id === q.id);
                  return (
                    <div key={q.id} className="mt-3">
                      <p className="font-medium text-almi-ink">{m?.correct ? "✓" : "✗"} {q.stem}</p>
                      <ul className="mt-1 space-y-0.5">
                        {q.options.map((o) => (
                          <li key={o.id} className={o.id === ex?.answer ? "font-semibold text-almi-teal" : answers[it.id]?.[q.id] === o.id ? "text-almi-coral-deep line-through" : "text-almi-text"}>
                            {o.id}. {o.text}
                            {o.id === ex?.answer ? " (right answer)" : answers[it.id]?.[q.id] === o.id ? " (your answer)" : ""}
                          </li>
                        ))}
                      </ul>
                      {ex?.explanation ? <p className="mt-1 text-almi-text-muted">{ex.explanation}</p> : null}
                    </div>
                  );
                })
              : (
                <div className="mt-2 space-y-2">
                  {it.stimulus ? <p className="whitespace-pre-line text-almi-ink">{it.stimulus}</p> : null}
                  <p className="text-almi-text"><span className="font-semibold">Your answer:</span> {texts[it.id]?.trim() || "(no answer)"}</p>
                  <AiLine r={ai[it.id]} />
                  {it.criteria?.length ? (
                    <div className="rounded-lg bg-almi-bg-peach/30 p-3">
                      <p className="font-semibold text-almi-ink">What the answer should do</p>
                      <ul className="list-disc pl-5 text-almi-text">
                        {it.criteria.map((c) => <li key={c}>{c}</li>)}
                      </ul>
                    </div>
                  ) : null}
                </div>
              )}
          </div>
        );
      })}
    </div>
  );
}

function AiLine({ r }: { r?: AiResult }) {
  if (!r) return <p className="text-almi-text-muted">AI feedback: on its way…</p>;
  if (r.status === "empty") return <p className="text-almi-text-muted">AI feedback: no answer was written.</p>;
  if (r.status === "short") return <p className="text-almi-text-muted">AI feedback: the answer is too short to grade (under {MIN_GRADE_CHARS} characters of real words).</p>;
  if (r.status === "unavailable") return <p className="text-almi-text-muted">AI feedback is not available right now. Compare your answer with the points below.</p>;
  if (r.status === "error") return <p className="text-almi-coral-deep">AI feedback: {r.message}</p>;
  const f = r.feedback;
  return (
    <div className="rounded-lg border border-almi-bg-peach p-3">
      <p className="font-semibold text-almi-ink">AI estimate: {f.band}</p>
      <p className="mt-1 text-almi-text">{f.summary}</p>
      {f.strengths.length ? <p className="mt-1 text-almi-text"><span className="font-semibold">Strengths:</span> {f.strengths.join(" · ")}</p> : null}
      {f.improvements.length ? <p className="mt-1 text-almi-text"><span className="font-semibold">To improve:</span> {f.improvements.join(" · ")}</p> : null}
    </div>
  );
}
