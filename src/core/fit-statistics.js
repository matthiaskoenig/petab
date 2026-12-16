// Diagnostics of the evaluated best fit. Errors in observable units stay per observable;
// standardized residuals use each measurement's fitted distribution and noise scale.
import { noiseDistributions, standardizedResiduals } from "./noise.js";

const NORMAL_95 = 1.959963984540054;
const LAPLACE_95 = Math.log(20) / Math.SQRT2;
const laplace = (distribution) => distribution === "laplace" || distribution === "log-laplace";

/** Mean, sample SD and RMS of finite values, null when undefined. */
function moments(values) {
  if (values.length === 0) return { mean: null, sd: null, rms: null, squares: null };
  let mean = 0;
  let spread = 0;
  let squares = 0;
  values.forEach((value, k) => {
    const delta = value - mean;
    mean += delta / (k + 1);
    spread += delta * (value - mean);
    squares += value * value;
  });
  return { mean, sd: values.length > 1 ? Math.sqrt(spread / (values.length - 1)) : null, rms: Math.sqrt(squares / values.length), squares };
}

/** Fit quality per observable, and likelihood criteria using every estimated parameter. */
export function fitStatistics({ summary, evaluation }) {
  if (!evaluation) return null;
  const measurements = summary.tables.measurements.rows;
  const observables = summary.tables.observables?.rows ?? [];
  const { simulated, sigma } = evaluation;
  if (simulated.length !== measurements.length) throw new RangeError("The evaluation does not match the measurements.");
  const distributions = noiseDistributions(measurements, observables);
  const residuals = sigma ? standardizedResiduals({ measurements, simulated, sigma, observables }) : measurements.map(() => NaN);
  const groups = new Map();
  measurements.forEach((row, k) => {
    if (!groups.has(row.observableId)) groups.set(row.observableId, { observable: row.observableId, total: 0, pairs: [], residuals: [], covered: 0 });
    const group = groups.get(row.observableId);
    group.total += 1;
    const y = row.measurement === null || String(row.measurement).trim() === "" ? NaN : Number(row.measurement);
    const f = simulated[k];
    const finite = Number.isFinite(y) && Number.isFinite(f);
    if (finite) group.pairs.push([y, f]);
    const r = residuals[k];
    if (finite && Number.isFinite(r)) {
      group.residuals.push(r);
      if (Math.abs(r) <= (laplace(distributions[k]) ? LAPLACE_95 : NORMAL_95)) group.covered += 1;
    }
  });
  const rows = [...groups.values()].map(({ observable, total, pairs, residuals: r, covered }) => {
    const n = pairs.length;
    const errors = pairs.map(([y, f]) => f - y);
    const error = moments(errors);
    const measured = moments(pairs.map(([y]) => y));
    const sst = n > 1 ? measured.sd ** 2 * (n - 1) : 0;
    const ratios = pairs.filter(([y, f]) => y > 0 && f > 0).map(([y, f]) => Math.log(f) - Math.log(y));
    const positive = ratios.length;
    return {
      observable, total, n,
      r2: sst > 0 ? 1 - error.squares / sst : null,
      rmse: error.rms,
      mae: n ? errors.reduce((sum, value) => sum + Math.abs(value), 0) / n : null,
      bias: error.mean,
      gmfe: positive ? Math.exp(ratios.reduce((sum, value) => sum + Math.abs(value), 0) / positive) : null,
      afe: positive ? Math.exp(ratios.reduce((sum, value) => sum + value, 0) / positive) : null,
      positive,
      twofold: ratios.filter((value) => Math.abs(value) <= Math.LN2).length,
      residualN: r.length,
      residual: moments(r),
      covered,
    };
  });
  const n = measurements.length;
  const k = summary.parameters.length;
  const finite = rows.reduce((count, row) => count + row.n, 0);
  const residualN = rows.reduce((count, row) => count + row.residualN, 0);
  const complete = n > 0 && finite === n && residualN === n && !evaluation.failures?.length;
  const likelihood = n > 0 && finite === n && !evaluation.failures?.length && (!sigma || residualN === n) && Number.isFinite(evaluation.llh);
  const aic = likelihood ? 2 * k - 2 * evaluation.llh : null;
  const gaussian = distributions.every((distribution) => distribution === "normal" || distribution === "log-normal");
  return {
    rows, n, k, finite, residualN,
    dof: n - k,
    aic,
    aicc: aic !== null && n > k + 1 ? aic + (2 * k * (k + 1)) / (n - k - 1) : null,
    bic: likelihood ? k * Math.log(n) - 2 * evaluation.llh : null,
    reducedChi2: complete && gaussian && n > k ? rows.reduce((sum, row) => sum + row.residual.squares, 0) / (n - k) : null,
  };
}
