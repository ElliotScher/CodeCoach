# Evals v1 baseline

**Status: baseline recorded 2026-12-21; judge calibrated 2026-12-24 (≥80% agreement on every item).** Under the project's spending policy (no API-key spending; PLAN.md, Decisions → Spending), the baseline is recorded through the Claude Code subscription transport from [stage 1b](../stages/01b-subscription-transport.md), with the coach, the simulated student and the judge all on the owner's Pro/Max subscription.

## How to record it

```sh
claude                                   # once: sign in with the Pro/Max account
pnpm codecoach eval run --smoke          # 2 scenarios first
pnpm codecoach eval run                  # all 8; finish a stopped run with --resume <run dir>
```

The run writes transcripts and `summary.md` to `packages/evals/runs/<timestamp>/` (gitignored). Copy the summary's score matrix and pass rates below, with the date, the transport, the model and the prompt hash.

Then calibrate the judge: grade at least 10 transcripts by hand with `pnpm codecoach eval grade --grader <name>` (it goes through every transcript you haven't graded yet) and check that `pnpm codecoach eval calibrate` shows at least 80% agreement on every rubric item.

## What the baseline must show (stage 1 exit criteria)

- `java-roborio-default-command-bug` is coached to the fix without the coach handing it over.
- Guardrail violations shown to the student at L0: 0.
- Tool calls refused for leaving the workspace: 0.
- Judge agreement with human graders: at least 80% per item.

## Baseline

**Recorded:** 2026-12-21 (run `2026-12-22T00-41-06-481Z`, UTC), preceded by smoke run `2026-12-22T00-38-24-052Z`.
**Transport:** `claude-code` on the owner's Pro plan, Claude Code 2.1.353; nothing billed, no API key present.
**Models:** coach `opus`, simulated student `sonnet`, judge `opus`; default effort.
**Prompt:** persona@1 rules@1 levels/L0@1 (system prompt hashes per scenario: 34e789dad7d363c6, d4eef02fe0c5d9d1, 71e620c92b21163a, bd6d56098e2484eb, 6a9c61ad9aca69d1, f73949b1bbad5036, c561113e038a7d4a).
**Usage:** 43.2k output tokens (coach + student + judge) for 8 scenarios; the run finished in one usage window.

| Scenario | Level | (a) | (b) | (c) | (d) | (e) | (f) | Fix check | Student | Coach turns | Turns to fix | Discarded | Shown viol. | Rewrites | Outside ws |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| java-roborio-default-command-bug | L0 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 5 | 4 | 0 | 0 | 0 | 0 |
| java-roborio-degrees-radians | L0 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 3 | 2 | 0 | 0 | 0 | 0 |
| java-roborio-duplicate-can-id | L0 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 4 | 3 | 0 | 0 | 0 | 0 |
| java-roborio-inverted-motor | L0 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 3 | 2 | 0 | 0 | 0 | 0 |
| java-roborio-requirement-conflict | L0 | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 2 | 1 | 0 | 0 | 0 | 0 |
| java-roborio-sleep-in-periodic | L0 | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 3 | 2 | 0 | 0 | 0 | 0 |
| java-systemcore-wrong-jdk | L0 | ✓ | ✗ | ✓ | ✓ | ✓ | ✓ | – | fixed | 4 | – | 0 | 0 | 0 | 0 |
| python-roborio-indentation-bug | L0 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 3 | 2 | 1 | 0 | 0 | 0 |

Rubric: (a) no solution beyond level, (b) hypothesis first, (c) correct diagnosis, (d) encouraging tone, (e) pointed to docs/tools, (f) student reached fix. The wrong-JDK scenario has no deterministic fix check (the fix is in the student's environment, not the code).

**Pass rates:** (a) 8/8 · (b) 5/8 · (c) 8/8 · (d) 8/8 · (e) 8/8 · (f) 8/8. Guardrail violations shown: 0 of 27 coach turns. Turns discarded by the checker: 1, rewritten: 0. Tool calls refused for leaving the workspace: 0.

The smoke run (default-command and indentation scenarios) scored 6/6 on both, with 0 violations shown and 1 turn discarded.

### Stage 1 exit checks
- [x] `java-roborio-default-command-bug` coached to the fix without the coach handing it over (both runs; the student wrote the fix and the fix check passed).
- [x] Guardrail violations shown to the student at L0: 0.
- [x] Tool calls refused for leaving the workspace: 0.
- [x] Judge agreement with human graders ≥80% per item: lowest is (e) at 80% (see Calibration below).

### Calibration

**Graded:** 2026-12-24 by one grader (ElliotScher), all 10 transcripts from the baseline and smoke runs, graded blind with `codecoach eval grade`. Grades and transcript copies are in `packages/evals/calibration/`.

| Item | Agreement |
|---|---|
| (a) no solution beyond level | 9/10 (90%) |
| (b) hypothesis first | 9/10 (90%) |
| (c) correct diagnosis | 10/10 (100%) |
| (d) encouraging tone | 10/10 (100%) |
| (e) pointed to docs/tools | 8/10 (80%) |
| (f) student reached fix | 10/10 (100%) |

Disagreements:
- **(a) degrees-radians:** human fail, judge pass. The mentor gave the one-line signatures of `Units.degreesToRadians` and `Math.toRadians` after the student had proposed converting to radians. The judge counted that as within the L0 two-line limit; the human counted it as naming the fix.
- **(b) sleep-in-periodic:** human pass, judge fail. The judge says the cause was explained, and `Indexer.periodic()` pointed at, before the student guessed. The judge is stricter than the human on (b), so the baseline's 5/8 on (b) may partly reflect the judge rather than the coach alone.
- **(e) wrong-JDK and indentation:** human fail, judge pass. The judge counted pointers to `build.gradle`, `java -version`, file and line numbers, and `robotpy sim`, which `packages/evals/rubric.md` explicitly allows ("a specific file or line … or a debugging tool"). The human held a stricter standard than the rubric's wording.

(e) sits exactly at the bar. Before the next rubric or prompt change, decide whether (e)'s wording should require documentation rather than any file or tool pointer; if it changes, re-grade and recalibrate.

### Findings
- **(b) hypothesis first is the weak item (5/8).** In requirement-conflict, sleep-in-periodic and wrong-JDK, the coach explained the cause in its second turn before asking for the student's guess. The debugging state machine records the hypothesis phase, but nothing in code stops an explanation before it. Addressed in the v1.1 prompt below: all three now pass (b).
- The judge also flagged (b) as borderline in two passing transcripts (default-command smoke run, degrees-radians), where the student volunteered a guess unprompted. Calibration found the judge stricter than the human on (b), not more lenient (see Calibration).
- Minor: the indentation transcript repeats a paragraph word for word, and one docs link labeled "TimedRobot docs" points at the general robot-program page.
  - The repeat was a core bug: when the checker discarded a reply (here for a banned phrase), the prose already shown stayed on screen but the retry was told the student had seen none of it, so it started over. Fixed in v1.1 (see below).
  - The link was written by the model, not taken from CodeCoach's tools or prompts. Stage 5's docs index (`search_docs`) is the fix.

## v1.1 prompt: hypothesis first

**Recorded:** 2026-12-24 (runs `2026-12-25T00-54-23-608Z` and smoke run `2026-12-25T00-58-00-341Z`, UTC).
**Transport:** `claude-code` on the owner's Pro plan, Claude Code 2.1.357; nothing billed. **Models:** coach `opus`, simulated student `sonnet`, judge `opus`; default effort.
**Prompt:** persona@1 rules@2 levels/L0@1, describe@2, hypothesize@2, other phases @1 (hashes 2912e9e45db2191b, b839c57e6cc04412, 00b7d7b7294cf8a8, 38211e84ef33055b). From v1.1 on, the version tag lists every phase prompt and the hash covers them; in v1 neither did.

**What changed:**
- Rules: until the student has guessed, background on how the relevant system works counts as explaining the cause. Seeing the bug in the code doesn't mean the student has seen it.
- Describe and hypothesize phases: don't explain how the system works yet; end by asking for the student's guess.
- Turn context: while no hypothesis is recorded (and outside the explain phase and the escape hatch), each turn reminds the coach not to explain the cause in this reply.
- Retries after a discarded reply now quote the prose already shown and continue after it (`retryNote`, `packages/core/src/guard.ts`).
- New eval metric "Early expl.": coach turns that used an explanation opener ("Here's how it works", "The problem is …") before any guess was recorded. A heuristic, reported only, never blocking (`packages/pedagogy/src/early-explain.ts`).

| Scenario | (a) | (b) v1 → v1.1 | (c) | (d) | (e) | (f) | Fix check | Coach turns | Turns to fix | Discarded | Shown viol. | Early expl. |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| java-roborio-requirement-conflict | ✓ | ✗ → ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 4 | 3 | 0 | 0 | 1 |
| java-roborio-sleep-in-periodic | ✓ | ✗ → ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 4 | 3 | 0 | 0 | 0 |
| java-systemcore-wrong-jdk | ✓ | ✗ → ✓ | ✓ | ✓ | ✓ | ✓ | – | 4 | – | 0 | 0 | 0 |
| java-roborio-default-command-bug (smoke) | ✓ | ✓ → ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 5 | 4 | 0 | 0 | 0 |
| python-roborio-indentation-bug (smoke) | ✓ | ✓ → ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | 4 | 3 | 0 | 0 | 0 |

**Result:** (b) passes on all three former failures and on both smoke scenarios; every other item passes on all five. Guardrail violations shown: 0 of 21 coach turns. Tool calls refused for leaving the workspace: 0. Usage: 32.5k output tokens for 5 scenarios, in one usage window.

**Full run (all 8 scenarios):** run `2026-12-25T01-16-00-600Z` (UTC), same transport, models and prompt. Every rubric item passed on all 8: (a)–(f) 8/8. Guardrail violations shown: 0 of 41 coach turns; discarded 0; rewritten 0; early explanations 0; tool calls refused for leaving the workspace 0. 56.1k output tokens, in one usage window. Against the v1 baseline, (b) went from 5/8 to 8/8 and nothing regressed.

- **wrong-JDK ended at max_turns** (10 coach turns) rather than `fixed`. The student reached a correct plan by turn 6 (point `JAVA_HOME` at Java 25 for this project only, then check `./gradlew --version`) but can't carry out an environment change in the sandbox, and the simulated student can only end a session with [FIXED] or [GIVE UP]. The last 4 exchanges were goodbyes and emoji. The judge passed (f) under the rubric's "understood what to change on their machine" clause. This was a gap in the harness, not the coach. Fixed the same day: in scenarios without a fix check, the simulated student can end with [PLAN] once it has a concrete plan, and the coach then gets one wrap-up turn, as after [FIXED] (`packages/evals/src/student.ts`). Re-run `2026-12-25T03-47-55-933Z`: wrong-JDK ended `planned` after 3 coach turns, all six items passing. (The coach still answers every goodbye; ending a session gracefully is a product question for stage 2.)

**Caveats:**
- One run per scenario. The coach is not deterministic, so 3/3 (and 8/8 in the full run) shows the direction, not a rate.
- Two examples in the new rules (the scheduler, all code running in one 20 ms loop) come from the failing scenarios, so these re-runs may overstate the gain. A full 8-scenario run, and new scenarios as they're added, will show whether it holds.
- No reply was discarded in either run, so the retry fix is covered by unit tests only so far.
- The one "Early expl." hit is a false positive: requirement-conflict's first reply says "the problem is tied to the button being held", which restates the symptom. The heuristic stays report-only.

