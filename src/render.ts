import { label } from "./messages.js";
import type { Issue, Lang, Plan, PlanNode } from "./types.js";

const LONG = new Set(["condition", "index_condition", "attached_condition", "sort_key", "having_condition"]);

function title(node: PlanNode, lang: Lang): string {
  switch (node.kind) {
    case "query": {
      const id = node.details["select_id"];
      return `${label(lang, "query")}${id ? ` #${id}` : ""}`;
    }
    case "table":
      return `${label(lang, "table")} ${node.table?.name ?? "?"}`;
    case "union":
      return `${label(lang, "union")} ${node.details["table_name"] ?? ""}`.trimEnd();
    default:
      return label(lang, node.kind);
  }
}

function facts(node: PlanNode, maxLength: number): string {
  return Object.entries(node.details)
    .filter(([k]) => !(node.kind === "query" && k === "select_id") && !(node.kind === "union" && k === "table_name"))
    .map(([k, v]) => {
      const value = LONG.has(k) && v.length > maxLength ? `${v.slice(0, maxLength - 1)}…` : v;
      return `${k}=${value}`;
    })
    .join("  ");
}

/** Renders the plan as an indented tree followed by the issues. */
export function renderText(plan: Plan, issues: Issue[], lang: Lang = "vi", maxLength = 80): string {
  const lines: string[] = [label(lang, plan.analyzed ? "analyzed" : "estimated"), ""];
  const marks = new Map<string, string>();
  for (const i of issues) {
    marks.set(i.path, (marks.get(i.path) ?? "") + (i.severity === "warning" ? " ⚠" : " ℹ") + ` ${i.id}`);
  }
  const walk = (node: PlanNode, prefix: string, childPrefix: string) => {
    const f = facts(node, maxLength);
    lines.push(`${prefix}${title(node, lang)}${f ? `  ${f}` : ""}${marks.get(node.path) ?? ""}`);
    node.children.forEach((c, idx) => {
      const last = idx === node.children.length - 1;
      walk(c, childPrefix + (last ? "└─ " : "├─ "), childPrefix + (last ? "   " : "│  "));
    });
  };
  walk(plan.root, "", "");
  lines.push("", `${label(lang, "issues")}:`);
  if (issues.length === 0) {
    lines.push(`  ${label(lang, "none")}`);
  }
  for (const i of issues) {
    lines.push(`  [${label(lang, i.severity)}] ${i.id}: ${i.message}`, `      ${label(lang, "hint")}: ${i.hint}`);
  }
  return lines.join("\n") + "\n";
}

/** A JSON-friendly report. */
export function renderJson(plan: Plan, issues: Issue[]): string {
  return JSON.stringify({ analyzed: plan.analyzed, tree: plan.root, issues }, null, 2) + "\n";
}
