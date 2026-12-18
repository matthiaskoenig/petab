<script setup>
// The result of the last fit: its metrics, the best parameters within their bounds, every run,
// and the plots of the fit report of sbmlsim-fitplots (`reportFigures`) in groups, each of which
// expands to the full window and downloads as SVG and PNG.
import { computed, inject, ref, shallowRef, watch } from "vue";

import { columnFormat, formatDuration, formatNumber } from "../core/format.js";
import { fitStatistics } from "../core/fit-statistics.js";
import { cardSpans, spansRow } from "../core/layout.js";
import { noiseGroups, ROLES } from "../core/noise.js";
import { REPORT_GROUPS, reportFigures } from "../core/report.js";
import { downloadBlob, fileName } from "../download.js";
import { providePlots } from "../plots.js";
import { loadHost, loadRenderer } from "../runtime.js";
import Icon from "./Icon.vue";
import ParameterId from "./ParameterId.vue";
import PlotDialog from "./PlotDialog.vue";
import PlotGrid from "./PlotGrid.vue";

const { state, networkArrays } = inject("store");

/** The analyses of the best fit, which the results lead on to. */
const NEXT = [
  { view: "identifiability", label: "Identifiability", text: "the Fisher information, the correlations and the profiles at the best fit" },
  { view: "sensitivity", label: "Sensitivity", text: "the global sensitivity of the objective and the observables over the bounds" },
];

/** Shows the view of an analysis from its top. */
function analyse(view) {
  state.view = view;
  window.scrollTo({ top: 0 });
}
providePlots(() => state.problem.title);
const result = computed(() => state.result);
const summary = computed(() => state.problem.summary);
const statistics = computed(() => fitStatistics({ summary: summary.value, evaluation: result.value.evaluation }));
const statisticText = (value) => Number.isFinite(value) ? formatNumber(value, 4) : "–";
const fractionText = (count, n) => n > 0 ? `${count} / ${n} (${formatNumber(100 * count / n, 3)}%)` : "–";
const plotOptions = ref({ agreementScale: "auto", predictionIntervals: true });
const likelihoodMetrics = computed(() => {
  const stats = statistics.value;
  if (!stats) return [];
  return [
    ["Evaluated measurements", `${stats.finite} / ${stats.n}`, "finite measurement-prediction pairs"],
    ["Estimated parameters", stats.k, "includes estimated noise parameters"],
    ["Degrees of freedom", stats.dof, "number of measurements minus estimated parameters"],
    ["Reduced χ²", statisticText(stats.reducedChi2), "sum of squared standardized residuals / degrees of freedom; normal or log-normal noise only"],
    ["AIC", statisticText(stats.aic), "2k - 2 log-likelihood; all measurements must be evaluated"],
    ["AICc", statisticText(stats.aicc), "AIC + 2k(k + 1)/(n - k - 1); defined only for n > k + 1"],
    ["BIC", statisticText(stats.bic), "k ln(n) - 2 log-likelihood; includes estimated noise parameters"],
  ];
});

/** The objectives of the runs, the best one of the metrics with them: one format. */
const objectiveText = computed(() => columnFormat(result.value.runs.map(({ objective }) => objective), 7));

const metrics = computed(() => {
  const { best, runs, seconds, evaluation } = result.value;
  const converged = runs.filter(({ converged }) => converged).length;
  return [
    ["Best objective", objectiveText.value(best.objective), "negative log-likelihood (posterior with priors)"],
    ["Log-likelihood", objectiveText.value(evaluation?.llh ?? null), null],
    ["χ²", columnFormat([evaluation?.chi2], 6)(evaluation?.chi2 ?? null), null],
    ["Converged", `${converged} / ${runs.length}`, "runs which reached a tolerance"],
    ["Simulations", runs.reduce((n, run) => n + run.simulations, 0).toLocaleString("en"), null],
    ["Time", formatDuration(seconds), null],
  ];
});

const reference = computed(() => {
  const known = state.problem.reference;
  if (!known || !result.value.evaluation) return null;
  const llh = result.value.evaluation.llh;
  return { ...known, difference: llh - known.llh };
});

/** The position of a value in its bounds, from 0 to 1, on a log axis for positive bounds of decades. */
function position(value, lower, upper) {
  const log = lower > 0 && upper / lower >= 100;
  const [a, b, v] = log ? [Math.log10(lower), Math.log10(upper), Math.log10(Math.max(value, lower))] : [lower, upper, value];
  if (!(b > a)) return 0.5;
  return Math.min(1, Math.max(0, (v - a) / (b - a)));
}

/** The fitted values in one format, and the bounds in another. */
const valueText = computed(() => columnFormat(Array.from(result.value.best.x), 5));
const boundText = computed(() => columnFormat(summary.value.parameters.flatMap(({ lower, upper }) => [lower, upper]), 3));

const parameters = computed(() =>
  summary.value.parameters.map((parameter, k) => {
    const value = result.value.best.x[k];
    const at = position(value, parameter.lower, parameter.upper);
    return { ...parameter, value, at, edge: at < 0.005 || at > 0.995 };
  }),
);

/** The error groups of the best fit: the values of their noise parameters and the standardized
 * residuals of their measurements, none without noise parameters or an evaluation. */
const errorGroups = computed(() => {
  const noise = state.problem.noise;
  const evaluation = result.value.evaluation;
  if (!noise || noise.size === 0 || !evaluation) return null;
  // the values at the best fit, a noise parameter which is not estimated at its nominal value
  const values = new Map(state.problem.summary.tables.parameters.rows.map(({ parameterId, nominalValue }) => [parameterId, Number(nominalValue)]));
  summary.value.parameters.forEach(({ id }, k) => values.set(id, result.value.best.x[k]));
  let groups;
  try {
    groups = noiseGroups({ tables: summary.value.tables, noise, evaluation, values });
  } catch {
    // an evaluation which does not match the measurements has no residuals to show
    return null;
  }
  if (groups.length === 0) return null;
  const value = columnFormat(groups.flatMap(({ parameters }) => parameters.map(({ value }) => value)), 4);
  return { groups, value };
});

/** The runs by objective, the ones of no finite objective (failed starts) last, in their order. */
const runs = computed(() =>
  [...result.value.runs].sort((a, b) => {
    const [x, y] = [a.objective, b.objective].map((value) => (Number.isFinite(value) ? value : Infinity));
    return x === y ? a.index - b.index : x < y ? -1 : 1;
  }),
);

const figures = shallowRef([]);
const reportError = ref(null);
const drawing = ref(false);
watch(
  [result, () => plotOptions.value.agreementScale, () => plotOptions.value.predictionIntervals],
  async ([current]) => {
    figures.value = [];
    reportError.value = null;
    drawing.value = true;
    try {
      const [core, plot] = await Promise.all([loadHost(), loadRenderer()]);
      if (state.result !== current) return;
      figures.value = reportFigures({
        summary: summary.value,
        result: current,
        evaluation: current.evaluation,
        // the dense prediction of the best fit, once the engine gives one; the prediction at the
        // times of the measurements without
        curves: current.curves ?? null,
        noise: state.problem.noise,
        plotOptions: plotOptions.value,
        fitPlots: core.createFitPlots({ plot }),
      });
    } catch (error) {
      if (state.result === current) reportError.value = error.message;
    } finally {
      if (state.result === current) drawing.value = false;
    }
  },
  { immediate: true },
);

/** The plots by group, those of a grid of panels, wide or alone in a card of the whole row. */
const groups = computed(() =>
  REPORT_GROUPS.map((group) => {
    const shown = figures.value.filter((figure) => figure.group === group.key);
    const spans = cardSpans(shown.map((figure) => figure.spec !== null && spansRow(figure.spec)));
    return { ...group, figures: shown.map((figure, k) => ({ figure, wide: spans[k] })) };
  }),
);

async function downloadWeights() {
  const bytes = await networkArrays();
  if (bytes) downloadBlob(new Blob([bytes], { type: "application/x-hdf5" }), `${fileName(state.problem.title, "weights")}.hdf5`);
}

function download() {
  const payload = {
    problem: state.problem.title,
    parameters: summary.value.parameters.map(({ id }) => id),
    settings: { ...state.settings },
    result: result.value,
    statistics: statistics.value,
    plotOptions: { ...plotOptions.value },
  };
  downloadBlob(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }), `${fileName(state.problem.title, "fit")}.json`);
}
</script>

<template>
  <div class="results">
    <div v-if="result.stopped" class="alert warn">
      <Icon name="alert" />
      <div>
        <p class="alert-title">The fit was stopped</p>
        <p class="alert-message">The runs end at the best point they reached when they were stopped.</p>
      </div>
    </div>
    <div v-if="result.evaluationError" class="alert warn">
      <Icon name="alert" />
      <div>
        <p class="alert-title">The best point could not be evaluated</p>
        <p class="alert-message">{{ result.evaluationError }}</p>
      </div>
    </div>
    <div v-if="result.evaluation?.failures.length > 0" class="alert warn">
      <Icon name="alert" />
      <div>
        <p class="alert-title">{{ result.evaluation.failures.length }} simulations failed at the best point</p>
        <p class="alert-message">{{ result.evaluation.failures[0].message }}</p>
      </div>
    </div>

    <section class="card">
      <div class="card-head">
        <h2>Best fit</h2>
        <div class="downloads">
          <button v-if="summary.networks?.length" class="button small" type="button" :disabled="!!state.busy || !Number.isFinite(result.best.objective)" title="Download the fitted network weights as HDF5" @click="downloadWeights">
            <Icon name="download" />Weights
          </button>
          <button class="button small" type="button" @click="download"><Icon name="download" />JSON</button>
        </div>
      </div>
      <div class="card-body">
        <dl class="metrics">
          <div v-for="[label, value, hint] in metrics" :key="label" :title="hint ?? undefined">
            <dt>{{ label }}</dt>
            <dd>{{ value }}</dd>
          </div>
        </dl>
        <p v-if="reference" class="reference card-note">
          {{ reference.kind === "optimum" ? "The best known log-likelihood" : `The log-likelihood${reference.by ? ` of ${reference.by}` : ""} at the nominal values` }} is
          <b>{{ reference.llh }}</b>; this fit is
          <b :class="reference.difference >= -0.1 ? 'good' : 'off'">{{ reference.difference >= 0 ? "+" : "" }}{{ formatNumber(reference.difference, 3) }}</b>
          from it.
        </p>
      </div>
    </section>

    <section v-if="statistics" class="card" aria-labelledby="fit-statistics-title">
      <div class="card-head"><h2 id="fit-statistics-title">Fit statistics</h2></div>
      <div class="card-body">
        <dl class="metrics">
          <div v-for="[label, value, hint] in likelihoodMetrics" :key="label" :title="hint">
            <dt>{{ label }}</dt><dd>{{ value }}</dd>
          </div>
        </dl>
        <p class="card-note statistics-note">Errors are in each observable's original units; bias is prediction minus measurement. Fold statistics use positive pairs only.</p>
      </div>
      <div class="scroll statistics-scroll" role="region" aria-label="Prediction statistics, scroll for more columns" tabindex="0">
        <table class="grid" aria-label="Prediction statistics by observable">
          <thead><tr>
            <th>Observable</th><th class="num" title="finite pairs / all measurements">n</th>
            <th class="num" title="coefficient of determination, 1 - SSE/SST, on original values">R²</th>
            <th class="num" title="root mean squared error">RMSE</th><th class="num" title="mean absolute error">MAE</th>
            <th class="num" title="mean prediction minus measurement">Bias</th>
            <th class="num" title="geometric mean fold error, exp(mean(abs(ln(f/y))))">GMFE</th>
            <th class="num" title="average fold error, exp(mean(ln(f/y)))">AFE</th>
            <th class="num" title="pairs within a factor of two / positive pairs">Within 2-fold</th>
          </tr></thead>
          <tbody><tr v-for="row in statistics.rows" :key="row.observable">
            <td class="mono id">{{ row.observable }}</td><td class="num">{{ row.n }} / {{ row.total }}</td>
            <td v-for="key in ['r2', 'rmse', 'mae', 'bias', 'gmfe', 'afe']" :key="key" class="num mono">{{ statisticText(row[key]) }}</td>
            <td class="num">{{ fractionText(row.twofold, row.positive) }}</td>
          </tr></tbody>
        </table>
      </div>
      <div class="card-body">
        <h3 class="diagnostics-title">Error-model diagnostics</h3>
        <p class="card-note">Residuals are (measurement - prediction) / SD, in ln units for log noise. Laplace SD is √2 times its scale. Coverage uses the fitted distribution's central 95% interval.</p>
      </div>
      <div class="scroll statistics-scroll" role="region" aria-label="Error-model diagnostics, scroll for more columns" tabindex="0">
        <table class="grid" aria-label="Error-model diagnostics by observable">
          <thead><tr>
            <th>Observable</th><th class="num" title="pairs with a valid standardized residual / all measurements">n</th>
            <th class="num" title="mean standardized residual, expected near 0">Mean r</th>
            <th class="num" title="sample standard deviation, expected near 1">SD r</th>
            <th class="num" title="root mean square standardized residual, expected near 1">RMS r</th>
            <th class="num" title="sum of squared standardized residuals">Σr²</th>
            <th class="num" title="measurements inside the 95% observation prediction interval / valid residuals">95% coverage</th>
          </tr></thead>
          <tbody><tr v-for="row in statistics.rows" :key="row.observable">
            <td class="mono id">{{ row.observable }}</td><td class="num">{{ row.residualN }} / {{ row.total }}</td>
            <td v-for="key in ['mean', 'sd', 'rms', 'squares']" :key="key" class="num mono">{{ statisticText(row.residual[key]) }}</td>
            <td class="num">{{ fractionText(row.covered, row.residualN) }}</td>
          </tr></tbody>
        </table>
      </div>
    </section>

    <div class="pair">
      <section class="card">
        <div class="card-head"><h2>Parameters</h2><span class="card-note">best fit within the bounds</span></div>
        <div class="scroll">
          <table class="grid">
            <thead>
              <tr><th>Parameter</th><th class="num">Value</th><th class="bounds-head">Bounds</th></tr>
            </thead>
            <tbody>
              <tr v-for="parameter in parameters" :key="parameter.id">
                <td class="id"><ParameterId :id="parameter.id" /></td>
                <td class="num mono">{{ valueText(parameter.value) }}</td>
                <td>
                  <div class="bounds">
                    <span class="bound num">{{ boundText(parameter.lower) }}</span>
                    <span class="track" :title="parameter.edge ? 'at a bound' : undefined">
                      <span class="dot" :class="{ edge: parameter.edge }" :style="{ left: `${parameter.at * 100}%` }"></span>
                    </span>
                    <span class="bound num">{{ boundText(parameter.upper) }}</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Runs</h2><span class="card-note">sorted by objective</span></div>
        <div class="scroll">
          <table class="grid">
            <thead>
              <tr>
                <th class="num">#</th><th class="num">Start</th><th class="num">Objective</th>
                <th class="num">Iter.</th><th class="num">Sims</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(run, rank) in runs" :key="run.index" :class="{ best: run.index === result.best.index }">
                <td class="num faint">{{ rank + 1 }}</td>
                <td class="num">{{ run.index + 1 }}</td>
                <td class="num">{{ objectiveText(run.objective) }}</td>
                <td class="num">{{ run.iterations }}</td>
                <td class="num">{{ run.simulations.toLocaleString("en") }}</td>
                <td>
                  <span class="badge" :class="run.converged ? 'ok' : run.error ? 'danger' : 'warn'" :title="run.error ?? undefined">
                    {{ run.status }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <section v-if="errorGroups" class="card">
      <div class="card-head">
        <h2>Noise</h2>
        <span class="card-note">standardized residuals r = (y - f) / sd by error group, of ln y for a log noise</span>
      </div>
      <div class="scroll">
        <table class="grid">
          <thead>
            <tr>
              <th>Error group</th><th>Noise</th><th>Parameters at the best fit</th>
              <th class="num" title="the observables whose noise the group is">Obs.</th>
              <th class="num" title="the measurements with a residual">n</th>
              <th class="num" title="the mean of the standardized residuals, near 0 without a bias">Mean r</th>
              <th class="num" title="the root mean square of the standardized residuals, near 1 where the noise fits the scatter of the data">RMS r</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="group in errorGroups.groups" :key="group.group">
              <td class="mono id">{{ group.group }}</td>
              <td class="nowrap">{{ group.kind ? `${group.kind} (${group.distribution})` : group.distribution }}</td>
              <td>
                <span v-for="parameter in group.parameters" :key="parameter.id" class="noise-value"
                  :title="parameter.role ? ROLES[parameter.role] : undefined">
                  <span class="mono id">{{ parameter.id }}</span> = <span class="mono">{{ errorGroups.value(parameter.value) }}</span>
                </span>
              </td>
              <td class="num">{{ group.observables }}</td>
              <td class="num">{{ group.n }}</td>
              <td class="num mono">{{ group.n > 0 ? formatNumber(group.mean, 3) : "–" }}</td>
              <td class="num mono">{{ group.n > 0 ? formatNumber(group.rms, 3) : "–" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="card" aria-labelledby="plot-settings-title">
      <div class="card-head"><h2 id="plot-settings-title">Plot settings</h2></div>
      <div class="card-body plot-settings">
        <label class="field">
          <span>Agreement axes</span>
          <select v-model="plotOptions.agreementScale" name="agreement-scale">
            <option value="auto">Automatic per panel</option>
            <option value="linear">Linear</option>
            <option value="log">Logarithmic</option>
          </select>
        </label>
        <label class="interval-toggle"><input v-model="plotOptions.predictionIntervals" type="checkbox" name="prediction-intervals">95% error-model prediction intervals</label>
        <p class="card-note">Automatic axes are linear when a measurement or prediction is zero or negative. Twofold guides are f = 2y and f = y/2. Logarithmic axes omit nonpositive pairs and show their count.</p>
        <p class="card-note">Intervals describe observation noise at the fitted parameters. Observable bands use the error model evaluated along the prediction curve, with pointwise intervals when measurement overrides differ. Parameter uncertainty is separate.</p>
      </div>
    </section>
    <PlotDialog />
    <div v-if="reportError" class="alert">
      <Icon name="alert" />
      <div>
        <p class="alert-title">The plots of the fit report could not be drawn</p>
        <p class="alert-message">{{ reportError }}</p>
      </div>
    </div>
    <div v-else-if="drawing" class="drawing"><span class="spinner"></span>Drawing the plots of the fit report</div>
    <section v-for="group in groups" v-else :key="group.key" class="report-group" :aria-label="group.title">
      <h2 class="section">{{ group.title }}</h2>
      <PlotGrid :figures="group.figures" />
    </section>

    <section class="card next" aria-labelledby="next-title">
      <div class="next-text">
        <h2 id="next-title">Analyse the best fit</h2>
        <p v-for="next in NEXT" :key="next.view"><b>{{ next.label }}</b>: {{ next.text }}.</p>
      </div>
      <div class="next-actions">
        <button v-for="(next, k) in NEXT" :key="next.view" class="button" :class="{ primary: k === 0 }" type="button" @click="analyse(next.view)">
          {{ next.label }}<Icon name="forward" />
        </button>
      </div>
    </section>

  </div>
</template>

<style scoped>
.downloads {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.4rem;
}

.results {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

/* the analyses of the best fit, which the results lead on to: their text left, their buttons
   right, one below the other on a narrow screen */
.next {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  padding: 1rem;
}

.next h2 {
  margin: 0 0 0.35rem;
  font-size: 0.95rem;
  font-weight: 600;
}

.next p {
  margin: 0;
  color: var(--muted);
  font-size: 0.86rem;
}

.next p b {
  color: var(--text);
  font-weight: 600;
}

.next-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
  gap: 0.75rem;
  margin: 0;
}

.metrics div {
  padding: 0.6rem 0.85rem;
  border-radius: var(--radius-small);
  background: var(--surface);
}

.metrics dt {
  font-size: 0.78rem;
  color: var(--muted);
}

.metrics dd {
  margin: 0.1rem 0 0;
  font-size: 1.2rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.statistics-note {
  margin: 0.9rem 0 0;
}

.statistics-scroll .grid td:first-child,
.statistics-scroll .grid th:first-child {
  position: sticky;
  left: 0;
  z-index: 1;
  box-shadow: 1px 0 var(--border);
}

.statistics-scroll .grid td:first-child {
  background: var(--brand-surface);
}

.statistics-scroll .grid th:first-child {
  z-index: 2;
}

.diagnostics-title {
  margin: 0 0 0.4rem;
  font-size: 0.95rem;
}

.plot-settings {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem 1.5rem;
}

.plot-settings p {
  flex-basis: 100%;
  margin: 0;
}

.interval-toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.reference {
  margin: 0.85rem 0 0;
}

.good {
  color: var(--ok);
}

.off {
  color: var(--warn);
}

.id {
  overflow-wrap: break-word;
}

.faint {
  color: var(--faint);
}

.nowrap {
  white-space: nowrap;
}

.noise-value {
  display: block;
  white-space: nowrap;
}

.noise-value .id {
  white-space: normal;
}

.bounds-head {
  text-align: center !important;
}

.bounds {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 13rem;
}

.bound {
  width: 3.6rem;
  font-size: 0.75rem;
  color: var(--faint);
}

.bound:first-child {
  text-align: right;
}

.bound:last-child {
  text-align: left;
}

.track {
  position: relative;
  flex: 1;
  height: 4px;
  border-radius: 2px;
  background: var(--surface-strong);
}

.dot {
  position: absolute;
  top: 50%;
  width: 0.7rem;
  height: 0.7rem;
  border-radius: 50%;
  background: var(--accent);
  border: 2px solid var(--raised);
  transform: translate(-50%, -50%);
}

.dot.edge {
  background: var(--warn);
}

.drawing {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  padding: 2rem;
  color: var(--muted);
}
</style>
