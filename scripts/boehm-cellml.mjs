// Rebuild the standalone CellML variant with the same converter as the dashboard.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseDocument } from "yaml";
import { sbmlToCellml } from "../src/core/converter.js";

const source = new URL("../examples/Boehm_JProteomeRes2014/", import.meta.url);
const target = new URL("../examples/Boehm_JProteomeRes2014_CellML/", import.meta.url);
const wasm = new URL("../src/assets/sbml2cellml/sbml2cellml.wasm", import.meta.url);
const module = await WebAssembly.compile(readFileSync(wasm));
const model = readFileSync(new URL("model.xml", source), "utf8");
const { cellml, warnings } = sbmlToCellml(module, model, "Boehm_JProteomeRes2014");
for (const warning of warnings) console.warn(warning);
mkdirSync(target, { recursive: true });
writeFileSync(new URL("model.cellml", target), cellml);
const yaml = parseDocument(readFileSync(new URL("problem.yaml", source), "utf8"));
yaml.setIn(["model_files", "model", "location"], "model.cellml");
yaml.setIn(["model_files", "model", "language"], "cellml");
writeFileSync(new URL("problem.yaml", target), yaml.toString({ indentSeq: false }));
for (const name of ["LICENSE", "parameters.tsv", "observables.tsv", "measurements.tsv"]) {
  copyFileSync(new URL(name, source), new URL(name, target));
}
