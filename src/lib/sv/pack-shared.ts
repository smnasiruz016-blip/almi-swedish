// RR-488 · what the browser and the server share about the 2026 mocks (society test, SFI course D, Tisus).
// Imports nothing from the packs: no key, reason, transcript or model answer can reach the page through this file. The packs
// themselves are read only by pack-2026.ts (server).

export interface PackOption { id: string; text: string }
export interface PackQuestion { id: string; stem: string; options: PackOption[] }

export type PackPart =
  | { kind: "quiz"; id: string; title: string | null; from: number; items: PackQuestion[] }
  /** a recording, played twice in a row with a fixed pause, no controls */
  | { kind: "listen"; id: string; title: string; instruction: string; audio: string; pause: number }
  | { kind: "text"; id: string; title: string; body: string }
  /** short answers the learner types */
  | { kind: "short"; id: string; title: string; from: number; items: { id: string; stem: string }[] }
  | { kind: "write"; id: string; title: string; prompt: string; promptEn: string; min: number; max: number; target: string }
  | { kind: "speak"; id: string; tasks: PackSpeakTask[] };

export interface PackSpeakTask { id: string; title: string; note: string | null; prompt: string; promptEn: string; prep: number; seconds: number }
export interface PackSection { code: string; name: string; minutes: number; notes: string[]; parts: PackPart[] }
export type PackGroup = "civics" | "chapter" | "sfid" | "tisus";
export interface PackMockClient {
  slug: string; group: PackGroup; title: string; lead: string;
  /** what this is NOT, where a learner could think otherwise */
  label: string | null;
  sections: PackSection[];
}

/* ── what comes back after Finish ─────────────────────────────────────────────────────────────────────────────────── */
export interface PackMark { id: string; ok: boolean; answer: string; reason: string; evidence: string | null; source: { title: string; url: string; page: string; checked: string } | null }
export interface PackModel { texts: { title: string; text: string }[]; lines: { who: string; text: string }[]; audio: string | null; note: string | null; points: string[] }
export interface PackReveal {
  marks: PackMark[];
  /** right answers, in all and per part or chapter; `href` is the practice set for that chapter */
  score: { right: number; of: number; parts: { name: string; right: number; of: number; href: string | null }[] } | null;
  /** our own practice guide line, never an official pass mark */
  guide: { need: number; text: string } | null;
  transcripts: Record<string, { who: string; text: string }[]>;
  models: Record<string, PackModel>;
}

export const PLAYS_IN_A_ROW = 2;
export const sectionMinutes = (m: Pick<PackMockClient, "sections">) => m.sections.reduce((n, s) => n + s.minutes, 0);
