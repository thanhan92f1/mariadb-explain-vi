import { analyze, worstSeverity } from "./analyze.js";
import { parsePlan, PlanParseError } from "./parse.js";
import { renderJson, renderText } from "./render.js";
import type { Lang } from "./types.js";
import { VERSION } from "./version.js";

export interface CliIO {
  readFile(path: string): string;
  readStdin(): string;
  stdout(text: string): void;
  stderr(text: string): void;
}

const USAGE = `Usage: mariadb-explain-vi [options] [FILE|-]

Reads the output of EXPLAIN FORMAT=JSON or ANALYZE FORMAT=JSON (from FILE or
standard input) and prints the plan as a tree with explained issues.

  mariadb -N -B -r -e "ANALYZE FORMAT=JSON SELECT ..." shop | mariadb-explain-vi

Options:
  --lang vi|en             language (default vi)
  --format text|json       output format (default text)
  --min-rows N             ignore tables with fewer rows (default 100)
  --fail-on warning|info   exit 1 when an issue of this severity (or worse) is found
  -h, --help               show this help
  -v, --version            show the version
`;

interface Options {
  lang: Lang;
  format: "text" | "json";
  minRows: number;
  failOn?: "warning" | "info";
  file?: string;
}

class UsageError extends Error {}

function parseArgs(argv: string[]): Options | "help" | "version" {
  const o: Options = { lang: "vi", format: "text", minRows: 100 };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    let flag = arg;
    let inline: string | undefined;
    const eq = arg.indexOf("=");
    if (arg.startsWith("--") && eq > 0) {
      flag = arg.slice(0, eq);
      inline = arg.slice(eq + 1);
    }
    const value = (): string => {
      if (inline !== undefined) return inline;
      const v = argv[++i];
      if (v === undefined) throw new UsageError(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case "-h":
      case "--help":
        return "help";
      case "-v":
      case "--version":
        return "version";
      case "--lang": {
        const v = value();
        if (v !== "vi" && v !== "en") throw new UsageError("--lang must be vi or en");
        o.lang = v;
        break;
      }
      case "--format": {
        const v = value();
        if (v !== "text" && v !== "json") throw new UsageError("--format must be text or json");
        o.format = v;
        break;
      }
      case "--min-rows": {
        const v = Number(value());
        if (!Number.isInteger(v) || v < 0) throw new UsageError("--min-rows must be a non-negative integer");
        o.minRows = v;
        break;
      }
      case "--fail-on": {
        const v = value();
        if (v !== "warning" && v !== "info") throw new UsageError("--fail-on must be warning or info");
        o.failOn = v;
        break;
      }
      default:
        if (flag.startsWith("-") && flag !== "-") throw new UsageError(`unknown option ${flag}`);
        if (o.file !== undefined) throw new UsageError("only one input file is accepted");
        o.file = flag;
    }
  }
  return o;
}

/** Runs the CLI and returns the exit code (0 ok, 1 issues with --fail-on, 2 error). */
export function main(argv: string[], io: CliIO): number {
  let opts: ReturnType<typeof parseArgs>;
  try {
    opts = parseArgs(argv);
  } catch (e) {
    io.stderr(`error: ${(e as Error).message}\n\n${USAGE}`);
    return 2;
  }
  if (opts === "help") {
    io.stdout(USAGE);
    return 0;
  }
  if (opts === "version") {
    io.stdout(`mariadb-explain-vi ${VERSION}\n`);
    return 0;
  }
  let input: string;
  try {
    input = opts.file === undefined || opts.file === "-" ? io.readStdin() : io.readFile(opts.file);
  } catch (e) {
    io.stderr(`error: ${(e as Error).message}\n`);
    return 2;
  }
  try {
    const plan = parsePlan(input);
    const issues = analyze(plan, { lang: opts.lang, minRows: opts.minRows });
    io.stdout(opts.format === "json" ? renderJson(plan, issues) : renderText(plan, issues, opts.lang));
    const worst = worstSeverity(issues);
    if (opts.failOn && worst && (opts.failOn === "info" || worst === "warning")) return 1;
    return 0;
  } catch (e) {
    if (e instanceof PlanParseError) {
      io.stderr(`error: ${e.message}\n`);
      return 2;
    }
    throw e;
  }
}
