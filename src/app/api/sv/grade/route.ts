// AI grading for the gated productive skills (Writing / Speaking). Sends the task
// + the learner's written answer to Sonnet and returns an HONEST practice
// readiness band (CLEAR / BORDERLINE / BELOW) with constructive, level-aware
// feedback against the exam's own criteria — never an official result from UHR
// (Universitets- och högskolerådet) or any other Swedish authority.
//
// Graceful degradation: if ANTHROPIC_API_KEY is not yet provisioned the route
// returns { ok: true, available: false } (HTTP 200) so the client falls back to
// the honest self-rating flow instead of surfacing a 500.

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { aiGate } from "@/lib/billing/free-access";
import { aiFeatureFor, countAiScored } from "@/lib/sv/free-ai-used";
import { prisma } from "@/lib/prisma";
import { getAnthropicClient, recordCost } from "@/lib/ai/anthropic-client";
import { MODELS } from "@/lib/ai/models";
import { examBySlug } from "@/lib/sv/registry";
import { MIN_GRADE_CHARS, gradableLength } from "@/lib/sv/length";
import { packTaskById } from "@/lib/sv/pack-2026";
import { isCefrLevel, levelInstruction } from "@smnasiruz016-blip/almi-data";
import type { CefrLevel } from "@smnasiruz016-blip/almi-data";
import type { SwedishSkill, SwedishTaskType } from "@/lib/sv/types";

export const runtime = "nodejs";
export const maxDuration = 60;

interface GradeBody {
  itemId?: string;
  exam?: string;
  skill?: SwedishSkill;
  taskType?: SwedishTaskType;
  /** The level THIS task is pitched at. The exam's `cefr` is a display label and may be
   *  a range ("A1–B1") or not a level at all ("Knowledge test") — see below. */
  cefr?: CefrLevel;
  title?: string;
  prompt?: string;
  criteria?: string[];
  response?: string;
}

type Band = "CLEAR" | "BORDERLINE" | "BELOW";
const BANDS: Band[] = ["CLEAR", "BORDERLINE", "BELOW"];

interface AiFeedback {
  band: Band;
  summary: string;
  strengths: string[];
  improvements: string[];
}

function keyAvailable(): boolean {
  const k = process.env.ANTHROPIC_API_KEY;
  return !!k && k.length >= 20 && k !== "TODO_FOUNDER_PROVIDES";
}

// Defensive JSON extraction — models occasionally wrap JSON in prose or fences.
function parseFeedback(raw: string): AiFeedback | null {
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  let obj: unknown;
  try {
    obj = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return null;
  }
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;
  const band = typeof o.band === "string" ? o.band.toUpperCase() : "";
  if (!BANDS.includes(band as Band)) return null;
  const summary = typeof o.summary === "string" ? o.summary.trim() : "";
  if (!summary) return null;
  const toList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, 5) : [];
  return {
    band: band as Band,
    summary,
    strengths: toList(o.strengths),
    improvements: toList(o.improvements),
  };
}

export async function POST(req: Request): Promise<NextResponse> {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "Not authenticated" }, { status: 401 });
  }

  let body: GradeBody;
  try {
    body = (await req.json()) as GradeBody;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid body" }, { status: 400 });
  }

  // RR-488: a 2026 mock task is judged on the task the SERVER holds, whatever the browser sent along
  const pack = packTaskById(body.itemId ?? "");
  if (pack) {
    const { seed } = pack;
    body = { itemId: pack.id, response: body.response, skill: seed.skill, taskType: seed.taskType, cefr: pack.cefr, prompt: seed.prompt, criteria: (seed.payload as { criteria: string[] }).criteria };
  }

  const response = (body.response ?? "").trim();
  // RR-458b: the floor counts real words only, so "— — — — — — — — — — —" never reaches the AI
  if (gradableLength(response) < MIN_GRADE_CHARS) {
    return NextResponse.json(
      { ok: false, error: "Write a fuller answer before requesting feedback." },
      { status: 400 },
    );
  }

  // Key not provisioned yet → tell the client to fall back to self-rating.
  if (!keyAvailable()) {
    return NextResponse.json({ ok: true, available: false });
  }

  // RR-397: paid users as before (owner + comp bypass live inside hasPaidAccess); a free account (48 hours, no card) gets ONE
  // AI-scored Writing and ONE AI-scored Speaking, within today's free-AI budget. "Used" = the AI scorings this account already
  // RECEIVED, read from the cost ledger (a success row is written only after the model answered). RR-399: the ledger count stays
  // (it is correct and simple); the real guard against two requests at once is the atomic FreeAiUse claim inside aiGate(). The
  // gate is asked AFTER the answer and key checks above, so a free use reserved here is always followed by the AI call.
  const kind = body.taskType === "SPEAKING_PROMPT" ? "SPEAKING" : "WRITING";
  const feature = aiFeatureFor(kind);
  const gate = await aiGate(user, kind, () => countAiScored(user.id, kind));
  if (!gate.ok) return NextResponse.json(gate.body, { status: gate.status });

  const exam = body.exam ? examBySlug(body.exam) : undefined;
  const examName = pack?.examName ?? exam?.name ?? "the Swedish exam";
  // The level to judge THIS task at.
  //
  // This was `exam?.cefr`, which is the registry entry's DISPLAY LABEL — and the labels
  // are not levels. Here they include "A1–A2", "A2–B1", "B1–B2" and "Knowledge test",
  // so the model was told things like "(CEFR A2–B1)" — a two-level span no single task
  // sits at — or, worse, "(CEFR Knowledge test)", which means nothing at all. A range
  // cannot be a standard: the same answer passes as A2 and fails as B1 depending on
  // where the model happens to aim.
  //
  // Order: the task's own level; else the exam's label ONLY IF it really is a single
  // CEFR level (isCefrLevel rejects "A2–B1" and "Knowledge test"); else no level, and
  // the model is told to assume none rather than be handed a guess.
  const cefr: CefrLevel | null = isCefrLevel(body.cefr)
    ? body.cefr
    : isCefrLevel(exam?.cefr)
      ? (exam.cefr as CefrLevel)
      : null;
  const levelPhrase = cefr ?? "the task's own criteria";
  const isSpeaking = body.taskType === "SPEAKING_PROMPT";
  const criteria = (body.criteria ?? []).filter((c) => typeof c === "string" && c.trim().length > 0);

  const system = [
    `You are an experienced Swedish-language examiner for ${examName}.`,
    levelInstruction(cefr ?? undefined),
    `You give an HONEST practice readiness estimate against the task's own criteria — this is a study aid, never an official UHR result, and you never claim otherwise.`,
    isSpeaking
      ? `This is a SPEAKING task; the learner has typed the answer they would say aloud, so judge content, structure, range and appropriacy, not pronunciation.`
      : `This is a WRITING task; judge task fulfilment, coherence, range and accuracy at ${levelPhrase}.`,
    `Be constructive, specific and level-aware. Do not inflate. Reply with STRICT JSON only, no prose, no code fences, in this exact shape:`,
    `{"band":"CLEAR|BORDERLINE|BELOW","summary":"1-2 sentence honest estimate","strengths":["..."],"improvements":["..."]}`,
    `Bands: CLEAR = comfortably meets the criteria at ${levelPhrase}; BORDERLINE = partially meets them, could go either way; BELOW = does not yet meet them.`,
  ].join(" ");

  const userMsg = [
    body.title ? `Task: ${body.title}` : null,
    body.prompt ? `Instructions: ${body.prompt}` : null,
    criteria.length ? `Criteria the answer should meet:\n- ${criteria.join("\n- ")}` : null,
    `\nLearner's answer:\n"""${response.slice(0, 6000)}"""`,
  ]
    .filter(Boolean)
    .join("\n");

  let feedback: AiFeedback | null = null;
  try {
    const client = getAnthropicClient();
    const msg = await client.messages.create({
      model: MODELS.SONNET,
      max_tokens: 700,
      temperature: 0.2,
      system,
      messages: [{ role: "user", content: userMsg }],
    });

    await recordCost({
      userId: user.id,
      feature, // RR-397: per kind (writing / speaking), so the free 1-of-each rule can count it
      model: MODELS.SONNET,
      usage: {
        inputTokens: msg.usage.input_tokens,
        outputTokens: msg.usage.output_tokens,
      },
      success: true,
    });

    const text = msg.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("");
    feedback = parseFeedback(text);
  } catch (e) {
    await recordCost({
      userId: user.id,
      feature, // RR-397: per kind (writing / speaking), so the free 1-of-each rule can count it
      model: MODELS.SONNET,
      usage: { inputTokens: 0, outputTokens: 0 },
      success: false,
      errorMessage: e instanceof Error ? e.message : String(e),
    });
    // RR-399 A3: the learner received nothing, so the free use is given back.
    await gate.release();
    // Fall back to self-rating rather than 500 on a transient model error.
    return NextResponse.json({ ok: true, available: false });
  }

  if (!feedback) {
    await gate.release(); // RR-399 A3: no usable feedback, so the free use is given back
    return NextResponse.json({ ok: true, available: false });
  }

  // Persistence. RR-399 A1: SwedishAttempt.itemId is a plain string (no foreign key to the
  // empty SwedishItem table), so this write now saves. A request without an itemId skips it.
  if (body.itemId) {
    try {
      await prisma.swedishAttempt.create({
        data: {
          userId: user.id,
          itemId: body.itemId,
          status: "EVALUATED",
          response: { text: response } as object,
          aiFeedback: feedback as unknown as object,
          readiness: feedback.band,
          submittedAt: new Date(),
        },
      });
    } catch (e) {
      // RR-399 A1: the learner still gets the feedback if the database fails, but the failure is logged loudly, never swallowed.
      console.error("[sv/grade] SwedishAttempt insert FAILED: the learner's history did not save", e);
    }
  }

  return NextResponse.json({ ok: true, available: true, ...feedback });
}
