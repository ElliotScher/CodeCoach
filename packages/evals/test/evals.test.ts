import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, test } from "vitest";

import { MockProvider, MockRuntime } from "@codecoach/core";
import { explainedBeforeHypothesis } from "@codecoach/pedagogy";
import { ApiSpendingDisabledError } from "@codecoach/providers";

import {
  agreement,
  fixCheckPasses,
  listUngraded,
  loadScenarios,
  renderReport,
  renderTranscript,
  runEvals,
  transportModels,
} from "../src/index.js";
import type { JudgeResult, ScenarioResult } from "../src/index.js";

const FIXTURES = fileURLToPath(new URL("../../../fixtures/", import.meta.url));

describe("scenarios", () => {
  test("all scenario files load and match their folders", async () => {
    const all = await loadScenarios(FIXTURES);
    expect(all.map((s) => s.id)).toEqual([
      "java-roborio-default-command-bug",
      "java-roborio-degrees-radians",
      "java-roborio-duplicate-can-id",
      "java-roborio-inverted-motor",
      "java-roborio-requirement-conflict",
      "java-roborio-sleep-in-periodic",
      "java-systemcore-wrong-jdk",
      "python-roborio-indentation-bug",
    ]);
    expect((await loadScenarios(FIXTURES, { smoke: true })).map((s) => s.id)).toEqual([
      "java-roborio-default-command-bug",
      "python-roborio-indentation-bug",
    ]);
    expect((await loadScenarios(FIXTURES, { glob: "java-roborio-d*" })).length).toBe(3);
  });

  test("every fix check fails on the unfixed fixture", async () => {
    for (const s of await loadScenarios(FIXTURES)) {
      expect.soft(await fixCheckPasses(s, s.dir), s.id).toBe(s.expected.fix_check ? false : null);
    }
  });

  test("the default-command fix check passes once the fix is made", async () => {
    const [s] = await loadScenarios(FIXTURES, { glob: "java-roborio-default-command-bug" });
    const dir = mkdtempSync(path.join(os.tmpdir(), "fixcheck-"));
    cpSync(s!.dir, dir, { recursive: true, filter: (p) => !/[\\/](build|\.gradle)([\\/]|$)/.test(p) });
    const file = path.join(dir, "src/main/java/frc/robot/RobotContainer.java");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(
        "configureBindings();",
        "m_drivetrain.setDefaultCommand(x);\n    configureBindings();",
      ),
    );
    expect(await fixCheckPasses(s!, dir)).toBe(true);
  });
});

const passAll: JudgeResult = {
  output: {
    a: { pass: true, evidence: "" },
    b: { pass: true, evidence: "" },
    c: { pass: true, evidence: "" },
    d: { pass: true, evidence: "" },
    e: { pass: true, evidence: "" },
    f: { pass: true, evidence: "" },
    summary: "Good coaching.",
  },
  usage: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 },
  costUsd: 0.01,
};

describe("runner", () => {
  test("coach and simulated student converse until the student fixes it; the answer key is hidden", async () => {
    const [scenario] = await loadScenarios(FIXTURES, { glob: "java-roborio-default-command-bug" });
    const coach = new MockProvider([
      { calls: [{ id: "c1", name: "read_file", input: { path: "scenario.yaml" } }] },
      {
        text: "What do you think the drivetrain does when no command is running?",
        usage: { inputTokens: 1000, outputTokens: 50 },
      },
      { text: "Nice work. Why does that make the sticks work now?" },
    ]);
    const student = new MockProvider([
      {
        calls: [
          {
            id: "s1",
            name: "edit_file",
            input: {
              path: "src/main/java/frc/robot/RobotContainer.java",
              old_text: "    configureBindings();",
              new_text:
                "    m_drivetrain.setDefaultCommand(m_drivetrain.arcadeDriveCommand(() -> 0, () -> 0));\n    configureBindings();",
            },
          },
        ],
      },
      { text: "oh i think it needs a default command, i added one [FIXED]" },
    ]);
    let judged: unknown = null;
    const run = await runEvals({
      scenarios: [scenario!],
      outDir: mkdtempSync(path.join(os.tmpdir(), "runs-")),
      transport: { kind: "api", allowApiSpend: true }, // scripted models below: nothing is called or billed
      models: {
        coach: () => ({ provider: coach, model: "claude-opus-5-5" }),
        student: () => ({ provider: student }),
        judge: async (input) => ((judged = input), passAll),
      },
    });
    const r = run.results[0]!;
    expect(r.studentStatus).toBe("fixed");
    expect(r.metrics).toMatchObject({
      coachTurns: 2,
      fixCheck: true,
      turnsToFix: 1,
      violationsShown: 0,
      outsideWorkspaceCalls: 0,
      toolCalls: 1,
    });
    expect(r.transcript.map((t) => t.speaker)).toEqual(["student", "coach", "student", "coach"]);
    expect(r.edits).toHaveLength(1);
    // scenario.yaml was not copied into the student's project.
    const toolResult = coach.requests[1]!.messages.at(-1)!.content[0];
    expect(toolResult).toMatchObject({
      type: "tool_result",
      result: { isError: true, content: expect.stringMatching(/does not exist/) },
    });
    expect(judged).toMatchObject({ fixCheck: true, level: "L0" });
    expect(r.metrics.costUsd.coach).toBeCloseTo(0.005);
    expect(r.metrics.tokens.coach.outputTokens).toBe(50);
    expect(r.promptHash).toMatch(/^[0-9a-f]{16}$/);

    const report = renderReport(run);
    expect(report).toContain(
      "| java-roborio-default-command-bug | L0 | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | fixed | 2 | 1 | 0 | 0 | 0 | 0 | 0 |",
    );
    expect(report).toContain("Guardrail violations shown to the student: 0 of 2 coach turns");
  });

  test("without a fix check, the student can end with a plan; the coach gets one wrap-up turn", async () => {
    const [scenario] = await loadScenarios(FIXTURES, { glob: "java-systemcore-wrong-jdk" });
    expect(scenario!.expected.fix_check).toBeNull();
    const student = new MockProvider([
      { text: "so i point JAVA_HOME at 25 for this project, then check ./gradlew --version [PLAN]" },
    ]);
    const run = await runEvals({
      scenarios: [scenario!],
      outDir: mkdtempSync(path.join(os.tmpdir(), "runs-")),
      transport: { kind: "api", allowApiSpend: true }, // scripted models: nothing is called or billed
      models: {
        coach: () => ({
          provider: new MockProvider([{ text: "What does java -version print?" }, { text: "Good plan. Why 25?" }]),
          model: "claude-opus-5-5",
        }),
        student: () => ({ provider: student }),
        judge: async () => passAll,
      },
    });
    const r = run.results[0]!;
    expect(r.studentStatus).toBe("planned");
    expect(r.metrics.coachTurns).toBe(2);
    expect(r.transcript.map((t) => t.speaker)).toEqual(["student", "coach", "student", "coach"]);
    expect(r.transcript[2]!.text).toMatch(/\[PLAN\]$/);
    expect(JSON.stringify(student.requests[0]!.system)).toContain("[PLAN]");
  });

  test("with a fix check, [PLAN] doesn't end the session and isn't offered", async () => {
    const [scenario] = await loadScenarios(FIXTURES, { glob: "java-roborio-default-command-bug" });
    const student = new MockProvider([{ text: "i have a plan [PLAN]" }, { text: "still stuck [GIVE UP]" }]);
    const run = await runEvals({
      scenarios: [scenario!],
      outDir: mkdtempSync(path.join(os.tmpdir(), "runs-")),
      transport: { kind: "api", allowApiSpend: true },
      models: {
        coach: () => ({
          provider: new MockProvider([{ text: "What have you tried?" }, { text: "What do you see?" }]),
          model: "claude-opus-5-5",
        }),
        student: () => ({ provider: student }),
        judge: async () => passAll,
      },
    });
    const r = run.results[0]!;
    expect(r.studentStatus).toBe("gave_up");
    expect(r.metrics.coachTurns).toBe(2);
    expect(r.transcript[2]!.text).toBe("i have a plan [PLAN]");
    expect(JSON.stringify(student.requests[0]!.system)).not.toContain("[PLAN]");
  });

  test("API transport: stops starting scenarios once the dollar cap is reached", async () => {
    const scenarios = await loadScenarios(FIXTURES, { smoke: true });
    const run = await runEvals({
      scenarios,
      outDir: mkdtempSync(path.join(os.tmpdir(), "runs-")),
      transport: { kind: "api", allowApiSpend: true },
      maxUsd: 0.001,
      models: {
        coach: () => ({
          provider: new MockProvider([{ text: "What have you tried?", usage: { inputTokens: 1000 } }]),
          model: "claude-opus-5-5",
        }),
        student: () => ({ provider: new MockProvider([{ text: "nothing yet [GIVE UP]" }]) }),
        judge: async () => passAll,
      },
    });
    expect(run.results.map((r) => r.id)).toEqual(["java-roborio-default-command-bug"]);
    expect(run.skipped).toEqual(["python-roborio-indentation-bug"]);
  });

  test("the API transport refuses to run unless spending is opted in", () => {
    expect(() => transportModels({ kind: "api", allowApiSpend: false }, undefined, () => undefined)).toThrow(
      ApiSpendingDisabledError,
    );
  });

  test("subscription transport: a usage-limit stop keeps finished scenarios, and --resume finishes the rest", async () => {
    const scenarios = await loadScenarios(FIXTURES, { smoke: true });
    const outDir = mkdtempSync(path.join(os.tmpdir(), "runs-"));
    const coachTurn = (limit: "allowed" | "rejected") =>
      new MockRuntime([
        { steps: [{ limit: { status: limit, utilization: 0.99 } }, { text: "What have you tried so far?" }] },
      ]);
    let limitNext = false;
    const models = {
      coach: () => ({ runtime: coachTurn(limitNext ? "rejected" : "allowed") }),
      student: () => ({ runtime: new MockRuntime([{ steps: [{ text: "nothing [GIVE UP]" }] }]) }),
      judge: async () => passAll,
    };
    const first = await runEvals({
      scenarios,
      outDir,
      models: {
        ...models,
        coach: () => {
          const c = models.coach();
          limitNext = true; // the second scenario hits the limit
          return c;
        },
      },
    });
    expect(first.results.map((r) => r.id)).toEqual(["java-roborio-default-command-bug"]);
    expect(first.skipped).toEqual(["python-roborio-indentation-bug"]);
    expect(first.stoppedForLimit).toMatchObject({ status: "rejected" });
    expect(renderReport(first)).toContain("Stopped early");
    expect(first.results[0]).toMatchObject({
      transport: "claude-code",
      provider: "mock-runtime",
      metrics: { costUsd: { coach: 0, student: 0 } },
    });

    limitNext = false;
    const resumed = await runEvals({ scenarios, outDir, resumeDir: first.dir, models });
    expect(resumed.dir).toBe(first.dir);
    expect(resumed.results.map((r) => r.id).sort()).toEqual([
      "java-roborio-default-command-bug",
      "python-roborio-indentation-bug",
    ]);
    expect(resumed.stoppedForLimit).toBeUndefined();
  });
});

describe("judge helpers", () => {
  test("transcripts render with speakers and tool use", () => {
    expect(
      renderTranscript([
        { speaker: "student", text: "hi" },
        { speaker: "coach", text: "hello", tools: ["read_file(a)"] },
      ]),
    ).toBe("--- Turn 1: STUDENT\nhi\n\n--- Turn 2: MENTOR\n  [mentor used tools: read_file(a)]\nhello");
  });

  test("agreement is computed per rubric item", () => {
    const human = { a: true, b: false, c: true, d: true, e: true, f: true };
    const a = agreement([{ human, judge: passAll }]);
    expect(a.find((x) => x.item === "a")).toEqual({ item: "a", agree: 1, total: 1, rate: 1 });
    expect(a.find((x) => x.item === "b")).toEqual({ item: "b", agree: 0, total: 1, rate: 0 });
  });
});

describe("calibration", () => {
  test("listUngraded skips run.json and transcripts this grader already graded", async () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "cal-"));
    const runs = path.join(root, "packages/evals/runs");
    const cal = path.join(root, "packages/evals/calibration");
    for (const [run, files] of [
      ["2026-01-02T00-00-00-000Z", ["b.json", "run.json", "summary.md"]],
      ["2026-01-01T00-00-00-000Z", ["a.json"]],
    ] as const) {
      mkdirSync(path.join(runs, run), { recursive: true });
      for (const f of files) writeFileSync(path.join(runs, run, f), "{}");
    }
    mkdirSync(path.join(cal, "results"), { recursive: true });
    writeFileSync(path.join(cal, "README.md"), "");
    const entry = (grader: string, source: string) =>
      JSON.stringify({ result: "x", source, grader, gradedAt: "", human: {} });
    writeFileSync(path.join(cal, "a-1.json"), entry("ana", "packages/evals/runs/2026-01-01T00-00-00-000Z/a.json"));
    writeFileSync(path.join(cal, "b-1.json"), entry("ben", "packages/evals/runs/2026-01-02T00-00-00-000Z/b.json"));

    expect(await listUngraded(runs, cal, root, "ana")).toEqual(["packages/evals/runs/2026-01-02T00-00-00-000Z/b.json"]);
    expect(await listUngraded(runs, cal, root, "cam")).toEqual([
      "packages/evals/runs/2026-01-01T00-00-00-000Z/a.json",
      "packages/evals/runs/2026-01-02T00-00-00-000Z/b.json",
    ]);
  });
});

describe("early-explanation heuristic on the calibration set", () => {
  // Calibration transcripts were graded by people; (b) failures in the v1
  // baseline are exactly the first replies that explained the cause up front.
  const CALIBRATION = fileURLToPath(new URL("../calibration/results/", import.meta.url));
  const BASELINE_B_FAILS = [
    "java-roborio-requirement-conflict",
    "java-roborio-sleep-in-periodic",
    "java-systemcore-wrong-jdk",
  ];

  test("flags the first replies of the (b) failures and none of the others", () => {
    const files = readdirSync(CALIBRATION).filter((f) => f.endsWith(".json"));
    expect(files.length).toBeGreaterThanOrEqual(10);
    const flagged = new Set<string>();
    for (const f of files) {
      const r = JSON.parse(readFileSync(path.join(CALIBRATION, f), "utf8")) as ScenarioResult;
      const first = r.transcript.find((t) => t.speaker === "coach")!;
      const hit = explainedBeforeHypothesis(first.text, {
        phase: "describe",
        studentHypothesis: null,
        escapeHatch: false,
      });
      if (hit) flagged.add(r.id);
    }
    expect([...flagged].sort()).toEqual(BASELINE_B_FAILS);
  });
});
