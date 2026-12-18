// RR-465 gate (AlmiSwedish, 18 Dec 2026): every timed mock follows the network mock countdown standard (as AlmiItalian
// RR-460): the deadline survives a reload, a stored attempt asks "Resume mock" / "Start a new mock", a section ends by
// itself at zero while the learner is here, and a deadline that passed while the learner was away asks first.
//
//   K1 CLOCK    src/lib/sv/mock-clock.ts behaves: one storage key per exam, mock and section; a stored {deadline,
//               answers} reads back and garbage reads as nothing; a page load finds "fresh" / "running" /
//               "expired-away"; zero closes a section only when the learner was there; the section to resume is the
//               first one not closed; the six copy lines are exact
//   K2 EVERY    every mock in MOCK_FORMS is served by /mock/<slug> through MockFormRunner (the old
//               /practice/<exam>/mock address redirects there), every section has its official minutes > 0 from the
//               mock data, and no two sections of any mock share a storage key
//   K3 STORED   the runner keeps each section's deadline AND answers in localStorage under storageKey(form.exam,
//               form.slug, section), reads them back with parseStored, and clears them only when the mock is marked
//   K4 RESUME   on load a stored unfinished attempt shows "Resume mock" and "Start a new mock"; Resume decides the
//               section's phase with phaseOnLoad on the stored deadline
//   K5 ZERO     at 0:00 while on the page the section closes (stored as done), the inputs lock, "Time is up for this
//               section" shows, and the next section is offered; after the last section the mock is marked
//   K6 AWAY     a deadline that passed while away shows "Time ran out for this section while you were away" with
//               "Submit what I had" and "Start this section again"; the clock never closes a section by itself unless
//               it is running (so the away case is never submitted silently)
//
//   npx tsx scripts/gates/rr465-mock-clock.mts              → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr465-mock-clock.mts --red=all    → each injected fault must turn the gate RED by its own rule
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { MOCK_FORMS, type MockFormMeta } from "../../src/lib/sv/mocks";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p: string) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n") : "");
const RUNNER = "src/components/sv/MockFormRunner.tsx";
const FORM_PAGE = "src/app/mock/[form]/page.tsx";
const OLD_PAGE = "src/app/(app)/practice/[exam]/mock/page.tsx";
const CLOCK = "src/lib/sv/mock-clock.ts";
const COPY: Record<string, string> = {
  TIME_UP_COPY: "Time is up for this section",
  AWAY_COPY: "Time ran out for this section while you were away",
  SUBMIT_WHAT_I_HAD: "Submit what I had",
  START_AGAIN: "Start this section again",
  RESUME_MOCK: "Resume mock",
  START_NEW_MOCK: "Start a new mock",
};

// The clock module is loaded only if it exists, so the gate reports what is missing instead of crashing on an import.
type ClockModule = typeof import("../../src/lib/sv/mock-clock");
type Clock = { -readonly [K in keyof ClockModule]: ClockModule[K] };
const clockMod: Partial<Clock> | null = existsSync(join(ROOT, CLOCK)) ? await import(pathToFileURL(join(ROOT, CLOCK)).href) : null;

interface World { files: Map<string, string>; forms: MockFormMeta[]; clock: Partial<Clock> | null }
const load = (): World => ({
  files: new Map([RUNNER, FORM_PAGE, OLD_PAGE, CLOCK].map((p) => [p, rd(p)])),
  forms: JSON.parse(JSON.stringify(MOCK_FORMS)),
  clock: clockMod ? { ...clockMod } : null,
});
const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const between = (src: string, a: string, b: string) => { const i = src.indexOf(a); if (i < 0) return ""; const j = src.indexOf(b, i + a.length); return src.slice(i, j < 0 ? undefined : j); };

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  const c = w.clock;
  // K1 — the clock module
  if (!c) bad.push(["K1", `${CLOCK} does not exist: no stored-deadline clock for the mocks`]);
  else {
    const need = ["storageKey", "parseStored", "phaseOnLoad", "newDeadline", "secondsLeft", "autoSubmitAtZero", "resumeIndex", "hasUnfinished"] as const;
    const missing = need.filter((n) => typeof c[n] !== "function");
    if (missing.length) bad.push(["K1", `${CLOCK} lacks ${missing.join(", ")}`]);
    else {
      const k = c.storageKey!("TISUS", "tisus-timed", "READING");
      if (!/^[a-z-]+:TISUS:tisus-timed:READING$/.test(k)) bad.push(["K1", `storageKey("TISUS","tisus-timed","READING") = ${k}, expected <prefix>:TISUS:tisus-timed:READING`]);
      const t0 = 1_800_000_000_000;
      const round = c.parseStored!(JSON.stringify({ deadline: t0, answers: { "a|q1": "b", x: "Hej" } }));
      if (round?.deadline !== t0 || round?.answers["a|q1"] !== "b" || round?.answers.x !== "Hej") bad.push(["K1", "a stored {deadline, answers} does not read back"]);
      for (const g of [null, "", "{", "[]", JSON.stringify({ deadline: "soon" }), JSON.stringify({ answers: {} })])
        if (c.parseStored!(g) !== null) bad.push(["K1", `parseStored(${JSON.stringify(g)}) is not "nothing stored"`]);
      const s = { deadline: t0, answers: {} };
      const ph = [c.phaseOnLoad!(null, t0), c.phaseOnLoad!(s, t0 - 1000), c.phaseOnLoad!(s, t0), c.phaseOnLoad!(s, t0 + 3_600_000)].join("/");
      if (ph !== "fresh/running/expired-away/expired-away") bad.push(["K1", `phaseOnLoad gives ${ph}, expected fresh/running/expired-away/expired-away`]);
      if (c.newDeadline!(t0, 40) !== t0 + 40 * 60_000) bad.push(["K1", "newDeadline is not now + the section's minutes"]);
      if (c.secondsLeft!(t0, t0 - 61_500) !== 62 || c.secondsLeft!(t0, t0 + 5000) !== 0) bad.push(["K1", "secondsLeft does not count down to 0 and stop"]);
      if (!c.autoSubmitAtZero!("running", 0) || c.autoSubmitAtZero!("running", 5) || c.autoSubmitAtZero!("expired-away", 0)) bad.push(["K1", "autoSubmitAtZero does not close at zero only when the learner was there"]);
      const done = { ...s, done: true };
      if (c.resumeIndex!([done, s, null]) !== 1 || c.resumeIndex!([done, done]) !== -1) bad.push(["K1", "resumeIndex is not the first section not closed"]);
      if (c.hasUnfinished!([null, null]) || !c.hasUnfinished!([done, null]) || c.hasUnfinished!([done, done])) bad.push(["K1", "hasUnfinished does not mean: a clock was started and not every section is closed"]);
    }
    for (const [n, v] of Object.entries(COPY)) if ((c as Record<string, unknown>)[n] !== v) bad.push(["K1", `${n} is ${JSON.stringify((c as Record<string, unknown>)[n])}, expected "${v}"`]);
  }
  // K2 — every mock
  const page = code(w.files.get(FORM_PAGE) ?? "");
  if (!/MOCK_FORMS\.map\(\(f\) => \(\{ form: f\.slug \}\)\)/.test(page) || !/<MockFormRunner\b[^>]*form=\{form\}/.test(page)) bad.push(["K2", "/mock/<slug> does not serve every mock form through MockFormRunner"]);
  const old = code(w.files.get(OLD_PAGE) ?? "");
  if (old && !/permanentRedirect\(form \? `\/mock\/\$\{form\.slug\}`/.test(old)) bad.push(["K2", "the old /practice/<exam>/mock address runs its own mock instead of redirecting to /mock/<slug>"]);
  const seen = new Map<string, string>();
  for (const f of w.forms) {
    if (!f.sections.length) bad.push(["K2", `${f.slug} has no sections`]);
    for (const s of f.sections) {
      if (!(Number.isFinite(s.minutes) && s.minutes > 0)) bad.push(["K2", `${f.slug} ${s.skill} has no official minutes (${s.minutes})`]);
      if (c?.storageKey) {
        const k = c.storageKey(f.exam, f.slug, s.skill);
        if (seen.has(k)) bad.push(["K2", `${f.slug} ${s.skill} shares the storage key ${k} with ${seen.get(k)}`]);
        seen.set(k, `${f.slug} ${s.skill}`);
      }
    }
  }
  // K3 — stored deadline + answers
  const r = code(w.files.get(RUNNER) ?? "");
  if (!/from "@\/lib\/sv\/mock-clock"/.test(r)) bad.push(["K3", "the mock runner does not use the stored-deadline clock (lib/sv/mock-clock)"]);
  if (!/storageKey\(form\.exam, form\.slug, s\.skill\)/.test(r)) bad.push(["K3", "the runner does not key each section's clock by exam, mock and section"]);
  if (!/localStorage\.setItem\(/.test(r) || !/localStorage\.getItem\(/.test(r)) bad.push(["K3", "the runner keeps no deadline in localStorage (a reload loses the mock)"]);
  if (!/writeStore\(keys\[idx\], \{ deadline: endsAt, answers: packSection\(/.test(r)) bad.push(["K3", "the running section's answers are not stored with its deadline"]);
  if (!/parseStored\(localStorage\.getItem\(/.test(r)) bad.push(["K3", "the runner does not read the stored clock back with parseStored"]);
  const fin = between(r, "const finish = useCallback", "const endStep");
  if (!/setPhase\("done"\);\s*for \(const k of keys\) writeStore\(k, null\)/.test(fin)) bad.push(["K3", "the stored attempt is not cleared when the mock is marked"]);
  if (/writeStore\(k, null\)/.test(between(fin, "} catch (e)", "}, ["))) bad.push(["K3", "a failed marking throws the stored answers away"]);
  // K4 — resume / start new
  if (!/hasUnfinished\(keys\.map\(readStore\)\) \? "resume" : "intro"/.test(r)) bad.push(["K4", "entering a mock does not look for a stored unfinished attempt"]);
  if (!/onClick=\{resume\}[^>]*>\s*\{RESUME_MOCK\}/.test(r)) bad.push(["K4", `there is no "${COPY.RESUME_MOCK}" button`]);
  if (!/onClick=\{start\}[^>]*>\s*\{START_NEW_MOCK\}/.test(r)) bad.push(["K4", `there is no "${COPY.START_NEW_MOCK}" button`]);
  const res = between(r, "function resume()", "function submitWhatIHad");
  if (!/phaseOnLoad\(s, Date\.now\(\)\)/.test(res) || !/setEndsAt\(s\.deadline\)/.test(res)) bad.push(["K4", "Resume does not continue on the stored deadline (phaseOnLoad)"]);
  // K5 — zero while present
  if (!/now\s*>=\s*endsAt\)\s*endStep\(\)/.test(r)) bad.push(["K5", "the section does not end by itself when the clock reaches 0"]);
  const end = between(r, "const endStep = useCallback", "useEffect(");
  if (!/closeSection\(idx\);/.test(end)) bad.push(["K5", "a section that ends is not stored as closed with its answers"]);
  if (!/else if \(atZero\) \{\s*setPhase\("timeup"\)/.test(end)) bad.push(["K5", "at zero the runner jumps on instead of locking with the time-up message"]);
  if (!/if \(last\) \{\s*void finish\(\);/.test(end)) bad.push(["K5", "at the end of the last section the mock is not marked"]);
  if (!/const locked = phase !== "running";/.test(r) || (r.match(/disabled=\{locked\}/g) ?? []).length < 2) bad.push(["K5", "the inputs do not lock when the section is not running"]);
  const tu = between(r, 'phase === "timeup" ? (', ') : null}');
  if (!/\{TIME_UP_COPY\}/.test(tu)) bad.push(["K5", `the locked section does not say "${COPY.TIME_UP_COPY}"`]);
  if (!/onClick=\{\(\) => openStep\(idx \+ 1\)\}/.test(tu)) bad.push(["K5", "the locked section does not offer the next section"]);
  // K6 — away
  if (!/setPhase\(ph === "expired-away" \? "away" : "running"\)/.test(res)) bad.push(["K6", "a deadline that passed while away is not detected on load"]);
  const aw = between(r, 'phase === "away" ? (', ') : null}');
  if (!/\{AWAY_COPY\}/.test(aw)) bad.push(["K6", `the away screen does not say "${COPY.AWAY_COPY}"`]);
  if (!/onClick=\{submitWhatIHad\}[^>]*>\s*\{SUBMIT_WHAT_I_HAD\}/.test(aw)) bad.push(["K6", `the away screen has no "${COPY.SUBMIT_WHAT_I_HAD}" button`]);
  if (!/onClick=\{\(\) => openStep\(idx, true\)\}[^>]*>\s*\{START_AGAIN\}/.test(aw)) bad.push(["K6", `the away screen has no "${COPY.START_AGAIN}" button`]);
  if (!/if \(phase === "running" && endsAt > 0 && now >= endsAt\) endStep\(\)/.test(r)) bad.push(["K6", "the clock can close a section that is not running (the away case would be submitted silently)"]);
  if (/being submitted/i.test(aw)) bad.push(["K6", "the away screen says the answers are being submitted"]);
  return bad;
}

const sub = (w: World, p: string, a: string | RegExp, b: string) => {
  const s = w.files.get(p)!;
  const out = s.replace(a, b);
  if (out === s) throw new Error(`fault could not be injected in ${p}: ${a}`);
  w.files.set(p, out);
};
const FAULTS: Record<string, [string, (w: World) => void]> = {
  "no-clock": ["K1", (w) => { w.clock = null; }],
  "key-shape": ["K1", (w) => { w.clock!.storageKey = (e, f) => `almisv-mock:${e}:${f}`; }],
  "away-runs": ["K1", (w) => { w.clock!.phaseOnLoad = (s) => (s ? "running" : "fresh"); }],
  "away-autosubmit": ["K1", (w) => { w.clock!.autoSubmitAtZero = (_p, left) => left === 0; }],
  "copy": ["K1", (w) => { (w.clock as Record<string, unknown>).TIME_UP_COPY = "Time's up"; }],
  "no-minutes": ["K2", (w) => { w.forms[2].sections[1].minutes = 0; }],
  "shared-key": ["K2", (w) => { w.clock!.storageKey = (e) => `almisv-mock:${e}`; }],
  "own-runner": ["K2", (w) => sub(w, FORM_PAGE, /<MockFormRunner form=\{form\}/, "<OtherRunner form={form}")],
  "no-storage": ["K3", (w) => sub(w, RUNNER, "localStorage.setItem(key, JSON.stringify(v))", "void key")],
  "no-answers": ["K3", (w) => sub(w, RUNNER, "writeStore(keys[idx], { deadline: endsAt, answers: packSection(steps[idx].items, answers, texts, plays) });", "writeStore(keys[idx], { deadline: endsAt, answers: {} });")],
  "never-cleared": ["K3", (w) => sub(w, RUNNER, /setPhase\("done"\);\s*for \(const k of keys\) writeStore\(k, null\);/, 'setPhase("done");')],
  "no-resume-check": ["K4", (w) => sub(w, RUNNER, 'hasUnfinished(keys.map(readStore)) ? "resume" : "intro"', '"intro"')],
  "no-resume-button": ["K4", (w) => sub(w, RUNNER, "{RESUME_MOCK}", "Continue")],
  "resume-restarts": ["K4", (w) => sub(w, RUNNER, "setEndsAt(s.deadline);", "setEndsAt(newDeadline(Date.now(), sections[i].minutes));")],
  "zero-jumps": ["K5", (w) => sub(w, RUNNER, /else if \(atZero\) \{\s*setPhase\("timeup"\);/, "else if (atZero) { openStep(idx + 1);")],
  "no-lock": ["K5", (w) => sub(w, RUNNER, 'const locked = phase !== "running";', "const locked = false;")],
  "no-timeup-copy": ["K5", (w) => sub(w, RUNNER, "<p className=\"font-semibold text-almi-ink\">{TIME_UP_COPY}.</p>", "<p>Part closed.</p>")],
  "no-next": ["K5", (w) => sub(w, RUNNER, "onClick={() => openStep(idx + 1)}", "onClick={() => setPhase(\"intro\")}")],
  "away-silent": ["K6", (w) => sub(w, RUNNER, 'setPhase(ph === "expired-away" ? "away" : "running");', 'setPhase("running");')],
  "no-submit-had": ["K6", (w) => sub(w, RUNNER, "{SUBMIT_WHAT_I_HAD}", "Submit")],
  "no-start-again": ["K6", (w) => sub(w, RUNNER, "{START_AGAIN}", "Retry")],
  "away-being-submitted": ["K6", (w) => sub(w, RUNNER, "Nothing has been submitted.", "Your answers are being submitted.")],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let ok = 0;
  for (const n of names) {
    if (!FAULTS[n]) { console.error(`unknown fault ${n}; known: ${Object.keys(FAULTS).join(", ")}`); process.exit(2); }
    const [rule, inject] = FAULTS[n];
    const w = load();
    inject(w);
    const hit = check(w).filter(([r]) => r === rule);
    if (hit.length) { ok++; console.log(`RED   --red=${n.padEnd(20)} → ${rule}  ${hit[0][1]}`); } else console.log(`✗ --red=${n} did NOT turn ${rule} red`);
  }
  if (ok !== names.length) process.exit(1);
  console.log(`✓ all ${ok} injected fault(s) turned the gate RED by their own rule`);
} else {
  const w = load();
  const sections = w.forms.reduce((n, f) => n + f.sections.length, 0);
  console.log(`=== RR-465 mock clock gate — ${w.forms.length} mocks (${w.forms.map((f) => f.slug).join(", ")}) · ${sections} timed sections ===`);
  const bad = check(w);
  if (bad.length) { for (const [r, m] of bad.slice(0, 30)) console.error(`✗ ${r}  ${m}`); console.error(`RED — ${bad.length} problem(s)`); process.exit(1); }
  console.log("✓ K1 clock module behaves · K2 every mock on the one runner, official minutes, distinct keys · K3 deadline + answers stored, cleared at marking · K4 Resume mock / Start a new mock · K5 zero locks with \"Time is up for this section\" and offers the next · K6 away asks: Submit what I had / Start this section again");
}
