// RR-488 · the 2026 mocks: 5 society tests of 60 questions, 13 chapter sets (the same 300 questions, one chapter at a time),
// 4 full SFI course D practice tests and 2 full Tisus practice tests.
//
// SERVER ONLY. src/data/pack2026/*.json are the owner's packs byte for byte (_handoffs/factory/AlmiSwedish/pack2026, keys
// checked blind in the *_KEYCHECK.md files). They hold every key, transcript and model answer, so a page gets
// toClientPack(), never a raw mock; the rest goes out with the marks, after Finish (gradePack).
//
// What is NOT official is said where it is shown: Skolverket publishes no timings or task counts for the SFI D national test;
// UHR has announced no time limit or question count for the next society test and no public pass mark; Stockholm University
// states no CEFR level for Tisus.
import civicsRaw from "@/data/pack2026/civics.json";
import sfidRaw from "@/data/pack2026/sfid.json";
import tisusRaw from "@/data/pack2026/tisus.json";
import type { SwedishItemSeed } from "./items";
import type { CefrLevel, SwedishExam, SwedishSkill, SwedishTrack } from "./types";
import type { PackGroup, PackMark, PackMockClient, PackModel, PackPart, PackQuestion, PackReveal, PackSection, PackSpeakTask } from "./pack-shared";

/* ── the packs' own shapes ────────────────────────────────────────────────────────────────────────────────────────── */
interface RawItem { id: string; stem: string; options?: { key: string; text: string }[]; answer?: string; accepted?: string[]; reason_en: string; evidence: string }
interface RawTurn { speaker: string; voice: string; text: string }
interface RawCivic { id: string; chapter: number; chapter_title: string; stem: string; options: { key: string; text: string }[]; answer: string; reason_en: string; source: { id: string; title: string; url: string; page?: string; checked: string } }
interface RawCivics { items: RawCivic[]; mocks: { id: string; questions: number; time_min: number; item_ids: string[] }[]; scoring: { guide_pass_raw: number; guide_pass_percent: number } }
interface RawSfi {
  id: string;
  lasa: { id: string; title: string; genre: string; text: string; items: RawItem[] }[];
  hora: { id: string; title: string; setting: string; plays: number; turns: RawTurn[]; items: RawItem[] }[];
  skriva: { id: string; kind: string; prompt_sv: string; prompt_en: string; word_range: [number, number]; models: { godkand: string; stark: string } }[];
  tala: { id: string; kind: string; prep_sec: number; speak_sec: number; prompt_sv: string; prompt_en: string; model: RawTurn[] }[];
}
interface RawTisus {
  id: string;
  reading: { general: { time_min: number; texts: { id: string; title: string; text: string; items: RawItem[] }[] }; scanning: { id: string; title: string; note: string; text: string; time_min: number; items: RawItem[] } };
  writing: { id: string; time_min: number; target_words: number; prompt_sv: string; prompt_en: string; model: string };
  speaking: { id: string; prep_sec: number; speak_sec: number; prompt_sv: string; prompt_en: string; group_discussion_topics: string[]; model: RawTurn[] };
}
const CIVICS = civicsRaw as unknown as RawCivics;
const SFI = (sfidRaw as unknown as { tests: RawSfi[] }).tests;
const TISUS = (tisusRaw as unknown as { sets: RawTisus[] }).sets;

/* ── sound ────────────────────────────────────────────────────────────────────────────────────────────────────────── */
export interface ClipLine { voice: string; pitch: string; rate: string; text: string }
export const FEMALE = "sv-SE-SofieNeural", MALE = "sv-SE-MattiasNeural";
/** The free voice list has no Hillevi; the pack's own fallback is Sofie, lower and a little slower. */
const voiceOf = (v: string) => (v === "sv-SE-HilleviNeural" ? { voice: FEMALE, pitch: "-10Hz", rate: "-5%" } : { voice: v, pitch: "+0Hz", rate: "+0%" });
export const packClip = (id: string) => `/audio/sv/pack2026/${id}.mp3`;
const CLIPS = new Map<string, ClipLine[]>();
const clip = (id: string, turns: RawTurn[]) => { CLIPS.set(id, turns.map((t) => ({ ...voiceOf(t.voice), text: t.text }))); return packClip(id); };
/** Every pre-recorded sound, word for word from the packs: scripts/seed/build-audio-manifest.mts writes it out. */
export const packClips = () => CLIPS;

/* ── one gradable task, for the existing AI grader ────────────────────────────────────────────────────────────────── */
type Place = { exam: SwedishExam; track: SwedishTrack };
const SFI_D: Place = { exam: "SFI_CD", track: "PROFICIENCY" };
const TIS: Place = { exam: "TISUS", track: "UNIVERSITY" };
const CIV: Place = { exam: "MEDBORGARSKAPSPROV", track: "CITIZENSHIP" };
export interface PackTask { id: string; examName: string; cefr?: CefrLevel; seed: SwedishItemSeed }
const TASKS = new Map<string, PackTask>();
function task(id: string, at: Place, skill: "WRITING" | "SPEAKING", examName: string, prompt: string, criteria: string[], cefr?: CefrLevel) {
  TASKS.set(id, { id, examName, cefr, seed: { ...at, skill, taskType: skill === "WRITING" ? "WRITING_PROMPT" : "SPEAKING_PROMPT", difficulty: "CORE", cefr, title: id, prompt, payload: { criteria }, answer: null, maxPoints: 0 } });
}
export const packTaskById = (id: string) => TASKS.get(id);

/* ── a mock: what the page gets, and what it gets only after Finish ───────────────────────────────────────────────── */
interface Key { answer: string; accepted: string[] | null; reason: string; evidence: string | null; source: PackMark["source"]; part: string; stem: string; options: { id: string; text: string }[]; place: Place; skill: SwedishSkill }
export interface PackMock { page: PackMockClient; keys: Map<string, Key>; transcripts: PackReveal["transcripts"]; models: Record<string, PackModel>; guide: PackReveal["guide"]; examSlug: string; official: { url: string; read: string }[] }

const READ = "2026-12-18";
const OFFICIAL = {
  uhr: { url: "https://www.uhr.se/medborgarskapsprovet/om-medborgarskapsprovet/", read: "2026-12-20" },
  sfi: { url: "https://www.su.se/enheter/nationella-prov-i-sfi/om-sfi-proven", read: READ },
  tisus: { url: "https://www.su.se/english/divisions/tisus---test-in-swedish-for-university-studies/about-tisus", read: READ },
};
/** UHR replaced its study book on 10 August 2026 with a corrected edition at a new address; the address in the pack now gives
 *  "not found". The page numbers were checked against the corrected edition (20 of 20, RR-488_report.md). */
const OLD_BOOK = "https://www.uhr.se/globalassets/_uhr.se/medborgarskapsprovet/utbildningsmaterial/sverige-i-fokus.pdf";
export const BOOK = "https://www.uhr.se/globalassets/_uhr.se/medborgarskapsprovet/utbildningsmaterial/sverige-i-fokus_.pdf";

const question = (i: { id: string; stem: string; options?: { key: string; text: string }[] }): PackQuestion => ({ id: i.id, stem: i.stem, options: (i.options ?? []).map((o) => ({ id: o.key, text: o.text })) });

/* the society test */
export const chapterSlug = (n: number) => `sverige-i-fokus-${n}`;
const byId = new Map(CIVICS.items.map((i) => [i.id, i]));
function civics(items: RawCivic[], page: Omit<PackMockClient, "sections" | "group">, group: PackGroup, name: string, minutes: number, notes: string[], guide: PackReveal["guide"]): PackMock {
  const keys: PackMock["keys"] = new Map();
  for (const q of items) keys.set(q.id, {
    answer: q.answer, accepted: null, reason: q.reason_en, evidence: null, part: `${q.chapter}. ${q.chapter_title}`, stem: q.stem, options: question(q).options, place: CIV, skill: "KNOWLEDGE",
    source: { title: q.source.title, url: q.source.url === OLD_BOOK ? BOOK : q.source.url, page: q.source.page ?? "", checked: q.source.checked },
  });
  return { keys, transcripts: {}, models: {}, guide, examSlug: "medborgarskapsprov", official: [OFFICIAL.uhr], page: { ...page, group, sections: [{ code: "PROV", name, minutes, notes, parts: [{ kind: "quiz", id: page.slug, title: null, from: 1, items: items.map(question) }] }] } };
}
const CIVICS_LABEL = "AlmiSwedish practice format, not an official test";
const GUIDE = { need: CIVICS.scoring.guide_pass_raw, text: `AlmiSwedish practice scoring: all 60 questions count, and ${CIVICS.scoring.guide_pass_percent} % (${CIVICS.scoring.guide_pass_raw} of 60) is our practice guide line. It is not an official pass mark.` };
const civicsMock = (m: RawCivics["mocks"][number], n: number) => civics(m.item_ids.map((id) => byId.get(id)!), {
  slug: `samhallskunskap-2026-${n}`, title: `Society test · mock ${n}`, label: CIVICS_LABEL,
  lead: `${m.questions} questions in Swedish on all 13 chapters of UHR's study book Sverige i fokus, each with its source and page after you finish.`,
}, "civics", "Samhällskunskap", m.time_min, [`${m.questions} questions and ${m.time_min} minutes are the format reported for the try-out on 15 August 2026. UHR has not announced the format of the next civics test.`], GUIDE);
const CHAPTERS = [...new Map(CIVICS.items.map((i) => [i.chapter, i.chapter_title]))].sort((a, b) => a[0] - b[0]);
const chapterSet = ([n, title]: [number, string]) => {
  const items = CIVICS.items.filter((i) => i.chapter === n);
  return civics(items, { slug: chapterSlug(n), title: `Chapter ${n} · ${title}`, label: "One chapter at a time: practice, not a test", lead: `All ${items.length} practice questions on this chapter of Sverige i fokus. The same questions also stand in the five mocks.` }, "chapter", title, Math.ceil((items.length * 1.5) / 5) * 5, ["The clock is practice guidance."], null);
};

/* SFI course D */
const keyed = (xs: RawItem[], keys: PackMock["keys"], part: string, place: Place, skill: SwedishSkill) => xs.map((i): PackQuestion => {
  const q = question(i);
  keys.set(i.id, { answer: i.answer ?? i.accepted![0], accepted: i.accepted ?? null, reason: i.reason_en, evidence: i.evidence, source: null, part, stem: i.stem, options: q.options, place, skill });
  return q;
});
const SFI_WRITING = ["Does what the task asks, every point", "Fits the reader: greeting, tone and ending where they belong", "The text holds together and is easy to follow", "Vocabulary and grammar are good enough that nothing is unclear"];
const SFI_SPEAKING = ["Does what the task asks, every point", "Gives reasons and examples", "The talk holds together and is easy to follow", "Vocabulary and grammar are good enough that nothing is unclear"];
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const GUIDE_CLOCK = "The clock is AlmiSwedish practice guidance: Skolverket publishes no timings for this test.";

function sfiD(t: RawSfi, n: number): PackMock {
  const keys: PackMock["keys"] = new Map(), models: PackMock["models"] = {}, transcripts: PackMock["transcripts"] = {};
  let no = 1;
  const read = t.lasa.flatMap((x): PackPart[] => { const from = no; no += x.items.length; return [{ kind: "text", id: x.id, title: x.title, body: x.text }, { kind: "quiz", id: `${x.id}-Q`, title: null, from, items: keyed(x.items, keys, "Läsa", SFI_D, "READING") }]; });
  no = 1;
  const hear = t.hora.flatMap((x): PackPart[] => {
    const from = no; no += x.items.length;
    transcripts[x.id] = x.turns.map((l) => ({ who: l.speaker, text: l.text }));
    return [{ kind: "listen", id: x.id, title: x.title, instruction: `${x.setting}. Läs frågorna först. Du hör inspelningen två gånger.`, audio: clip(x.id, x.turns), pause: 10 }, { kind: "quiz", id: `${x.id}-Q`, title: null, from, items: keyed(x.items, keys, "Höra", SFI_D, "LISTENING") }];
  });
  const write = t.skriva.map((x): PackPart => {
    const target = `${x.word_range[0]}–${x.word_range[1]} words (practice guidance)`;
    task(x.id, SFI_D, "WRITING", "the SFI course D national test (practice task)", x.prompt_sv, [...SFI_WRITING, target]);
    models[x.id] = { texts: [{ title: "Clear pass", text: x.models.godkand }, { title: "Strong answer", text: x.models.stark }], lines: [], audio: null, note: null, points: SFI_WRITING };
    return { kind: "write", id: x.id, title: cap(x.kind), prompt: x.prompt_sv, promptEn: x.prompt_en, min: x.word_range[0], max: x.word_range[1], target };
  });
  const talk = t.tala.map((x): PackSpeakTask => {
    task(x.id, SFI_D, "SPEAKING", "the SFI course D national test (practice task)", x.prompt_sv, SFI_SPEAKING);
    const pair = x.model.length > 1;
    models[x.id] = { texts: pair ? [] : [{ title: "Model answer", text: x.model[0].text }], lines: pair ? x.model.map((l) => ({ who: l.speaker, text: l.text })) : [], audio: clip(`${x.id}-M`, x.model), note: pair ? "Both voices are model speakers." : null, points: SFI_SPEAKING };
    return { id: x.id, title: cap(x.kind), note: pair ? "In the real test you talk with another person. Here, say what you would say: suggest, ask, answer and agree. Afterwards you hear a whole conversation." : null, prompt: x.prompt_sv, promptEn: x.prompt_en, prep: x.prep_sec, seconds: x.speak_sec };
  });
  const sections: PackSection[] = [
    { code: "LASA", name: "Läsa", minutes: 45, notes: [GUIDE_CLOCK], parts: read },
    { code: "HORA", name: "Höra", minutes: 35, notes: ["You hear every recording twice.", GUIDE_CLOCK], parts: hear },
    { code: "SKRIVA", name: "Skriva", minutes: 90, notes: [GUIDE_CLOCK], parts: write },
    { code: "TALA", name: "Tala", minutes: 20, notes: [GUIDE_CLOCK], parts: [{ kind: "speak", id: `${t.id}-T`, tasks: talk }] },
  ];
  return { keys, transcripts, models, guide: null, examSlug: "sfi-cd", official: [OFFICIAL.sfi], page: { slug: `sfi-d-${n}`, group: "sfid", title: `SFI course D · full practice test ${n}`, label: CIVICS_LABEL, lead: "All four parts of the national test: Läsa, Höra, Skriva and Tala. The tasks are our own; the real test is secret.", sections } };
}

/* Tisus */
const TISUS_WRITING = ["Title, introduction, reasoning and conclusion", "A clear position with arguments that are explained, not only listed", "Paragraphs and linking that lead the reader", "Precise, varied vocabulary in a formal style", "Grammar and sentence building with few errors", "About 400 words"];
const TISUS_SPEAKING = ["A clear position from the start", "Arguments with reasons and examples", "The talk holds together and keeps to the time", "Precise vocabulary and good grammar"];
const C1_NOTE = "The model is written to a C1 target. That label is ours: Stockholm University does not state a level for Tisus.";
function tisus(t: RawTisus, n: number): PackMock {
  const keys: PackMock["keys"] = new Map(), models: PackMock["models"] = {};
  const { general: g, scanning: s } = t.reading, w = t.writing, sp = t.speaking;
  let no = 1;
  const read = g.texts.flatMap((x): PackPart[] => { const from = no; no += x.items.length; return [{ kind: "text", id: x.id, title: x.title, body: x.text.replace(`${x.title}\n\n`, "") }, { kind: "quiz", id: `${x.id}-Q`, title: null, from, items: keyed(x.items, keys, "Läsförståelse · fem texter", TIS, "READING") }]; });
  keyed(s.items, keys, "Läsförståelse · sökläsning", TIS, "READING");
  task(w.id, TIS, "WRITING", "Tisus (Stockholm University)", w.prompt_sv, TISUS_WRITING, "C1");
  models[w.id] = { texts: [{ title: "Model answer", text: w.model }], lines: [], audio: null, note: C1_NOTE, points: TISUS_WRITING };
  task(sp.id, TIS, "SPEAKING", "Tisus (Stockholm University)", sp.prompt_sv, TISUS_SPEAKING, "C1");
  models[sp.id] = { texts: [{ title: "Model answer", text: sp.model[0].text }], lines: [], audio: clip(`${sp.id}-M`, sp.model), note: C1_NOTE, points: TISUS_SPEAKING };
  const talk = `${t.id}-D`, points = ["Says what they think and why", "Takes up the other side", "Precise vocabulary and good grammar"], topics = `Välj ett ämne och diskutera:\n${sp.group_discussion_topics.map((x) => `• ${x}`).join("\n")}`;
  task(talk, TIS, "SPEAKING", "Tisus (Stockholm University)", topics, points, "C1");
  models[talk] = { texts: [], lines: [], audio: null, note: "A discussion depends on the other people in it, so there is no model answer.", points };
  const sections: PackSection[] = [
    { code: "LAS1", name: "Läsförståelse · fem texter", minutes: g.time_min, notes: ["50 minutes and five texts, as Stockholm University describes it. The number of questions per text is our choice."], parts: read },
    { code: "LAS2", name: "Läsförståelse · sökläsning", minutes: s.time_min, notes: ["25 minutes and 15 short answers. Our text is shorter than the real one (3–5 pages)."], parts: [{ kind: "text", id: s.id, title: s.title, body: s.text }, { kind: "short", id: `${s.id}-Q`, title: "Svara kort", from: 1, items: s.items.map((i) => ({ id: i.id, stem: i.stem })) }] },
    { code: "SKRIV", name: "Skriftlig färdighet", minutes: w.time_min, notes: ["2 hours 30 minutes for one text of about 400 words. In the real test you may use a Swedish–Swedish dictionary."], parts: [{ kind: "write", id: w.id, title: "Argumenterande text", prompt: w.prompt_sv, promptEn: w.prompt_en, min: 350, max: 450, target: `about ${w.target_words} words (Stockholm University)` }] },
    { code: "MUNT", name: "Muntlig färdighet", minutes: 15, notes: ["The real oral part takes about 30 minutes with other candidates. Here you work alone, so our clock is 15 minutes."], parts: [{ kind: "speak", id: `${t.id}-S`, tasks: [
      { id: talk, title: "Diskussion", note: "In the real test about three candidates discuss for about 20 minutes and get the topics about a week before. Choose one topic and give your view.", prompt: topics, promptEn: "Choose one topic and discuss it.", prep: 60, seconds: 180 },
      { id: sp.id, title: "Individuell uppgift", note: null, prompt: sp.prompt_sv, promptEn: sp.prompt_en, prep: sp.prep_sec, seconds: sp.speak_sec },
    ] }] },
  ];
  return { keys, transcripts: {}, models, guide: null, examSlug: "tisus", official: [OFFICIAL.tisus], page: { slug: `tisus-2026-${n}`, group: "tisus", title: `Tisus · full practice test ${n}`, label: CIVICS_LABEL, lead: "Reading, writing and speaking in the shape Stockholm University describes. In the real test you must pass all three.", sections } };
}

export const PACK_MOCKS: PackMock[] = [
  ...SFI.map((t, i) => sfiD(t, i + 1)),
  ...CIVICS.mocks.map((m, i) => civicsMock(m, i + 1)),
  ...TISUS.map((t, i) => tisus(t, i + 1)),
  ...CHAPTERS.map(chapterSet),
];
export const packBySlug = (slug: string) => PACK_MOCKS.find((m) => m.page.slug === slug);
export const packGroup = (g: PackGroup) => PACK_MOCKS.filter((m) => m.page.group === g);
export const packForExam = (slug: string) => PACK_MOCKS.filter((m) => m.examSlug === slug);
/** What the page gets: nothing in it gives an answer away. */
export const toClientPack = (m: PackMock): PackMockClient => m.page;

/** A pack question or task is marked only by its own mock, never by the practice route. */
const IDS = new Set([...TASKS.keys(), ...PACK_MOCKS.flatMap((m) => [...m.keys.keys()])]);
export const isPackId = (id: string) => IDS.has(id);

/* ── marks and everything shown after Finish ──────────────────────────────────────────────────────────────────────── */
/** Short answers: capitals, dash type, spaces, a final full stop, "kr", and small opening words do not matter. */
const plain = (s: string) => s.toLowerCase().replace(/[–—−]/g, "-").replace(/\s*-\s*/g, "-").replace(/\bkr\b\.?/g, "kronor").replace(/\s+/g, " ").trim().replace(/[.!,;]+$/, "").replace(/^(?:(?:klockan|kl\.?|den|i|på|inom|högst|max|cirka|ca|upp till)\s+)+/, "");
export const shortAnswerOk = (accepted: string[], given: string) => Boolean(plain(given)) && accepted.some((a) => plain(a) === plain(given));

export function gradePack(m: PackMock, answers: Record<string, string>): PackReveal {
  const ok = (id: string, k: Key) => (k.accepted ? shortAnswerOk(k.accepted, answers[id] ?? "") : answers[id] === k.answer);
  const marks = [...m.keys].map(([id, k]): PackMark => ({ id, ok: ok(id, k), answer: k.answer, reason: k.reason, evidence: k.evidence, source: k.source }));
  const parts = new Map<string, { name: string; right: number; of: number; href: string | null }>();
  for (const [id, k] of m.keys) {
    const p = parts.get(k.part) ?? { name: k.part, right: 0, of: 0, href: m.page.group === "civics" ? `/mock/full/${chapterSlug(Number(k.part.split(".")[0]))}` : null };
    p.of++; if (ok(id, k)) p.right++;
    parts.set(k.part, p);
  }
  return { marks, guide: m.guide, transcripts: m.transcripts, models: m.models, score: marks.length ? { right: marks.filter((x) => x.ok).length, of: marks.length, parts: [...parts.values()].sort((a, b) => (m.page.group === "civics" ? parseInt(a.name) - parseInt(b.name) : 0)) } : null };
}

/* ── one database row per question or task ────────────────────────────────────────────────────────────────────────── */
export interface PackRow { id: string; track: SwedishTrack; exam: SwedishExam; skill: SwedishSkill; taskType: "MCQ_SINGLE" | "TRUE_FALSE" | "CLOZE" | "WRITING_PROMPT" | "SPEAKING_PROMPT"; difficulty: "CORE"; title: string; prompt: string; payload: object; answer: object | null; maxPoints: number; active: true }
export function packRows(): PackRow[] {
  const rows = new Map<string, PackRow>();
  for (const m of PACK_MOCKS) for (const [id, k] of m.keys) {
    const type = k.accepted ? "CLOZE" : k.options.length === 2 ? "TRUE_FALSE" : "MCQ_SINGLE";
    rows.set(id, { id, ...k.place, skill: k.skill, taskType: type, difficulty: "CORE", title: id, prompt: k.stem, payload: { pack: "2026-12", question: k.stem, ...(k.accepted ? { shortAnswer: true } : { options: k.options.map((o) => o.text) }), part: k.part, explanation: k.reason, ...(k.evidence ? { evidence: k.evidence } : {}), ...(k.source ? { source: k.source } : {}) }, answer: k.accepted ? { type: "SHORT_ANSWER", accepted: k.accepted } : { type, correctIndex: k.options.findIndex((o) => o.id === k.answer) }, maxPoints: 1, active: true });
  }
  const models = Object.assign({}, ...PACK_MOCKS.map((m) => m.models)) as Record<string, PackModel>;
  for (const { id, examName, seed } of TASKS.values())
    rows.set(id, { id, track: seed.track, exam: seed.exam, skill: seed.skill, taskType: seed.taskType as PackRow["taskType"], difficulty: "CORE", title: id, prompt: seed.prompt, payload: { pack: "2026-12", paper: examName, criteria: (seed.payload as { criteria: string[] }).criteria, model: models[id] }, answer: null, maxPoints: 0, active: true });
  return [...rows.values()];
}

/** Numbers the pages may state, counted from the mocks themselves. */
export const PACK_COUNTS = { sfid: packGroup("sfid").length, civics: packGroup("civics").length, tisus: packGroup("tisus").length, chapters: packGroup("chapter").length, questions: CIVICS.items.length, rows: IDS.size };
export const PACK_FULL = PACK_COUNTS.sfid + PACK_COUNTS.civics + PACK_COUNTS.tisus;
/** the one sentence the pages use for what these mocks are */
export const PACK_LINE = `${PACK_FULL} complete timed mocks: ${PACK_COUNTS.sfid} for SFI course D (reading, listening, writing and speaking), ${PACK_COUNTS.civics} for the society test (60 questions each) and ${PACK_COUNTS.tisus} for Tisus`;
