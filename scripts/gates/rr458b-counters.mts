// RR-458b gate (AlmiSwedish, 18 Dec 2026): the writing counters follow the official exam unit, and the AI feedback
// floor counts real words on all three sides.
//
//   C1 RULE     countWords() follows the Goethe #38 rule: a word is a whitespace-separated piece containing a letter or
//               a digit, so a lone dash, dot or bullet is not a word
//   C2 UNIT     every exam with writing tasks in the bank has ONE target in WRITING_TARGETS (src/lib/sv/length.ts) with a
//               unit, an official source (or "none") and a date read; word targets are plausible word ranges; Tisus is
//               "about 400 words" (Stockholms universitet); the SFI and B1–B2 bands match the items' own bands; no
//               speaking task carries a writing band; Medborgarskapsprovet (no writing part) has no target
//   C3 SCREENS  the practice composer and the mock runner take the target from writingTarget(), count with countIn() in
//               the target's unit, and label the count and the target with that unit; neither reads the raw item
//               charBand nor says "characters" next to a band
//   C4 FLOOR    the 20-character AI floor counts real words only (gradableLength + MIN_GRADE_CHARS) on the server route,
//               the composer and the mock runner; no raw text.length / response.length against 20
//   C5 INLINE   no file under src counts words by itself (split on whitespace / match(/\S+/g) with a length): only
//               src/lib/sv/length.ts does
//
//   npx tsx scripts/gates/rr458b-counters.mts              → GREEN or RED with the rule that failed
//   npx tsx scripts/gates/rr458b-counters.mts --red=all    → each injected fault must turn the gate RED by its own rule
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { MIN_GRADE_CHARS, WRITING_TARGETS, countWords, gradableLength, type WritingTarget } from "../../src/lib/sv/length";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const rd = (p: string) => readFileSync(join(ROOT, p), "utf8").replace(/\r\n/g, "\n");
const COMPOSER = "src/components/sv/ProductiveComposer.tsx";
const MOCK = "src/components/sv/MockFormRunner.tsx";
const ROUTE = "src/app/api/sv/grade/route.ts";
const SHOW = [COMPOSER, MOCK];
const FLOOR = [ROUTE, COMPOSER, MOCK];
const LENGTH = "src/lib/sv/length.ts";
const TISUS_URL = "https://www.su.se/enheter/tisus---test-i-svenska-for-universitets--och-hogskolestudier/om-tisus/skriftlig-fardighet";

interface Item { title: string; exam: string; skill: string; taskType: string; payload?: { charBand?: { min: number; max: number } } }
interface World {
  files: Map<string, string>; items: Item[]; targets: Record<string, WritingTarget | undefined>;
  count: (s: string) => number; floor: (s: string) => number; min: number;
}

function load(): World {
  const files = new Map<string, string>();
  const walk = (d: string) => {
    for (const n of readdirSync(join(ROOT, d))) {
      const p = `${d}/${n}`;
      if (statSync(join(ROOT, p)).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(n)) files.set(relative(ROOT, join(ROOT, p)).replace(/\\/g, "/"), rd(p));
    }
  };
  walk("src");
  const items: Item[] = [];
  for (const f of readdirSync(join(ROOT, "src/data/items")).filter((f) => f.endsWith(".json"))) {
    const j = JSON.parse(rd(`src/data/items/${f}`));
    items.push(...((Array.isArray(j) ? j : j.items ?? []) as Item[]));
  }
  const targets: Record<string, WritingTarget | undefined> = {};
  for (const [k, v] of Object.entries(WRITING_TARGETS)) targets[k] = v ? { ...v } : v;
  return { files, items, targets, count: countWords, floor: gradableLength, min: MIN_GRADE_CHARS };
}

const code = (s: string) => s.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

function check(w: World): [string, string][] {
  const bad: [string, string][] = [];
  // C1 — the word rule
  const cases: [string, number][] = [["", 0], ["   ", 0], ["Jag tycker", 2], ["Jag  tycker,\natt det är bra.", 6],
    ["Jag bor i Malmö — det är bra.", 7], ["— – - … • *", 0], ["Jag - du", 2], ["e-post och 12 kr.", 4], ["1) Hej", 2], ["Åsa är 30 år.", 4]];
  for (const [t, n] of cases) if (w.count(t) !== n) bad.push(["C1", `countWords(${JSON.stringify(t)}) = ${w.count(t)}, expected ${n}`]);
  // C2 — one target per writing exam, in the official unit
  const writingExams = new Set<string>();
  for (const it of w.items) {
    const b = it.payload?.charBand;
    if (it.skill === "WRITING") {
      writingExams.add(it.exam);
      const t = w.targets[it.exam];
      if (!t) { bad.push(["C2", `${it.exam} "${it.title}": a writing task whose exam has no target in WRITING_TARGETS`]); continue; }
      if (it.exam !== "TISUS" && b && (b.min !== t.min || b.max !== t.max)) bad.push(["C2", `${it.exam} "${it.title}": item band ${b.min}–${b.max} differs from the target ${t.min}–${t.max}`]);
    } else if (b) bad.push(["C2", `${it.exam} ${it.skill} "${it.title}": a non-writing task carries a writing band`]);
  }
  if (writingExams.size === 0) bad.push(["C2", "no writing tasks found"]);
  for (const [exam, t] of Object.entries(w.targets)) {
    if (!t) continue;
    if (!writingExams.has(exam)) bad.push(["C2", `${exam} has a writing target but no writing tasks`]);
    if (t.unit !== "words" && t.unit !== "characters") bad.push(["C2", `${exam}: unit "${t.unit}" is neither words nor characters`]);
    if (!t.source || !/^\d{4}-\d{2}-\d{2}$/.test(t.read) || !t.basis) bad.push(["C2", `${exam}: target without a source, a date read or a basis`]);
    if (!Number.isInteger(t.min) || !Number.isInteger(t.max) || t.min >= t.max) bad.push(["C2", `${exam}: target ${t.min}–${t.max} is not a range`]);
    if (t.unit === "words" && (t.min < 20 || t.max > 600)) bad.push(["C2", `${exam}: ${t.min}–${t.max} is not a plausible word range`]);
    if (t.unit === "characters" && t.max < 200) bad.push(["C2", `${exam}: ${t.min}–${t.max} is not a plausible character range`]);
    if (t.about !== undefined && (t.about < t.min || t.about > t.max)) bad.push(["C2", `${exam}: "about ${t.about}" lies outside its window ${t.min}–${t.max}`]);
  }
  const tisus = w.targets.TISUS;
  if (!tisus || tisus.unit !== "words" || tisus.about !== 400 || tisus.source !== TISUS_URL) bad.push(["C2", `Tisus is not "about 400 words" from Stockholms universitet (got ${tisus ? `${tisus.about ?? `${tisus.min}–${tisus.max}`} ${tisus.unit}` : "none"})`]);
  if (w.targets.MEDBORGARSKAPSPROV) bad.push(["C2", "Medborgarskapsprovet has no writing part but has a writing target"]);
  // C3 — the two screens
  for (const p of SHOW) {
    const s = code(w.files.get(p) ?? "");
    if (!/writingTarget\(/.test(s)) bad.push(["C3", `${p} does not take its target from writingTarget()`]);
    if (!/countIn\(unit, text\)/.test(s)) bad.push(["C3", `${p} does not count with countIn() in the target's unit`]);
    if (!/targetLabel\(target\)/.test(s)) bad.push(["C3", `${p} does not label the target with targetLabel() (number + unit)`]);
    if (/\.charBand\b/.test(s)) bad.push(["C3", `${p} reads the raw item charBand instead of the exam's target`]);
    if (/\bcharacters\b/.test(s.replace(/too short to grade \(under \{MIN_GRADE_CHARS\} characters of real words\)/g, ""))) bad.push(["C3", `${p} says "characters" next to a writing band`]);
    if (/\b(text|response)(\.trim\(\))?\.length\b/.test(s)) bad.push(["C3", `${p} measures the answer with raw .length`]);
  }
  // C4 — the AI floor
  if (w.min !== 20) bad.push(["C4", `MIN_GRADE_CHARS is ${w.min}, not 20`]);
  const floorCases: [string, boolean][] = [["— — — — — — — — — — — — —", false], ["...................................", false],
    ["Jag   bor  —  i  Lund", false], ["Jag bor i Lund med min familj.", true]];
  for (const [t, ok] of floorCases) if ((w.floor(t) >= w.min) !== ok) bad.push(["C4", `gradableLength(${JSON.stringify(t)}) = ${w.floor(t)}: ${ok ? "refused" : "accepted"} by the AI floor`]);
  for (const p of FLOOR) {
    const s = code(w.files.get(p) ?? "");
    if (!/gradableLength\([^)]*\) *(<|>=) *MIN_GRADE_CHARS/.test(s)) bad.push(["C4", `${p} does not apply the AI floor with gradableLength() and MIN_GRADE_CHARS`]);
    for (const line of s.split("\n")) if (/\b(text|response)(\.trim\(\))?\.length *(<|>=) *20\b/.test(line)) bad.push(["C4", `${p} measures the AI floor on raw characters: ${line.trim().slice(0, 70)}`]);
  }
  // C5 — no inline word counting outside length.ts
  for (const [p, src] of w.files) {
    if (p === LENGTH) continue;
    const s = code(src);
    if (/\.split\(\s*\/\\s\+\/[a-z]*\s*\)[^;\n]*\.length|\.match\(\s*\/\\S\+\/g\s*\)/.test(s)) bad.push(["C5", `${p} counts words inline instead of using countWords()`]);
  }
  return bad;
}

const sub = (w: World, p: string, a: string, b: string) => {
  const s = w.files.get(p)!;
  if (!s.includes(a)) throw new Error(`fault could not be injected in ${p}: ${a}`);
  w.files.set(p, s.replace(a, b));
};
const FAULTS: Record<string, [string, (w: World) => void]> = {
  "count-chars": ["C1", (w) => { w.count = (s) => s.trim().length; }],
  "count-dash": ["C1", (w) => { w.count = (s) => s.trim().match(/\S+/g)?.length ?? 0; }],
  "no-target": ["C2", (w) => { delete w.targets.SFI_CD; }],
  "tisus-chars": ["C2", (w) => { w.targets.TISUS = { ...w.targets.TISUS!, unit: "characters", min: 400, max: 900, about: undefined }; }],
  "tisus-old-band": ["C2", (w) => { w.targets.TISUS = { ...w.targets.TISUS!, min: 400, max: 900, about: undefined }; }],
  "band-drift": ["C2", (w) => { w.targets.SFI_AB = { ...w.targets.SFI_AB!, min: 60 }; }],
  "no-source": ["C2", (w) => { w.targets.SVENSKA_B1B2 = { ...w.targets.SVENSKA_B1B2!, read: "" }; }],
  "speaking-band": ["C2", (w) => { const i = w.items.findIndex((x) => x.skill === "SPEAKING"); w.items[i] = { ...w.items[i], payload: { ...w.items[i].payload, charBand: { min: 40, max: 120 } } }; }],
  "composer-chars": ["C3", (w) => sub(w, COMPOSER, "countIn(unit, text)", "text.trim().length")],
  "composer-label": ["C3", (w) => sub(w, COMPOSER, "{lengthCount} {unit} · target", "{lengthCount} characters · target")],
  "mock-raw-band": ["C3", (w) => sub(w, MOCK, "{countIn(unit, text)} {unit}{target ? ` · aim for ${targetLabel(target)}` : \"\"}", "{text.length} characters{it.charBand ? ` · aim for ${it.charBand.min}–${it.charBand.max}` : \"\"}")],
  "floor-raw": ["C4", (w) => { w.floor = (s) => s.trim().length; }],
  "route-raw": ["C4", (w) => sub(w, ROUTE, "gradableLength(response) < MIN_GRADE_CHARS", "response.length < 20")],
  "composer-raw": ["C4", (w) => sub(w, COMPOSER, "gradableLength(text) >= MIN_GRADE_CHARS", "text.trim().length >= 20")],
  "mock-raw": ["C4", (w) => sub(w, MOCK, "gradableLength(text) < MIN_GRADE_CHARS", "text.length < 20")],
  "inline-count": ["C5", (w) => { w.files.set("src/components/sv/Inline.tsx", "export const n = (t: string) => t.trim().split(/\\s+/).length;\n"); }],
};

const red = process.argv.find((a) => a.startsWith("--red="))?.slice(6);
const clone = (): World => { const b = load(); return { ...b, files: new Map(b.files), items: b.items.map((x) => ({ ...x })) }; };
if (red) {
  const names = red === "all" ? Object.keys(FAULTS) : red.split(",");
  let ok = 0;
  for (const n of names) {
    const [rule, inject] = FAULTS[n];
    const w = clone();
    inject(w);
    const hit = check(w).filter(([r]) => r === rule);
    if (hit.length) { ok++; console.log(`RED   --red=${n.padEnd(15)} → ${rule}  ${hit[0][1]}`); } else console.log(`✗ --red=${n} did NOT turn ${rule} red`);
  }
  if (ok !== names.length) process.exit(1);
  console.log(`✓ all ${ok} injected fault(s) turned the gate RED by their own rule`);
} else {
  const w = clone();
  const writing = w.items.filter((x) => x.skill === "WRITING").length;
  console.log(`=== RR-458b counters gate — ${w.items.length} bank items · ${writing} writing tasks · ${Object.keys(w.targets).length} exam targets · ${FLOOR.length} floor sides ===`);
  const bad = check(w);
  if (bad.length) { for (const [r, m] of bad.slice(0, 25)) console.error(`✗ ${r}  ${m}`); console.error(`RED — ${bad.length} problem(s)`); process.exit(1); }
  console.log("✓ C1 a word has a letter or a digit · C2 one target per writing exam, in its official unit, sourced · C3 composer + mock count and label in that unit · C4 the AI floor counts real words on server, composer and mock · C5 no inline word counting");
}
