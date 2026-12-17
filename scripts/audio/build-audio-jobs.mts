// RR-444 · the list of listening clips to pre-render ONCE (scripts/audio/render-edge.py reads it). Built in TypeScript
// because a practice clip is named by the item's stableItemId (a SHA-256 over the item, src/lib/sv/item-id.ts).
//
//   npx tsx scripts/audio/build-audio-jobs.mts      → scripts/audio/audio-jobs.json
//
// Voices (free Edge, edge-tts, no key): sv-SE-MattiasNeural (male) and sv-SE-SofieNeural (female), the only two Swedish
// voices Edge offers. A third speaker in a scene reuses a voice at a lower pitch to stay distinguishable.
//
// Speaker labels are NEVER spoken. 55 of the 60 transcripts are one voice (announcements, messages, lectures), spoken
// exactly as written. 5 Tisus seminars are dialogues whose lines START with a label ("STUDENT A: …", "HANDLEDARE: …").
// Those labels are listed here BY HAND (checked against every "Word:" in all 60 transcripts; the other colons are
// ordinary prose such as "en sak: …"), each mapped to a voice; the text is split at line-start labels only.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { getItems, stableItemId } from "../../src/lib/sv/items";

const MATTIAS = "sv-SE-MattiasNeural";
const SOFIE = "sv-SE-SofieNeural";
type Turn = { voice: string; pitch: number; text: string };
type Job = { name: string; out: string; url: string; rate: number; turns: Turn[]; kind: "practice"; title: string };

const RATE: Record<string, number> = { A1: -10, A2: -8, B1: -5, B2: 0, C1: 0 };

// The five seminar dialogues: label → [voice, pitch offset in Hz]
const SEMINAR: Record<string, [string, number]> = {
  HANDLEDARE: [SOFIE, 0],
  STUDENT: [MATTIAS, 0],
  "STUDENT A": [MATTIAS, 0],
  "STUDENT B": [MATTIAS, -14],
};
const DIALOGUES: Record<string, Record<string, [string, number]>> = {
  "Seminar: correlation and causation": SEMINAR,
  "Seminar: sample selection": SEMINAR,
  "Seminar: choosing a research question": SEMINAR,
  "Seminar: interview methodology": SEMINAR,
  "Seminar: replication": SEMINAR,
};

function splitDialogue(text: string, labels: Record<string, [string, number]>): Turn[] {
  const turns: Turn[] = [];
  const names = Object.keys(labels).sort((a, b) => b.length - a.length);
  for (const line of text.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const name = names.find((n) => line.startsWith(`${n}:`));
    if (!name) throw new Error(`dialogue line without a known label: ${line.slice(0, 40)}`);
    const [voice, pitch] = labels[name];
    turns.push({ voice, pitch, text: line.slice(name.length + 1).trim() });
  }
  return turns;
}

const jobs: Job[] = [];
const seenIds = new Set<string>();
for (const it of getItems({}).filter((i) => i.skill === "LISTENING")) {
  const id = stableItemId(it);
  if (seenIds.has(id)) throw new Error(`duplicate practice id ${id}`);
  seenIds.add(id);
  const text = String((it.payload as { transcript?: string }).transcript ?? "").trim();
  if (!text) throw new Error(`${it.title}: no transcript`);
  if (!DIALOGUES[it.title] && /^[A-ZÅÄÖ ]{3,}:/m.test(text)) throw new Error(`${it.title}: looks like a labelled dialogue but is not listed`);
  const turns = DIALOGUES[it.title]
    ? splitDialogue(text, DIALOGUES[it.title])
    : [{ voice: parseInt(id.slice(-1), 16) % 2 ? MATTIAS : SOFIE, pitch: 0, text }];
  jobs.push({ kind: "practice", title: it.title, name: id, out: `public/audio/sv/practice/${id}.mp3`, url: `/audio/sv/practice/${id}.mp3`, rate: RATE[it.cefr ?? ""] ?? 0, turns });
}
const used = Object.keys(DIALOGUES).filter((t) => jobs.some((j) => j.title === t));
if (used.length !== Object.keys(DIALOGUES).length) throw new Error(`a dialogue title was not found: ${Object.keys(DIALOGUES).filter((t) => !used.includes(t))}`);
writeFileSync(join(process.cwd(), "scripts", "audio", "audio-jobs.json"), JSON.stringify(jobs, null, 2) + "\n");
console.log(`${jobs.length} clips (dialogues ${used.length}, turns ${jobs.filter((j) => j.turns.length > 1).map((j) => j.turns.length).join("/")})`);
