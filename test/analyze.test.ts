import { describe, expect, it } from "vitest";
import { analyze, explain, extractJson, parsePlan, PlanParseError, renderJson, renderText, tables } from "../src/index.js";
import { analyzedStale, constLookup, joinWithBuffer, unionWithSubquery } from "./plans.js";

const ids = (plan: object, minRows?: number) =>
  analyze(parsePlan(plan), minRows === undefined ? {} : { minRows }).map((i) => `${i.id}:${i.table ?? "-"}:${i.severity}`);

describe("parsePlan", () => {
  it("builds the tree with join buffer, filesort and temporary table", () => {
    const plan = parsePlan(joinWithBuffer);
    expect(plan.analyzed).toBe(false);
    expect(plan.root.kind).toBe("query");
    const kinds: string[] = [];
    const walk = (n: typeof plan.root, depth: number) => {
      kinds.push(`${depth}:${n.kind}`);
      n.children.forEach((c) => walk(c, depth + 1));
    };
    walk(plan.root, 0);
    expect(kinds).toEqual(["0:query", "1:filesort", "2:temporary", "3:table", "3:join_buffer", "4:table"]);
    expect(tables(plan.root).map((t) => t.table?.name)).toEqual(["c", "i"]);
  });

  it("finds tables inside unions and subqueries", () => {
    const plan = parsePlan(unionWithSubquery);
    expect(plan.root.children[0]?.kind).toBe("union");
    expect(tables(plan.root).map((t) => t.table?.name)).toEqual(["orders", "customers", "?"]);
  });

  it("detects ANALYZE output", () => {
    expect(parsePlan(analyzedStale).analyzed).toBe(true);
  });

  it("reads client output: header line and escaped newlines", () => {
    const pretty = JSON.stringify(constLookup, null, 2);
    expect(parsePlan(`EXPLAIN\n${pretty}\n`).root.kind).toBe("query");
    const batch = `EXPLAIN\n${pretty.replace(/\n/g, "\\n")}`;
    expect(extractJson(batch)).toEqual(constLookup);
    const quoted = { query_block: { table: { table_name: "t", attached_condition: 't.a = "x\\\\y"' } } };
    const escaped = JSON.stringify(quoted, null, 1).replace(/\\/g, "\\\\").replace(/\n/g, "\\n");
    expect(extractJson(escaped)).toEqual(quoted);
  });

  it("rejects non-plans", () => {
    expect(() => parsePlan("id select_type table\n1 SIMPLE t")).toThrow(PlanParseError);
    expect(() => parsePlan({ foo: 1 })).toThrow(/query_block/);
    expect(() => parsePlan("{not json}")).toThrow(/invalid JSON/);
  });
});

describe("analyze", () => {
  it("reports full scans, join buffer, filesort and temporary table", () => {
    expect(ids(joinWithBuffer)).toEqual([
      "filesort:-:warning",
      "temporary:-:warning",
      "full_scan:c:warning",
      "full_scan:i:warning",
      "join_buffer:i:warning",
    ]);
  });

  it("is quiet for a const lookup", () => {
    expect(ids(constLookup)).toEqual([]);
  });

  it("compares r_rows with rows and uses r_filtered", () => {
    expect(ids(analyzedStale)).toEqual(["full_scan:events:warning", "rows_estimate:events:warning", "low_filtered:events:info"]);
    const issue = analyze(parsePlan(analyzedStale), { lang: "en" }).find((i) => i.id === "rows_estimate");
    expect(issue?.message).toContain("rows=10, r_rows=20,010");
    expect(issue?.hint).toContain("ANALYZE TABLE");
  });

  it("respects minRows", () => {
    expect(ids(unionWithSubquery)).toEqual(["full_index_scan:orders:info"]);
    expect(ids(unionWithSubquery, 10000)).toEqual([]);
    expect(ids(joinWithBuffer, 1000000)).toContain("full_scan:c:info");
  });

  it("speaks Vietnamese by default and English on request", () => {
    const vi = analyze(parsePlan(joinWithBuffer));
    expect(vi.find((i) => i.id === "join_buffer")?.message).toContain("không có chỉ mục cho điều kiện nối");
    expect(vi.find((i) => i.id === "full_scan")?.hint).toContain("Không có chỉ mục nào dùng được");
    const en = analyze(parsePlan(joinWithBuffer), { lang: "en" });
    expect(en.find((i) => i.id === "filesort")?.message).toBe("Extra sort step (filesort) on c.full_name.");
  });
});

describe("render", () => {
  it("draws a tree with issue markers", () => {
    const plan = parsePlan(joinWithBuffer);
    const out = renderText(plan, analyze(plan, { lang: "en" }), "en");
    expect(out).toContain("EXPLAIN: estimates only");
    expect(out).toContain("Query #1  cost=812.5\n└─ Sort (filesort)  sort_key=c.full_name ⚠ filesort\n");
    expect(out).toContain("      ├─ Table c  type=ALL  rows=2000  filtered=100% ⚠ full_scan\n");
    expect(out).toContain("      └─ Join buffer  algorithm=block-nl-join  join_type=BNL  buffer_type=flat  buffer_size=256Kb  attached_condition=i.sku = c.email ⚠ join_buffer\n");
    expect(out).toContain("         └─ Table i  type=ALL  loops=2000  rows=6000  filtered=100% ⚠ full_scan\n");
    expect(out).toContain("[WARNING] join_buffer:");
  });

  it("produces JSON and the explain() shortcut", () => {
    const plan = parsePlan(analyzedStale);
    const json = JSON.parse(renderJson(plan, analyze(plan)));
    expect(json.analyzed).toBe(true);
    expect(json.tree.children[0].table.rRows).toBe(20010);
    expect(explain(constLookup, { lang: "en" })).toContain("No significant issues found.");
    expect(explain(analyzedStale)).toContain("ANALYZE: có số liệu thực tế");
  });
});
