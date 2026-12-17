import { cellmlToSbml } from "./converter.js";

/**
 * Prepare an engine-only copy of a problem. Keep locations stable so the
 * original YAML and the converted SBML can both be inspected by the page.
 */
export async function prepareModels(files, yaml, loadConverter) {
  const unchanged = { files, conversions: [] };
  const names = Object.keys(files).filter((name) => /\.ya?ml$/i.test(name));
  const name = yaml ?? (names.length === 1 ? names[0] : undefined);
  if (!name || !/cellml/i.test(files[name])) return unchanged;

  const { parseDocument } = await import("yaml");
  const document = parseDocument(files[name]);
  if (document.errors.length) throw new Error(`${name}: ${document.errors[0].message}`);
  const models = document.toJS()?.model_files ?? {};
  const base = name.slice(0, name.lastIndexOf("/") + 1);
  const converted = new Map();
  let module;
  for (const [id, model] of Object.entries(models)) {
    const location = model?.location;
    if (typeof location !== "string") continue;
    const isCellml = model.language ? /^cellml$/i.test(model.language) : /\.cellml$/i.test(location);
    if (!isCellml) continue;
    const path = Object.hasOwn(files, base + location) ? base + location : location;
    if (!Object.hasOwn(files, path)) throw new Error(`Missing CellML model: ${location}`);
    if (!converted.has(path)) {
      try {
        module ??= await loadConverter();
        const { sbml, warnings } = cellmlToSbml(module, files[path]);
        converted.set(path, { path, sbml, warnings });
      } catch (error) {
        throw new Error(`Cannot convert CellML model ${location} to SBML: ${error.message}`, { cause: error });
      }
    }
    document.setIn(["model_files", id, "language"], "sbml");
  }
  if (!converted.size) return unchanged;
  const prepared = { ...files, [name]: document.toString() };
  for (const { path, sbml } of converted.values()) prepared[path] = sbml;
  return { files: prepared, conversions: [...converted.values()] };
}
