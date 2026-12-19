// The examples of the dashboard: every one of the index has its folder with its YAML, its README
// and its license, and loads with the files of its folder.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

import { EXAMPLES, exampleFiles } from "../src/core/examples.js";
import { EXAMPLES as DIR } from "./helpers.js";

describe("the examples", () => {
  it("are the folders of examples/, each with its README and license", () => {
    const folders = readdirSync(DIR, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => name);
    expect(EXAMPLES.map(({ id }) => id).sort()).toEqual(folders.sort());
    for (const { id, yaml, format } of EXAMPLES) {
      expect(readFileSync(path.join(DIR, id, yaml), "utf8")).toContain(`language: ${format.toLowerCase()}`);
      expect(existsSync(path.join(DIR, id, yaml))).toBe(true);
      expect(existsSync(path.join(DIR, id, "README.md"))).toBe(true);
      expect(readdirSync(path.join(DIR, id)).some((name) => /^LICENSE/.test(name))).toBe(true);
    }
  });

  it("list the extensions and versions declared in each problem", () => {
    for (const { id, yaml, extensions } of EXAMPLES) {
      const problem = parse(readFileSync(path.join(DIR, id, yaml), "utf8"));
      const declared = Object.entries(problem.extensions ?? {}).map(([key, spec]) => [key, spec.version]);
      expect(extensions ?? {}, id).toEqual(Object.fromEntries(declared));
    }
  });

  it("give the count of the rows of their measurement table", () => {
    for (const { id, measurements } of EXAMPLES) {
      const rows = readFileSync(path.join(DIR, id, "measurements.tsv"), "utf8").split(/\r?\n/).filter(Boolean).length - 1;
      expect(measurements, id).toBe(rows);
    }
  });

  it("load with the files of their folder", async () => {
    const files = await exampleFiles("Perelson_Science1996");
    expect(Object.keys(files).sort()).toEqual(["measurements.tsv", "model.xml", "observables.tsv", "parameters.tsv", "problem.yaml"]);
    expect(files["problem.yaml"]).toMatch(/^format_version: 2/);
    const hybrid = await exampleFiles("sciml_decay");
    expect(hybrid["weights.hdf5"]).toEqual(new Uint8Array(readFileSync(path.join(DIR, "sciml_decay", "weights.hdf5"))));
    await expect(exampleFiles("nope")).rejects.toThrow(/no example nope/);
  });
});
