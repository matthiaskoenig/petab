// The runtime of the page: the host of sbmlsim-core (`plotHost.js`, the modules of its npm
// package), the worker of the fit, and the renderer of the figures, each loaded once when it is
// first needed and not with the page. The WebAssembly modules are the files of the package, which
// the build emits as assets of their own.

import plotWasm from "sbmlsim-core/runtime/plot.wasm?url";

let host = null;

/** The host of sbmlsim-core on this thread, for `loadPlot`, `createFitPlots` and `attachFigure`. */
export function loadHost() {
  host ??= import("./plotHost.js").catch((error) => {
    host = null;
    throw new Error(`The engine of the dashboard did not load: ${error.message}`);
  });
  return host;
}

let plot = null;

/** The renderer of the figures, `plot.wasm`: a new one where a failure broke the one before. */
export async function loadRenderer() {
  if (plot && (await plot.catch(() => null))?.broken) plot = null;
  plot ??= loadHost()
    .then((core) => core.loadPlot(new URL(plotWasm, document.baseURI)))
    .catch((error) => {
      plot = null;
      throw error;
    });
  return plot;
}
