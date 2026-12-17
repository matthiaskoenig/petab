// The host of sbmlsim-core on the thread of the page, from its npm package: the renderer of the
// figures (`plot.wasm`), the builders of the plots of a fit and the interaction layer of a figure.
// `runtime.js` imports this module at the first figure, so the page loads without it.

export { attachFigure } from "sbmlsim-core/figure";
export { createFitPlots, loadPlot } from "sbmlsim-core/plot";
