// An upload as the files of a problem: single files, a folder or a zip, the YAML found and the
// names made relative to it, as the YAML names them.

import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { namedFiles, problemFiles, problemZip, rawUrl, readUpload, readUrl, unzip, UploadError } from "../src/core/files.js";

const entry = (path, text) => ({ path, data: text });

describe("problemFiles", () => {
  it("takes the files of a folder relative to its YAML and leaves other files out", () => {
    const { files, yaml } = problemFiles([
      entry("Boehm/problem.yaml", "format_version: 2.0.0"),
      entry("Boehm/model.xml", "<sbml/>"),
      entry("Boehm/tables/measurements.tsv", "a\tb"),
      entry("Boehm/README.md", "# notes"),
      entry("Boehm/.hidden.tsv", "x"),
      entry("Boehm/results.h5", new Uint8Array([255])),
    ]);
    expect(yaml).toBe("problem.yaml");
    expect(Object.keys(files).sort()).toEqual(["model.xml", "problem.yaml", "tables/measurements.tsv"]);
  });

  it("reads bytes as UTF-8", () => {
    const { files } = problemFiles([entry("problem.yaml", strToU8("format_version: 2.0.0 # µ"))]);
    expect(files["problem.yaml"]).toBe("format_version: 2.0.0 # µ");
  });

  it("takes problem.yaml among several YAML files, and refuses to guess otherwise", () => {
    expect(problemFiles([entry("problem.yaml", ""), entry("other.yaml", "")]).yaml).toBe("problem.yaml");
    expect(() => problemFiles([entry("a.yaml", ""), entry("b.yml", "")])).toThrow(/2 YAML files.*a\.yaml, b\.yml/);
  });

  it("says what an upload without a YAML or without any file of PEtab lacks", () => {
    expect(() => problemFiles([entry("measurements.tsv", "")])).toThrow(UploadError);
    expect(() => problemFiles([entry("measurements.tsv", "")])).toThrow(/no YAML file/);
    expect(() => problemFiles([entry("notes.txt", "")])).toThrow(/no file of a PEtab problem/);
  });
});

describe("unzip", () => {
  it("gives the entries of a zip, without the folders and the resource forks of macOS", () => {
    const bytes = zipSync({
      "Perelson/problem.yaml": strToU8("format_version: 2.0.0"),
      "Perelson/model.xml": strToU8("<sbml/>"),
      "__MACOSX/Perelson/._model.xml": strToU8("fork"),
    });
    const entries = unzip(bytes);
    expect(entries.map(({ path }) => path).sort()).toEqual(["Perelson/model.xml", "Perelson/problem.yaml"]);
    const { files, yaml } = problemFiles(entries);
    expect(yaml).toBe("problem.yaml");
    expect(files["model.xml"]).toBe("<sbml/>");
  });

  it("refuses bytes which are no zip", () => {
    expect(() => unzip(strToU8("no zip"))).toThrow(UploadError);
  });
});

describe("problemZip", () => {
  it("preserves nested paths, UTF-8 and documents without exporting unrelated files from a folder", () => {
    const yaml = "custom.yml";
    const files = {
      [yaml]: "model_files: {m: {location: 'models/model.sbml'}}\nmeasurement_files: ['data/μ.tsv']\n",
      "models/model.sbml": "<sbml/>",
      "data/μ.tsv": "measurement\tname\r\n1\tβ\r\n",
    };
    const summary = { tables: { yaml: { model_files: { m: { location: "models/model.sbml" } }, measurement_files: ["data/μ.tsv"] } } };
    const problem = { yaml, files, readme: "# Read me", license: "MIT" };
    const zip = problemZip({ ...problem, files: { ...files, "private.tsv": "unrelated", "other.yaml": "" }, summary });
    expect(problemFiles(unzip(zip))).toEqual(problem);
  });

  it("refuses an unsafe archive path", () => {
    const files = { "problem.yaml": "", "../data.tsv": "" };
    const summary = { tables: { yaml: { measurement_files: ["../data.tsv"] } } };
    expect(() => problemZip({ files, summary, yaml: "problem.yaml" })).toThrow(/Invalid archive path/);
  });
});

describe("readUpload", () => {
  it("keeps CellML models from files, folders, archives and YAML links", async () => {
    const path = "models/STAT5.CELLML";
    const yaml = `model_files:\n  stat5: {location: '${path}', language: cellml}`;
    expect(namedFiles(yaml)).toEqual([path]);
    const entries = await readUpload([
      new File([yaml], "problem.yaml"),
      { file: new File(["<model/>"], "STAT5.CELLML"), path },
    ]);
    const { files } = problemFiles(entries);
    expect(files[path]).toBe("<model/>");
    const zip = zipSync({ "test/problem.yaml": strToU8(yaml), [`test/${path}`]: strToU8("<model/>") });
    expect(problemFiles(unzip(zip)).files).toEqual(files);
  });

  it("reads chosen files, dropped files with their paths and zips, and leaves out the rest", async () => {
    const zip = zipSync({ "inner/problem.yaml": strToU8("format_version: 2.0.0\n") });
    const entries = await readUpload([
      new File(["a\tb\n"], "measurements.tsv"),
      { file: new File(["<sbml/>"], "model.xml"), path: "folder/model.xml" },
      new File([zip], "problem.zip"),
      new File(["x"], "notes.txt"),
    ]);
    expect(entries.map(({ path }) => path)).toEqual(["measurements.tsv", "folder/model.xml", "inner/problem.yaml"]);
    expect(entries[0].data).toBe("a\tb\n");
  });
});

describe("a problem behind a link", () => {
  const YAML = [
    "format_version: 2.0.0",
    "parameter_files:",
    "- parameters.tsv",
    "model_files:",
    "  model:",
    "    location: models/model.xml  # the SBML",
    "    language: sbml",
    "measurement_files: [measurements.tsv, 'more measurements.tsv']",
    "observable_files:",
    "- observables.tsv",
  ].join("\n");

  /** A fetch of the files of `site` by their links, which records what it was asked for. */
  function host(site) {
    const asked = [];
    const get = async (href) => {
      asked.push(href);
      if (!(href in site)) return { ok: false, status: 404 };
      const data = site[href];
      return { ok: true, status: 200, arrayBuffer: async () => (typeof data === "string" ? strToU8(data) : data).buffer };
    };
    return { get, asked };
  }

  it.each(["h5", "HDF5"])("preserves SciML network files and binary .%s arrays through upload, URL and zip", async (extension) => {
    const array = `arrays/net.${extension}`;
    const bytes = new Uint8Array([0x89, 72, 68, 70, 13, 10, 26, 10, 0, 255]);
    const sciml = { neural_networks: { net: { location: "net.yaml" } }, hybridization_files: ["hybrid.tsv"], array_files: [array] };
    const summary = { tables: { yaml: { extensions: { sciml } } } };
    const yaml = `format_version: 2.0.0\nextensions:\n  sciml:\n    neural_networks:\n      net: {location: net.yaml}\n    hybridization_files: [hybrid.tsv]\n    array_files: ['${array}']`;
    const files = { "custom.yml": yaml, "net.yaml": "nn_model_id: net", "hybrid.tsv": "id", [array]: bytes };
    const upload = await readUpload(Object.entries(files).map(([path, data]) => ({ path, file: new File([data], path) })));
    const problem = problemFiles(upload);
    expect(problem.files).toEqual(files);
    const base = "https://example.org/";
    const { get } = host(Object.fromEntries(Object.entries(files).map(([name, data]) => [base + name, data])));
    expect(problemFiles(await readUrl(base + "custom.yml", { fetch: get }))).toEqual(problem);
    const zip = problemZip({ ...problem, files: { ...problem.files, "private.h5": bytes }, summary });
    expect(problemFiles(unzip(zip))).toEqual(problem);
  });

  it("reads the files a YAML names, in a list, as a location and in a flow list, without its comments", () => {
    expect(namedFiles(YAML)).toEqual(["parameters.tsv", "models/model.xml", "measurements.tsv", "more measurements.tsv", "observables.tsv"]);
    expect(namedFiles("format_version: 2.0.0\nextensions: {}")).toEqual([]);
  });

  it("takes a file on GitHub from its raw content", () => {
    expect(rawUrl("https://github.com/PEtab-dev/petab-benchmark-problems/blob/c44d5ede/problems/Boehm/problem.yaml")).toBe(
      "https://raw.githubusercontent.com/PEtab-dev/petab-benchmark-problems/c44d5ede/problems/Boehm/problem.yaml",
    );
    expect(rawUrl("https://example.org/problem.yaml")).toBe("https://example.org/problem.yaml");
  });

  it("fetches the YAML and the files it names beside it", async () => {
    const base = "https://example.org/Boehm/";
    const { get, asked } = host({
      [`${base}problem.yaml`]: YAML,
      [`${base}parameters.tsv`]: "parameterId",
      [`${base}models/model.xml`]: "<sbml/>",
      [`${base}measurements.tsv`]: "observableId",
      [`${base}more%20measurements.tsv`]: "observableId",
      [`${base}observables.tsv`]: "observableId",
    });
    const progress = [];
    const entries = await readUrl(` ${base}problem.yaml `, { fetch: get, onProgress: (done, total) => progress.push(`${done}/${total}`) });
    const { files, yaml } = problemFiles(entries);
    expect(yaml).toBe("problem.yaml");
    expect(Object.keys(files).sort()).toEqual(["measurements.tsv", "models/model.xml", "more measurements.tsv", "observables.tsv", "parameters.tsv", "problem.yaml"]);
    expect(files["models/model.xml"]).toBe("<sbml/>");
    expect(asked).toHaveLength(6);
    expect(progress.at(0)).toBe("0/5");
    expect(progress.at(-1)).toBe("5/5");
  });

  it("unpacks a zip, whatever its link is named", async () => {
    const zip = zipSync({ "Boehm/problem.yaml": strToU8("format_version: 2.0.0"), "Boehm/model.xml": strToU8("<sbml/>") });
    const { get } = host({ "https://example.org/download?id=1": zip });
    const { files } = problemFiles(await readUrl("https://example.org/download?id=1", { fetch: get }));
    expect(Object.keys(files).sort()).toEqual(["model.xml", "problem.yaml"]);
  });

  it("says which file could not be fetched, and refuses what is no link of the web", async () => {
    const { get } = host({ "https://example.org/problem.yaml": YAML });
    await expect(readUrl("https://example.org/problem.yaml", { fetch: get })).rejects.toThrow(/parameters\.tsv could not be fetched: HTTP 404 from example\.org/);
    const offline = async () => {
      throw new TypeError("Failed to fetch");
    };
    await expect(readUrl("https://example.org/problem.yaml", { fetch: offline })).rejects.toThrow(/does not permit reads from another site/);
    await expect(readUrl("problem.yaml", { fetch: get })).rejects.toThrow(UploadError);
    await expect(readUrl("file:///problem.yaml", { fetch: get })).rejects.toThrow(/no link of the web/);
  });
});
