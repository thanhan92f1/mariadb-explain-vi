import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { main } from "../src/main.js";
import { VERSION } from "../src/index.js";
import { analyzedStale, constLookup } from "./plans.js";

function run(argv: string[], stdin = "", files: Record<string, string> = {}) {
  let out = "";
  let err = "";
  const code = main(argv, {
    readFile: (p) => {
      const f = files[p];
      if (f === undefined) throw new Error(`ENOENT: ${p}`);
      return f;
    },
    readStdin: () => stdin,
    stdout: (t) => {
      out += t;
    },
    stderr: (t) => {
      err += t;
    },
  });
  return { code, out, err };
}

describe("cli", () => {
  it("reads stdin and prints a Vietnamese report", () => {
    const r = run([], JSON.stringify(analyzedStale));
    expect(r.code).toBe(0);
    expect(r.out).toContain("Ước tính số dòng của `events` lệch nhiều");
  });

  it("reads a file, prints JSON and fails on warnings", () => {
    const r = run(["--format=json", "--fail-on", "warning", "plan.json"], "", { "plan.json": JSON.stringify(analyzedStale) });
    expect(r.code).toBe(1);
    expect(JSON.parse(r.out).issues).toHaveLength(3);
  });

  it("passes --fail-on when the plan is clean", () => {
    const r = run(["--lang", "en", "--fail-on", "info", "-"], JSON.stringify(constLookup));
    expect(r.code).toBe(0);
    expect(r.out).toContain("No significant issues found.");
  });

  it("honours --min-rows", () => {
    const r = run(["--min-rows", "100000", "--fail-on", "warning"], JSON.stringify(analyzedStale));
    expect(r.code).toBe(0);
  });

  it("reports usage and input errors with exit code 2", () => {
    expect(run(["--lang", "fr"]).code).toBe(2);
    expect(run(["--min-rows", "-1"]).code).toBe(2);
    expect(run(["--bogus"]).err).toContain("unknown option --bogus");
    expect(run(["a.json", "b.json"]).code).toBe(2);
    expect(run(["missing.json"]).err).toContain("ENOENT");
    expect(run([], "not a plan").err).toContain("no JSON object");
  });

  it("prints help and version", () => {
    expect(run(["--help"]).out).toContain("Usage: mariadb-explain-vi");
    expect(run(["-v"]).out).toBe(`mariadb-explain-vi ${VERSION}\n`);
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { version: string };
    expect(VERSION).toBe(pkg.version);
  });
});
