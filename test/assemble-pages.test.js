// The site of GitHub Pages: the dashboard at the root and its documentation under docs/, put
// together by scripts/assemble-pages.mjs, which refuses before it removes anything.

import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { assemble } from "../scripts/assemble-pages.mjs";

let root;
let app;
let docs;
let out;

/** Writes a file and every folder above it. */
async function put(file, body) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
}

/** The text of a file, `false` where there is none. */
async function text(file) {
  try {
    return await readFile(file, "utf8");
  } catch {
    return false;
  }
}

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "petab-assemble-"));
  app = path.join(root, "dist");
  docs = path.join(root, "site");
  out = path.join(root, "pages");
  await put(path.join(app, "index.html"), "app");
  await put(path.join(app, "assets", "engine.wasm"), "\0asm");
  await put(path.join(app, "benchmark", "Bachmann_MSB2011", "problem.yaml"), "format_version: 2.0.0");
  await put(path.join(docs, "index.html"), "docs");
  await put(path.join(docs, "fitting", "index.html"), "fitting");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("the site of the dashboard and its documentation", () => {
  it("has the dashboard at the root and the documentation under docs/, with .nojekyll", async () => {
    await assemble({ app, docs, out });
    expect(await text(path.join(out, "index.html"))).toBe("app");
    expect(await text(path.join(out, "assets", "engine.wasm"))).toBe("\0asm");
    expect(await text(path.join(out, "benchmark", "Bachmann_MSB2011", "problem.yaml"))).toBe("format_version: 2.0.0");
    expect(await text(path.join(out, "docs", "index.html"))).toBe("docs");
    expect(await text(path.join(out, "docs", "fitting", "index.html"))).toBe("fitting");
    expect(await text(path.join(out, ".nojekyll"))).toBe("");
  });

  it("writes the CNAME of a custom domain, and none without one", async () => {
    await assemble({ app, docs, out });
    expect(await text(path.join(out, "CNAME"))).toBe(false);
    await assemble({ app, docs, out, domain: "petab.de" });
    expect(await text(path.join(out, "CNAME"))).toBe("petab.de\n");
  });

  it("empties a stale site first", async () => {
    await put(path.join(out, "old.html"), "stale");
    await assemble({ app, docs, out });
    expect(await text(path.join(out, "old.html"))).toBe(false);
  });

  it("refuses a file of the dashboard under docs/, which the documentation would hide", async () => {
    await put(path.join(app, "docs", "x.html"), "collision");
    await expect(assemble({ app, docs, out })).rejects.toThrow(/docs\/x\.html/);
    expect(await text(path.join(out, "index.html"))).toBe(false);
  });

  it("refuses a missing build and keeps the site before it", async () => {
    await put(path.join(out, "index.html"), "the previous deploy");
    await expect(assemble({ app, docs: path.join(root, "nowhere"), out })).rejects.toThrow(/nowhere/);
    await expect(assemble({ app: path.join(root, "nowhere"), docs, out })).rejects.toThrow(/nowhere/);
    expect(await text(path.join(out, "index.html"))).toBe("the previous deploy");
  });

  it("refuses a build of the dashboard without its index.html", async () => {
    await rm(path.join(app, "index.html"));
    await expect(assemble({ app, docs, out })).rejects.toThrow(/index\.html/);
  });
});
