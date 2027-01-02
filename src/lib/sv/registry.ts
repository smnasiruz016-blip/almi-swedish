// AlmiSwedish — the "Choose a Test" tree + exam metadata.
// Four goal-based tracks → exams → skills. Drives navigation, content filtering,
// and the honest readiness thresholds used by the scoring engine. All "pass"
// figures are framed as READINESS estimates, never an official UHR result.
//
// FACT BASE (verified 2026-07; re-check before editing any claim here):
//   • Law in force 6 June 2026: habitual residence 5 → 8 years, a self-sufficiency
//     requirement, and Medborgarskapsprovet mandatory for ages 16–66. No
//     transitional arrangements — Migrationsverket assesses undecided cases under
//     the new rules.
//   • UHR develops/administers/marks the test. Migrationsverket assesses
//     applications and instructs applicants to register.
//   • SOCIETY component only. First sitting 15 Aug 2026 at Stockholmsmässan is an
//     *utprövningsprov* (pilot), free of charge. Provisional format per UHR: ~60
//     four-option MCQ, 90 minutes, Swedish, on paper, from UHR's "Sverige i fokus".
//     RR-488: UHR shows the pass mark only in each candidate's results account; 28 of 40 is a MEDIA figure.
//   • LANGUAGE component: the requirement applies from 6 June 2026, the TEST does not exist and has no date: UHR says
//     "vid senare tillfälle" and the government decides. Accepted proofs today: SFI course D,
//     Tisus, school and komvux grades. Every sentence the pages use is in exam-facts.ts.
//   • Tisus: Stockholms universitet, pass/fail, three parts. SU states no CEFR level.
//   • SFI: courses A–D over 3 study paths; national tests in B, C and D. No CEFR level is stated on the pages read.
//   • Swedex is excluded: it cannot be taken after 31 Dec 2026.

import { LANGUAGE_NOW, LANGUAGE_TEST, NEXT_TEST, PASS_MARK } from "./exam-facts";
import type {
  SwedishTrack,
  SwedishExam,
  LanguageExam,
  KnowledgeExam,
  SwedishSkill,
  LanguageSkill,
} from "./types";

export interface ExamMeta {
  exam: SwedishExam;
  track: SwedishTrack;
  slug: string; // URL slug
  name: string; // display name (official Swedish exam name)
  cefr: string; // CEFR level label, or "Knowledge test" for the MCQ test
  // NOTE — there is deliberately NO goal level field on this interface, and that
  // absence is a finding rather than unfinished work.
  //
  // The siblings each band readiness against a verified pass mark: danish B2, dutch
  // A2, icelandic A2, norwegian B1 in the oral part alone. Sweden now states a level for the
  // citizenship rule (B1 reading and listening, A2 speaking and writing; Migrationsverket), but no
  // language test measures it yet (see LANGUAGE_TEST_HEDGE), and the `cefr` strings
  // below are approximations of where a course or test SITS ("≈A2–B1+"), not a
  // standard anyone is measured against. Collapsing one into a goal would manufacture
  // the very requirement this product refuses to invent.
  //
  // So every language skill here reports the level REACHED (achievedReadout in
  // grading.ts) instead of a readiness band. When a real standard is finally set,
  // add the goal then — sourced, not inferred from these labels.
  blurb: string; // one-line description
  // What the REAL result for this exam is, in one sentence — rendered under every
  // score so the estimate is framed against the right thing.
  //
  // This exists because a single blanket footer cannot be honest across this list.
  // "There is no pass mark to measure this against" is true of the citizenship
  // LANGUAGE component (which we deliberately ship no practice for) and vacuously
  // true of our own B1–B2 ladder — but it is FALSE of Tisus, which is a real
  // examination with a real verdict. Asserting it there would be the mirror image
  // of inventing a standard: denying one that exists.
  //
  // Optional on purpose. An exam whose result basis is not yet sourced must be able
  // to say nothing rather than be forced into a sentence someone made up.
  resultBasis?: string;
  skills: SwedishSkill[];
  knowledge?: boolean; // true = society/citizenship MCQ test (single KNOWLEDGE module)
  lead?: boolean; // the citizenship hook — Medborgarskapsprovet
  mockMinutes: number; // full timed mock duration guidance
  isNew?: boolean; // test is new/provisional — UI must show the hedge
}

// Medborgarskapsprovet is developed, administered and marked by UHR; citizenship
// applications are assessed by Migrationsverket. We never present a practice score
// as an official result from either. UHR explicitly disclaims responsibility for
// unofficial practice tests online — so our not-official framing must stay loud.
export const AUTHORITY = {
  ministry: "UHR (Universitets- och högskolerådet, the Swedish Council for Higher Education)",
  agency: "Migrationsverket (the Swedish Migration Agency)",
} as const;

// Citizenship framing — hedged on purpose, because the test is genuinely new and
// still moving. Everything asserted below is published by UHR or Migrationsverket.
export const CITIZENSHIP_HEDGE = `Under rules in force since 6 June 2026, Swedish citizenship requires eight years in Sweden (the main rule), self-sufficiency, and, for applicants aged 16–66, knowledge of Swedish and of Swedish society. A pass in SFI course D is accepted for the Swedish part; the society part is shown by school or komvux grades, or the civics test (Medborgarskapsprovet). Confirm the current requirements with Migrationsverket before you plan.`;

// The single sentence that governs every claim about the society test's shape.
export const SOCIETY_FORMAT_HEDGE = `It is a paper test in Swedish with four options per question, drawn from UHR's own study book Sverige i fokus. ${PASS_MARK} ${NEXT_TEST}`;

// The language component. Stated plainly rather than implied, so nobody buys a
// subscription expecting practice for a test that does not exist yet.
export const LANGUAGE_TEST_HEDGE = `There is no Swedish-language test for citizenship yet. ${LANGUAGE_TEST} ${LANGUAGE_NOW}`;

// Per-skill readiness thresholds (honest). We show a per-skill readiness band as
// an estimate, clearly labelled — never an official UHR result.
export const READY_PCT = 70; // CLEAR — comfortably meeting the level's demands
export const BORDERLINE_PCT = 55; // BORDERLINE — close, needs consolidation

export const LANGUAGE_SKILLS: LanguageSkill[] = ["READING", "LISTENING", "WRITING", "SPEAKING"];

export const SKILL_LABELS: Record<SwedishSkill, { sv: string; en: string }> = {
  READING: { sv: "Läsförståelse", en: "Reading" },
  LISTENING: { sv: "Hörförståelse", en: "Listening" },
  WRITING: { sv: "Skriftlig framställning", en: "Writing" },
  SPEAKING: { sv: "Muntlig framställning", en: "Speaking" },
  KNOWLEDGE: { sv: "Samhällskunskap", en: "Knowledge" },
};

// Track A — the Swedish language ladder. SFI A–B → SFI C–D → general B1–B2 → Tisus.
// Note what is NOT here: an exam for the citizenship language component. It has no
// published spec (see LANGUAGE_TEST_HEDGE).
export const LANGUAGE_EXAMS: ExamMeta[] = [
  {
    exam: "SFI_AB", track: "GETTING_STARTED", slug: "sfi-ab", name: "SFI Courses A–B", cefr: "≈A1–A2",
    blurb: "The first steps in Svenska för invandrare — everyday Swedish for work, family and daily life.",
    resultBasis:
      "SFI is a course, not a single exam — the result that counts comes from your school's assessment of the course, and Skolverket's SFI scale is not CEFR.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], mockMinutes: 150,
  },
  {
    exam: "SFI_CD", track: "PROFICIENCY", slug: "sfi-cd", name: "SFI Courses C–D", cefr: "≈A2–B1+",
    blurb: "The SFI exit courses. A pass in course D, the highest one, is an accepted proof of Swedish for citizenship.",
    resultBasis:
      "Your teacher sets the course grade from the national test and your other course work. The level shown here is our estimate: SFI does not use the CEFR scale.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], mockMinutes: 180,
  },
  {
    exam: "SVENSKA_B1B2", track: "PROFICIENCY", slug: "svenska-b1b2", name: "General Swedish practice (B1–B2)", cefr: "B1–B2",
    blurb: "General Swedish beyond SFI, referenced to the CEFR levels B1–B2. There is no official exam with this name, and it does not lead to a certificate.",
    resultBasis:
      "This ladder is not an exam and no body awards a result for it — the level shown is only what these tasks evidence.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], mockMinutes: 240,
  },
  {
    exam: "TISUS", track: "UNIVERSITY", slug: "tisus", name: "Tisus", cefr: "University entry",
    blurb: "Test i svenska för universitets- och högskolestudier — the established route into Swedish-taught degree programmes, run by Stockholms universitet.",
    // The one exam here with a real verdict. Say so — denying it would be as
    // dishonest as inventing a standard elsewhere. SU states no CEFR level, so
    // nothing may band a learner against one.
    resultBasis:
      "Tisus is a real examination, judged pass/fail by Stockholms universitet against its own criteria. Stockholms universitet publishes no CEFR level for it.",
    skills: ["READING", "LISTENING", "WRITING", "SPEAKING"], mockMinutes: 300,
  },
];

// Track B — the one Swedish society knowledge test. Multiple-choice, not language
// proficiency. New in 2026 and still provisional: every surface that renders this
// exam must also render SOCIETY_FORMAT_HEDGE.
export const KNOWLEDGE_EXAMS: ExamMeta[] = [
  {
    exam: "MEDBORGARSKAPSPROV", track: "CITIZENSHIP", slug: "medborgarskapsprov", name: "Medborgarskapsprovet", cefr: "Knowledge test",
    blurb: "Sweden's new citizenship test — knowledge of Swedish society, in multiple-choice form, developed and marked by UHR. Applicants aged 16–66 take it if they have no other accepted proof, such as a pass in social studies from school or komvux. The first sitting, on 15 August 2026, was a try-out.",
    resultBasis:
      "UHR shows the pass mark only in each candidate's own results account. Media reported 28 of 40 counted questions (70 %) for the August 2026 try-out; our practice guide line of 70 % is not an official pass mark.",
    skills: ["KNOWLEDGE"], knowledge: true, lead: true, isNew: true, mockMinutes: 90,
  },
];

export const ALL_EXAMS: ExamMeta[] = [...LANGUAGE_EXAMS, ...KNOWLEDGE_EXAMS];

// The goal-based "Choose a Test" tree. Each track is a reason someone studies
// Swedish; the exams under it are what that goal commonly requires.
export interface TrackMeta {
  track: SwedishTrack;
  label: string; // short UI label
  goal: string; // what this path is for
  requires: string; // the exams commonly required, in plain words
  examSlugs: string[]; // ordered exam slugs for this track
  lead?: boolean;
  caveat?: string; // shown wherever the track is surfaced
}

export const TRACKS: TrackMeta[] = [
  {
    track: "CITIZENSHIP", label: "Swedish citizenship", goal: "Working toward Swedish citizenship",
    requires: "Medborgarskapsprovet — the society component",
    examSlugs: ["medborgarskapsprov"], lead: true,
    caveat:
      "SFI course D, Tisus and school or komvux grades are accepted proofs of Swedish; a language test will be introduced at a later time. Citizenship also requires eight years in Sweden (the main rule) and self-sufficiency. Confirm with Migrationsverket.",
  },
  {
    track: "UNIVERSITY", label: "University admission", goal: "Applying to a Swedish-taught degree",
    requires: "Tisus",
    examSlugs: ["tisus"],
  },
  {
    track: "GETTING_STARTED", label: "Getting started", goal: "Starting out in Swedish",
    requires: "SFI Courses A–B (≈A1–A2)",
    examSlugs: ["sfi-ab"],
  },
  {
    track: "PROFICIENCY", label: "Building proficiency", goal: "Getting to a working level of Swedish",
    requires: "SFI Courses C–D → general Swedish (B1–B2)",
    examSlugs: ["sfi-cd", "svenska-b1b2"],
  },
];

export function examBySlug(slug: string): ExamMeta | undefined {
  return ALL_EXAMS.find((e) => e.slug === slug);
}

export function examsByTrack(track: SwedishTrack): ExamMeta[] {
  return ALL_EXAMS.filter((e) => e.track === track);
}

export function trackMeta(track: SwedishTrack): TrackMeta | undefined {
  return TRACKS.find((t) => t.track === track);
}

const LANGUAGE_EXAM_IDS: LanguageExam[] = ["SFI_AB", "SFI_CD", "SVENSKA_B1B2", "TISUS"];
const KNOWLEDGE_EXAM_IDS: KnowledgeExam[] = ["MEDBORGARSKAPSPROV"];

export function isLanguageExam(exam: SwedishExam): exam is LanguageExam {
  return (LANGUAGE_EXAM_IDS as string[]).includes(exam);
}

export function isKnowledgeExam(exam: SwedishExam): exam is KnowledgeExam {
  return (KNOWLEDGE_EXAM_IDS as string[]).includes(exam);
}

/** The lead exam (Medborgarskapsprovet) — the citizenship hook. */
export function leadExam(): ExamMeta {
  return ALL_EXAMS.find((e) => e.lead) ?? KNOWLEDGE_EXAMS[0];
}
