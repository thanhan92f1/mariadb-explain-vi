export { analyze, worstSeverity } from "./analyze.js";
export { extractJson, parsePlan, PlanParseError, tables } from "./parse.js";
export { renderJson, renderText } from "./render.js";
export { VERSION } from "./version.js";
export type {
  AnalyzeOptions,
  Issue,
  IssueId,
  Lang,
  NodeKind,
  Plan,
  PlanNode,
  Severity,
  TableAccess,
} from "./types.js";

import { analyze } from "./analyze.js";
import { parsePlan } from "./parse.js";
import { renderText } from "./render.js";
import type { AnalyzeOptions } from "./types.js";

/** Parses, analyzes and renders a plan in one call. */
export function explain(input: string | object, options: AnalyzeOptions = {}): string {
  const plan = parsePlan(input);
  return renderText(plan, analyze(plan, options), options.lang ?? "vi");
}
