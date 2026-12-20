// RR-458b · writing length: the counter and the target follow the official exam unit, and the AI feedback floor counts
// real words only. Gate: scripts/gates/rr458b-counters.mts.
//
// Before: both writing screens counted CHARACTERS against each item's `charBand` ("817 characters · target 400–900"),
// but every band on this site is a WORD-sized target (a Tisus essay of 400–900 characters would be ~100 words; Stockholms
// universitet asks for about 400 words). The AI floor was `response.length < 20`, so a row of dashes reached the AI.
//
// The item JSON keeps its `charBand` untouched on purpose: the item id is a hash of the payload (item-id.ts), so editing
// a band would change the id of every writing task and orphan saved attempts. The target a learner sees comes from
// WRITING_TARGETS below, per exam, with the official source it rests on.
import type { SwedishExam } from "./types";

export type LengthUnit = "words" | "characters";

export interface WritingTarget {
  unit: LengthUnit;
  min: number;
  max: number;
  /** When the official rule is "about N", the screen says "about N" and min–max is only the on-target colour window. */
  about?: number;
  /** What the numbers rest on, and where it was read (official pages only; read for numbers, never copied). */
  basis: string;
  source: string;
  read: string;
}

const SKOLVERKET =
  "https://www.skolverket.se/prov-och-bedomning/nationella-prov/nationella-prov-pa-papper/delprov-och-innehall/delprov-och-innehall---komvux-svenska-for-invandrare";
const SKOLVERKET_SFI_NO_LENGTH =
  "Skolverket's SFI national test publishes task counts only (course B and C one writing task, course D two) and no length in words or characters; the band is this site's practice guidance, counted in words like every sibling.";

/** One writing target per exam that offers writing practice. Medborgarskapsprovet has no writing part. */
export const WRITING_TARGETS: Partial<Record<SwedishExam, WritingTarget>> = {
  SFI_AB: { unit: "words", min: 40, max: 120, basis: SKOLVERKET_SFI_NO_LENGTH, source: SKOLVERKET, read: "2026-12-18" },
  SFI_CD: { unit: "words", min: 80, max: 250, basis: SKOLVERKET_SFI_NO_LENGTH, source: SKOLVERKET, read: "2026-12-18" },
  SVENSKA_B1B2: {
    unit: "words", min: 150, max: 400,
    basis: "General Swedish (B1–B2) is this site's own ladder, not an exam: no official rule exists; the band is practice guidance in words.",
    source: "none (not an exam)", read: "2026-12-18",
  },
  TISUS: {
    unit: "words", min: 350, max: 450, about: 400,
    basis: "Stockholms universitet: one argumentative text of about 400 words (ungefär 400 ord), 2 h 30 min; the length may vary without necessarily affecting the assessment. 350–450 is only the on-target colour window around 'about 400'.",
    source: "https://www.su.se/enheter/tisus---test-i-svenska-for-universitets--och-hogskolestudier/om-tisus/skriftlig-fardighet",
    read: "2026-12-18",
  },
};

export function writingTarget(exam: SwedishExam | string): WritingTarget | null {
  return WRITING_TARGETS[exam as SwedishExam] ?? null;
}

// The Goethe #38 / almi-danish #22 rule: a word is a whitespace-separated piece that contains a letter or a digit, so a
// lone dash, dot or bullet is not a word ("Jag bor i Malmö — det är bra." is 7 words, not 8).
const IS_WORD = /[\p{L}\p{N}]/u;
const realWords = (text: string) => text.split(/\s+/).filter((t) => IS_WORD.test(t));

/** Words as a learner counts them: whitespace-separated pieces that contain a letter or a digit. */
export function countWords(text: string): number {
  return realWords(text).length;
}

/** The count in the target's own unit. */
export function countIn(unit: LengthUnit, text: string): number {
  return unit === "words" ? countWords(text) : text.trim().length;
}

/** "target 80–250 words" or, for an official "about N", "target about 400 words". */
export function targetLabel(t: WritingTarget): string {
  return t.about ? `about ${t.about} ${t.unit}` : `${t.min}–${t.max} ${t.unit}`;
}

/** The AI feedback floor: at least this many characters of real words (dashes, dots and extra spaces do not count). */
export const MIN_GRADE_CHARS = 20;

/** Characters of the answer's real words, joined by one space: what the AI floor measures. */
export function gradableLength(text: string): number {
  return realWords(text).join(" ").length;
}
