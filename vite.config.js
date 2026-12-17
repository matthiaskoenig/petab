import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

const require = createRequire(import.meta.url);

/** The directory of the npm package sbmlsim-core, whose modules and runtime the dashboard runs. */
const CORE = path.dirname(require.resolve("sbmlsim-core/package.json"));

// The release of sbmlsim-core the dashboard is built with, shown in its footer: the version of
// the npm package it runs, as package-lock.json pins it.
const coreVersion = JSON.parse(readFileSync(path.join(CORE, "package.json"), "utf8")).version;

// Pages builds the checked-out SHA, including on shallow checkouts. Local
// builds use HEAD, while an unpacked source archive may have no Git metadata.
function dashboardCommit() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try {
    return execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
      cwd: import.meta.dirname, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

const dashboardVersion = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

/** The files of the build next to the ones they belong to: the licences of the fonts and of the
 * mark of the identity, and the notices of the third-party code of the WebAssembly modules of
 * sbmlsim-core (as text, which a static host serves as a page of its own). */
const NOTICES = {
  "assets/fonts/OFL-PublicSans.txt": "src/assets/fonts/OFL-PublicSans.txt",
  "assets/fonts/OFL-JetBrainsMono.txt": "src/assets/fonts/OFL-JetBrainsMono.txt",
  "assets/brand/LICENSE-NOTE.txt": "src/assets/brand/LICENSE-NOTE.txt",
  "assets/yaml-LICENSE.txt": "node_modules/yaml/LICENSE",
  "assets/sbml2cellml-THIRD_PARTY.txt": "src/assets/sbml2cellml/THIRD_PARTY.txt",
  "assets/sbml2cellml-LICENSE.txt": "src/assets/sbml2cellml/LICENSE.txt",
  "assets/THIRD_PARTY.txt": path.join(CORE, "runtime", "THIRD_PARTY.md"),
};

// The bundled converter ships its version on the first line of its notice.
const converterNotice = readFileSync(new URL(NOTICES["assets/sbml2cellml-THIRD_PARTY.txt"], import.meta.url), "utf8");
const converterVersion = /^sbml2cellml (\d+\.\d+\.\d+),/.exec(converterNotice)?.[1];
if (!converterVersion) throw new Error("Missing sbml2cellml version in THIRD_PARTY.txt");

/** Emits the files of `NOTICES` into the build. */
function notices() {
  return {
    name: "petab-dashboard-notices",
    apply: "build",
    generateBundle() {
      for (const [fileName, source] of Object.entries(NOTICES)) {
        this.emitFile({ type: "asset", fileName, source: readFileSync(path.resolve(source)) });
      }
    },
  };
}

// The app is served at the root of https://petab.de/ and from a sub-path of any static server, so
// every URL of the build is relative to its page. The mark, the favicons and the fonts
// (src/assets/) are files of their own, never inlined as data URIs: the fonts in assets/fonts/
// and the marks in assets/brand/, each with its licence. The WebAssembly modules of sbmlsim-core
// are the files of its npm package, emitted as assets as well.
export default defineConfig({
  base: "./",
  plugins: [vue(), notices()],
  define: {
    __PETAB_VERSION__: JSON.stringify(dashboardVersion),
    __PETAB_COMMIT__: JSON.stringify(dashboardCommit()),
    __SBMLSIM_CORE_VERSION__: JSON.stringify(coreVersion),
    __SBML2CELLML_VERSION__: JSON.stringify(converterVersion),
  },
  worker: { format: "es" },
  // the modules of sbmlsim-core as they are published: their workers and WebAssembly modules are
  // files of the package, which a prebundle would move away from them
  optimizeDeps: { exclude: ["sbmlsim-core"] },
  build: {
    outDir: process.env.PETAB_DASHBOARD_OUT ?? "dist",
    emptyOutDir: true,
    target: "es2022",
    assetsInlineLimit: 0,
    rolldownOptions: {
      output: {
        assetFileNames: ({ names }) => {
          const name = names?.[0] ?? "";
          if (name.endsWith(".woff2")) return "assets/fonts/[name]-[hash][extname]";
          if (/\.(svg|png|ico)$/.test(name)) return "assets/brand/[name]-[hash][extname]";
          return "assets/[name]-[hash][extname]";
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["test/**/*.test.js"],
    testTimeout: 120000,
  },
});
