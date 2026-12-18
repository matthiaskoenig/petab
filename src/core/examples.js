// The example problems of the dashboard: the folders of `examples/` with their index. A file is
// loaded when its example is opened, not with the page.

import index from "../../examples/index.json";

const loaders = import.meta.glob("../../examples/*/*.{yaml,yml,tsv,xml,sbml,cellml}", { query: "?raw", import: "default" });
const binary = import.meta.glob("../../examples/*/*.{hdf5,h5}", { query: "?url&inline", import: "default" });
/** The READMEs and licenses of the examples, which the page shows and the engine never reads. */
const documents = import.meta.glob(["../../examples/*/README.md", "../../examples/*/LICENSE", "../../examples/*/LICENSE.md"], {
  query: "?raw",
  import: "default",
});

/** The examples, in the order of the index: id, title, citation, note, format, yaml, reference and license. */
export const EXAMPLES = index;

/**
 * The files of an example by their names.
 *
 * @param {string} id the id of the example, its folder
 * @returns {Promise<Record<string, string|Uint8Array>>} its texts and binary arrays
 */
export async function exampleFiles(id) {
  const prefix = `../../examples/${id}/`;
  const entries = Object.entries(loaders).filter(([key]) => key.startsWith(prefix));
  if (entries.length === 0) throw new Error(`there is no example ${id}`);
  const texts = await Promise.all(entries.map(([, load]) => load()));
  const files = Object.fromEntries(entries.map(([key], k) => [key.slice(prefix.length), texts[k]]));
  for (const [key, load] of Object.entries(binary)) {
    if (!key.startsWith(prefix)) continue;
    const response = await fetch(await load());
    if (!response.ok) throw new Error(`Could not load ${key.slice(prefix.length)}`);
    files[key.slice(prefix.length)] = new Uint8Array(await response.arrayBuffer());
  }
  return files;
}

/**
 * The README and the license of an example, `null` where it has none.
 *
 * @param {string} id the id of the example, its folder
 * @returns {Promise<{readme: string|null, license: string|null}>}
 */
export async function exampleDocuments(id) {
  const load = async (...names) => {
    const key = names.map((name) => `../../examples/${id}/${name}`).find((name) => name in documents);
    return key ? documents[key]() : null;
  };
  const [readme, license] = await Promise.all([load("README.md"), load("LICENSE.md", "LICENSE")]);
  return { readme, license };
}
