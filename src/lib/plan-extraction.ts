import { AIClient } from "./ai-provider.js";

export interface PlanStructure {
  files: string[];
  functions: string[];
}

const SYSTEM_PROMPT =
  "You extract structured data from software implementation plans. " +
  "Given a plan document, respond with ONLY a JSON object of this exact shape, no prose and no markdown code fences: " +
  '{"files": ["path/to/file.ts"], "functions": ["functionName"]}. ' +
  "files are the relative file paths the plan says it will create or modify. " +
  "functions are the function, method, or class names the plan says it will touch. " +
  "Use empty arrays if the plan does not name any.";

export async function extractPlanStructure(planText: string, aiClient: AIClient): Promise<PlanStructure> {
  const raw = await aiClient.generateStructured(SYSTEM_PROMPT, planText);
  return parsePlanJSON(raw);
}

function parsePlanJSON(raw: string): PlanStructure {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error("AI did not return JSON for plan extraction");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    throw new Error("AI returned malformed JSON for plan extraction");
  }

  const obj = parsed as { files?: unknown; functions?: unknown };
  return {
    files: normalizeStringArray(obj.files),
    functions: normalizeStringArray(obj.functions),
  };
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const cleaned = value
    .filter((v): v is string => typeof v === "string")
    .map((v) => v.trim())
    .filter(Boolean);
  return Array.from(new Set(cleaned));
}
