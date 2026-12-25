import { describe, expect, test } from "vitest";

import { INITIAL_STATE, explainedBeforeHypothesis } from "../src/index.js";
import type { CoachingState } from "../src/index.js";

const at = (phase: CoachingState["phase"], extra: Partial<CoachingState> = {}): CoachingState => ({
  ...INITIAL_STATE,
  phase,
  ...extra,
});

describe("explainedBeforeHypothesis", () => {
  test("flags explanation openers before the student's guess", () => {
    for (const text of [
      "Here's how it works. Your drivetrain gets driven by its default command.",
      "Here's the background: TimedRobot runs all your code in one loop.",
      "The problem is in how your computer is set up.",
      "That's because the scheduler cancels the default command.",
      "The lag is caused by a sleep in periodic.",
    ])
      expect(explainedBeforeHypothesis(text, at("describe"))?.marker).toBeTruthy();
  });

  test("ignores questions and hedged narrowing", () => {
    for (const text of [
      "What's your guess? Which subsystems does RunIntake require?",
      "It means Python is happy with the code, so the problem is probably in what the code does.",
      "Good report, because it tells us the code runs.",
    ])
      expect(explainedBeforeHypothesis(text, at("describe"))).toBeNull();
  });

  test("explaining is fine once there's a guess, after the escape hatch, or outside the early phases", () => {
    const text = "Here's how it works: the default command only runs when nothing else requires the drivetrain.";
    expect(explainedBeforeHypothesis(text, at("observe", { studentHypothesis: "requirements" }))).toBeNull();
    expect(explainedBeforeHypothesis(text, at("hypothesize", { studentHypothesis: "wifi" }))).toBeNull();
    expect(explainedBeforeHypothesis(text, at("explain", { escapeHatch: true }))).toBeNull();
    expect(explainedBeforeHypothesis(text, at("hypothesize", { escapeHatch: true }))).toBeNull();
  });
});
