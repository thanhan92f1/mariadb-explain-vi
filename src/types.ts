/** Output language for messages. */
export type Lang = "vi" | "en";

export type Severity = "warning" | "info";

export type NodeKind =
  | "query"
  | "table"
  | "join_buffer"
  | "filesort"
  | "temporary"
  | "union"
  | "materialized"
  | "duplicates_removal";

/** Table access as reported in a `"table"` object of the plan. */
export interface TableAccess {
  name: string;
  accessType?: string;
  possibleKeys: string[];
  key?: string;
  keyLength?: string;
  usedKeyParts: string[];
  ref: string[];
  /** Estimated rows per loop. */
  rows?: number;
  /** Estimated percentage of rows kept by the attached condition. */
  filtered?: number;
  loops?: number;
  /** ANALYZE: actual rows per loop. */
  rRows?: number;
  /** ANALYZE: actual percentage of rows kept. */
  rFiltered?: number;
  rLoops?: number;
  rTimeMs?: number;
  attachedCondition?: string;
  indexCondition?: string;
  usingIndex: boolean;
  message?: string;
}

/** One node of the plan tree. */
export interface PlanNode {
  kind: NodeKind;
  /** JSON path of the node in the original document, for reference. */
  path: string;
  /** Short facts shown next to the node, already formatted. */
  details: Record<string, string>;
  table?: TableAccess;
  children: PlanNode[];
}

export interface Plan {
  root: PlanNode;
  /** True for ANALYZE FORMAT=JSON output (it contains r_* fields). */
  analyzed: boolean;
}

export type IssueId =
  | "full_scan"
  | "full_index_scan"
  | "filesort"
  | "temporary"
  | "join_buffer"
  | "rows_estimate"
  | "low_filtered";

export interface Issue {
  id: IssueId;
  severity: Severity;
  /** Table name, when the issue concerns one table. */
  table?: string;
  path: string;
  message: string;
  hint: string;
}

export interface AnalyzeOptions {
  lang?: Lang;
  /** Tables with fewer (estimated or actual) rows are not reported. Default 100. */
  minRows?: number;
}
