// Copies the problems of the PEtab benchmark collection which the collection has in PEtab v1
// only, as sbmlsim converts them to PEtab v2 (`uv run scripts/petab_benchmark.py download`), into
// `public/benchmark/<id>/`, where the dashboard opens them; the problems the collection has in
// PEtab v2 it downloads from GitHub.
//
//   npm run benchmark                       # copies the conversions
//   npm run benchmark -- --benchmark DIR    # from the download in DIR
//   npm run benchmark -- --check            # the conversions are there
//
// They are read from `--benchmark DIR`, `$SBMLSIM_BENCHMARK_PATH` or the cache of sbmlsim at the
// commit of `benchmark/index.json`; without them the dashboard lists those problems and says that
// this build carries no conversions, and `--check` fails with `PETAB_DASHBOARD_REQUIRE_BENCHMARK=1`,
// which the deployment sets. The files are generated and never committed.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
/** The conversions of the problems of the benchmark collection the dashboard serves. */
const OUT = path.join(APP, "public", "benchmark");
const BENCHMARK = JSON.parse(readFileSync(path.join(APP, "benchmark", "index.json"), "utf8"));
/** The problems the dashboard opens from `public/benchmark/`, with the files it reads. */
const CONVERTED = BENCHMARK.problems.filter((entry) => entry.encoding === "converted");

function option(name) {
  const k = process.argv.indexOf(name);
  return k < 0 ? undefined : process.argv[k + 1];
}

function fail(message) {
  console.error(`benchmark: ${message}`);
  process.exit(1);
}

/** The directory of the collection as sbmlsim downloads it, with the problems in PEtab v2 in `v2/`. */
function benchmarkDir() {
  const given = option("--benchmark") ?? process.env.SBMLSIM_BENCHMARK_PATH;
  if (given) return given;
  const cache = process.env.XDG_CACHE_HOME ?? path.join(homedir(), ".cache");
  return path.join(cache, "sbmlsim", "petab-benchmark", BENCHMARK.commit);
}

/** The files of the conversions which `root` lacks. */
function missingConversions(root) {
  return CONVERTED.flatMap(({ id, files }) => files.map(({ name }) => `${id}/${name}`)).filter((file) => !existsSync(path.join(root, file)));
}

function write() {
  const source = path.join(benchmarkDir(), "v2");
  rmSync(OUT, { recursive: true, force: true });
  const missing = missingConversions(source);
  if (missing.length > 0) {
    console.warn(
      `benchmark: ${source} lacks ${missing.length} files of the benchmark collection (${missing[0]}, ...): ` +
        "the dashboard lists its converted problems without opening them; run 'uv run scripts/petab_benchmark.py download'",
    );
    return;
  }
  for (const { id, files } of CONVERTED) {
    mkdirSync(path.join(OUT, id), { recursive: true });
    for (const { name } of files) copyFileSync(path.join(source, id, name), path.join(OUT, id, name));
  }
  console.log(`benchmark: wrote the conversions of ${CONVERTED.length} problems of the benchmark collection to public/benchmark`);
}

function check() {
  const missing = missingConversions(OUT);
  if (missing.length === 0) {
    console.log(`benchmark: public/benchmark has the conversions of ${CONVERTED.length} problems`);
    return;
  }
  if (process.env.PETAB_DASHBOARD_REQUIRE_BENCHMARK === "1") {
    fail(`public/benchmark lacks ${missing.length} files of the benchmark collection (${missing[0]}, ...): run 'npm run benchmark'`);
  }
  console.warn("benchmark: public/benchmark lacks the conversions of the benchmark collection");
}

if (process.argv.includes("--check")) check();
else write();
