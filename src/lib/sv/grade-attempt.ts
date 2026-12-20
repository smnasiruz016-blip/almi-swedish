// Server-authoritative grading for one practice/mock attempt.
//
// The client posts only an itemId + its response. The item — and its answer key — is
// re-loaded server-side by id (getItemById), so a client-supplied key is never trusted
// and the key never had to ship in the served payload.
//
// ── WHAT THIS REPLACED ──
// /api/sv/submit used to destructure `answer`, `taskType`, `skill` and `maxPoints`
// straight off the request body and call gradeObjective(answer, response). A forged POST
// that supplied a key and a response agreeing with it scored 100% — the attacker never
// needed to know the real answer, because they wrote both halves. For MATCHING and CLOZE
// they controlled the denominator too, since maxPoints came from the posted key's own
// length. Every one of those fields is now derived from the loaded item and the body's
// copies are ignored; AttemptBody no longer has a place to put them.
//
// The item's correct answer is returned to the CALLER, which decides whether to disclose
// it: the practice route reveals it after scoring; the mock route withholds it. That
// practice-vs-mock split is decided by WHICH ROUTE runs, not by any client flag.

import { hasPaidAccess } from "@/lib/billing/plans";
import { hasPracticeAccess } from "@/lib/billing/free-access";
import type { TasteUser } from "@/lib/billing/taste";
import { prisma } from "@/lib/prisma";
import { gradeObjective } from "@/lib/sv/grading";
import { getItemById } from "@/lib/sv/items";
import { isMockItemId } from "@/lib/sv/mocks";
import { isPackId } from "@/lib/sv/pack-2026";
import { isObjectiveTask, isFreeSkill } from "@/lib/sv/types";
import type { ObjectiveAnswer } from "@/lib/sv/types";

type PaidUser = Parameters<typeof hasPaidAccess>[0] & TasteUser & { id: string };

/** Everything a client is allowed to say. Note what is ABSENT: no answer, no taskType,
 *  no skill, no maxPoints. Those are facts about the item, and the server owns them. */
export interface AttemptBody {
  itemId?: string;
  response?: unknown;
  selfScore?: number | string | null;
}

export type GradeOutcome =
  | { ok: false; status: number; error: string }
  | {
      ok: true;
      points: number;
      maxPoints: number;
      correct: boolean;
      selfScore: number | string | null;
      /** The item's correct answer — callers reveal this ONLY on the practice path. */
      correctAnswer: ObjectiveAnswer | null;
    };

/** RR-397: `opts.freeTime` lets a free account inside its 48 hours (no card) submit a productive answer for SELF-rating (no AI).
 *  Only the practice route passes it; the full mock route does not, so the mock stays paid only. */
export async function gradeAttempt(
  body: AttemptBody,
  user: PaidUser,
  opts: { freeTime?: boolean } = {},
): Promise<GradeOutcome> {
  const itemId = typeof body.itemId === "string" ? body.itemId : "";
  if (!itemId) return { ok: false, status: 400, error: "Missing itemId" };

  // RR-444: a mock question is marked only by /api/sv/mock/submit, as part of its whole form (which reveals nothing
  // before Finish). A mock id posted here would be a per-question answer oracle, so it is refused.
  if (isMockItemId(itemId)) return { ok: false, status: 400, error: "This task belongs to a mock; finish the mock to see results." };
  if (isPackId(itemId)) return { ok: false, status: 400, error: "This task belongs to a mock; finish the mock to see results." }; // RR-488: the 2026 mocks, same rule

  // An id that resolves to nothing FAILS LOUDLY. Returning a 0/0 "ok" here would be the
  // same defect in a quieter coat: the caller could not tell a wrong answer from an
  // unknown item, and a typo'd id would read as a legitimately failed attempt.
  const item = getItemById(itemId);
  if (!item) return { ok: false, status: 404, error: "Unknown item" };

  const objective = isObjectiveTask(item.taskType);
  const productive = !objective || !isFreeSkill(item.skill);

  // Gate: productive / AI tasks require paid access (owner + comp bypass inside).
  // Derived from the LOADED item's skill and taskType — a client that claimed
  // skill:"READING" over a WRITING item used to walk straight through this.
  if (productive && !(opts.freeTime ? hasPracticeAccess(user) : hasPaidAccess(user))) {
    return { ok: false, status: 402, error: "Productive feedback is a Pro feature" };
  }

  let points = 0;
  let maxPoints = 0;
  let correct = false;
  let readiness: string | null = null;
  const selfScore = body.selfScore ?? null;

  if (objective && item.answer) {
    // Graded against the SERVER-held key, not anything the client supplied.
    const graded = gradeObjective(item.answer, body.response);
    points = graded.points;
    maxPoints = graded.maxPoints;
    correct = maxPoints > 0 && points === maxPoints;
    readiness = correct ? "CLEAR" : "BELOW";
  } else {
    readiness = typeof selfScore === "string" ? selfScore : null;
  }

  // Persistence. itemId is a stable server id rather than a client token. RR-399 A1:
  // SwedishAttempt.itemId is a plain string (no foreign key to the empty SwedishItem
  // table), so this write now saves and the learner's history and progress are kept.
  try {
    await prisma.swedishAttempt.create({
      data: {
        userId: user.id,
        itemId,
        status: objective ? "SCORED" : "EVALUATED",
        response: (body.response ?? { selfScore }) as object,
        points: objective ? points : null,
        maxPoints: objective ? maxPoints : null,
        readiness,
        submittedAt: new Date(),
      },
    });
  } catch (e) {
    // RR-399 A1: the learner keeps the result if the database fails, but the failure is logged loudly, never swallowed.
    console.error("[sv/attempt] SwedishAttempt insert FAILED: the learner's history did not save", e);
  }

  return {
    ok: true,
    points,
    maxPoints,
    correct,
    selfScore,
    correctAnswer: objective ? item.answer : null,
  };
}
