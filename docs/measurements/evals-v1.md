# Evals v1 baseline

**Status: baseline recorded 2026-12-21; judge calibration pending.** Under the project's spending policy (no API-key spending; PLAN.md, Decisions → Spending), the baseline is recorded through the Claude Code subscription transport from [stage 1b](../stages/01b-subscription-transport.md), with the coach, the simulated student and the judge all on the owner's Pro/Max subscription.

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
- [ ] Judge agreement with human graders ≥80% per item: _pending calibration (10 transcripts: the 2 smoke + 8 baseline)._

### Findings
- **(b) hypothesis first is the weak item (5/8).** In requirement-conflict, sleep-in-periodic and wrong-JDK, the coach explained the cause in its second turn before asking for the student's guess. The debugging state machine records the hypothesis phase, but nothing in code stops an explanation before it. Follow-up (not part of this baseline): tighten the coaching rule and consider a checker signal for "cause explained in the describe/hypothesize phase", then re-run those three scenarios.
- The judge also flagged (b) as borderline in two passing transcripts (default-command smoke run, degrees-radians), where the student volunteered a guess unprompted. Calibration will show whether the judge is lenient on (b).
- Minor: the indentation transcript repeats a paragraph word for word, and one docs link labeled "TimedRobot docs" points at the general robot-program page.
