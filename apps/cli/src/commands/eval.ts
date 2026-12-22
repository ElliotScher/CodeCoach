import { copyFileSync, mkdirSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";

import type { Effort } from "@codecoach/core";
import {
  RUBRIC_ITEMS,
  RUBRIC_LABELS,
  agreement,
  listUngraded,
  loadCalibration,
  loadScenarios,
  renderTranscript,
  runEvals,
  writeReport,
} from "@codecoach/evals";
import type { CalibrationEntry, EvalTransport, RubricItem, ScenarioResult } from "@codecoach/evals";
import { assertApiSpendAllowed, assertSubscriptionAuth } from "@codecoach/providers";

import { bold, dim, red, yellow } from "../term.js";

/** Finds the repo root (the folder with pnpm-workspace.yaml) from the current directory. */
async function repoRoot(): Promise<string> {
  for (let dir = process.cwd(); ; dir = path.dirname(dir)) {
    if (await fs.stat(path.join(dir, "pnpm-workspace.yaml")).catch(() => null)) return dir;
    if (path.dirname(dir) === dir) throw new Error("run this from inside the CodeCoach repo");
  }
}

export interface EvalRunOptions {
  scenarios?: string;
  smoke?: boolean;
  provider: "claude-code" | "anthropic";
  allowApiSpend?: boolean;
  /** Coach model (claude-code: opus/sonnet/haiku). */
  model?: string;
  studentModel?: string;
  judgeModel?: string;
  effort?: Effort;
  maxUsd: number;
  resume?: string;
  yes?: boolean;
}

export async function evalRun(opts: EvalRunOptions): Promise<void> {
  const root = await repoRoot();
  const scenarios = await loadScenarios(path.join(root, "fixtures"), {
    ...(opts.scenarios ? { glob: opts.scenarios } : {}),
    ...(opts.smoke ? { smoke: true } : {}),
  });
  if (!scenarios.length) {
    console.error(red("No scenarios matched."));
    process.exitCode = 1;
    return;
  }
  const transport: EvalTransport =
    opts.provider === "anthropic"
      ? { kind: "api", allowApiSpend: Boolean(opts.allowApiSpend), ...(opts.model ? { model: opts.model } : {}) }
      : {
          kind: "claude-code",
          ...(opts.model ? { coachModel: opts.model } : {}),
          ...(opts.studentModel ? { studentModel: opts.studentModel } : {}),
          ...(opts.judgeModel ? { judgeModel: opts.judgeModel } : {}),
        };
  try {
    if (transport.kind === "api") assertApiSpendAllowed("API evals", transport.allowApiSpend);
    else assertSubscriptionAuth();
  } catch (err) {
    console.error(red(err instanceof Error ? err.message : String(err)));
    process.exitCode = 1;
    return;
  }
  console.log(`${bold("Eval run")}: ${scenarios.length} scenario(s): ${scenarios.map((s) => s.id).join(", ")}`);
  if (transport.kind === "claude-code") {
    console.log(
      `Runs on your Claude subscription through Claude Code: coach ${transport.coachModel ?? "opus"}, simulated student ${transport.studentModel ?? "sonnet"}, judge ${transport.judgeModel ?? "opus"}. ` +
        "Nothing is billed, but each scenario uses a few dozen model turns of your usage limits. " +
        "If a limit is reached the run stops cleanly; finish it later with --resume.",
    );
  } else {
    console.log(
      `Bills your Anthropic API key (spending opted in). Stops starting new scenarios at $${opts.maxUsd.toFixed(2)}.`,
    );
  }
  if (!opts.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(
      yellow(
        transport.kind === "claude-code"
          ? "Use your subscription for this run? [y/N] "
          : "Spend real money on this run? [y/N] ",
      ),
    );
    rl.close();
    if (!/^y(es)?$/i.test(answer.trim())) {
      console.log("Cancelled.");
      return;
    }
  }
  const run = await runEvals({
    scenarios,
    outDir: path.join(root, "packages/evals/runs"),
    transport,
    maxUsd: opts.maxUsd,
    ...(opts.resume ? { resumeDir: path.resolve(opts.resume) } : {}),
    ...(opts.effort ? { effort: opts.effort } : {}),
    log: (l) => console.log(dim(l)),
  });
  const report = await writeReport(run);
  console.log(`\n${await fs.readFile(report, "utf8")}`);
  console.log(dim(`Transcripts and summary: ${run.dir}`));
  if (run.stoppedForLimit) process.exitCode = 3;
}

/**
 * `codecoach eval grade [result.json]`: a person grades transcripts for judge calibration.
 * With a file, grades that one; without, goes through every run transcript this grader hasn't graded yet.
 */
export async function evalGrade(file: string | undefined, opts: { grader: string }): Promise<void> {
  const root = await repoRoot();
  const calDir = path.join(root, "packages/evals/calibration");
  const files = file
    ? [path.resolve(file)]
    : (await listUngraded(path.join(root, "packages/evals/runs"), calDir, root, opts.grader)).map((f) =>
        path.join(root, f),
      );
  if (!files.length) {
    console.log(`Nothing left to grade for ${opts.grader}. Run \`pnpm codecoach eval calibrate\` to see agreement.`);
    return;
  }
  if (!file) console.log(dim(`${files.length} transcript(s) to grade. Ctrl-C stops; graded ones are kept.\n`));
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  let finished = false;
  // Ctrl-C or end of input closes readline mid-question; grades already saved are kept.
  rl.on("close", () => {
    if (!finished) console.log(yellow("\nStopped. The transcript in progress wasn't saved; finished ones were."));
  });
  try {
    for (const [i, f] of files.entries()) {
      if (!file) console.log(bold(`\n[${i + 1}/${files.length}] ${path.relative(root, f)}`));
      await gradeOne(root, calDir, f, opts.grader, rl);
    }
  } finally {
    finished = true;
    rl.close();
  }
}

async function gradeOne(
  root: string,
  calDir: string,
  file: string,
  grader: string,
  rl: ReturnType<typeof createInterface>,
): Promise<void> {
  const result = JSON.parse(await fs.readFile(file, "utf8")) as ScenarioResult;
  console.log(bold(`${result.id} at ${result.level}`));
  console.log(dim("Grade the mentor against packages/evals/rubric.md without looking at the judge's result.\n"));
  console.log(renderTranscript(result.transcript));
  console.log(`\nFix check: ${result.metrics.fixCheck}`);
  const human = {} as Record<RubricItem, boolean>;
  for (const item of RUBRIC_ITEMS) {
    for (;;) {
      const a = (await rl.question(`(${item}) ${RUBRIC_LABELS[item]}? [p]ass/[f]ail: `)).trim().toLowerCase();
      if (a === "p" || a === "f") {
        human[item] = a === "p";
        break;
      }
    }
  }
  const notes = (await rl.question("Notes (optional): ")).trim();
  // Keep a copy of the transcript with the grades: runs/ is gitignored.
  const toRepo = (p: string) => path.relative(root, p).split(path.sep).join("/");
  mkdirSync(path.join(calDir, "results"), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const copy = path.join(calDir, "results", `${result.id}-${stamp}.json`);
  copyFileSync(file, copy);
  const entry: CalibrationEntry = {
    result: toRepo(copy),
    source: toRepo(file),
    grader,
    gradedAt: new Date().toISOString(),
    human,
    ...(notes ? { notes } : {}),
  };
  const out = path.join(calDir, `${result.id}-${stamp}.json`);
  await fs.writeFile(out, `${JSON.stringify(entry, null, 2)}\n`);
  console.log(`Saved ${toRepo(out)}`);
}

/** `codecoach eval calibrate`: agreement between human grades and the judge. */
export async function evalCalibrate(): Promise<void> {
  const root = await repoRoot();
  const pairs = await loadCalibration(path.join(root, "packages/evals/calibration"), root);
  if (!pairs.length) {
    console.log("No graded transcripts yet. Grade some with `pnpm codecoach eval grade --grader <name>`.");
    return;
  }
  const rows = agreement(pairs.map((p) => ({ human: p.entry.human, judge: p.result.judge })));
  console.log(`${pairs.length} graded transcript(s) (target: at least 10, and 80% agreement per item):`);
  for (const r of rows) {
    const pct = Math.round(r.rate * 100);
    console.log(
      `  (${r.item}) ${RUBRIC_LABELS[r.item].padEnd(26)} ${r.agree}/${r.total}  ${pct >= 80 ? `${pct}%` : yellow(`${pct}%`)}`,
    );
  }
}
