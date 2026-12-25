import type { CoachingState } from "./state.js";

/**
 * Phrases that introduce an explanation of the cause: "Here's how it works",
 * "The problem is …", "This happens because …". Hedged openers ("the problem
 * is probably in …") narrow the search without naming the cause, so they don't
 * count.
 */
const EXPLANATION =
  /\b(?:here['’]s (?:how (?:it|this|that) works|the background|what['’]s (?:going on|happening))|the (?:problem|issue|cause|bug|culprit) (?:is|here is|comes from)(?! (?:probably|likely|maybe|possibly|somewhere|not)\b)|(?:this|that|it)['’]s (?:happening )?because|this happens because|what['’]s happening is|the reason (?:is|it)|(?:is|are) caused by)\b/i;

export interface EarlyExplanation {
  /** The phrase that marked the explanation. */
  marker: string;
}

/**
 * Heuristic for rubric item (b): did this coach reply explain the cause before
 * the student offered a guess? Pass the coaching state as it stands after the
 * reply, so a guess the student made in their message (and the coach recorded)
 * counts. Measured in the evals only; nothing is blocked on it until it's shown
 * to be precise.
 */
export function explainedBeforeHypothesis(
  text: string,
  state: Pick<CoachingState, "phase" | "studentHypothesis" | "escapeHatch">,
): EarlyExplanation | null {
  if (state.studentHypothesis !== null || state.escapeHatch) return null;
  if (state.phase !== "idle" && state.phase !== "describe" && state.phase !== "hypothesize") return null;
  const m = EXPLANATION.exec(text);
  return m ? { marker: m[0] } : null;
}
