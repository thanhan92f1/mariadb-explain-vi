import type { NodeKind, Plan, PlanNode, TableAccess } from "./types.js";

/** Raised when the input is not an EXPLAIN/ANALYZE FORMAT=JSON document. */
export class PlanParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PlanParseError";
  }
}

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

function isObject(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Extracts the JSON document from raw text. Accepts plain JSON, the output of
 * `mariadb -e "EXPLAIN FORMAT=JSON ..."` (with an `EXPLAIN` header line) and
 * batch-mode output where newlines are escaped as `\n`.
 */
export function extractJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) {
    throw new PlanParseError("no JSON object found in the input");
  }
  const body = text.slice(start, end + 1);
  try {
    return JSON.parse(body);
  } catch (first) {
    const unescaped = body.replace(/\\(.)/g, (_m, c: string) =>
      c === "n" ? "\n" : c === "t" ? "\t" : c === "0" ? "\0" : c,
    );
    try {
      return JSON.parse(unescaped);
    } catch {
      throw new PlanParseError(`invalid JSON: ${(first as Error).message}`);
    }
  }
}

function num(v: Json | undefined): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}

function str(v: Json | undefined): string | undefined {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return undefined;
}

function strList(v: Json | undefined): string[] {
  if (Array.isArray(v)) return v.map((x) => str(x)).filter((x): x is string => x !== undefined);
  const s = str(v);
  return s === undefined ? [] : [s];
}

function fmt(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return String(Math.abs(n) >= 1 ? Number(n.toFixed(2)) : Number(n.toPrecision(2)));
}

function tableAccess(o: JsonObject): TableAccess {
  const t: TableAccess = {
    name: str(o["table_name"]) ?? "?",
    possibleKeys: strList(o["possible_keys"]),
    usedKeyParts: strList(o["used_key_parts"]),
    ref: strList(o["ref"]),
    usingIndex: o["using_index"] === true,
  };
  const set = <K extends keyof TableAccess>(key: K, value: TableAccess[K] | undefined) => {
    if (value !== undefined) t[key] = value;
  };
  set("accessType", str(o["access_type"]));
  set("key", str(o["key"]));
  set("keyLength", str(o["key_length"]));
  set("rows", num(o["rows"]));
  set("filtered", num(o["filtered"]));
  set("loops", num(o["loops"]));
  set("rRows", num(o["r_rows"]));
  set("rFiltered", num(o["r_filtered"]));
  set("rLoops", num(o["r_loops"]));
  set("rTimeMs", num(o["r_table_time_ms"]) ?? num(o["r_total_time_ms"]));
  set("attachedCondition", str(o["attached_condition"]));
  set("indexCondition", str(o["index_condition"]));
  set("message", str(o["message"]));
  return t;
}

function tableDetails(t: TableAccess): Record<string, string> {
  const d: Record<string, string> = {};
  if (t.accessType) d["type"] = t.accessType;
  if (t.key) d["key"] = t.usedKeyParts.length ? `${t.key}(${t.usedKeyParts.join(",")})` : t.key;
  else if (t.possibleKeys.length) d["possible_keys"] = t.possibleKeys.join(",");
  if (t.ref.length) d["ref"] = t.ref.join(",");
  if (t.loops !== undefined && t.loops !== 1) d["loops"] = fmt(t.loops);
  if (t.rows !== undefined) d["rows"] = fmt(t.rows);
  if (t.rRows !== undefined) d["r_rows"] = fmt(t.rRows);
  if (t.filtered !== undefined) d["filtered"] = `${fmt(t.filtered)}%`;
  if (t.rFiltered !== undefined) d["r_filtered"] = `${fmt(t.rFiltered)}%`;
  if (t.rTimeMs !== undefined) d["time"] = `${fmt(t.rTimeMs)}ms`;
  if (t.usingIndex) d["using_index"] = "yes";
  if (t.indexCondition) d["index_condition"] = t.indexCondition;
  if (t.attachedCondition) d["condition"] = t.attachedCondition;
  if (t.message) d["message"] = t.message;
  return d;
}

function pick(o: JsonObject, keys: string[]): Record<string, string> {
  const d: Record<string, string> = {};
  for (const k of keys) {
    const v = o[k];
    const n = num(v);
    const s = n !== undefined && typeof v === "number" ? fmt(n) : str(v);
    if (s === undefined) continue;
    if (k === "r_total_time_ms") d["time"] = `${s}ms`;
    else d[k] = s;
  }
  return d;
}

function node(kind: NodeKind, path: string, details: Record<string, string>, children: PlanNode[]): PlanNode {
  return { kind, path, details, children };
}

/** Keys whose object value becomes a node of its own. */
function keyed(key: string, value: JsonObject, path: string): PlanNode | undefined {
  switch (key) {
    case "query_block":
      return node("query", path, pick(value, ["select_id", "cost", "r_loops", "r_total_time_ms", "having_condition", "message"]), children(value, path));
    case "table": {
      const t = tableAccess(value);
      const n = node("table", path, tableDetails(t), children(value, path));
      n.table = t;
      return n;
    }
    case "block-nl-join":
    case "bka-join":
      return node("join_buffer", path, { algorithm: key, ...pick(value, ["join_type", "buffer_type", "buffer_size", "mrr_type", "attached_condition", "r_loops", "r_filtered"]) }, children(value, path));
    case "filesort":
      return node("filesort", path, pick(value, ["sort_key", "r_loops", "r_limit", "r_used_priority_queue", "r_output_rows", "r_sort_mode", "r_buffer_size"]), children(value, path));
    case "temporary_table":
      return node("temporary", path, pick(value, ["function"]), children(value, path));
    case "union_result":
      return node("union", path, pick(value, ["table_name", "access_type", "r_loops", "r_rows"]), children(value, path));
    case "materialized":
    case "materialization":
      return node("materialized", path, pick(value, ["lookup", "unique"]), children(value, path));
    case "duplicates_removal":
      return node("duplicates_removal", path, {}, children(value, path));
    default:
      return undefined;
  }
}

/** Child nodes of an object: known keys become nodes, other containers are searched. */
function children(o: JsonObject, path: string): PlanNode[] {
  const out: PlanNode[] = [];
  for (const [key, value] of Object.entries(o)) {
    const p = `${path}.${key}`;
    out.push(...fromValue(key, value, p));
  }
  return out;
}

function fromValue(key: string, value: Json, path: string): PlanNode[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, i) => fromValue(key, item, `${path}[${i}]`));
  }
  if (!isObject(value)) return [];
  const n = keyed(key, value, path);
  return n ? [n] : children(value, path);
}

function hasAnalyzeFields(v: Json): boolean {
  if (Array.isArray(v)) return v.some(hasAnalyzeFields);
  if (!isObject(v)) return false;
  return Object.entries(v).some(([k, x]) => k === "r_loops" || hasAnalyzeFields(x));
}

/** Parses EXPLAIN FORMAT=JSON or ANALYZE FORMAT=JSON (as text or a parsed object). */
export function parsePlan(input: string | object): Plan {
  const doc = typeof input === "string" ? extractJson(input) : input;
  if (!isObject(doc) || !isObject(doc["query_block"])) {
    throw new PlanParseError('expected an object with "query_block" (EXPLAIN FORMAT=JSON output)');
  }
  const root = keyed("query_block", doc["query_block"], "$.query_block");
  if (!root) throw new PlanParseError("empty plan");
  return { root, analyzed: hasAnalyzeFields(doc) };
}

/** All table nodes of a plan, in tree order. */
export function tables(node: PlanNode): PlanNode[] {
  const out: PlanNode[] = node.kind === "table" ? [node] : [];
  for (const c of node.children) out.push(...tables(c));
  return out;
}
