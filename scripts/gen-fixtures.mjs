// Generates fixtures/<name>.explain.json and <name>.analyze.json from a real server.
//
//   MARIADB_CMD='mariadb -h 127.0.0.1 -u root' node scripts/gen-fixtures.mjs [OUTDIR]
//
// MARIADB_CMD is the client command (password via MYSQL_PWD); the schema comes
// from scripts/seed.sql, which must have been loaded first.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const cmd = process.env.MARIADB_CMD ?? "mariadb";
const outDir = process.argv[2] ?? new URL("../fixtures", import.meta.url).pathname;
const run = (sql) =>
  execFileSync("sh", ["-c", `${cmd} -N -B -r explain_demo`], { input: sql, encoding: "utf8" });

const source = readFileSync(new URL("./queries.sql", import.meta.url), "utf8");
const queries = [...source.matchAll(/^-- name: (\w+)\n([\s\S]*?;)\s*$/gm)].map((m) => ({
  name: m[1],
  sql: m[2].replace(/^--.*\n/gm, "").trim(),
}));
if (queries.length === 0) throw new Error("no queries found");

mkdirSync(outDir, { recursive: true });
const version = run("SELECT VERSION();").trim();
writeFileSync(`${outDir}/SERVER_VERSION.txt`, `${version}\n`);
for (const { name, sql } of queries) {
  for (const [kind, prefix] of [["explain", "EXPLAIN FORMAT=JSON"], ["analyze", "ANALYZE FORMAT=JSON"]]) {
    const raw = run(`${prefix} ${sql}`);
    const doc = JSON.parse(raw);
    writeFileSync(`${outDir}/${name}.${kind}.json`, `${JSON.stringify(doc, null, 2)}\n`);
  }
  console.log(`${name}: ok`);
}
console.log(`server ${version}, ${queries.length} queries -> ${outDir}`);
