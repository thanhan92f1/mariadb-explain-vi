import { text, type IssueFacts } from "./messages.js";
import type { AnalyzeOptions, Issue, IssueId, Plan, PlanNode, Severity } from "./types.js";

const RATIO_LIMIT = 10;
const FILTERED_LIMIT = 10;

/** Finds performance issues in a parsed plan. */
export function analyze(plan: Plan, options: AnalyzeOptions = {}): Issue[] {
  const lang = options.lang ?? "vi";
  const minRows = options.minRows ?? 100;
  const issues: Issue[] = [];
  const add = (id: IssueId, severity: Severity, node: PlanNode, facts: IssueFacts) => {
    const { message, hint } = text(lang, id, facts);
    const issue: Issue = { id, severity, path: node.path, message, hint };
    if (facts.table !== undefined) issue.table = facts.table;
    issues.push(issue);
  };

  const visit = (node: PlanNode, parent: PlanNode | undefined) => {
    const t = node.table;
    if (t) {
      const rows = t.rows;
      const actual = t.rRows;
      const big = Math.max(rows ?? 0, actual ?? 0) >= minRows;
      const base = { table: t.name, rows, rRows: actual };
      if (t.accessType === "ALL" || t.accessType === "hash_ALL") {
        add("full_scan", big ? "warning" : "info", node, { ...base, noIndex: t.possibleKeys.length === 0 });
      } else if (t.accessType === "index" && big) {
        add("full_index_scan", "info", node, base);
      }
      if (parent?.kind === "join_buffer") {
        const facts: IssueFacts = { ...base };
        const joinType = parent.details["join_type"];
        if (joinType !== undefined) facts.joinType = joinType;
        const condition = parent.details["attached_condition"] ?? t.attachedCondition;
        if (condition !== undefined) facts.condition = condition;
        add("join_buffer", "warning", parent, facts);
      }
      if (rows !== undefined && actual !== undefined && Math.max(rows, actual) >= minRows) {
        const ratio = Math.max(rows, actual) / Math.max(Math.min(rows, actual), 1);
        if (ratio >= RATIO_LIMIT) add("rows_estimate", "warning", node, { ...base, ratio });
      }
      const filtered = t.rFiltered ?? t.filtered;
      const read = actual ?? rows ?? 0;
      if (filtered !== undefined && filtered < FILTERED_LIMIT && read >= minRows) {
        add("low_filtered", "info", node, { ...base, rows: read, filtered });
      }
    }
    if (node.kind === "filesort") {
      const facts: IssueFacts = {};
      const sortKey = node.details["sort_key"];
      if (sortKey !== undefined) facts.sortKey = sortKey;
      add("filesort", "warning", node, facts);
    }
    if (node.kind === "temporary") add("temporary", "warning", node, {});
    for (const c of node.children) visit(c, node);
  };
  visit(plan.root, undefined);
  return issues;
}

/** Highest severity in a list of issues, or undefined. */
export function worstSeverity(issues: Issue[]): Severity | undefined {
  if (issues.some((i) => i.severity === "warning")) return "warning";
  return issues.length ? "info" : undefined;
}
