// An upload as the files of a PEtab problem: files, a folder or a zip become the contents of the
// problem by the names its YAML gives them, the names relative to the folder of the YAML.
//
// What the files say is the engine's to check: a file the YAML names and the upload lacks, and
// a problem of PEtab v1, are refused by `openPetab` with the name of the file or the version.

import { strToU8, unzipSync, zipSync } from "fflate";

/** The files of a PEtab problem: its YAML, its tables and its models. */
export const PETAB_FILE = /\.(ya?ml|tsv|xml|sbml|cellml|hdf5|h5)$/i;
const HDF5 = /\.(hdf5|h5)$/i;

/** The documents beside a problem, which the engine never reads. */
const README = /(^|\/)readme\.md$/i;
const LICENSE = /(^|\/)license(?:\.md|\.txt)?$/i;

/** An upload which holds no problem, with what it lacks. */
export class UploadError extends Error {
  constructor(message) {
    super(message);
    this.name = "UploadError";
  }
}

/** Whether a path is a file of the system, which no problem names (`.DS_Store`, `__MACOSX/`). */
function hidden(path) {
  return path.split("/").some((part) => part.startsWith(".") || part === "__MACOSX");
}

/** The text of a file: a string as it is, bytes as UTF-8. */
function textOf(path, data) {
  if (typeof data === "string") return data;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(data);
  } catch {
    throw new UploadError(`${path} is no text in UTF-8`);
  }
}

/** The folder of a path, with its slash, `""` for a file at the top. */
function folder(path) {
  const k = path.lastIndexOf("/");
  return k < 0 ? "" : path.slice(0, k + 1);
}

/**
 * The files of a problem from the entries of an upload.
 *
 * @param {{path: string, data: string|Uint8Array}[]} entries the files with their paths
 * @returns {{files: Record<string, string|Uint8Array>, yaml: string, readme: string|null, license: string|null}} the contents of the
 *   files of PEtab by their names relative to the YAML, the name of the YAML and any README and license beside it
 * @throws {UploadError} for an upload without a file of PEtab, without a YAML, or with
 *   several YAML files of which none is `problem.yaml`
 */
export function problemFiles(entries) {
  const all = entries
    .map(({ path, data }) => ({ path: path.replace(/\\/g, "/").replace(/^\/+/, ""), data }))
    .filter(({ path }) => !hidden(path));
  const kept = all.filter(({ path }) => PETAB_FILE.test(path));
  if (kept.length === 0) {
    throw new UploadError("The upload has no file of a PEtab problem: its YAML, its TSV tables and its SBML or CellML model.");
  }
  const yamls = kept.filter(({ path }) => /\.ya?ml$/i.test(path)).map(({ path }) => path);
  if (yamls.length === 0) {
    throw new UploadError("The upload has no YAML file: a PEtab problem is opened by its problem.yaml.");
  }
  let yaml = yamls[0];
  if (yamls.length > 1) {
    const named = yamls
      .filter((path) => /(^|\/)problem\.ya?ml$/i.test(path))
      .sort((a, b) => a.split("/").length - b.split("/").length);
    if (named.length === 0) {
      // A SciML problem can be named freely alongside its network YAMLs.
      const problems = kept.filter(({ path, data }) => /\.ya?ml$/i.test(path) && /^format_version\s*:/m.test(textOf(path, data)));
      if (problems.length === 1) named.push(problems[0].path);
    }
    if (named.length === 0) {
      throw new UploadError(
        `The upload has ${yamls.length} YAML files and none is problem.yaml: ${yamls.sort().join(", ")}.`,
      );
    }
    yaml = named[0];
  }
  const base = folder(yaml);
  // Folders may contain unrelated HDF5 results. Only send arrays named by the problem.
  const paths = new Set(namedFiles(textOf(yaml, kept.find(({ path }) => path === yaml).data)));
  const files = {};
  for (const { path, data } of kept) {
    if (!path.startsWith(base)) continue;
    const name = path.slice(base.length);
    if (HDF5.test(name)) {
      if (paths.has(name)) files[name] = data;
    } else {
      files[name] = textOf(path, data);
    }
  }
  function documentText(pattern) {
    const entry = all.find(({ path }) => pattern.test(path) && folder(path) === base);
    return entry ? textOf(entry.path, entry.data) : null;
  }
  return { files, yaml: yaml.slice(base.length), readme: documentText(README), license: documentText(LICENSE) };
}

/**
 * Package only the files named by the open problem. A folder upload can
 * contain other problems. The engine's parsed YAML gives the paths, but
 * the original files keep the author's formatting and any CellML models.
 */
export function problemZip({ files, yaml, summary, readme, license }) {
  const paths = new Set([yaml]);
  for (const [key, entries] of Object.entries(summary.tables.yaml)) {
    if (!key.endsWith("_files") || !entries) continue;
    for (const entry of Object.values(entries)) {
      paths.add(typeof entry === "string" ? entry : entry.location);
    }
  }

  const sciml = summary.tables.yaml.extensions?.sciml;
  if (sciml) {
    for (const { location } of Object.values(sciml.neural_networks ?? {})) paths.add(location);
    for (const path of [...(sciml.array_files ?? []), ...(sciml.hybridization_files ?? [])]) paths.add(path);
  }

  const archive = Object.create(null);
  for (const path of paths) {
    if (!Object.hasOwn(files, path)) throw new Error(`Missing problem file: ${path}`);
    if (/^[A-Za-z]:|^\/|\\|(^|\/)\.\.(\/|$)/.test(path)) throw new Error(`Invalid archive path: ${path}`);
    archive[path] = typeof files[path] === "string" ? strToU8(files[path]) : files[path];
  }
  if (readme != null) archive["README.md"] = strToU8(readme);
  if (license != null) archive.LICENSE = strToU8(license);
  return zipSync(archive);
}

/**
 * The entries of a zip: its files with their paths, without its folders.
 *
 * @param {Uint8Array} bytes the zip
 * @returns {{path: string, data: Uint8Array}[]} the files
 * @throws {UploadError} for bytes which are no zip
 */
export function unzip(bytes) {
  let content;
  try {
    content = unzipSync(bytes, { filter: (file) => !file.name.endsWith("/") && !hidden(file.name) });
  } catch (error) {
    throw new UploadError(`The zip could not be read: ${error.message}`);
  }
  return Object.entries(content).map(([path, data]) => ({ path, data }));
}

/**
 * The entries of the files a reader chose or dropped: a zip is unpacked, a file of a folder
 * keeps its path in the folder.
 *
 * @param {Iterable<File|{file: File, path: string}>} chosen the files, a dropped one with its
 *   path in the dropped folder
 * @returns {Promise<{path: string, data: string|Uint8Array}[]>} the entries
 */
export async function readUpload(chosen) {
  const entries = [];
  for (const item of chosen) {
    const file = item.file ?? item;
    const path = item.path || file.webkitRelativePath || file.name;
    if (/\.zip$/i.test(file.name)) {
      entries.push(...unzip(new Uint8Array(await file.arrayBuffer())));
    } else if (PETAB_FILE.test(file.name) || README.test(file.name) || LICENSE.test(file.name)) {
      entries.push({ path, data: HDF5.test(path) ? new Uint8Array(await file.arrayBuffer()) : await file.text() });
    }
  }
  return entries;
}

/**
 * The link to the content of a file: a page of a file on GitHub (`github.com/<owner>/<repo>/blob/
 * <ref>/<path>`) as the link to its raw content, which GitHub serves to another site; any other
 * link as it is.
 *
 * @param {string} url the link
 * @returns {string} the link to fetch
 */
export function rawUrl(url) {
  const page = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/(?:blob|raw)\/(.+)$/.exec(url);
  return page ? `https://raw.githubusercontent.com/${page[1]}/${page[2]}/${page[3]}` : url;
}

/**
 * The files a YAML of PEtab names, its tables, models, SciML networks and arrays,
 * in a list, after a key or as a `location`.
 *
 * @param {string} yaml the text of the YAML
 * @returns {string[]} the names, each once, in their order
 */
export function namedFiles(yaml) {
  const names = [];
  for (const line of yaml.split(/\r?\n/)) {
    const content = line.replace(/(^|\s)#.*$/, "");
    for (const [, quoted, bare] of content.matchAll(/["']([^"']+\.(?:tsv|xml|sbml|cellml|ya?ml|hdf5|h5))["']|([^\s"'[\]{},]+\.(?:tsv|xml|sbml|cellml|ya?ml|hdf5|h5))(?=[\s,\]}]|$)/gi)) {
      const name = quoted ?? bare;
      if (!names.includes(name)) names.push(name);
    }
  }
  return names;
}

/** Whether bytes are a zip: its local header `PK\x03\x04`. */
const isZip = (bytes) => bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;

/**
 * The entries of a problem behind a link: a zip, unpacked, or the YAML of a problem with the
 * files it names, fetched beside it.
 *
 * @param {string} url the link to a zip or to a YAML
 * @param {{fetch?: typeof fetch, onProgress?: (done: number, total: number) => void}} [options]
 * @returns {Promise<{path: string, data: string|Uint8Array}[]>} the entries, for `problemFiles`
 * @throws {UploadError} for a link which is none, which cannot be fetched or which holds neither
 */
export async function readUrl(url, { fetch: get = globalThis.fetch, onProgress } = {}) {
  let address;
  try {
    address = new URL(rawUrl(url.trim()));
  } catch {
    throw new UploadError(`${url} is no link: a problem is opened from the link to its YAML or its zip.`);
  }
  if (address.protocol !== "https:" && address.protocol !== "http:") {
    throw new UploadError(`${url} is no link of the web: a problem is opened from the link to its YAML or its zip.`);
  }
  const bytesOf = async (target, name) => {
    let response;
    try {
      response = await get(target.href);
    } catch (error) {
      throw new UploadError(
        `${name} could not be fetched (${error.message}): the network is off, or its host does not permit reads from another site.`,
      );
    }
    if (!response.ok) throw new UploadError(`${name} could not be fetched: HTTP ${response.status} from ${target.host}.`);
    return new Uint8Array(await response.arrayBuffer());
  };
  const file = decodeURIComponent(address.pathname.split("/").pop() || "problem.yaml");
  const first = await bytesOf(address, file);
  if (isZip(first)) return unzip(first);
  const yaml = textOf(file, first);
  const names = namedFiles(yaml);
  let done = 0;
  onProgress?.(0, names.length);
  const named = await Promise.all(
    names.map(async (name) => {
      const data = await bytesOf(new URL(name, address), name);
      done += 1;
      onProgress?.(done, names.length);
      return { path: name, data };
    }),
  );
  return [{ path: /\.ya?ml$/i.test(file) ? file : "problem.yaml", data: yaml }, ...named];
}
