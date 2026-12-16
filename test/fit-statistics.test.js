import { describe, expect, it } from "vitest";
import { fitStatistics } from "../src/core/fit-statistics.js";

function diagnose({ y = [1, 2, 3], simulated = [2, 2, 1], sigma = [1, 1, 1], distribution = "normal", k = 1, llh = -5, failures = [] } = {}) {
  return fitStatistics({
    summary: {
      parameters: Array.from({ length: k }, (_, id) => ({ id })),
      tables: { measurements: { rows: y.map((measurement) => ({ observableId: "obs", measurement })) }, observables: { rows: [{ observableId: "obs", noiseDistribution: distribution }] } },
    },
    evaluation: { simulated, sigma, llh, failures },
  });
}

describe("statistics of the final fit", () => {
  it("give errors on original values, signed bias, and positive-pair fold statistics", () => {
    const { rows: [row] } = diagnose();
    expect(row).toMatchObject({ n: 3, total: 3, mae: 1, positive: 3, twofold: 2, residualN: 3, covered: 2 });
    expect(row.r2).toBeCloseTo(-1.5);
    expect(row.rmse).toBeCloseTo(Math.sqrt(5 / 3));
    expect(row.bias).toBeCloseTo(-1 / 3);
    expect(row.gmfe).toBeCloseTo(6 ** (1 / 3));
    expect(row.afe).toBeCloseTo((2 / 3) ** (1 / 3));
    expect(row.residual.mean).toBeCloseTo(1 / 3);
    expect(row.residual.sd).toBeCloseTo(Math.sqrt(7 / 3));
    expect(row.residual.squares).toBe(5);
  });

  it("use likelihood and every estimated parameter for model criteria", () => {
    const stats = diagnose();
    expect(stats).toMatchObject({ n: 3, k: 1, dof: 2, aic: 12, aicc: 16, reducedChi2: 2.5 });
    expect(stats.bic).toBeCloseTo(10 + Math.log(3));
    expect(diagnose({ k: 2 }).aicc).toBeNull();
    expect(diagnose({ k: 3 }).reducedChi2).toBeNull();
  });

  it("use logarithmic residuals and Laplace scale for the 95% coverage", () => {
    const stats = diagnose({ y: [Math.exp(2), Math.exp(4)], simulated: [1, 1], sigma: [1, 1], distribution: "log-laplace" });
    expect(stats.rows[0]).toMatchObject({ covered: 1, residualN: 2 });
    expect(stats.rows[0].residual.mean).toBeCloseTo(3 / Math.SQRT2);
    expect(stats.rows[0].residual.sd).toBeCloseTo(1);
    expect(stats.reducedChi2).toBeNull();
    expect(diagnose({ y: [2.5], simulated: [0], sigma: [1], distribution: "laplace" }).rows[0].covered).toBe(1);
    expect(diagnose({ y: [2.5], simulated: [0], sigma: [1] }).rows[0].covered).toBe(0);
  });

  it("report unavailable and omitted values without counting them as agreement", () => {
    const stats = diagnose({ y: [0, -1, 2, 3, ""], simulated: [0, -2, NaN, 3, 0], sigma: [1, 1, 1, 0, 1] });
    expect(stats.rows[0]).toMatchObject({ n: 3, total: 5, positive: 1, twofold: 1, residualN: 2, covered: 2 });
    expect(stats.aic).toBeNull();
    expect(stats.reducedChi2).toBeNull();
    expect(diagnose({ y: [1, 1], simulated: [2, 3], sigma: [1, 1] }).rows[0].r2).toBeNull();
    expect(diagnose({ y: [1], simulated: [1], sigma: [1] }).rows[0].residual.sd).toBeNull();
    expect(diagnose({ failures: [{ message: "failed" }] }).aic).toBeNull();
    expect(diagnose({ llh: NaN }).aic).toBeNull();
  });

  it("keep diagnostics separate for observables with different units and noise", () => {
    const stats = fitStatistics({
      summary: { parameters: [], tables: { measurements: { rows: [
        { observableId: "a", measurement: 2 },
        { observableId: "b", measurement: Math.E, noiseDistribution: "log-normal" },
      ] } } },
      evaluation: { simulated: [1, 1], sigma: [1, 1], llh: -4 },
    });
    expect(stats.rows.map(({ observable, n, residual }) => [observable, n, residual.mean])).toEqual([["a", 1, 1], ["b", 1, 1]]);
    expect(stats.rows[1].rmse).toBeCloseTo(Math.E - 1);
    expect(stats.reducedChi2).toBeCloseTo(1);
  });

  it("allow a likelihood without sigma, and refuse mismatched evaluations", () => {
    const stats = diagnose({ sigma: null });
    expect(stats.rows[0].residualN).toBe(0);
    expect(stats.rows[0].residual.mean).toBeNull();
    expect(stats.aic).toBe(12);
    expect(fitStatistics({ summary: {}, evaluation: null })).toBeNull();
    expect(() => diagnose({ simulated: [] })).toThrow(/does not match/);
    expect(() => diagnose({ sigma: [] })).toThrow(/sigmas/);
  });
});
