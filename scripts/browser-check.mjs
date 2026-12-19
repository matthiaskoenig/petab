// The end-to-end check of the dashboard in a real browser: the built app (`npm run build`) served
// from a sub-path, driven in headless Chrome over the DevTools protocol. It fits the CellML version of Boehm,
// checks its report and opens the SBML version on its
// page of the overview and the tables, filters them by a search and clears it, fits it from two
// starts, which leads on to its results and the analyses of its best fit, checks that the results show the eight plots of the fit report in their
// groups and its noise parameters marked with a row per error group, expands a plot to the full
// window and closes it with Escape, downloads a plot as SVG and as PNG, and draws the report in
// the dark theme and on a narrow screen, the footer pinned to the bottom of the window, the texts of the costs and the parameters inside their
// panels; there it analyses the best fit: the Fisher information
// with its correlations, the profiles of two parameters, the Sobol indices of a small design and
// the elementary effects of Morris. Then it opens the estimated error model of midazolam from the
// page which opens a problem, whose noise parameters show their kind and group in its parameter
// table, and fits it, its residuals drawn per error group,
// with no error or warning in the console.
//
//   npm run build && npm run check:browser
//   node scripts/browser-check.mjs --chrome /usr/bin/chromium --dist dist
//
// Chrome is `--chrome`, `$CHROME` or the first of google-chrome, chromium and chromium-browser on
// the path. No dependency: Node's `WebSocket` speaks the protocol.

import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function option(name) {
  const k = process.argv.indexOf(name);
  return k < 0 ? undefined : process.argv[k + 1];
}

const DIST = path.resolve(option("--dist") ?? process.env.PETAB_DASHBOARD_OUT ?? path.join(APP, "dist"));
// Test a candidate core runtime without changing the app's released npm dependency or build.
const RUNTIME = process.env.SBMLSIM_CORE_RUNTIME;
/** A sub-path the app is served under: every URL of the build is relative, so it runs there as
 * at the root of https://petab.de/. */
const BASE = "/petab/";
const TIMEOUT = 180_000;

/** The plots whose SVG is drawn at another width than the one it is shown at, scaled by the page. */
const DRAWN_SCALED = `[...document.querySelectorAll(".plot")].filter((p) => { const svg = p.querySelector("svg.sbmlsim-figure"); return !svg || Math.abs(Number(svg.getAttribute("width")) - svg.getBoundingClientRect().width) > 1; }).map((p) => p.dataset.plot)`;

/** The texts of the panels of the costs and the parameters which reach out of their panel, which
 * cuts them off (its clip, in the space of the group it clips): the builders place them for the
 * width the plot is drawn at. */
const TEXTS_CUT = `[...document.querySelectorAll("[data-plot=cost] svg.sbmlsim-figure, [data-plot=parameters] svg.sbmlsim-figure")].flatMap((svg) => [...svg.querySelectorAll(".sbmlsim-text text")].filter((t) => { const clipped = t.closest("[clip-path]"); const clip = clipped?.getAttribute("clip-path").match(/#([^)]+)/)?.[1]; const rect = clip && svg.getElementById(clip)?.querySelector("rect"); if (!rect) return false; const [x, width] = [Number(rect.getAttribute("x")), Number(rect.getAttribute("width"))]; const box = t.getBBox(); const m = clipped.getScreenCTM().inverse().multiply(t.getScreenCTM()); const left = m.a * box.x + m.e; return left < x - 0.5 || left + m.a * box.width > x + width + 0.5; }).map((t) => t.textContent))`;

/** Whether the footer, with the name of the page, is pinned to the bottom of the window at the
 * top, the middle and the end of the page, and the page ends above it; the page of a problem
 * fits the window, the results of a narrow screen scroll. */
const FOOTER_PINNED = `(() => { const footer = document.querySelector("[data-testid=app-footer]"); const pinned = () => { const box = footer.getBoundingClientRect(); return box.height > 0 && Math.abs(box.bottom - innerHeight) <= 1 && footer.scrollWidth <= footer.clientWidth && footer.textContent.includes("PEtab v"); }; const ok = [0, 0.5, 1].every((at) => { scrollTo(0, at * (document.documentElement.scrollHeight - innerHeight)); return pinned(); }); const end = document.querySelector("main").getBoundingClientRect().bottom <= footer.getBoundingClientRect().top + 1; scrollTo(0, 0); return ok && end; })()`;

/** The documentation of the dashboard (`src/docs.js`). */
const DOCUMENTATION_URL = "https://petab.de/docs/";

/** The links to the documentation in the header, the page which opens a problem and the footer,
 * each in a new tab, and a header of one row which does not reach out of the window. */
const DOCUMENTED = `(() => { const links = [...document.querySelectorAll("a")].filter((a) => a.getAttribute("href") === ${JSON.stringify(DOCUMENTATION_URL)}); const places = ["header.top", ".intro", "[data-testid=app-footer]"].map((s) => links.some((a) => a.closest(s))); const top = document.querySelector("header.top"); const actions = top.querySelector(".top-actions").getBoundingClientRect(); return places.every(Boolean) && links.every((a) => a.target === "_blank" && a.rel === "noopener") && top.scrollWidth <= top.clientWidth && actions.right <= innerWidth && actions.height < 40; })()`;

/** The plots whose SVG is drawn narrower than it is shown, its text scaled up. */
const DRAWN_NARROWER = `[...document.querySelectorAll(".plot")].filter((p) => { const svg = p.querySelector("svg.sbmlsim-figure"); return !svg || Number(svg.getAttribute("width")) < svg.getBoundingClientRect().width - 1; }).map((p) => p.dataset.plot)`;

function chrome() {
  const given = option("--chrome") ?? process.env.CHROME;
  if (given) return given;
  for (const name of ["google-chrome", "chromium", "chromium-browser"]) {
    for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
      if (existsSync(path.join(dir, name))) return path.join(dir, name);
    }
  }
  throw new Error("no Chrome: give --chrome or $CHROME");
}

const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".wasm": "application/wasm",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".tsv": "text/tab-separated-values",
  ".yaml": "text/yaml",
  ".xml": "application/xml",
};

/** A static server of the build under `BASE`. */
function serve() {
  const server = createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    let file = url.pathname.startsWith(BASE) ? path.join(DIST, decodeURIComponent(url.pathname.slice(BASE.length))) : null;
    if (file && !file.startsWith(DIST)) file = null;
    const module = file && /^(engine|mathlib|compiler|plot)(?:-[^.]+)?\.wasm$/.exec(path.basename(file));
    if (RUNTIME && module) file = path.join(RUNTIME, `${module[1]}.wasm`);
    if (file && existsSync(file) && statSync(file).isDirectory()) file = path.join(file, "index.html");
    if (!file || !existsSync(file)) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    response.end(readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

/** Chrome, headless, and the URL of its DevTools. */
function launch(profile) {
  const child = spawn(
    chrome(),
    [
      "--headless=new",
      "--remote-debugging-port=0",
      `--user-data-dir=${profile}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--window-size=1440,1000",
      // a runner of CI restricts the user namespaces the sandbox of Chrome needs; it loads this app only
      ...(process.env.CI ? ["--no-sandbox"] : []),
      "about:blank",
    ],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  return new Promise((resolve, reject) => {
    let text = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Chrome did not start:\n${text}`));
    }, 30_000);
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(new Error(`Chrome did not start: ${error.message}`));
    });
    child.stderr.on("data", (chunk) => {
      text += chunk;
      const found = /DevTools listening on (ws:\/\/\S+)/.exec(text);
      if (found) {
        clearTimeout(timer);
        resolve({ child, endpoint: found[1] });
      }
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chrome stopped (${code}):\n${text}`));
    });
  });
}

/**
 * Chrome of `launch`, started a second time when the first does not listen in time: a runner of
 * CI now and then keeps a fresh Chrome from starting for longer than that. Every try has a
 * profile of its own, which `profiles` collects for their removal at the end.
 */
async function start(profiles) {
  for (let attempt = 1; ; attempt += 1) {
    const profile = mkdtempSync(path.join(tmpdir(), "petab-dashboard-chrome-"));
    profiles.push(profile);
    try {
      return await launch(profile);
    } catch (error) {
      if (attempt === 2) throw error;
      console.error(`browser-check: ${error.message.split("\n")[0]}, starting it once more`);
    }
  }
}

/** A session of the DevTools protocol over a WebSocket: `send(method, params)` and `on(method, f)`. */
async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error(`no connection to ${url}`));
  });
  let id = 0;
  const pending = new Map();
  const listeners = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id !== undefined) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(`${message.error.message} ${message.error.data ?? ""}`));
      else resolve(message.result);
    } else {
      for (const listener of listeners.get(message.method) ?? []) listener(message.params);
    }
  };
  return {
    send(method, params = {}) {
      id += 1;
      socket.send(JSON.stringify({ id, method, params }));
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
    },
    on(method, listener) {
      listeners.set(method, [...(listeners.get(method) ?? []), listener]);
    },
    close: () => socket.close(),
  };
}

const steps = [];
/** The errors and warnings of the console, which a failure reports as well. */
const problems = [];
function step(text) {
  steps.push(text);
  console.log(`browser-check: ${text}`);
}

async function main() {
  if (!existsSync(path.join(DIST, "index.html"))) throw new Error(`${DIST} has no build: run 'npm run build'`);
  const server = await serve();
  const origin = `http://127.0.0.1:${server.address().port}`;
  const profiles = [];
  const downloads = mkdtempSync(path.join(tmpdir(), "petab-dashboard-downloads-"));
  const { child, endpoint } = await start(profiles);
  let page = null;
  try {
    const browser = await connect(endpoint);
    const { targetId } = await browser.send("Target.createTarget", { url: "about:blank" });
    const debuggerHost = new URL(endpoint).host;
    page = await connect(`ws://${debuggerHost}/devtools/page/${targetId}`);
    page.on("Runtime.consoleAPICalled", ({ type, args }) => {
      if (type === "error" || type === "warning" || type === "assert") problems.push(`console.${type}: ${args.map((a) => a.value ?? a.description).join(" ")}`);
    });
    page.on("Runtime.exceptionThrown", ({ exceptionDetails }) => problems.push(`exception: ${exceptionDetails.exception?.description ?? exceptionDetails.text}`));
    page.on("Log.entryAdded", ({ entry }) => {
      if (entry.level === "error") problems.push(`log: ${entry.text} ${entry.url ?? ""}`);
    });
    await Promise.all([page.send("Runtime.enable"), page.send("Log.enable"), page.send("Page.enable")]);
    await browser.send("Browser.setDownloadBehavior", { behavior: "allowAndName", downloadPath: downloads, eventsEnabled: true });
    const done = new Map();
    browser.on("Browser.downloadWillBegin", ({ guid, suggestedFilename }) => done.set(guid, { name: suggestedFilename, state: "started" }));
    browser.on("Browser.downloadProgress", ({ guid, state }) => {
      if (done.has(guid)) done.get(guid).state = state;
    });

    /** The value of an expression of the page, awaited; a thrown error fails the check. */
    async function evaluate(expression) {
      const { result, exceptionDetails } = await page.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, timeout: TIMEOUT });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    }
    /** Waits until an expression of the page is truthy, and gives its value. */
    async function until(expression, what) {
      const began = Date.now();
      while (Date.now() - began < TIMEOUT) {
        const value = await evaluate(`(() => { try { return ${expression}; } catch { return null; } })()`);
        if (value) return value;
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      throw new Error(`timed out waiting for ${what}`);
    }
    const click = (selector) => evaluate(`(() => { const e = ${selector}; if (!e) throw new Error("nothing to click: ${selector.replaceAll('"', "'")}"); e.click(); return true; })()`);
    const button = (text, within = "document") => `[...${within}.querySelectorAll("button")].find((b) => b.textContent.trim() === ${JSON.stringify(text)})`;

    async function waitForDownloads(count) {
      const began = Date.now();
      while ([...done.values()].filter(({ state }) => state === "completed").length < count) {
        if (Date.now() - began > 30_000) throw new Error(`the downloads did not complete: ${JSON.stringify([...done.values()])}`);
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }

    async function fitFromTwoStarts() {
      await click(`[...document.querySelectorAll("[role=tab]")].find((t) => t.textContent.includes("Fit"))`);
      await until(`document.querySelector("input[name=starts]")`, "the settings");
      await evaluate(`(() => { const input = document.querySelector("input[name=starts]"); input.value = "2"; input.dispatchEvent(new Event("input")); document.querySelector("form").requestSubmit(); return true; })()`);
      await until(`${button("See the results")}`, "the fit");
    }

    await page.send("Page.navigate", { url: `${origin}${BASE}` });
    await until(`document.querySelector("[data-example=Boehm_JProteomeRes2014]")`, "the examples");
    await until(`document.querySelector("header.top .brand img[alt=PEtab]")?.naturalWidth`, "the PEtab header logo");
    step("the app loads under a sub-path");
    const build = await evaluate(`(() => {
      const footer = document.querySelector("[data-testid=app-footer]");
      const link = footer.querySelector('a[href*="/commit/"]');
      return { text: footer.textContent, href: link?.href, hash: link?.textContent };
    })()`);
    const { version } = JSON.parse(readFileSync(path.join(APP, "package.json"), "utf8"));
    if (!build.text.includes(`PEtab v${version} · commit`) || !build.text.includes("sbmlsim-core") || !/sbml2cellml \d+\.\d+\.\d+/.test(build.text)) throw new Error(`missing versions: ${build.text}`);
    const sha = build.href?.split("/").at(-1);
    if (process.env.GITHUB_SHA && sha !== process.env.GITHUB_SHA) throw new Error(`wrong deployment commit: ${sha}`);
    if (sha ? !/^[a-f0-9]{40}$/.test(sha) || build.hash !== sha.slice(0, 7) : !build.text.includes("unavailable")) {
      throw new Error(`wrong commit link: ${build.href}`);
    }
    step("the footer identifies the dashboard version, build commit, engine and converter");
    await until(DOCUMENTED, "the links to the documentation");
    const headerLinks = await evaluate(`[...document.querySelectorAll("header.top .top-actions a")].map((a) => a.href)`);
    const expected = [DOCUMENTATION_URL, "https://petab.readthedocs.io/en/latest/", "https://petab-sciml.readthedocs.io/latest/"];
    if (headerLinks.join() !== expected.join()) throw new Error(`Unexpected header links: ${headerLinks}`);
    step("the dashboard documentation precedes the PEtab and PEtab SciML standards in the header");

    await until(`document.querySelector(".intro").textContent.includes("SBML or CellML") && document.querySelector("input[name=files]").accept.includes(".cellml")`, "model formats");
    await until(`document.querySelector('[data-example=Boehm_JProteomeRes2014] img[alt=SBML]:last-child')?.naturalWidth
      && document.querySelector('[data-example=Boehm_JProteomeRes2014_CellML] img[alt=CellML]:last-child')?.naturalWidth
      && document.querySelector('.problem-header .format')?.textContent === "Format"
      && document.querySelector('.problem-list .problem-row > .format img[alt=SBML]')?.naturalWidth`, "model format logos in the examples and benchmarks");
    if (existsSync(path.join(DIST, "benchmark", "Perelson_Science1996", "problem.yaml"))) {
      await click(`document.querySelector('a[href="?benchmark=Perelson_Science1996"]')`);
      await until(
        `document.querySelector(".about .notes")?.textContent.includes("converted from PEtab v1 to v2")
          && document.querySelectorAll(".explorer tbody tr").length === 16`,
        "the converted Perelson benchmark",
      );
      await fitFromTwoStarts();
      await click(button("See the results"));
      await until(`document.querySelector("[data-plot=cost] svg.sbmlsim-figure")`, "the benchmark fit report");
      step("a converted benchmark opens and fits with sbmlsim-core");
      await click(`document.querySelector("header.top a.brand")`);
      await until(`document.querySelector("[data-example=Boehm_JProteomeRes2014_CellML]")`, "the examples");
    }
    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await click(`document.querySelector("[data-example=Boehm_JProteomeRes2014_CellML]")`);
    await until(
      `document.querySelector(".model-file code + a img[alt=CellML]")?.naturalWidth && document.querySelector(".meta")?.textContent.includes("CellML converted to SBML") && document.querySelector(".yaml pre").textContent.includes("language: cellml")
        && document.querySelectorAll(".explorer tbody tr").length === 48 && document.querySelector(".sizes").textContent.match(/[1-9]\\d+ parameters/)
        && document.documentElement.scrollWidth <= 390`,
      "Boehm with its original CellML YAML and the converted model on a narrow screen",
    );
    await click(button("Download PEtab problem"));
    await waitForDownloads(1);
    const [[guid, archive]] = done;
    if (archive.name !== "Boehm_JProteomeRes2014_CellML.zip") throw new Error(`unexpected problem download: ${archive.name}`);
    const zip = path.join(downloads, archive.name);
    renameSync(path.join(downloads, guid), zip);
    done.clear();

    await click(`document.querySelector("header.top a.brand")`);
    await until(`document.querySelector("input[name=files]")`, "the problem file picker");
    const { root } = await page.send("DOM.getDocument");
    const { nodeId } = await page.send("DOM.querySelector", { nodeId: root.nodeId, selector: "input[name=files]" });
    await page.send("DOM.setFileInputFiles", { nodeId, files: [zip] });
    await until(
      `document.querySelector(".yaml pre")?.textContent.includes("language: cellml") && document.querySelectorAll(".explorer tbody tr").length === 48
        && document.querySelector(".markdown") && document.querySelector(".license") && document.documentElement.scrollWidth <= 390`,
      "the downloaded CellML problem, README and license to reopen on a narrow screen",
    );
    step("the downloaded PEtab ZIP reopens with its original CellML model and documents");
    await page.send("Emulation.clearDeviceMetricsOverride");
    await fitFromTwoStarts();
    await click(button("See the results"));
    await until(`document.querySelectorAll(".plot svg.sbmlsim-figure").length === 8`, "the fit report of the CellML example");
    await click(`document.querySelector("header.top a.brand")`);
    await until(`document.querySelector("[data-example=Boehm_JProteomeRes2014]")`, "the SBML example");
    step("the CellML model of Boehm converts, fits all 48 measurements and shows its report");

    await click(`document.querySelector("[data-example=Boehm_JProteomeRes2014]")`);
    await until(`[...document.querySelectorAll("[role=tab]")].find((t) => t.textContent.includes("Fit") && !t.disabled)`, "the problem to open");
    // the page of the problem: its overview and its tables, and a search over both
    await until(`document.querySelector(".facts-card .stats") && document.querySelector(".model-file code + a img[alt=SBML]")?.naturalWidth && document.querySelectorAll(".explorer tbody tr").length === 48 && location.search === "?example=Boehm_JProteomeRes2014"`, "the overview and the tables of Boehm");
    await evaluate(`(() => { const input = document.querySelector("input[name=search]"); input.value = "pSTAT5A_rel"; input.dispatchEvent(new Event("input")); return true; })()`);
    await until(`document.querySelectorAll(".explorer tbody tr").length === 16 && document.querySelector(".search-summary").textContent.trim().startsWith("18 rows in 3 tables") && document.querySelector(".explorer tbody mark")`, "the rows of the search");
    await click(`document.querySelector("button.clear")`);
    await until(`document.querySelectorAll(".explorer tbody tr").length === 48 && !document.querySelector("mark")`, "the tables without the search");
    step("Boehm opens on its overview and tables, which one search filters");
    await until(FOOTER_PINNED, "the footer pinned to the bottom of the window");
    step("the footer is pinned to the bottom of the window");
    await fitFromTwoStarts();
    step("Boehm opens and fits from two starts");
    // a finished fit leads on to its results and to the analyses of its best fit
    const nexts = await evaluate(`[...document.querySelectorAll(".result-link button")].map((b) => b.textContent.trim())`);
    if (nexts.join("|") !== "Identifiability|Sensitivity|See the results") throw new Error(`the fit leads on to ${nexts.join(", ")}`);
    step("the finished fit leads on to the results, the identifiability and the sensitivity");

    await click(`[...document.querySelectorAll("button")].find((b) => b.textContent.includes("See the results"))`);
    const groups = await until(
      `document.querySelectorAll(".plot svg.sbmlsim-figure").length === 8 && [...document.querySelectorAll(".report-group h2")].map((h) => h.textContent)`,
      "the eight plots of the fit report",
    );
    if (groups.join("|") !== "Optimization|Fit quality|Parameters and observables") throw new Error(`the groups are ${groups.join(", ")}`);
    // every plot is drawn at the width of its card, not scaled to it, so its text keeps its size
    const scaled = await evaluate(DRAWN_SCALED);
    if (scaled.length > 0) throw new Error(`plots scaled to their card: ${scaled.join(", ")}`);
    step("the results show the eight plots in Optimization, Fit quality and Parameters and observables");
    const statistics = await evaluate(`(() => ({ predictions: document.querySelectorAll('table[aria-label="Prediction statistics by observable"] tbody tr').length, residuals: document.querySelectorAll('table[aria-label="Error-model diagnostics by observable"] tbody tr').length, criteria: document.getElementById("fit-statistics-title").closest("section").textContent.includes("AICc") }))()`);
    if (statistics.predictions !== 3 || statistics.residuals !== 3 || !statistics.criteria) throw new Error(`missing fit statistics: ${JSON.stringify(statistics)}`);
    step("the best fit shows prediction statistics, likelihood criteria and error-model diagnostics");
    await until(`["goodness", "bland-altman", "observables"].every((key) => document.querySelector('[data-plot="' + key + '"] [data-legend="noise:interval"]')) && document.querySelector('[data-plot=residuals] [data-element^="interval_"]') && document.querySelector('[data-plot=observables] [data-element^="band_"][data-legend="noise:interval"]')`, "the error-model intervals and dense observable bands");
    await evaluate(`(() => { const select = document.querySelector("select[name=agreement-scale]"); select.value = "linear"; select.dispatchEvent(new Event("change")); return true; })()`);
    await until(`document.querySelector("[data-plot=goodness] svg.sbmlsim-figure") && !document.querySelector("[data-plot=goodness]").textContent.includes("(log)")`, "linear axes in every goodness-of-fit panel");
    await evaluate(`(() => { const select = document.querySelector("select[name=agreement-scale]"); select.value = "log"; select.dispatchEvent(new Event("change")); return true; })()`);
    await until(`document.querySelector("[data-plot=goodness]")?.textContent.includes("nonpositive omitted")`, "omitted zero predictions identified on logarithmic axes");
    await click(`document.querySelector("input[name=prediction-intervals]")`);
    await until(`document.querySelectorAll(".plot svg.sbmlsim-figure").length === 8 && !document.querySelector('[data-legend="noise:interval"]') && !document.querySelector('[data-plot=residuals] [data-element^="interval_"]')`, "hidden error-model intervals");
    await click(`document.querySelector("input[name=prediction-intervals]")`);
    await evaluate(`(() => { const select = document.querySelector("select[name=agreement-scale]"); select.value = "auto"; select.dispatchEvent(new Event("change")); return true; })()`);
    await until(`document.querySelector('[data-plot=observables] [data-element^="band_"][data-legend="noise:interval"]') && !document.querySelector("[data-plot=goodness]").textContent.includes("nonpositive omitted")`, "restored intervals and automatic axes");
    step("the report draws dense error-model bands, switches axes and toggles intervals");

    // the sd of every observable is a noise parameter: marked, and an error group of its own
    const noise = await evaluate(
      `(() => ({ marked: [...document.querySelectorAll(".results .badge.noise")].map((b) => b.closest(".parameter-id").querySelector(".mono").textContent), groups: [...document.querySelectorAll(".results section.card")].find((c) => c.querySelector("h2")?.textContent === "Noise")?.querySelectorAll("tbody tr").length ?? 0 }))()`,
    );
    const sds = ["log10_sd_pSTAT5A_rel", "log10_sd_pSTAT5B_rel", "log10_sd_rSTAT5A_rel"];
    if (noise.marked.join("|") !== sds.join("|")) throw new Error(`the noise parameters marked are ${noise.marked.join(", ")}`);
    if (noise.groups !== 3) throw new Error(`the noise has ${noise.groups} error groups, not 3`);
    step("the results mark the three noise parameters, each an error group of the noise");

    await click(`document.querySelector("[data-plot=goodness] button[aria-label^=Expand]")`);
    await until(`document.querySelector("dialog.expanded-plot[open] svg.sbmlsim-figure")`, "the expanded plot");
    const fills = await evaluate(
      `(() => { const svg = document.querySelector("dialog.expanded-plot svg.sbmlsim-figure"); const body = document.querySelector("dialog.expanded-plot .expanded-body").getBoundingClientRect(); const drawn = svg.getBoundingClientRect(); return { width: drawn.width, drawn: Number(svg.getAttribute("width")), height: drawn.height, body: body.height, window: innerWidth }; })()`,
    );
    if (fills.width < fills.window * 0.8) throw new Error(`the expanded plot is ${fills.width} of ${fills.window} pixels wide`);
    if (Math.abs(fills.drawn - fills.width) > 1) throw new Error(`the expanded plot is drawn ${fills.drawn} pixels wide and scaled to ${fills.width}`);
    if (fills.height > fills.body + 1) throw new Error(`the expanded plot is ${fills.height} pixels high in a window of ${fills.body}`);
    await page.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await page.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await until(`!document.querySelector("dialog.expanded-plot[open]")`, "Escape to close the expanded plot");
    step("a plot expands to the full window and Escape closes it");

    await click(`document.querySelector("[data-plot=waterfall] button[title$='as SVG']")`);
    await click(`document.querySelector("[data-plot=waterfall] button[title$='as PNG']")`);
    await waitForDownloads(2);
    const names = [...done.values()].map(({ name }) => name).sort();
    if (names.join("|") !== "Boehm_2014_STAT5_dimerization-waterfall.png|Boehm_2014_STAT5_dimerization-waterfall.svg") {
      throw new Error(`the downloads are ${names.join(", ")}`);
    }
    const files = [...done.keys()].map((name) => readFileSync(path.join(downloads, name)));
    const svg = files.find((bytes) => bytes.subarray(0, 4).toString() === "<svg");
    const png = files.find((bytes) => bytes.subarray(1, 4).toString() === "PNG");
    if (!svg || !svg.toString().includes("Waterfall")) throw new Error("the SVG download is no SVG of the waterfall");
    const [width, height] = ["width", "height"].map((name) => Number(new RegExp(`<svg[^>]* ${name}="([\\d.]+)"`).exec(svg.toString())[1]));
    const size = png && [png.readUInt32BE(16), png.readUInt32BE(20)];
    if (!size || size[0] !== Math.ceil(2 * width) || size[1] !== Math.ceil(2 * height)) {
      throw new Error(`the PNG download is ${size?.join(" by ")} pixels, not twice the ${width} by ${height} of the SVG`);
    }
    step("a plot downloads as SVG and as a PNG of twice its pixels");

    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "dark" }] });
    await until(`document.documentElement.dataset.theme === "dark"`, "the dark theme");
    // the plots draw again in the colours of the dark page: no black mark is left on it
    await until(
      `document.querySelectorAll(".plot svg.sbmlsim-figure").length === 8 && document.querySelectorAll(".plot svg.sbmlsim-figure [fill='#000000'], .plot svg.sbmlsim-figure [stroke='#000000']").length === 0`,
      "the plots in the dark theme",
    );
    step("the plots draw in the colours of the dark theme");

    await page.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    // on a narrow screen a plot is drawn at the width of its card or wider, which it scales down,
    // never narrower and scaled up, and a grid of panels flows into one column at the width of its
    // card; the page does not scroll sideways, and the texts of the costs and the parameters are
    // inside their panels
    await until(
      `(${DRAWN_NARROWER}).length === 0 && (${DRAWN_SCALED}).every((key) => !["goodness", "bland-altman", "observables"].includes(key)) && document.documentElement.scrollWidth <= 390 && (${TEXTS_CUT}).length === 0`,
      "the plots at the width of a narrow screen",
    );
    step("the plots fit a narrow screen");
    await until(FOOTER_PINNED, "the footer pinned to the bottom of a narrow screen");
    step("the footer is pinned to the bottom of a narrow screen");
    // the header of an open problem on a narrow screen: one row, in the window, with the link
    await until(`(() => { const top = document.querySelector("header.top"); return top.scrollWidth <= top.clientWidth && top.querySelector("[data-testid=documentation]").getBoundingClientRect().right <= innerWidth; })()`, "the header of a narrow screen");
    step("the header of a narrow screen keeps the link to the documentation in the window");

    // the analyses at the best fit, on the narrow screen in the dark theme
    const tab = (key) => click(`document.getElementById("tab-${key}")`);
    // no black and no ink of the light theme, such as the error bars of bars, on the dark page
    const fitsNarrow = `document.documentElement.scrollWidth <= 390 && document.querySelectorAll(".plot svg.sbmlsim-figure [fill='#000000'], .plot svg.sbmlsim-figure [stroke='#000000']").length === 0
      && [...document.querySelectorAll(".plot svg.sbmlsim-figure .sbmlsim-element path")].every((path) => getComputedStyle(path).stroke !== "rgb(27, 31, 36)")`;
    // the end of the results leads on to the identifiability, shown from its top
    await tab("results");
    await click(`[...document.querySelectorAll("section.next button")].find((b) => b.textContent.trim() === "Identifiability")`);
    await until(`document.getElementById("tab-identifiability").getAttribute("aria-selected") === "true" && scrollY === 0`, "the identifiability from its top");
    await until(`document.querySelector("[data-plot=correlation] svg.sbmlsim-figure")`, "the correlations of the Fisher information");
    const point = await evaluate(`document.querySelector(".point").textContent`);
    if (!point.includes("best fit")) throw new Error(`the analyses are not at the best fit: ${point}`);
    const fisherRows = await evaluate(`document.querySelectorAll("[aria-labelledby=fisher-title] tbody tr").length`);
    if (fisherRows !== 9) throw new Error(`the Fisher information has ${fisherRows} rows, not 9`);
    step("the identifiability shows the Fisher information and the correlations at the best fit");

    await click(button("None"));
    await until(`[...document.querySelectorAll("input[name=profileParameters]")].every((box) => !box.checked)`, "no parameter chosen");
    for (const id of ["log10_k_phos", "log10_sd_pSTAT5A_rel"]) {
      await click(`document.querySelector("input[name=profileParameters][value=${id}]")`);
      await until(`document.querySelector("input[name=profileParameters][value=${id}]").checked`, `${id} chosen`);
    }
    await evaluate(`(() => { const input = document.querySelector("input[name=maxPoints]"); input.value = "6"; input.dispatchEvent(new Event("input")); return true; })()`);
    await click(button("Profile"));
    await until(`document.querySelectorAll(".profile-result tbody tr").length === 2 && document.querySelector("[data-plot=profiles] svg.sbmlsim-figure")`, "the profiles of two parameters");
    await until(fitsNarrow, "the profiles at the width of a narrow screen in the dark theme");
    step("the profiles of two parameters draw with their intervals");

    await tab("sensitivity");
    await until(`document.querySelector("input[name=samples]")`, "the form of the sensitivity");
    await evaluate(`(() => { const input = document.querySelector("input[name=samples]"); input.value = "16"; input.dispatchEvent(new Event("input")); return true; })()`);
    await click(button("Analyse"));
    await until(`document.querySelector("[data-plot=sensitivity] svg.sbmlsim-figure")`, "the Sobol indices");
    // 16 base samples of Saltelli's design of 9 parameters: 16 × (9 + 2) points
    const counters = await evaluate(`Object.fromEntries([...document.querySelectorAll(".counters div")].map((d) => [d.querySelector("dt").textContent, d.querySelector("dd").textContent.trim()]))`);
    if (counters.Points !== "176 / 176" || counters.Failed !== "0") throw new Error(`the counters of the sensitivity are ${JSON.stringify(counters)}`);
    await until(fitsNarrow, "the Sobol indices at the width of a narrow screen in the dark theme");
    const sobolBars = await evaluate(`(() => { const svg = document.querySelector("[data-plot=sensitivity] svg.sbmlsim-figure"); return { first: svg.querySelectorAll('.sbmlsim-bar[data-legend="S1"]').length, total: svg.querySelectorAll('.sbmlsim-bar[data-legend="ST"]').length, sd: document.querySelector(".sensitivity-result").textContent.includes("bootstrap SD"), errors: ["S1", "ST"].every((key) => svg.querySelector('.sbmlsim-bar[data-legend="' + key + '"] path[fill="none"][stroke]')) }; })()`);
    if (!sobolBars.first || !sobolBars.total || !sobolBars.sd || !sobolBars.errors) throw new Error(`the Sobol plot is missing its grouped bars or SD errors: ${JSON.stringify(sobolBars)}`);
    step("the Sobol indices draw as S1 and ST bars with bootstrap SD");

    await evaluate(`(() => { const select = document.querySelector("select[name=method]"); select.value = "morris"; select.dispatchEvent(new Event("change")); return true; })()`);
    await until(`document.querySelector("input[name=samples]").placeholder === "64"`, "the trajectories of Morris");
    await evaluate(`(() => { const input = document.querySelector("input[name=samples]"); input.value = "4"; input.dispatchEvent(new Event("input")); return true; })()`);
    await click(button("Analyse"));
    // 4 trajectories of 9 parameters: 4 × (9 + 1) points, the effects on the objective as a plot and a table
    await until(
      `document.querySelector(".counters dd")?.textContent.trim() === "40 / 40" && document.querySelector("[data-plot=sensitivity] svg.sbmlsim-figure [data-legend=mu_star]") && document.querySelectorAll(".sensitivity-result table tbody tr").length === 9`,
      "the elementary effects of Morris",
    );
    await until(fitsNarrow, "the elementary effects at the width of a narrow screen in the dark theme");
    step("the elementary effects of Morris draw as a plot above their table");

    if (await evaluate(`document.querySelector("header.top").textContent.includes("Open another")`)) throw new Error("the redundant Open another action is still shown");
    await click(`document.querySelector("header.top a.brand")`);
    await until(`location.search === "" && document.querySelector("[data-example=midazolam_error_model]") && !document.querySelector("[role=tablist]")`, "the logo to return to the landing page without the problem query");
    step("the PEtab logo returns to the landing page and clears the problem query");
    await click(`document.querySelector("[data-example=midazolam_error_model]")`);
    await until(`[...document.querySelectorAll(".table-tab")].find((t) => t.textContent.startsWith("Parameters"))`, "the tables of the error model");
    await click(`[...document.querySelectorAll(".table-tab")].find((t) => t.textContent.startsWith("Parameters"))`);
    await until(`[...document.querySelectorAll(".cell-detail")].map((d) => d.textContent).join("|") === "log · Cveplasma_mid|log · Cveplasma_mid1oh"`, "the noise parameters of the error model with their kind and group");
    await fitFromTwoStarts();
    await click(`[...document.querySelectorAll("button")].find((b) => b.textContent.includes("See the results"))`);
    await until(
      `document.querySelector("[data-plot=noise-residuals] svg.sbmlsim-figure") && [...document.querySelectorAll(".results section.card")].find((c) => c.querySelector("h2")?.textContent === "Noise")?.querySelectorAll("tbody tr").length === 2`,
      "the noise of two error groups and their residuals",
    );
    await until(`${fitsNarrow} && (${TEXTS_CUT}).length === 0`, "the error model at the width of a narrow screen in the dark theme");
    step("the error model of midazolam shows its kind and groups, and its residuals per error group");

    await click(`document.querySelector("header.top a.brand")`);
    await until(
      `document.querySelector("header.top .brand + .sciml-guide img")?.naturalWidth > 0
        && !document.querySelector("main .sciml-logo")
        && document.querySelector("[data-example=sciml_decay] .example-extensions")?.textContent.includes("PEtab SciML")
        && document.querySelector("[data-example=hctz_iv] .example-extensions")?.textContent.includes("sbmlsim")
        && !document.querySelector("[data-example=Boehm_JProteomeRes2014] .example-extensions")`,
      "the SciML header logo and extension names in the examples",
    );
    const darkLogo = await evaluate(`document.querySelector("header.top .sciml-logo").src`);
    await click(`document.querySelector("[data-example=sciml_decay]")`);
    await until(
      `document.querySelector(".network h2 code")?.textContent === "rate" && document.querySelector(".network").textContent.includes("2 of 2") && document.documentElement.scrollWidth <= 390`,
      "the SciML network and its trainable parameters on a narrow screen",
    );
    await page.send("Emulation.clearDeviceMetricsOverride");
    await page.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: "light" }] });
    await until(`document.documentElement.dataset.theme === "light" && document.documentElement.scrollWidth <= innerWidth`, "the wide SciML overview in the light theme");
    await until(
      `document.querySelector(".sciml-guide img")?.naturalWidth > 0 && document.querySelector(".sciml-guide img").src !== ${JSON.stringify(darkLogo)}`,
      "the light SciML logo in the dashboard header",
    );
    await fitFromTwoStarts();
    await click(button("See the results"));
    await until(`${button("Weights")}?.disabled === false`, "the fitted network weights");
    done.clear();
    await click(button("Weights"));
    await waitForDownloads(1);
    const [[weightId, weights]] = done;
    if (!weights.name.endsWith(".hdf5") || readFileSync(path.join(downloads, weightId)).subarray(0, 8).toString("hex") !== "894844460d0a1a0a") {
      throw new Error("the fitted weights are missing the HDF5 signature");
    }
    step("the SciML example fits in the worker and downloads trained HDF5 weights");

    if (problems.length > 0) throw new Error(`the console has errors:\n${problems.join("\n")}`);
    step("no error or warning in the console");
    browser.close();
  } finally {
    page?.close();
    // the profile is removed once Chrome stopped writing it, which a crashed Chrome did already
    if (child.exitCode === null && child.signalCode === null) {
      const stopped = new Promise((resolve) => child.once("exit", resolve));
      child.kill();
      const forced = setTimeout(() => child.kill("SIGKILL"), 5000);
      await stopped;
      clearTimeout(forced);
    }
    server.close();
    // the helpers of Chrome may still write the profile for a moment after Chrome exited,
    // which a single removal meets as ENOTEMPTY
    const removal = { recursive: true, force: true, maxRetries: 10, retryDelay: 200 };
    for (const profile of profiles) rmSync(profile, removal);
    rmSync(downloads, removal);
  }
}

main().then(
  () => console.log(`browser-check: passed (${steps.length} steps)`),
  (error) => {
    console.error(`browser-check: FAILED after ${steps.length} steps: ${error.message}`);
    if (problems.length > 0) console.error(`browser-check: the console:\n${problems.join("\n")}`);
    process.exit(1);
  },
);
