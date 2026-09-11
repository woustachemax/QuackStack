import { gitHistory } from "./git-history.js";
import { getCommitByHash } from "./database.js";
import { getTouchedFiles } from "./commit-ingest.js";

export interface PlanCheckInput {
  createdAt: Date;
  expectedFiles: string[];
  expectedFunctions: string[];
}

export interface PlanCheckResult {
  commitsChecked: number;
  matchedFiles: string[];
  missedFiles: string[];
  unplannedFiles: string[];
  matchedFunctions: string[];
  missedFunctions: string[];
  unplannedFunctions: string[];
}

function normalizePath(filePath: string): string {
  return filePath.trim().replace(/^\.\//, "");
}

function filesMatch(expected: string, actual: string): boolean {
  const e = normalizePath(expected).toLowerCase();
  const a = normalizePath(actual).toLowerCase();
  return e === a || a.endsWith(`/${e}`) || e.endsWith(`/${a}`);
}

function functionNamesFromJson(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => (entry && typeof entry === "object" ? (entry as { name?: unknown }).name : null))
    .filter((n): n is string => typeof n === "string" && n.length > 0);
}

export async function checkPlan(plan: PlanCheckInput, projectName: string): Promise<PlanCheckResult> {
  const commits = gitHistory.getAllCommits().filter((c) => c.date.getTime() > plan.createdAt.getTime());

  const actualFiles = new Set<string>();
  const actualFunctions = new Set<string>();

  for (const commit of commits) {
    const stored = await getCommitByHash(commit.hash).catch(() => null);
    const touched = stored
      ? stored.files.map((f) => ({ filePath: f.filePath, functions: functionNamesFromJson(f.functionsTouched) }))
      : getTouchedFiles(commit.hash);

    for (const t of touched) {
      actualFiles.add(t.filePath);
      t.functions.forEach((fn) => actualFunctions.add(fn));
    }
  }

  const matchedFiles = plan.expectedFiles.filter((e) => [...actualFiles].some((a) => filesMatch(e, a)));
  const missedFiles = plan.expectedFiles.filter((e) => !matchedFiles.includes(e));
  const unplannedFiles = [...actualFiles].filter((a) => !plan.expectedFiles.some((e) => filesMatch(e, a)));

  const expectedFnSet = new Set(plan.expectedFunctions.map((f) => f.trim()));
  const matchedFunctions = plan.expectedFunctions.filter((f) => actualFunctions.has(f));
  const missedFunctions = plan.expectedFunctions.filter((f) => !actualFunctions.has(f));
  const unplannedFunctions = [...actualFunctions].filter((f) => !expectedFnSet.has(f));

  return {
    commitsChecked: commits.length,
    matchedFiles,
    missedFiles,
    unplannedFiles,
    matchedFunctions,
    missedFunctions,
    unplannedFunctions,
  };
}
