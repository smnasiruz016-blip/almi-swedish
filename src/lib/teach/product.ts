// THE SWEDISH TEACHER · everything the shared engine (src/teach/engine) needs to know about this product, in one file.
// The engine folder is a copy: it is changed only in its home repository (scripts/gates/engine-fingerprint.mjs says how).
import raw from "@/data/teach/bundle.json";
import type { Explain, Exercise, Lesson, Option, PlacementItem, Target, TeachBundle, TeachConfig, Word } from "@/teach/engine/types";

/** The free Edge voice of each role, as the pack names them. Sweden has two free voices: every other role is one of them at another pitch. */
export const TEACH_VOICES: Record<string, string> = {
  F1: "sv-SE-SofieNeural", // women at work; also reads the words, the examples and the speaking sentences
  F2: "sv-SE-SofieNeural", // Hina
  F3: "sv-SE-SofieNeural", // Karin, the teacher
  M1: "sv-SE-MattiasNeural", // Imran
  M2: "sv-SE-MattiasNeural", // Khalid
  M3: "sv-SE-MattiasNeural", // men at work
};
/** The derived voices, exactly as the pack's render list gives them. The model voice F1 stays as it is. */
export const TEACH_PITCH: Record<string, string> = { F2: "+12Hz", F3: "-14Hz", M2: "+12Hz", M3: "-12Hz" };
/** A role that also speaks faster or slower. */
export const TEACH_RATE: Record<string, string> = { F2: "+6%", F3: "-6%", M2: "+6%", M3: "-6%" };
/** Who opens the AI conversation, read from the start of the lesson's role text. */
const ROLES: [RegExp, string][] = [
  [/^Karin Ekström(?!\p{L})/u, "F3"], [/^(A friendly woman from the train staff|A friendly waitress)(?!\p{L})/u, "F1"],
  [/^(The receptionist of the adult-education school|A friendly passer-by|A friendly seller|A friendly shop assistant|Erik|Johan|A friendly clerk)(?!\p{L})/u, "M3"],
];
export const talkVoice = (role: string) => ROLES.find(([r]) => r.test(role))?.[1] ?? "nobody";
/** The units a review question names in its own words, "Repetition (Unit 6). …" → [6]. */
export const namedUnits = (prompt: string): number[] => (/^Repetition \(Units? ([^)]*)\)/.exec(prompt)?.[1].match(/\d+/g) ?? []).map(Number);

/** One word alone is said a little slower: at normal speed it is too short to learn from. */
export const WORD_RATE = "-20%";

/** Letters, digits and the marks of a normal Swedish sentence (å ä ö and é are each ONE sign, NFC). ＿ is the gap of an exercise. */
const SWEDISH = /^[A-Za-zÅÄÖÉåäöé0-9 =+.,;:?!%()/'«»·…–—＿-]+$/;
/** Some keyboards send å as two signs (a and a ring). It is the same letter, so it becomes one sign before an answer is marked. */
export const typedAnswer = (r: unknown): unknown => (typeof r === "string" ? r.normalize("NFC") : r);

export const TEACH: TeachConfig = {
  spaced: true,
  lang: "sv",
  langTag: "sv-SE",
  languageName: "Swedish (Sweden)",
  audioBase: "/teach/audio",
  voices: Object.keys(TEACH_VOICES),
  checkTarget: (t, _level, where) => [
    ...(t.text === t.text.normalize("NFC") && SWEDISH.test(t.text) ? [] : [`${where}: "${t.text}" holds a sign that is not written in Swedish`]),
    ...(/\s[?!:;,.](?!\.)/.test(t.text) ? [`${where}: "${t.text}" has a space before its mark`] : []),
    ...(t.reading === undefined ? [] : [`${where}: Swedish has no reading line (the clip is the model)`]),
  ],
  lessonLevelName: (level) => level,
  placementLevelName: (level) => level,
  // There is only the A1 course. A learner who did not pass A1 begins at Unit 1. One who passed it is told honestly that the lessons for A2 and
  // B1 do not exist yet, and is offered the A1 review (the pack's placement policy). When those lessons exist, give their level here.
  startAfter: (passed) => (passed === 0 ? "A1" : null),
};

/** How the taught language is marked up on every screen (the classes are in globals.css). Swedish can be told apart from the explanation
 *  only inside Arabic. The pattern takes a whole run ("Vad heter du?") as ONE piece, so its words stay in order in a
 *  right-to-left line; so do a clock time and a price (kl. 9.45, 9 000 kr). */
export const TARGET_STYLE = { langTag: TEACH.langTag, textClass: "sv", readingClass: "sv-reading", script: "(?:(?:[0-9][0-9.,]*[:]? )*[\\p{Script=Latin}＿—](?:[\\p{Script=Latin}\\p{M}0-9＿.,;?!:/…–—()'‿€ \\u00a0-]*[\\p{Script=Latin}0-9＿?!…'€])?)", scriptIn: ["ar"] as const, spaced: TEACH.spaced };

/** The served lessons. IMPORTED, so the build always ships them with the code. Empty until the verified pack is imported. */
export const LESSONS = raw as unknown as TeachBundle;
export const LESSONS_IN = LESSONS.packVersion !== null && LESSONS.lessons.length > 0;
/** The review lesson that a learner placed above the lessons is offered. */
export const REVIEW_ID = LESSONS.lessons.find((l) => l.kind === "review")?.id ?? null;
export const lessonById = (id: string): Lesson | null => LESSONS.lessons.find((l) => l.id === id) ?? null;

const WORDS = new Map<string, Word>(LESSONS.lessons.flatMap((l) => l.words.map((w) => [w.id, w] as const)));
const GRAMMAR = new Map<string, string>(LESSONS.lessons.flatMap((l) => l.grammar.map((g) => [g.id, g.title.en] as const)));
export const wordById = (id: string) => WORDS.get(id) ?? null;
/** For a screen: a grammar point in the learner's own language, a word as it is. */
export const focusOf = (id: string): Explain | null => { const w = WORDS.get(id)?.text; return w ? { en: w, "ur-Latn": w, ar: w } : LESSONS.lessons.flatMap((l) => l.grammar).find((g) => g.id === id)?.title ?? null; };
/** What the AI is told about a weak id. Unknown ids (an older pack) give null and are left out. */
export const labelOf = (id: string): string | null => WORDS.get(id)?.text ?? GRAMMAR.get(id) ?? null;

/** For the browser: clip ids become addresses; a clip that is not ear-checked has none. */
export function clientTarget<T extends Target>(t: T): T {
  const a = t.audio ? LESSONS.audio[t.audio] : undefined;
  return { ...t, audio: a?.earCheck === "PASS" ? `${TEACH.audioBase}/${a.file}` : undefined };
}

export type ClientExercise = Pick<Exercise, "id" | "type" | "prompt" | "show"> & { hear?: string[]; options?: Option[]; pieces?: Target[] };
export type ClientLesson = Pick<Lesson, "id" | "title" | "goal" | "words" | "grammar" | "notes" | "dialogues" | "speaking"> & { level: string; exercises: ClientExercise[]; talk: { scene: Lesson["talk"]["scene"]; opening: Target } };

export const clientExercise = (e: Exercise): ClientExercise => ({ id: e.id, type: e.type, prompt: e.prompt, show: e.show, hear: e.hear?.map((t) => clientTarget(t).audio ?? ""), ...(e.type === "CHOICE" ? { options: e.options } : e.type === "ORDER" ? { pieces: e.pieces } : {}) });
/** After a missed review question: where to go back to. */
export const backTo = (e: Exercise): { id: string; title: Lesson["title"] }[] => (e.back ?? []).flatMap((id) => { const l = lessonById(id); return l ? [{ id, title: l.title }] : []; });
/** No key, no reason, no provenance, and nothing of the AI's instructions leaves the server. */
export function clientLesson(l: Lesson): ClientLesson {
  return {
    id: l.id, level: TEACH.lessonLevelName(l.level), title: l.title, goal: l.goal,
    words: l.words.map(clientTarget), grammar: l.grammar.map((g) => ({ ...g, examples: g.examples.map(clientTarget) })),
    notes: l.notes, dialogues: l.dialogues.map((d) => ({ title: d.title, lines: d.lines.map(clientTarget) })), speaking: l.speaking.map(clientTarget),
    exercises: l.exercises.map(clientExercise),
    talk: { scene: l.talk.scene, opening: clientTarget(l.talk.opening) },
  };
}
export type ClientPlacement = Pick<PlacementItem, "id" | "prompt" | "show" | "options" | "plays"> & { hear?: string[] };
export const clientPlacement = (i: PlacementItem): ClientPlacement => ({ id: i.id, prompt: i.prompt, show: i.show, options: i.options, ...(i.hear ? { hear: i.hear.map((t) => clientTarget(t).audio ?? ""), plays: i.plays } : {}) });
