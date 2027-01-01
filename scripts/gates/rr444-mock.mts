// RR-444 · AlmiSwedish mocks gate. Reads what production consumes: src/data/mocks.json (through PACK_ITEMS), the
// practice bundles, public/audio/sv/practice, the mock page modules, lib/sv/mocks.ts and lib/sv/play-once.ts.
//
//   npx tsx scripts/gates/rr444-mock.mts             GREEN on the real sources, or exit 1
//   npx tsx scripts/gates/rr444-mock.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is caught
//                                                    by ITS OWN rule
//
//  D1 COUNTS    Medborgarskapsprovet A and B have 60 questions each, and per area exactly as in the owner's JSON;
//               each language mock has 6 reading, 6 listening, 2 writing and 2 speaking tasks (Tisus: no listening)
//  D2 OPTIONS   every mock question has 4 options and its answer is one of them
//  D3 BALANCE   the 120 Medborgarskapsprovet answers sit 30/30/30/30 over positions a–d
//  D4 AUDIO     every listening task of a mock has a non-empty public/audio/sv/practice/<id>.mp3 and the page points at it
//  D5 ONCE      a clip plays once, after the reading time (the state machine driven through every event); the live view
//               uses PlayOnceFragment and no <audio>; the player has no controls, loop or seek and asks mayPlay(); no
//               transcript in the live view, transcripts in the review
//  D6 WORDING   the Medborgarskapsprovet page says "practice test in the style of the Medborgarskapsprovet (UHR)" and
//               "This practice covers the society test. A Swedish-language test will be introduced at a later time; UHR gives no date."; no
//               "official" claim; the Tisus mock has no listening part
//  D7 UNIQUE    no two pack questions share a title, no pack title is a practice title, no stable-id collision
//  D8 NO TTS    no module reachable from the mock pages uses the browser speech API, TtsAudio, or a TTS/AI SDK
//  D9 NO LEAK   what a mock page sends holds no answer, explanation or transcript
//  D10 ACCESS   the mock page and its marking route check hasPaidAccess; practice /api/sv/submit refuses pack questions
//  D11 TIMES    Medborgarskapsprovet 90 minutes; every language-mock part has its own minutes (as listed below)
//  D12 CLOCK    the runner shows a countdown (role="timer"), ends a part when it reaches 0, and the last part's end
//               submits the mock; the mock route is posted once, with the whole form
//  D13 RESULT   raw results only: "x of N", per area for Medborgarskapsprovet; no pass mark, no pass/fail verdict
//  D14 AI       writing/speaking answers go to the existing AI grader (gradeProductive → /api/sv/grade); no self-rating
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  LISTEN_READ_SECONDS, MOCK_FORMS, MOCK_SEEDS, PACK_ITEMS, mockItemsOf, toClientItem,
  type MockFormMeta, type MockItem, type PackItem,
} from "../../src/lib/sv/mocks";
import { nextPlayState, type PlayEvent, type PlayState } from "../../src/lib/sv/play-once";
import { findIdCollisions, getItems } from "../../src/lib/sv/items";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const PAGE_ENTRIES = ["src/app/mock/page.tsx", "src/app/mock/[form]/page.tsx"];
const RUNNER = "src/components/sv/MockFormRunner.tsx";
const PLAYER = "src/components/sv/PlayOnceFragment.tsx";
const FORM_PAGE = "src/app/mock/[form]/page.tsx";
const LIVE_IMPORT = /^(@anthropic-ai\/sdk|openai|@ai-sdk\/|ai$|edge-tts|microsoft-cognitiveservices-speech-sdk|@google-cloud\/text-to-speech|elevenlabs)/;
const SPEECH_API = /\bspeechSynthesis\b|\bSpeechSynthesisUtterance\b/;
const MINUTES: Record<string, string> = {
  "medborgarskapsprovet-a": "90", "medborgarskapsprovet-b": "90",
  "sfi-ab-timed": "20/15/30/10", "sfi-cd-timed": "25/20/40/10", "svenska-b1b2-timed": "30/20/45/12", "tisus-timed": "40/60/15",
};
const LANG_SECTIONS: Record<string, string> = {
  "sfi-ab-timed": "READING 6/LISTENING 6/WRITING 2/SPEAKING 2", "sfi-cd-timed": "READING 6/LISTENING 6/WRITING 2/SPEAKING 2",
  "svenska-b1b2-timed": "READING 6/LISTENING 6/WRITING 2/SPEAKING 2", "tisus-timed": "READING 6/WRITING 2/SPEAKING 2",
};

// The owner's JSON, read directly (not through the app), so the per-area numbers are the source's own.
const raw: { items: { MEDBORGARSKAPSPROV: PackItem[] } } = JSON.parse(readFileSync(join(ROOT, "scripts", "seed", "raw", "mocks", "almiswedish_mocks_content.json"), "utf8"));
const areaKey = (it: Pick<PackItem, "mockForm" | "part">) => `${it.mockForm}|${it.part}`;
const RAW_AREAS = new Map<string, number>();
for (const it of raw.items.MEDBORGARSKAPSPROV) RAW_AREAS.set(areaKey(it), (RAW_AREAS.get(areaKey(it)) ?? 0) + it.payload.questions.length);
const practiceTitles = new Set<string>();
for (const f of readdirSync(join(ROOT, "src", "data", "items")).filter((f) => f.endsWith(".json")))
  for (const it of JSON.parse(readFileSync(join(ROOT, "src", "data", "items", f), "utf8"))) practiceTitles.add(it.title);

function pageSources(): Map<string, string> {
  const out = new Map<string, string>();
  const queue = PAGE_ENTRIES.map((p) => join(ROOT, p));
  while (queue.length) {
    const file = queue.shift()!;
    if (out.has(file)) continue;
    const src = readFileSync(file, "utf8");
    out.set(file, src);
    for (const m of src.matchAll(/(?:import|export)\s[^'"]*?from\s+["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g)) {
      const spec = m[1] ?? m[2];
      let base: string | null = null;
      if (spec.startsWith("@/")) base = join(ROOT, "src", spec.slice(2));
      else if (spec.startsWith(".")) base = resolve(dirname(file), spec);
      if (!base) { out.set(`${file}::${spec}`, `__PACKAGE__ ${spec}`); continue; }
      for (const cand of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
        if (existsSync(cand) && statSync(cand).isFile() && /\.(ts|tsx)$/.test(cand)) { queue.push(cand); break; }
      }
    }
  }
  return out;
}

type World = {
  pack: PackItem[];
  forms: MockFormMeta[];
  items: Map<string, MockItem[]>;
  missingAudio: Set<string>;
  sources: Map<string, string>;
  next: (s: PlayState, e: PlayEvent) => PlayState;
  readSeconds: number;
  project: (it: MockItem) => unknown;
  files: Map<string, string>;
  ids: () => string[];
};

const EVENTS: PlayEvent[] = ["press", "readDone", "started", "ended", "failed"];
function reach(next: World["next"], from: PlayState): Set<PlayState> {
  const seen = new Set<PlayState>([from]);
  const queue = [from];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of EVENTS) { const t = next(cur, e); if (!seen.has(t)) { seen.add(t); queue.push(t); } }
  }
  return seen;
}
const norm = (p: string) => p.replace(/\\/g, "/");
const fileOf = (w: World, tail: string) => [...w.sources.entries()].find(([p]) => norm(p).endsWith(tail));
const between = (src: string, a: string, b: string) => { const i = src.indexOf(a); if (i < 0) return ""; const j = src.indexOf(b, i + 1); return src.slice(i, j < 0 ? undefined : j); };
const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
const flat = (s: string) => s.replace(/\{"\s*"\}/g, " ").replace(/\s+/g, " ");

function check(w: World): string[] {
  const f: string[] = [];
  const all = [...w.items.values()].flat();
  // D1
  for (const form of w.forms) {
    const its = w.items.get(form.slug) ?? [];
    if (form.exam === "MEDBORGARSKAPSPROV") {
      const n = its.reduce((k, i) => k + (i.questions?.length ?? 0), 0);
      if (n !== 60) f.push(`D1 COUNTS    ${form.slug}: ${n} questions, expected 60`);
      const areas = new Map<string, number>();
      for (const i of its) { const k = `${form.form}|${i.part}`; areas.set(k, (areas.get(k) ?? 0) + (i.questions?.length ?? 0)); }
      for (const [k, want] of RAW_AREAS) if (k.startsWith(`${form.form}|`) && areas.get(k) !== want) f.push(`D1 COUNTS    ${form.slug} area ${k.slice(2)}: ${areas.get(k) ?? 0}, the JSON says ${want}`);
      for (const k of areas.keys()) if (!RAW_AREAS.has(k)) f.push(`D1 COUNTS    ${form.slug} has an area not in the JSON: ${k.slice(2)}`);
    } else {
      const got = form.sections.map((s) => `${s.skill} ${its.filter((i) => i.skill === s.skill).length}`).join("/");
      if (got !== LANG_SECTIONS[form.slug]) f.push(`D1 COUNTS    ${form.slug}: ${got}, expected ${LANG_SECTIONS[form.slug]}`);
    }
  }
  // D2
  for (const it of all) for (const q of it.questions ?? []) {
    if (q.options.length !== 4) f.push(`D2 OPTIONS   ${it.title} has ${q.options.length} options, expected 4`);
    if (!q.options.some((o) => o.id === q.answer)) f.push(`D2 OPTIONS   ${it.title} answer "${q.answer}" is not an option`);
  }
  // D3
  const pos = [0, 0, 0, 0];
  for (const it of w.pack) for (const q of it.payload.questions) { const p = q.options.findIndex((o) => o.id === q.answer); if (p >= 0) pos[p]++; }
  if (pos.join("/") !== "30/30/30/30") f.push(`D3 BALANCE   Medborgarskapsprovet answer positions ${pos.join("/")}, expected 30/30/30/30`);
  // D4
  for (const it of all.filter((i) => i.skill === "LISTENING")) {
    const p = join(ROOT, "public", "audio", "sv", "practice", `${it.id}.mp3`);
    if (w.missingAudio.has(it.id) || !existsSync(p) || statSync(p).size === 0) f.push(`D4 AUDIO     ${it.title} has no clip at public/audio/sv/practice/${it.id}.mp3`);
    const url = (w.project(it) as { audioUrl?: string }).audioUrl;
    if (url !== `/audio/sv/practice/${it.id}.mp3`) f.push(`D4 AUDIO     ${it.title}: the page points at ${url}`);
  }
  // D5 (a) the state machine
  const canStartAudio = (s: PlayState) => w.next(s, "readDone") === "starting" && s !== "starting";
  for (const st of ["playing", "played"] as PlayState[])
    for (const r of reach(w.next, st)) if (r === "ready" || r === "reading" || r === "starting" || canStartAudio(r)) f.push(`D5 ONCE      after "${st}" the clip can reach "${r}" and play again (a replay)`);
  for (const e of EVENTS) if (e !== "readDone" && w.next("ready", e) === "starting") f.push(`D5 ONCE      "${e}" starts the audio with no reading time`);
  const path: PlayState[] = ["ready"];
  for (const e of ["press", "readDone", "started", "ended"] as PlayEvent[]) path.push(w.next(path[path.length - 1], e));
  if (path.join(">") !== "ready>reading>starting>playing>played") f.push(`D5 ONCE      a clip runs ${path.join(">")}, expected ready>reading>starting>playing>played`);
  if (w.readSeconds < 10 || w.readSeconds > 40) f.push(`D5 ONCE      reading time is ${w.readSeconds} s, expected 10–40`);
  // D5 (b) the sources
  const runner = fileOf(w, RUNNER)?.[1] ?? "";
  const live = between(runner, "export function MockFormRunner", "function countOf") + between(runner, "function ProductiveTask", "function Review");
  const review = between(runner, "function Review", "function AiLine");
  if (!runner) f.push("D5 ONCE      MockFormRunner.tsx is not reachable from the mock page");
  if (/<audio\b/.test(live)) f.push("D5 ONCE      the live mock view renders an <audio> element (it can be replayed)");
  if (!/<PlayOnceFragment\b/.test(live)) f.push("D5 ONCE      the live mock view does not use PlayOnceFragment");
  if (/\.transcript\b|\btranscript\s*=|<TtsAudio|<PracticeAudio/.test(code(live))) f.push("D5 ONCE      the live mock view refers to a transcript");
  if (!/r\?\.transcript/.test(review)) f.push("D5 ONCE      the review no longer shows transcripts");
  const player = code(fileOf(w, PLAYER)?.[1] ?? "");
  if (!player) f.push("D5 ONCE      PlayOnceFragment.tsx is not reachable from the mock page");
  if (/<audio\b|\bcontrols\b|\bloop\b|currentTime\s*=(?!=)|playbackRate/.test(player)) f.push("D5 ONCE      PlayOnceFragment has a control, loop, seek or speed change");
  if (!/mayPlay\(/.test(player)) f.push("D5 ONCE      PlayOnceFragment does not ask mayPlay() before playing");
  // D6
  const page = flat(fileOf(w, FORM_PAGE)?.[1] ?? "");
  if (!page.includes("practice test in the style of the Medborgarskapsprovet (UHR)")) f.push("D6 WORDING   the Medborgarskapsprovet page does not say \"practice test in the style of the Medborgarskapsprovet (UHR)\"");
  if (!page.includes("This practice covers the society test. A Swedish-language test will be introduced at a later time; UHR gives no date.")) f.push("D6 WORDING   the Medborgarskapsprovet page lacks the language-test line");
  for (const [file, src] of w.sources) if (!src.startsWith("__PACKAGE__ ") && /\bofficial (Medborgarskapsprov|UHR test|test|result)\b/i.test(code(src).replace(/not\s+(an\s+)?official[^."]*/gi, ""))) f.push(`D6 WORDING   ${file.replace(ROOT, ".")} calls the mock official`);
  for (const form of w.forms) if (form.exam === "TISUS" && form.sections.some((s) => s.skill === "LISTENING")) f.push("D6 WORDING   the Tisus mock has a listening part (Tisus has none)");
  // D7
  const seen = new Set<string>();
  for (const it of w.pack) {
    if (seen.has(it.title)) f.push(`D7 UNIQUE    duplicate pack title ${it.title}`);
    if (practiceTitles.has(it.title)) f.push(`D7 UNIQUE    pack title ${it.title} is also a practice title`);
    seen.add(it.title);
  }
  for (const c of w.ids()) f.push(`D7 UNIQUE    ${c}`);
  // D8
  for (const [file, src] of w.sources) {
    if (src.startsWith("__PACKAGE__ ")) {
      const spec = src.slice(12);
      if (LIVE_IMPORT.test(spec)) f.push(`D8 NO TTS    ${file.split("::")[0].replace(ROOT, ".")} imports ${spec}`);
      continue;
    }
    if (SPEECH_API.test(src)) f.push(`D8 NO TTS    ${file.replace(ROOT, ".")} uses the browser speech API`);
    if (/TtsAudio/.test(code(src))) f.push(`D8 NO TTS    ${file.replace(ROOT, ".")} uses the TtsAudio player`);
  }
  // D9
  for (const it of all) {
    const sent = JSON.stringify(w.project(it));
    for (const key of ['"answer"', '"explanation"', '"transcript"'])
      if (sent.includes(key)) f.push(`D9 NO LEAK   ${it.title}: the mock page would send ${key}`);
  }
  // D10
  if (!/hasPaidAccess\(user\)/.test(fileOf(w, FORM_PAGE)?.[1] ?? "")) f.push("D10 ACCESS   the mock page does not check hasPaidAccess");
  const route = w.files.get("src/app/api/sv/mock/submit/route.ts") ?? "";
  if (!/hasPaidAccess\(user\)/.test(route)) f.push("D10 ACCESS   /api/sv/mock/submit does not check hasPaidAccess");
  const ga = w.files.get("src/lib/sv/grade-attempt.ts") ?? "";
  if (!/if \(isMockItemId\(itemId\)\) return \{ ok: false/.test(ga)) f.push("D10 ACCESS   practice /api/sv/submit does not refuse mock questions");
  // D11
  for (const form of w.forms) {
    const got = form.sections.map((s) => s.minutes).join("/");
    if (got !== MINUTES[form.slug]) f.push(`D11 TIMES    ${form.slug} minutes ${got}, expected ${MINUTES[form.slug]}`);
  }
  const rc = code(runner);
  if (!/seconds:\s*s\.minutes\s*\*\s*60\b/.test(rc)) f.push("D11 TIMES    a part's clock is not its minutes");
  // D12
  if (!/role="timer"/.test(rc)) f.push("D12 CLOCK    the runner shows no countdown (role=\"timer\")");
  if (!/now\s*>=\s*endsAt\)\s*endStep\(\)/.test(rc)) f.push("D12 CLOCK    the part does not end on its own when the clock reaches 0");
  if (!/if \(last\) \{\s*void finish\(\);/.test(rc)) f.push("D12 CLOCK    ending the last part does not submit the mock");
  if ((rc.match(/fetch\("\/api\/sv\/mock\/submit"/g) ?? []).length !== 1 || !/form:\s*form\.slug,\s*answers:\s*answersRef\.current/.test(rc)) f.push("D12 CLOCK    the mock is not posted once with the whole form");
  // D13
  if (!/\{ms\.filter\(\(m\) => m\.correct\)\.length\} of \{ms\.length\}/.test(review)) f.push("D13 RESULT   the review does not show \"x of N\"");
  if (!/areas\.map\(/.test(review)) f.push("D13 RESULT   the review does not show the result per area");
  for (const form of w.forms) if ("passMark" in form) f.push(`D13 RESULT   ${form.slug} states a pass mark`);
  const verdict = /\b(you (have )?passed|you (have )?failed|godkänd|underkänd|pass(ed)? the (mock|test)|needs \d+ correct)\b/i;
  for (const [file, src] of w.sources) if (!src.startsWith("__PACKAGE__ ") && verdict.test(code(src).replace(/not (an official (UHR )?result and )?not a pass or fail/gi, ""))) f.push(`D13 RESULT   ${file.replace(ROOT, ".")} gives a pass/fail verdict or pass mark`);
  // D14
  if (!/gradeProductive\(/.test(rc)) f.push("D14 AI       writing/speaking answers are not sent to the AI grader");
  if (/self-rat|selfScore|RATINGS\b/i.test(rc)) f.push("D14 AI       the mock still asks for a self-rating");
  const shared = w.files.get("src/components/sv/shared.ts") ?? "";
  if (!/fetch\("\/api\/sv\/grade"/.test(shared)) f.push("D14 AI       gradeProductive does not call the existing /api/sv/grade route");
  return f;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));
const world = (): World => ({
  pack: clone(PACK_ITEMS),
  forms: clone(MOCK_FORMS),
  items: new Map(MOCK_FORMS.map((f) => [f.slug, clone(mockItemsOf(f))])),
  missingAudio: new Set(),
  sources: pageSources(),
  next: nextPlayState,
  readSeconds: LISTEN_READ_SECONDS,
  project: toClientItem,
  files: new Map(["src/app/api/sv/mock/submit/route.ts", "src/lib/sv/grade-attempt.ts", "src/components/sv/shared.ts"].map((p) => [p, readFileSync(join(ROOT, p), "utf8")])),
  ids: () => findIdCollisions([...getItems({}), ...MOCK_SEEDS]),
});
const patch = (w: World, tail: string, fn: (s: string) => string) => {
  const hit = fileOf(w, tail);
  if (!hit) throw new Error(`${tail} is not among the page sources`);
  const out = fn(hit[1]);
  if (out === hit[1]) throw new Error(`the fault did not change ${tail}`);
  w.sources.set(hit[0], out);
};
const formItems = (w: World, slug: string) => w.items.get(slug)!;
const firstOf = (w: World, skill: string) => [...w.items.values()].flat().find((i) => i.skill === skill)!;

const FAULTS: Record<string, [string, (w: World) => void]> = {
  count: ["D1", (w) => { formItems(w, "medborgarskapsprovet-a").pop(); }],
  area: ["D1", (w) => { formItems(w, "medborgarskapsprovet-b")[0].part = "Sport"; }],
  "lang-count": ["D1", (w) => { const xs = formItems(w, "sfi-cd-timed"); xs.splice(xs.findIndex((i) => i.skill === "LISTENING"), 1); }],
  options: ["D2", (w) => { formItems(w, "medborgarskapsprovet-a")[0].questions![0].options.pop(); }],
  answer: ["D2", (w) => { firstOf(w, "READING").questions![0].answer = "z"; }],
  balance: ["D3", (w) => { const q = w.pack.find((i) => i.payload.questions[0].answer !== "a")!.payload.questions[0]; q.answer = "a"; }],
  audio: ["D4", (w) => { w.missingAudio.add(firstOf(w, "LISTENING").id); }],
  "audio-url": ["D4", (w) => { w.project = (it) => ({ ...toClientItem(it), audioUrl: it.skill === "LISTENING" ? "/x.mp3" : undefined }); }],
  replay: ["D5", (w) => { w.next = (s, e) => (e === "press" && s === "played" ? "reading" : nextPlayState(s, e)); }],
  "no-reading": ["D5", (w) => { w.next = (s, e) => (e === "press" && s === "ready" ? "starting" : nextPlayState(s, e)); }],
  controls: ["D5", (w) => patch(w, RUNNER, (s) => s.replace("<PlayOnceFragment", "<audio controls src={it.audioUrl} /><PlayOnceFragment"))],
  "live-transcript": ["D5", (w) => patch(w, RUNNER, (s) => s.replace("{it.passage ? <p", "{(it as any).transcript}{it.passage ? <p"))],
  seek: ["D5", (w) => patch(w, PLAYER, (s) => s.replace("a.play()", "a.currentTime = 0; a.play()"))],
  "uhr-wording": ["D6", (w) => patch(w, FORM_PAGE, (s) => s.replace("practice test in the style of the Medborgarskapsprovet (UHR)", "Medborgarskapsprovet test"))],
  "language-line": ["D6", (w) => patch(w, FORM_PAGE, (s) => s.replace("UHR gives no date", "it starts in 2028"))],
  official: ["D6", (w) => patch(w, FORM_PAGE, (s) => s.replace("<h1 className", "<p>The official Medborgarskapsprov</p><h1 className"))],
  "tisus-listening": ["D6", (w) => { w.forms.find((f) => f.exam === "TISUS")!.sections.push({ skill: "LISTENING", labelSv: "Hörförståelse", label: "Listening", minutes: 20 }); }],
  duplicate: ["D7", (w) => { w.pack.push(clone(w.pack[0])); }],
  "practice-title": ["D7", (w) => { w.pack[0].title = [...practiceTitles][0]; }],
  "id-collision": ["D7", (w) => { w.ids = () => ["\"x\" and \"y\" both hash to 0 (injected)"]; }],
  tts: ["D8", (w) => patch(w, RUNNER, (s) => s + "\nwindow.speechSynthesis.speak(u);")],
  "tts-player": ["D8", (w) => patch(w, RUNNER, (s) => s.replace('import { PlayOnceFragment } from "./PlayOnceFragment";', 'import { PlayOnceFragment } from "./PlayOnceFragment";\nimport { TtsAudio } from "./TtsAudio";'))],
  leak: ["D9", (w) => { w.project = (it) => ({ ...toClientItem(it), questions: it.questions }); }],
  "leak-transcript": ["D9", (w) => { w.project = (it) => ({ ...toClientItem(it), transcript: it.transcript }); }],
  access: ["D10", (w) => { w.files.set("src/app/api/sv/mock/submit/route.ts", (w.files.get("src/app/api/sv/mock/submit/route.ts") ?? "").replace("hasPaidAccess(user)", "true")); }],
  "practice-door": ["D10", (w) => { w.files.set("src/lib/sv/grade-attempt.ts", (w.files.get("src/lib/sv/grade-attempt.ts") ?? "").replace("if (isMockItemId(itemId)) return", "if (false) return")); }],
  minutes: ["D11", (w) => { w.forms[0].sections[0].minutes = 60; }],
  "part-clock": ["D11", (w) => patch(w, RUNNER, (s) => s.replace("seconds: s.minutes * 60", "seconds: 600"))],
  "no-timer": ["D12", (w) => patch(w, RUNNER, (s) => s.replace('role="timer"', 'role="status"'))],
  "no-auto-end": ["D12", (w) => patch(w, RUNNER, (s) => s.replace("now >= endsAt) endStep()", "now >= endsAt) setNow(0)"))],
  "no-auto-submit": ["D12", (w) => patch(w, RUNNER, (s) => s.replace("if (last) {\n      void finish();", "if (last) {\n      setPhase(\"intro\");"))],
  "per-item-post": ["D12", (w) => patch(w, RUNNER, (s) => s.replace("body: JSON.stringify({ form: form.slug, answers: answersRef.current })", "body: JSON.stringify({ itemId: items[0].id })"))],
  "pass-mark": ["D13", (w) => { (w.forms[0] as MockFormMeta & { passMark?: number }).passMark = 42; }],
  verdict: ["D13", (w) => patch(w, RUNNER, (s) => s.replace("your raw results</p>", "your raw results</p><p>{marks.length > 40 ? \"You passed\" : \"You failed\"}</p>"))],
  "no-areas": ["D13", (w) => patch(w, RUNNER, (s) => s.replace("{areas.map(", "{[].map("))],
  "self-rating": ["D14", (w) => patch(w, RUNNER, (s) => s.replace("const r = await gradeProductive({", "const r = await selfRate({ selfScore: 1,"))],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
if (!red) {
  const fails = check(world());
  const perForm = MOCK_FORMS.map((f) => `${f.slug} ${mockItemsOf(f).length}`).join(" · ");
  const clips = MOCK_FORMS.flatMap((f) => mockItemsOf(f)).filter((i) => i.skill === "LISTENING").length;
  console.log(`\n=== RR-444 mock gate — ${PACK_ITEMS.length} pack questions · forms: ${perForm} · ${clips} listening tasks in mocks · ${pageSources().size} page modules ===`);
  if (fails.length) { for (const x of fails.slice(0, 40)) console.error(`  ✗ ${x}`); console.error(`\n✗ ${fails.length} failure(s)`); process.exit(1); }
  console.log("✓ D1 counts · D2 options · D3 balance · D4 audio · D5 plays once · D6 wording · D7 unique · D8 no TTS · D9 no leak · D10 access · D11 times · D12 countdown + auto-submit · D13 raw result · D14 AI grading");
  process.exit(0);
}
const names = red === "all" ? Object.keys(FAULTS) : [red];
let missed = 0;
for (const n of names) {
  if (!FAULTS[n]) { console.error(`unknown fault ${n}; known: ${Object.keys(FAULTS).join(", ")}`); process.exit(2); }
  const [rule, inject] = FAULTS[n];
  const w = world();
  inject(w);
  const hit = check(w).filter((x) => x.startsWith(rule + " "));
  if (hit.length) console.log(`RED   --red=${n.padEnd(16)} → ${hit[0]}`);
  else { missed++; console.error(`GREEN --red=${n} — NOT caught by ${rule} (the gate is blind to this fault)`); }
}
if (missed) { console.error(`\n✗ ${missed} injected fault(s) were not caught`); process.exit(1); }
console.log(`\n✓ all ${names.length} injected fault(s) turned the gate RED by their own rule`);
