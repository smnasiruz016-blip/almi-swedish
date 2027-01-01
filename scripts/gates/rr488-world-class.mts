// RR-488 gate. Reads what production serves: the packs through lib/sv/pack-2026.ts, public/audio/sv/pack2026,
// lib/sv/pack-clock.ts, lib/sv/exam-facts.ts and the page sources.
//
//   npx tsx scripts/gates/rr488-world-class.mts             GREEN on the real sources, or exit 1
//   npx tsx scripts/gates/rr488-world-class.mts --red=all   inject each fault in memory; exit 0 only if EVERY fault is
//                                                           caught by ITS OWN rule
//
//  G1  SHAPE     4 SFI D tests (12 reading, 15+ listening questions, 4 texts, 4 talks), 5 society mocks (60 in 90 min, every
//                chapter, no question twice), 2 Tisus tests (50/25/150 min, 20 + 15 questions), 13 chapter sets
//  G2  KEYS      the key is an option or an accepted answer; every reason is there; society questions cite the living UHR book
//                and a page; reading and listening evidence stands in its text or transcript
//  G3  AUDIO     every sound is a real mp3 (over 3 KB); only the two Swedish voices
//  G5  NO LEAK   what the page receives holds no key, accepted answer, reason, transcript, source or model
//  G6  MARKS     all right = full score, blank = 0, short answers are judged fairly, the guide line is 42 of 60
//  G7  MODELS    every open task has its model (or says why not), in the word band, and the server knows the task
//  G8  CLOCK     the countdown standard; recordings play twice in a row with no controls
//  G9  CLAIMS    the retired claims are nowhere in src; the approved sentences are on their pages
//  G10 FACTS     media figures are called media figures; the deadline is not called a law; official links only
//  G11 ROWS      one database row per question and task, unique ids, none equal to a served item
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import * as pack from "../../src/lib/sv/pack-2026";
import * as clock from "../../src/lib/sv/pack-clock";
import * as facts from "../../src/lib/sv/exam-facts";
import { getItems } from "../../src/lib/sv/items";
import { countWords } from "../../src/lib/sv/length";
import type { PackMockClient } from "../../src/lib/sv/pack-shared";

const ROOT = join(import.meta.dirname, "..", "..");
const J = (f: string) => JSON.parse(readFileSync(join(ROOT, "src/data/pack2026", f), "utf8"));
function walk(dir: string, out: string[] = []): string[] {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(n)) out.push(relative(ROOT, p).replace(/\\/g, "/"));
  }
  return out;
}

const BANNED: [RegExp, string][] = [
  [/≈\s?C1/, "Stockholm University states no level for Tisus"],
  [/(has )?(not published|published no) (a )?pass mark/i, "UHR shows the pass mark to each candidate"],
  [/by law|the law:|planned by October 2027/i, "no law sets a date for the language test"],
  [/(October|autumn|oktober|hösten) (2027|2028)/i, "a date for the language test: UHR gives none"],
  [/language[- ]test[^.]{0,90}\b20(2[7-9]|3\d)\b|\b20(2[7-9]|3\d)\b[^.]{0,60}language[- ]test/i, "a year for the language test: UHR gives none"],
  [/autumn 2029/i, "a date known only from the media"],
  [/(?<!“|General )Swedish B1–B2/, "there is no exam called Swedish B1–B2"],
  [/first sitting[^.]{0,40}\bis a pilot/i, "the first sitting is over"],
  [/guaranteed (pass|to pass)|official AlmiSwedish/i, "nobody can promise a pass"],
];
const MUST: [string, RegExp, string][] = [
  ["src/app/page.tsx", /\$\{PACK_LINE\}/, "the true mock counts on the home page"],
  ["src/app/page.tsx", /<HeroAccountLink \/>/, "the link that follows sign-in"],
  ["src/app/page.tsx", /id="sfi-d"[\s\S]*packGroup\("sfid"\)/, "the SFI course D section on the home page"],
  ["src/app/page.tsx", /\$\{PASS_MARK\} \$\{NEXT_TEST\} \$\{FEE\}/, "the pass mark, next test and fee answer"],
  ["src/app/page.tsx", /\$\{LANGUAGE_TEST\} \$\{LANGUAGE_NOW\} \$\{SWEDEX\}/, "the language test and Swedex answer"],
  ["src/app/page.tsx", /\$\{SOCIETY_PROOFS\}[\s\S]*SWEDISH_PROOFS/, "the accepted proofs"],
  ["src/app/pricing/page.tsx", /\$\{PACK_LINE\}/, "the true mock counts on the pricing page"],
  ["src/app/exams/page.tsx", /\{TISUS_IS\}[\s\S]*\{GENERAL_SWEDISH\}[\s\S]*\{SWEDEX\}/, "Tisus, general practice and Swedex on the exam hub"],
  ["src/app/requirements/sweden/medborgarskapsprov/page.tsx", /v: PASS_MARK[\s\S]*v: NEXT_TEST[\s\S]*v: FEE[\s\S]*SWEDISH_PROOFS\.map/, "the facts on the citizenship page"],
  ["src/app/requirements/sweden/citizenship-checker/page.tsx", /<CitizenshipChecker \/>[\s\S]*SWEDISH_PROOFS\.map[\s\S]*SOCIETY_PROOFS[\s\S]*LANGUAGE_TEST/, "the checker, the proofs and the status box"],
  ["src/app/sitemap.ts", /citizenship-checker[\s\S]*PACK_MOCKS/, "the new pages in the sitemap"],
  ["src/app/api/sv/pack/submit/route.ts", /if \(!hasPaidAccess\(user\)\)[\s\S]*gradePack\(/, "the paid check before any marking"],
  ["src/app/api/sv/grade/route.ts", /packTaskById\([\s\S]*seed\.prompt/, "that a mock task is judged on the server's own prompt"],
  ["src/app/mock/full/[slug]/page.tsx", /!hasPaidAccess\(user\) \?[\s\S]*<PackMockRunner mock=\{m\}/, "the paid check on the mock page"],
  ["src/lib/sv/grade-attempt.ts", /if \(isPackId\(itemId\)\) return \{ ok: false/, "that practice cannot reveal a mock key"],
  ["src/components/sv/PackMockRunner.tsx", /Practice estimate · not an official result/, "the estimate label on the result"],
  ["src/components/sv/PackMockRunner.tsx", /the recording stays on this device/, "where the recording goes"],
  ["src/components/sv/PackMockRunner.tsx", /sends the sound to its own speech service/, "where dictation sends the sound"],
];

interface World { pack: typeof pack; clock: typeof clock; facts: typeof facts; files: Map<string, string>; size: (p: string) => number }
const real = (): World => ({
  pack, clock, facts,
  files: new Map(walk(join(ROOT, "src")).map((p) => [p, readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n")])),
  size: (p) => { try { return statSync(join(ROOT, p)).size; } catch { return 0; } },
});
const flat = (s: string) => s.toLowerCase().replace(/[«»"“”'’.,;:!?…()\s–—-]+/g, " ").trim();
const served: string[] = getItems().map((i) => flat(`${i.prompt} ${JSON.stringify(i.payload)}`));
// evidence is checked against the owner's files, not against what the module made of them
const texts = new Map<string, string>();
for (const t of J("sfid.json").tests) { for (const x of t.lasa) for (const q of x.items) texts.set(q.id, `${x.title} ${x.text}`); for (const x of t.hora) for (const q of x.items) texts.set(q.id, x.turns.map((l: { text: string }) => l.text).join(" ")); }
for (const t of J("tisus.json").sets) { for (const x of t.reading.general.texts) for (const q of x.items) texts.set(q.id, `${x.title} ${x.text}`); for (const q of t.reading.scanning.items) texts.set(q.id, `${t.reading.scanning.title} ${t.reading.scanning.text}`); }

function check(w: World): string[] {
  const out: string[] = [], bad = (s: string) => out.push(s), P = w.pack;
  const by = (g: string) => P.PACK_MOCKS.filter((m) => m.page.group === g);
  /* G1 */
  const counts = [by("sfid"), by("civics"), by("tisus"), by("chapter")].map((x) => x.length).join();
  if (counts !== "4,5,2,13") bad(`G1 SHAPE ${counts} mocks, not 4,5,2,13`);
  const items = (m: pack.PackMock, i: number) => m.page.sections[i].parts.reduce((n, p) => n + ("items" in p ? p.items.length : 0), 0);
  const used = new Map<string, number>();
  for (const m of by("civics")) {
    if (items(m, 0) !== 60 || m.page.sections[0].minutes !== 90) bad(`G1 SHAPE ${m.page.slug}: ${items(m, 0)} questions in ${m.page.sections[0].minutes} minutes`);
    if (new Set([...m.keys.values()].map((k) => k.part)).size !== 13) bad(`G1 SHAPE ${m.page.slug}: not every chapter`);
    for (const id of m.keys.keys()) used.set(id, (used.get(id) ?? 0) + 1);
  }
  if (used.size !== 300 || [...used.values()].some((n) => n !== 1)) bad(`G1 SHAPE ${used.size} different questions in the society mocks, or one comes back`);
  if (by("chapter").reduce((n, m) => n + m.keys.size, 0) !== 300) bad("G1 SHAPE the chapter sets do not hold the 300 questions");
  for (const m of by("sfid")) {
    const [l, h, s, t] = m.page.sections;
    const talks = t?.parts[0]?.kind === "speak" ? t.parts[0].tasks.length : 0;
    if (m.page.sections.map((x) => x.code).join() !== "LASA,HORA,SKRIVA,TALA" || l.parts.filter((p) => p.kind === "text").length !== 4 || items(m, 0) < 12 || h.parts.filter((p) => p.kind === "listen").length !== 5 || items(m, 1) < 15 || s.parts.length !== 4 || talks !== 4) bad(`G1 SHAPE ${m.page.slug}: a part is not complete`);
  }
  for (const m of by("tisus")) if (m.page.sections.map((s) => s.minutes).join() !== "50,25,150,15" || items(m, 0) !== 20 || items(m, 1) !== 15) bad(`G1 SHAPE ${m.page.slug}: ${m.page.sections.map((s) => s.minutes).join()} minutes, ${items(m, 0)} + ${items(m, 1)} questions`);

  const letters: Record<string, number> = {};
  for (const m of P.PACK_MOCKS) {
    const page = P.toClientPack(m), json = JSON.stringify(page), slug = page.slug, blank = P.gradePack(m, {}), society = page.group === "civics" || page.group === "chapter";
    if (!page.label || !/not an official test|not a test/.test(page.label)) bad(`G9 CLAIMS ${slug}: not labelled as our own practice`);
    /* G2 */
    for (const [id, k] of m.keys) {
      if (k.accepted ? !k.accepted.includes(k.answer) : !k.options.some((o) => o.id === k.answer)) bad(`G2 KEYS ${id}: the key ${k.answer} is not an option`);
      if (new Set(k.options.map((o) => flat(o.text))).size !== k.options.length) bad(`G2 KEYS ${id}: two options are the same`);
      if (!k.reason.trim()) bad(`G2 KEYS ${id}: no reason`);
      if (society) {
        const hosts = /^https:\/\/([a-z0-9-]+\.)*(uhr|riksdagen|regeringen|migrationsverket|scb|skatteverket|government|si|sweden|domstol|val|folkhalsomyndigheten|forsakringskassan|krisinformation|1177|polisen|kungahuset|svenskakyrkan|socialstyrelsen|arbetsformedlingen|skolverket|do|ombudsman|sametinget|europa|naturvardsverket|raa|msb|mcf|forsvarsmakten|av|isof|minoritet|mucf|jamstalldhetsmyndigheten)\.(se|eu|int|org)\//;
        if (!hosts.test(k.source?.url ?? "")) bad(`G2 KEYS ${id}: no official source (${k.source?.url})`);
        if (/sverige-i-fokus\.pdf/.test(k.source?.url ?? "")) bad(`G2 KEYS ${id}: the source is the book address that no longer exists`);
        if (/sverige-i-fokus_\.pdf/.test(k.source?.url ?? "") && !/\d/.test(k.source?.page ?? "")) bad(`G2 KEYS ${id}: no page number`);
      } else {
        const src = flat(texts.get(id) ?? "");
        if (!src || !k.evidence?.split(/\s*(?:…|\.\.\.|\[…\]| \/ )\s*/).every((x) => src.includes(flat(x)))) bad(`G2 KEYS ${id}: the evidence is not in its text`);
      }
      if (page.group === "civics") letters[k.answer] = (letters[k.answer] ?? 0) + 1;
    }
    /* G5 */
    const secrets = [...blank.marks.flatMap((x) => [x.reason, x.evidence ?? ""]), ...Object.values(blank.transcripts).flat().map((l) => l.text), ...Object.values(blank.models).flatMap((x) => [...x.texts.map((t) => t.text), ...x.lines.map((l) => l.text)])].filter((s) => s.length > 24);
    const readable = flat(page.sections.flatMap((s) => s.parts.flatMap((p) => (p.kind === "text" ? [p.body] : p.kind === "quiz" ? p.items.map((q) => `${q.stem} ${q.options.map((o) => o.text).join(" ")}`) : p.kind === "short" ? p.items.map((q) => q.stem) : []))).join(" "));
    for (const s of secrets) if (json.includes(JSON.stringify(s).slice(1, -1)) && !readable.includes(flat(s))) { bad(`G5 NO LEAK ${slug}: the page holds "${s.slice(0, 50)}"`); break; }
    if (/"(key|answer|accepted|reason|evidence|source|transcript|transcripts|models|model)"/.test(json)) bad(`G5 NO LEAK ${slug}: the page holds a key field`);
    /* G6 */
    const all = P.gradePack(m, Object.fromEntries([...m.keys].map(([id, k]) => [id, k.answer])));
    if (all.score?.right !== m.keys.size || all.score.of !== m.keys.size || all.marks.some((x) => !x.ok)) bad(`G6 MARKS ${slug}: all right gives ${all.score?.right} of ${all.score?.of}, not ${m.keys.size}`);
    if (blank.score?.right !== 0 || blank.marks.some((x) => x.ok)) bad(`G6 MARKS ${slug}: a blank mock gets points`);
    if ((page.group === "civics") !== (blank.guide?.need === 42) || (blank.guide && !/practice guide line\. It is not an official pass mark/.test(blank.guide.text))) bad(`G6 MARKS ${slug}: the guide line is not 42 of 60 with its label`);
    for (const p of all.score?.parts ?? []) if (p.href && !P.packBySlug(p.href.split("/").pop()!)) bad(`G6 MARKS ${slug}: ${p.href} does not exist`);
    /* G7 */
    for (const p of page.sections.flatMap((s) => s.parts)) {
      for (const id of p.kind === "write" ? [p.id] : p.kind === "speak" ? p.tasks.map((t) => t.id) : []) {
        const md = blank.models[id];
        if (!md || (!md.texts.length && !md.lines.length && !/no model answer/.test(md.note ?? ""))) bad(`G7 MODELS ${id}: no model answer`);
        if (!md?.points.length) bad(`G7 MODELS ${id}: no marking points`);
        if (!P.packTaskById(id)) bad(`G7 MODELS ${id}: the grader does not know this task`);
        if (p.kind === "write") for (const t of md?.texts ?? []) { const n = countWords(t.text); if (n < p.min || n > p.max) bad(`G7 MODELS ${id}: "${t.title}" has ${n} words, the band is ${p.min}–${p.max}`); }
      }
    }
    if (page.group === "tisus" && !Object.values(blank.models).some((x) => /does not state a level/.test(x.note ?? ""))) bad(`G9 CLAIMS ${slug}: C1 is not called our own label`);
  }
  for (const [a, g, want] of [[["1 200 kronor"], "1 200 kr", true], [["12–16"], "12-16", true], [["måndag"], " Måndag. ", true], [["måndag"], "tisdag", false], [["måndag"], "", false]] as const) if (P.shortAnswerOk([...a], g) !== want) bad(`G6 MARKS the short answer "${g}" is ${want ? "refused" : "accepted"} for "${a[0]}"`);
  const all = Object.values(letters).reduce((a, b) => a + b, 0);
  for (const [l, n] of Object.entries(letters)) if (n / all > 0.35) bad(`G2 KEYS ${l} is the key of ${n} of ${all} questions`);
  /* G3 */
  const clips = P.packClips();
  for (const [id, ls] of clips) {
    if (w.size(`public/audio/sv/pack2026/${id}.mp3`) < 3072) bad(`G3 AUDIO ${id}.mp3 is missing or empty`);
    if (ls.some((l) => l.voice !== pack.FEMALE && l.voice !== pack.MALE)) bad(`G3 AUDIO ${id} has another voice`);
  }
  for (const u of new Set(JSON.stringify(P.PACK_MOCKS.map((m) => [m.page, m.models])).match(/\/audio\/sv\/pack2026\/[^"\\]+/g) ?? [])) if (!clips.has(u.replace(/^.*\/|\.mp3$/g, ""))) bad(`G3 AUDIO ${u} is not in the audio list`);
  /* G8 */
  const C = w.clock, t0 = 1_760_000_000_000, d = C.newDeadline(t0, 60), st = C.parseStored(JSON.stringify({ deadline: d, answers: { a: "1" } }));
  if (d !== t0 + 3_600_000 || st?.deadline !== d || st.answers.a !== "1" || C.phaseOnLoad(st, t0 + 1) !== "running") bad("G8 CLOCK the deadline does not survive a reload");
  if (C.phaseOnLoad(st, d) !== "expired-away") bad("G8 CLOCK a part that ran out during an absence is not asked about");
  if (!C.hasUnfinished([st, null])) bad("G8 CLOCK an unfinished attempt is not asked about");
  const run = w.files.get("src/components/sv/PackMockRunner.tsx") ?? "";
  for (const x of ["{RESUME_MOCK}", "{START_NEW_MOCK}", "{SUBMIT_WHAT_I_HAD}", "{START_AGAIN}", "{TIME_UP_COPY}", "{AWAY_COPY}", "phaseOnLoad(", "hasUnfinished(", `ph === "expired-away" ? "away"`]) if (!run.includes(x)) bad(`G8 CLOCK the runner does not use ${x}`);
  const twice = run.slice(run.indexOf("function TwiceInARow"), run.indexOf("/* ── speaking"));
  if (!/round\.current >= PLAYS_IN_A_ROW/.test(twice) || !/PLAYS_IN_A_ROW = 2;/.test(w.files.get("src/lib/sv/pack-shared.ts") ?? "") || /controls/.test(twice.replace(/no controls/g, ""))) bad("G8 CLOCK a recording does not play twice in a row, or it can be steered");
  /* G9 */
  const own = "src/lib/sv/exam-facts.ts";
  for (const [p, s] of w.files) for (const [re, what] of BANNED) { const m = re.exec(s); if (m && p !== own) bad(`G9 CLAIMS ${p}: ${what} ("${m[0]}")`); }
  for (const [p, re, what] of MUST) if (!re.test(w.files.get(p) ?? "")) bad(`G9 CLAIMS ${p}: missing ${what}`);
  if (/Already have an account/.test(w.files.get("src/app/page.tsx") ?? "")) bad("G9 CLAIMS the home page has a fixed Log in line");
  /* G10 */
  const X = w.facts;
  if (!/Sveriges Radio and The Local reported that 28 of the 40/.test(X.PASS_MARK)) bad("G10 FACTS 28 of 40 is not called a media figure");
  if (!/at a later time and gives no date/.test(X.LANGUAGE_TEST) || /\b20(2[7-9]|3\d)\b/.test(X.LANGUAGE_TEST + X.LANGUAGE_NOW)) bad("G10 FACTS the language test gets a date that UHR does not give");
  if (!/next civics test, which is planned for April–May 2027/.test(X.NEXT_TEST)) bad("G10 FACTS the 2027 date is not tied to the civics test");
  if (!/SEK 2,000 applies to tests held from 2027/.test(X.FEE)) bad("G10 FACTS the fee from 2027 is missing");
  if (!/from 31 December 2026/.test(X.SWEDEX)) bad("G10 FACTS the end of Swedex is missing");
  if (!/does not state a CEFR level/.test(X.TISUS_IS) || !/no official exam/.test(X.GENERAL_SWEDISH)) bad("G10 FACTS Tisus or general practice is given a status it does not have");
  if (X.SWEDISH_PROOFS.length !== 5 || !X.SWEDISH_PROOFS.some((p) => /course D/.test(p)) || !X.SWEDISH_PROOFS.some((p) => /Tisus/.test(p))) bad("G10 FACTS an accepted proof is missing");
  if (X.RESIDENCE_YEARS.find((r) => r.id === "main")?.years !== 8) bad("G10 FACTS the main rule is not eight years");
  for (const [k, u] of Object.entries(X.SRC)) if (k !== "radio" && !/^https:\/\/(www\.uhr\.se|www\.migrationsverket\.se|data\.riksdagen\.se|www\.folkuniversitetet\.se|www\.su\.se)\//.test(u)) bad(`G10 FACTS ${k} is not an official link`);
  /* G11 */
  const rows = P.packRows(), ids = new Set(rows.map((r) => r.id)), old = new Set(getItems().map((i) => String((i as { id?: string }).id)));
  if (ids.size !== rows.length) bad(`G11 ROWS ${rows.length} rows, ${ids.size} ids`);
  for (const id of ids) if (old.has(id)) bad(`G11 ROWS ${id} is already the id of a served item`);
  for (const m of P.PACK_MOCKS) for (const id of [...m.keys.keys(), ...Object.keys(m.models)]) if (!ids.has(id)) bad(`G11 ROWS ${id} has no row`);
  for (const r of rows) { const t = flat(r.prompt); if (t.split(" ").length > 8 && served.some((s) => s.includes(t))) bad(`G11 ROWS ${r.id} repeats an item that is already served`); }
  const stems = rows.filter((r) => r.taskType === "MCQ_SINGLE").map((r) => flat(`${r.prompt} ${JSON.stringify((r.payload as { options: string[] }).options)}`));
  if (new Set(stems).size !== stems.length) bad("G11 ROWS two questions are the same");
  return out;
}

const file = (p: string, f: (s: string) => string) => (w: World): World => { const a = w.files.get(p)!, b = f(a); if (a === b) throw new Error(`the fault changed nothing in ${p}`); return { ...w, files: new Map(w.files).set(p, b) }; };
const withPack = (o: Partial<typeof pack>) => (w: World): World => ({ ...w, pack: { ...w.pack, ...o } });
const withFacts = (o: object) => (w: World): World => ({ ...w, facts: { ...w.facts, ...o } as typeof facts });
const edit = (slug: string, f: (m: pack.PackMock) => void) => withPack({ PACK_MOCKS: pack.PACK_MOCKS.map((m) => { if (m.page.slug !== slug) return m; const c = structuredClone(m); f(c); return c; }) });
const client = (f: (m: PackMockClient) => void) => withPack({ toClientPack: (m) => { const c = structuredClone(pack.toClientPack(m)); f(c); return c; } });
const first = (m: pack.PackMock) => [...m.keys.values()][0];
const civ = "samhallskunskap-2026-1", HOME = "src/app/page.tsx";
const FAULTS: [string, string, (w: World) => World][] = [
  ["one SFI test is missing", "G1", withPack({ PACK_MOCKS: pack.PACK_MOCKS.filter((m) => m.page.slug !== "sfi-d-4") })],
  ["a society mock lasts 60 minutes", "G1", edit(civ, (m) => { m.page.sections[0].minutes = 60; })],
  ["a society question is lost", "G1", edit(civ, (m) => { m.keys.delete([...m.keys.keys()][0]); })],
  ["the Tisus text gets 100 minutes", "G1", edit("tisus-2026-1", (m) => { m.page.sections[2].minutes = 100; })],
  ["an SFI test has no speaking", "G1", edit("sfi-d-1", (m) => { m.page.sections.pop(); })],
  ["a key is not an option", "G2", edit("sfi-d-1", (m) => { first(m).answer = "D"; })],
  ["a society question has no source", "G2", edit(civ, (m) => { first(m).source = null; })],
  ["a society question cites the dead book address", "G2", edit(civ, (m) => { first(m).source!.url = pack.BOOK.replace("fokus_", "fokus"); })],
  ["evidence is not in its text", "G2", edit("tisus-2026-1", (m) => { first(m).evidence = "det här står inte i texten"; })],
  ["a sound is missing", "G3", (w) => ({ ...w, size: (p) => (p.endsWith(`${[...pack.packClips().keys()][0]}.mp3`) ? 0 : w.size(p)) })],
  ["the page holds the accepted answers", "G5", client((m) => { (m as unknown as { accepted: string }).accepted = "A"; })],
  ["the page holds a transcript line", "G5", client((m) => { const l = Object.values(pack.packBySlug(m.slug)!.transcripts).flat().find((x) => x.text.length > 24); if (l) m.lead += l.text; })],
  ["a blank mock gets a point", "G6", withPack({ gradePack: (m, a) => { const r = pack.gradePack(m, a); return { ...r, score: r.score && { ...r.score, right: Math.max(1, r.score.right) } }; } })],
  ["the guide line is called official", "G6", withPack({ gradePack: (m, a) => { const r = pack.gradePack(m, a); return { ...r, guide: r.guide && { need: 42, text: "The official pass mark is 42 of 60." } }; } })],
  ["every short answer is accepted", "G6", withPack({ shortAnswerOk: () => true })],
  ["a model answer is gone", "G7", withPack({ gradePack: (m, a) => { const r = structuredClone(pack.gradePack(m, a)); delete r.models[Object.keys(r.models)[0]]; return r; } })],
  ["the Tisus band is 200–300 words", "G7", client((m) => { for (const s of m.sections) for (const p of s.parts) if (p.kind === "write" && p.max === 450) { p.min = 200; p.max = 300; } })],
  ["the grader does not know a task", "G7", withPack({ packTaskById: () => undefined })],
  ["a part that ran out during an absence just continues", "G8", (w) => ({ ...w, clock: { ...w.clock, phaseOnLoad: () => "running" } })],
  ["a recording plays once", "G8", file("src/lib/sv/pack-shared.ts", (s) => s.replace("PLAYS_IN_A_ROW = 2;", "PLAYS_IN_A_ROW = 1;"))],
  ["≈C1 is back", "G9", file("src/app/study-in-sweden/page.tsx", (s) => s.replace("and Tisus, run by", "and Tisus (≈C1), run by"))],
  ["UHR has published no pass mark again", "G9", file(HOME, (s) => s.replace("a: `${PASS_MARK} ${NEXT_TEST} ${FEE}`", "a: `UHR has not published a pass mark. ${PASS_MARK} ${NEXT_TEST} ${FEE}`"))],
  ["the deadline is a law again", "G9", file("src/app/exams/page.tsx", (s) => s.replace("{SWEDEX}", "{SWEDEX} By law by 1 October 2027."))],
  ["Swedish B1–B2 is an exam again", "G9", file("src/lib/sv/registry.ts", (s) => s.replace(`"General Swedish practice (B1–B2)"`, `"The Swedish B1–B2"`))],
  ["the SFI D section is gone", "G9", file(HOME, (s) => s.replace(`id="sfi-d"`, ""))],
  ["the home page says Log in to everyone", "G9", file(HOME, (s) => s.replace("<HeroAccountLink />", `<Link href="/login">Already have an account? Log in</Link>`))],
  ["marking before the paid check", "G9", file("src/app/api/sv/pack/submit/route.ts", (s) => s.replace("if (!hasPaidAccess(user))", "if (false)"))],
  ["practice reveals a mock key", "G9", file("src/lib/sv/grade-attempt.ts", (s) => s.replace("if (isPackId(itemId))", "if (false)"))],
  ["an SFI test loses its label", "G9", client((m) => { if (m.group === "sfid") m.label = null; })],
  ["28 of 40 is stated as official", "G10", withFacts({ PASS_MARK: "You need 28 of 40 to pass." })],
  ["the language test is fixed", "G10", withFacts({ LANGUAGE_TEST: "The language test starts on 1 October 2027." })],
  ["the language test gets a year on a page", "G9", file("src/app/mock/[form]/page.tsx", (s) => s.replace("UHR gives no date.", "the language test starts in 2028."))],
  ["the old deadline is back on a page", "G9", file("src/app/exams/page.tsx", (s) => s.replace("{SWEDEX}", "{SWEDEX} It must be held by 1 October 2027."))],
  ["the 2027 date is given to any test", "G10", withFacts({ NEXT_TEST: "The next test is planned for April–May 2027." })],
  ["SFI D is not an accepted proof", "G10", withFacts({ SWEDISH_PROOFS: facts.SWEDISH_PROOFS.filter((p) => !/course D/.test(p)) })],
  ["two tasks share an id", "G11", withPack({ packRows: () => [...pack.packRows(), pack.packRows()[0]] })],
];

const world = real();
if (process.argv.includes("--red=all")) {
  const base = new Set(check(world));
  let missed = 0;
  for (const [name, rule, f] of FAULTS) {
    const hit = check(f(world)).filter((x) => !base.has(x)).find((x) => x.startsWith(`${rule} `));
    console.log(hit ? `RED   ${name} → ${hit.slice(0, 150)}` : `✗ NOT CAUGHT BY ${rule}: ${name}`);
    if (!hit) missed++;
  }
  console.log(missed ? `✗ ${missed} of ${FAULTS.length} faults were not caught` : `✓ all ${FAULTS.length} faults turned the gate RED by their own rule`);
  process.exit(missed ? 1 : 0);
}
const bad = check(world);
for (const x of bad.filter((x, i) => i < 40 || !x.startsWith("G3"))) console.error(`✗ ${x}`);
console.log(bad.length ? `RR-488 gate: RED (${bad.length})` : `RR-488 gate: GREEN · ${pack.PACK_LINE} · ${pack.PACK_COUNTS.chapters} chapter sets · ${pack.packClips().size} sounds · ${pack.packRows().length} rows · compared with ${served.length} served items`);
process.exit(bad.length ? 1 : 0);
