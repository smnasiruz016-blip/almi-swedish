// RR-444 · AlmiSwedish timed mocks.
//
// Two kinds of form, one runner:
//   1. Medborgarskapsprovet-style mock A and B: 60 four-option questions each, 90 minutes, from the owner's pack
//      (src/data/mocks.json, built VERBATIM by scripts/seed/build-mocks.mjs). Result "x of 60", also per area. No pass
//      mark is stated: UHR has not published one we can rely on.
//   2. The language mocks (SFI A–B, SFI C–D, Svenska B1–B2, Tisus): a FIXED form per exam drawn from the practice bank
//      (the same items, unchanged), now with a countdown per part, listening that plays once, and writing/speaking
//      graded by the existing AI grader. Tisus has no listening part (its real test is reading, writing and oral), so
//      its mock has none.
// Content is never changed here: this module only ADAPTS shapes.
//   - toSeed(): the SwedishItemSeed view of a pack question (getItemById, the DB write).
//   - toClientItem(): what a mock page may send to the browser: no key, no explanation, no transcript.
//   - gradeMockObjective(): marks one form against the server-held keys and only then returns the review material.
import mocksJson from "@/data/mocks.json";
import { stableItemId } from "./item-id";
import { getItems, type SwedishItemSeed } from "./items";
import type { CefrLevel, SwedishExam, SwedishSkill, SwedishTaskType } from "./types";

export type MockSkill = "KNOWLEDGE" | "READING" | "LISTENING" | "WRITING" | "SPEAKING";
export interface MockOption { id: string; text: string }
export interface MockQuestion { id: string; stem: string; options: MockOption[]; answer: string; explanation: string }
/** One pack item, exactly as in the owner's file. */
export interface PackItem {
  title: string;
  exam: "MEDBORGARSKAPSPROV";
  skill: "KNOWLEDGE";
  taskType: "MCQ_SINGLE";
  part: string;
  mockForm: "A" | "B";
  payload: { questions: MockQuestion[] };
}
export const PACK_ITEMS: PackItem[] = mocksJson as PackItem[];

/** One task of a form, whichever its source. `id` is the id the rest of the app already uses for it. */
export interface MockItem {
  id: string;
  source: "pack" | "bank";
  title: string;
  exam: SwedishExam;
  skill: MockSkill;
  taskType: SwedishTaskType;
  /** Pack: the civics area. Bank: the skill's Swedish name. */
  part: string;
  cefr?: CefrLevel;
  questions?: MockQuestion[];
  passage?: string;
  transcript?: string;
  /** Writing/speaking (bank). */
  prompt?: string;
  stimulus?: string;
  criteria?: string[];
  charBand?: { min: number; max: number };
  minSeconds?: number;
}

export interface MockSectionMeta { skill: MockSkill; labelSv: string; label: string; minutes: number }
export interface MockFormMeta {
  slug: string;
  exam: SwedishExam;
  form: "A" | "B" | null;
  name: string;
  kind: string;
  /** The practice exam page this mock belongs to. */
  examSlug: string;
  /** Show the result per civics area too. */
  byArea: boolean;
  sections: MockSectionMeta[];
}

const civics = (form: "A" | "B"): MockFormMeta => ({
  slug: `medborgarskapsprovet-${form.toLowerCase()}`,
  exam: "MEDBORGARSKAPSPROV",
  form,
  name: `Medborgarskapsprovet-style mock ${form}`,
  kind: "Society knowledge test",
  examSlug: "medborgarskapsprov",
  byArea: true,
  sections: [{ skill: "KNOWLEDGE", labelSv: "Samhällskunskap", label: "Society knowledge", minutes: 90 }],
});
const R = (minutes: number): MockSectionMeta => ({ skill: "READING", labelSv: "Läsförståelse", label: "Reading", minutes });
const L = (minutes: number): MockSectionMeta => ({ skill: "LISTENING", labelSv: "Hörförståelse", label: "Listening", minutes });
const W = (minutes: number): MockSectionMeta => ({ skill: "WRITING", labelSv: "Skriftlig färdighet", label: "Writing", minutes });
const S = (minutes: number): MockSectionMeta => ({ skill: "SPEAKING", labelSv: "Muntlig färdighet", label: "Speaking (typed)", minutes });
const lang = (exam: SwedishExam, slug: string, name: string, sections: MockSectionMeta[]): MockFormMeta => ({
  slug: `${slug}-timed`, exam, form: null, name: `${name} timed practice mock`, kind: sections.map((s) => s.label).join(", "),
  examSlug: slug, byArea: false, sections,
});

/** Section minutes: practice timings for these short forms (6 reading, 6 listening, 2 writing, 2 speaking tasks). They
 *  are NOT the real exams' durations, and no page says they are. */
export const MOCK_FORMS: MockFormMeta[] = [
  civics("A"),
  civics("B"),
  lang("SFI_AB", "sfi-ab", "SFI A–B", [R(20), L(15), W(30), S(10)]),
  lang("SFI_CD", "sfi-cd", "SFI C–D", [R(25), L(20), W(40), S(10)]),
  lang("SVENSKA_B1B2", "svenska-b1b2", "General Swedish B1–B2", [R(30), L(20), W(45), S(12)]),
  lang("TISUS", "tisus", "Tisus-style", [R(40), W(60), S(15)]),
];
/** Tasks per language-mock section (the same numbers the old untimed mock served). */
export const LANG_COUNTS: Record<"READING" | "LISTENING" | "WRITING" | "SPEAKING", number> = { READING: 6, LISTENING: 6, WRITING: 2, SPEAKING: 2 };

/** Seconds of reading time before each listening clip plays. */
export const LISTEN_READ_SECONDS = 20;

export const mockFormBySlug = (slug: string) => MOCK_FORMS.find((f) => f.slug === slug);
export const isObjectiveMock = (it: Pick<MockItem, "taskType">) => it.taskType === "MCQ_SINGLE";

// ── pack questions ──────────────────────────────────────────────────────────
/** The SwedishItemSeed view of a pack question (getItemById, the DB write). The key stays in payload.questions. */
export function toSeed(it: PackItem): SwedishItemSeed {
  return {
    track: "CITIZENSHIP",
    exam: it.exam,
    skill: it.skill,
    taskType: it.taskType,
    difficulty: "CORE",
    title: it.title,
    prompt: it.part,
    payload: { ...it.payload, mockForm: it.mockForm, part: it.part },
    answer: null,
    maxPoints: it.payload.questions.length,
  };
}
export const MOCK_SEEDS: SwedishItemSeed[] = PACK_ITEMS.map(toSeed);
export const packId = (it: PackItem) => stableItemId(toSeed(it));
const PACK_IDS = new Set(PACK_ITEMS.map(packId));
/** A pack question id: these are marked ONLY by the whole-form mock route (the practice route refuses them). */
export const isMockItemId = (id: string) => PACK_IDS.has(id);

// ── bank-drawn language forms ───────────────────────────────────────────────
const LETTERS = ["a", "b", "c", "d", "e", "f"];
function fromBank(it: SwedishItemSeed): MockItem {
  const p = (it.payload ?? {}) as {
    passage?: string; transcript?: string; question?: string; options?: string[]; explanation?: string;
    stimulus?: string; criteria?: string[]; charBand?: { min: number; max: number }; minSeconds?: number;
  };
  const base = {
    id: stableItemId(it), source: "bank" as const, title: it.title, exam: it.exam, skill: it.skill as MockSkill,
    taskType: it.taskType, part: it.skill, cefr: it.cefr,
  };
  if (isObjectiveMock(it)) {
    const key = it.answer && it.answer.type === "MCQ_SINGLE" ? LETTERS[it.answer.correctIndex] : "";
    return {
      ...base,
      passage: p.passage,
      transcript: p.transcript,
      questions: [{
        id: "q1",
        stem: p.question ?? it.prompt,
        options: (p.options ?? []).map((text, i) => ({ id: LETTERS[i], text })),
        answer: key,
        explanation: p.explanation ?? "",
      }],
    };
  }
  return { ...base, prompt: it.prompt, stimulus: p.stimulus, criteria: p.criteria ?? [], charBand: p.charBand, minSeconds: p.minSeconds };
}

// FNV-1a + mulberry32: a FIXED order per exam and skill, so a form is the same for everyone and the server can mark it.
function seeded(s: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function fixedPick<T>(pool: T[], n: number, seed: string): T[] {
  const out = pool.slice();
  const rnd = seeded(seed);
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out.slice(0, n);
}

const formCache = new Map<string, MockItem[]>();
export function mockItemsOf(f: MockFormMeta): MockItem[] {
  const hit = formCache.get(f.slug);
  if (hit) return hit;
  let items: MockItem[];
  if (f.exam === "MEDBORGARSKAPSPROV") {
    items = PACK_ITEMS.filter((i) => i.mockForm === f.form).map((it) => ({
      id: packId(it), source: "pack" as const, title: it.title, exam: it.exam, skill: it.skill, taskType: it.taskType,
      part: it.part, questions: it.payload.questions,
    }));
  } else {
    items = f.sections.flatMap((s) =>
      fixedPick(getItems({ exam: f.exam, skill: s.skill as SwedishSkill }), LANG_COUNTS[s.skill as keyof typeof LANG_COUNTS], `mock:${f.slug}:${s.skill}`).map(fromBank),
    );
  }
  formCache.set(f.slug, items);
  return items;
}

// ── to the browser ──────────────────────────────────────────────────────────
/** What a mock page may send to the browser: no key, no explanation, no transcript. */
export interface MockClientItem {
  id: string;
  title: string;
  exam: SwedishExam;
  skill: MockSkill;
  taskType: SwedishTaskType;
  part: string;
  objective: boolean;
  cefr?: CefrLevel;
  passage?: string;
  questions?: { id: string; stem: string; options: MockOption[] }[];
  audioUrl?: string;
  prompt?: string;
  stimulus?: string;
  /** What the answer should do: the item's own criteria, sent to the AI grader as in practice. */
  criteria?: string[];
  charBand?: { min: number; max: number };
  minSeconds?: number;
}

/** The pre-rendered clip of a bank listening item (RR-444; scripts/audio). */
export const practiceClipUrl = (id: string) => `/audio/sv/practice/${id}.mp3`;

export function toClientItem(it: MockItem): MockClientItem {
  return {
    id: it.id,
    title: it.title,
    exam: it.exam,
    skill: it.skill,
    taskType: it.taskType,
    part: it.part,
    objective: isObjectiveMock(it),
    cefr: it.cefr,
    passage: it.passage,
    questions: it.questions?.map((q) => ({ id: q.id, stem: q.stem, options: q.options })),
    audioUrl: it.skill === "LISTENING" ? practiceClipUrl(it.id) : undefined,
    prompt: it.prompt,
    stimulus: it.stimulus,
    criteria: it.criteria,
    charBand: it.charBand,
    minSeconds: it.minSeconds,
  };
}

// ── marking ─────────────────────────────────────────────────────────────────
export interface MockMark { itemId: string; questionId: string; chosen: string | null; correct: boolean; answer: string }
export interface MockReveal {
  itemId: string;
  questions?: { id: string; answer: string; explanation: string }[];
  transcript?: string;
}

/** Mark every objective question of one form against the server-held keys. `answers` is {itemId: {questionId:
 *  optionId}} from the browser; nothing else from the request is used. A question left blank is wrong. */
export function gradeMockObjective(f: MockFormMeta, answers: Record<string, Record<string, string>>) {
  const marks: MockMark[] = [];
  const reveal: MockReveal[] = [];
  for (const it of mockItemsOf(f)) {
    if (isObjectiveMock(it)) {
      for (const q of it.questions ?? []) {
        const chosen = answers?.[it.id]?.[q.id];
        const valid = typeof chosen === "string" && q.options.some((o) => o.id === chosen) ? chosen : null;
        marks.push({ itemId: it.id, questionId: q.id, chosen: valid, correct: valid === q.answer, answer: q.answer });
      }
    }
    reveal.push({
      itemId: it.id,
      questions: it.questions?.map((q) => ({ id: q.id, answer: q.answer, explanation: q.explanation })),
      transcript: it.transcript,
    });
  }
  return { marks, reveal };
}
