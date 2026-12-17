import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";

import { prepareModels } from "../src/core/cellml.js";
import { BOEHM, exampleFiles, loadConverter } from "./helpers.js";

describe("CellML model preparation", () => {
  it("leaves an SBML problem untouched without loading the converter", async () => {
    const files = { ...exampleFiles(BOEHM), "unused.cellml": "invalid" };
    const load = vi.fn();
    const prepared = await prepareModels(files, "problem.yaml", load);
    expect(prepared.files).toBe(files);
    expect(load).not.toHaveBeenCalled();
  });

  it("converts only the declared CellML models, resolving paths relative to the YAML", async () => {
    const cellml = exampleFiles(`${BOEHM}_CellML`)["model.cellml"];
    const files = {
      "folder/test.yml": `format_version: 2.0.0
model_files:
  first: {language: sbml, location: original.xml}
  second: {language: "CellML", location: "models/example.xml"}
  third: {location: models/model.cellml}
`,
      "folder/original.xml": "<sbml/>",
      "folder/models/example.xml": cellml,
      "folder/models/model.cellml": cellml,
    };
    const load = vi.fn(loadConverter);
    const prepared = await prepareModels(files, undefined, load);
    expect(load).toHaveBeenCalledOnce();
    expect(prepared.files["folder/original.xml"]).toBe("<sbml/>");
    expect(prepared.conversions.map(({ path }) => path)).toEqual(["folder/models/example.xml", "folder/models/model.cellml"]);
    for (const { path } of prepared.conversions) {
      expect(prepared.files[path]).toContain("<sbml ");
      expect(files[path]).toBe(cellml);
    }
    const models = parse(prepared.files["folder/test.yml"]).model_files;
    expect(Object.values(models).map(({ language }) => language)).toEqual(["sbml", "sbml", "sbml"]);
  });

  it("identifies a missing or invalid model in the conversion error", async () => {
    const files = { "problem.yaml": "model_files: {m: {language: cellml, location: missing.cellml}}" };
    await expect(prepareModels(files, "problem.yaml", loadConverter)).rejects.toThrow("Missing CellML model: missing.cellml");
    files["missing.cellml"] = "<broken";
    await expect(prepareModels(files, "problem.yaml", loadConverter)).rejects.toThrow(/Cannot convert CellML model missing.cellml to SBML: .+/);
  });
});
