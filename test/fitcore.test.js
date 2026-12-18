// The engine side of the dashboard against sbmlsim-core, the modules and the runtime of its npm
// package, as the worker of the page runs it: every example opens within its reference, one fits from two starts
// with the cost of every step and the dense curves of its best point, stops when it is cancelled,
// analyses a point (the Fisher information, the profiles with their points as they come, the
// global sensitivity with its progress), and an upload which is not a problem of PEtab v2 is
// refused with what is wrong.

import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createRuntime } from "sbmlsim-core";
import { createCompiler } from "sbmlsim-core/compile";
import { FIT_CONVERGED } from "sbmlsim-core/fitproblem";
import { openPetab } from "sbmlsim-core/petab";
import { createPool } from "sbmlsim-core/pool";
import { problemFiles, problemZip, unzip } from "../src/core/files.js";
import { CONVERGED, createSession, openProblem, runFit } from "../src/core/fitcore.js";
import { measurementGroups, noiseGroups, noiseParameters } from "../src/core/noise.js";
import { defaultSettings, fitRequest } from "../src/core/settings.js";
import EXAMPLES from "../examples/index.json";
import { createWorker, exampleFiles, loadConverter, runtimeDir } from "./helpers.js";

const runtime = runtimeDir();

it("counts a run as converged at the statuses of FIT_CONVERGED of the host", () => {
  expect([...CONVERGED]).toEqual([...FIT_CONVERGED]);
});

/** The host of sbmlsim-core, as the worker of the page gives it to `core/fitcore.js`. */
const core = { createCompiler, createPool, createRuntime, openPetab, loadConverter };

describe("the fit of the dashboard", () => {
  let wasm;
  const opened = [];

  beforeAll(() => {
    wasm = Object.fromEntries(
      ["engine", "mathlib", "compiler"].map((name) => [name, readFileSync(path.join(runtime, `${name}.wasm`))]),
    );
  });

  afterAll(async () => {
    for (const problem of opened) await problem.close();
  });

  async function open(id, files = exampleFiles(id)) {
    const problem = await openProblem({
      core,
      wasm,
      files,
      yaml: "problem.yaml",
      workers: 2,
      createWorker,
    });
    opened.push(problem);
    return problem;
  }

  it("explains an older engine rejecting binary SciML files as invalid text", async () => {
    const files = { "problem.yaml": "format_version: 2.0.0", "net.h5": new Uint8Array([0x89, 72, 68, 70]) };
    const legacy = { ...core, openPetab({ files }) { new TextDecoder("utf-8", { fatal: true }).decode(files["net.h5"]); } };
    await expect(openProblem({ core: legacy, wasm, files, yaml: "problem.yaml", workers: 1, createWorker })).rejects.toThrow(/HDF5 support/);
  });

  it("fits the SciML example and reloads the exported weights", async () => {
    const id = "sciml_decay";
    const { problem, summary } = await open(id);
    expect(summary.networks).toMatchObject([{ id: "rate", estimated: 2, pattern: "rhs" }]);
    const fit = await problem.fit({ maxIterations: 50 });
    const files = { ...exampleFiles(id), "weights.hdf5": problem.networkArrays(fit.x) };
    const restored = await open(id, files);
    expect(Array.from(restored.problem.nominal)).toEqual(Array.from(fit.x));
    expect((await restored.problem.evaluate()).llh).toBeGreaterThan(41);
  });

  it("opens Boehm with its summary and its tables", async () => {
    const { summary, workers } = await open("Boehm_JProteomeRes2014");
    expect(workers).toBe(2);
    expect(summary.measurements).toBe(48);
    expect(summary.parameters.length).toBe(9);
    expect(summary.tables.measurements.rows.length).toBe(48);
    expect(summary.defaults.maxIterations).toBe(100);
  });

  it("reproduces the SBML predictions and likelihood from the standalone CellML problem", async () => {
    const original = await open("Boehm_JProteomeRes2014");
    const files = exampleFiles("Boehm_JProteomeRes2014_CellML");
    const source = { ...files };
    const { problem, summary } = await open("Boehm_JProteomeRes2014_CellML", files);
    expect(files).toEqual(source);
    expect(files["model.xml"]).toBeUndefined();
    expect(summary.conversions).toMatchObject([{ path: "model.cellml", warnings: [] }]);
    expect(summary.parameters).toEqual(original.summary.parameters);
    const expected = await original.problem.evaluate();
    const actual = await problem.evaluate();
    expect(actual.llh).toBeCloseTo(expected.llh, 5);
    expect(actual.simulated).toHaveLength(48);
    actual.simulated.forEach((value, k) => expect(value).toBeCloseTo(expected.simulated[k], 5));
    const fit = await runFit({ problem, options: { starts: 2, seed: 1 } });
    expect(fit.best.objective).toBeCloseTo(138.222, 2);
  });

  // the log-likelihood of an example at its nominal values is its reference of the kind
  // `nominal`, and does not pass its best known one, the reference of the kind `optimum`
  it.each(EXAMPLES.map((example) => [example.id, example]))("opens the example %s within its reference", async (id, { yaml, reference }) => {
    const files = exampleFiles(id);
    const { problem, summary } = await open(id, files);
    expect(problemFiles(unzip(problemZip({ files, yaml, summary }))).files).toEqual(files);
    expect(summary.tables.measurements.rows.length).toBe(summary.measurements);
    expect(yaml).toBe("problem.yaml");
    const { llh } = await problem.evaluate();
    expect(Number.isFinite(llh)).toBe(true);
    if (reference?.kind === "nominal") expect(llh).toBeCloseTo(reference.llh, 3);
    if (reference?.kind === "optimum") expect(llh).toBeLessThanOrEqual(reference.llh + 0.05);
  });

  // the extension of sbmlsim in the YAML of the host gives the error model of the noise
  // parameters, and the standardized residuals of the sigma of the engine give its likelihood
  it("reads the error model of midazolam from the extension of sbmlsim", async () => {
    const { problem, summary } = await open("midazolam_error_model");
    const noise = noiseParameters(summary.tables);
    expect([...noise.values()].map(({ id, group, role, kind, observables }) => [id, group, role, kind, observables.length])).toEqual([
      ["sigma_s__Cveplasma_mid", "Cveplasma_mid", "s", "log", 5],
      ["sigma_s__Cveplasma_mid1oh", "Cveplasma_mid1oh", "s", "log", 3],
    ]);
    expect(new Set(measurementGroups(summary.tables, noise))).toEqual(new Set(["Cveplasma_mid", "Cveplasma_mid1oh"]));
    const evaluation = await problem.evaluate();
    const values = new Map(summary.parameters.map(({ id, nominal }) => [id, nominal]));
    const groups = noiseGroups({ tables: summary.tables, noise, evaluation, values });
    expect(groups.map(({ group, n, kind, distribution }) => [group, n, kind, distribution])).toEqual([
      ["Cveplasma_mid", 62, "log", "log-normal"],
      ["Cveplasma_mid1oh", 38, "log", "log-normal"],
    ]);
    // the log-likelihood of the log-normal noise of the standardized residuals is the engine's
    const rows = summary.tables.measurements.rows;
    const llh = rows.reduce((sum, row, k) => {
      const ln = Math.log(Number(row.measurement));
      const r = (ln - Math.log(evaluation.simulated[k])) / evaluation.sigma[k];
      return sum - 0.5 * Math.log(2 * Math.PI) - Math.log(evaluation.sigma[k]) - ln - 0.5 * r * r;
    }, 0);
    expect(llh).toBeCloseTo(evaluation.llh, 6);
  });

  it("fits Perelson from two starts with the cost of every step", async () => {
    const { problem } = await open("Perelson_Science1996");
    const steps = [];
    const result = await runFit({ problem, options: { starts: 2, seed: 1 }, onStep: (step) => steps.push(step) });
    expect(result.runs).toHaveLength(2);
    expect(result.stopped).toBe(false);
    for (const run of result.runs) {
      expect(run.trace.length).toBe(run.iterations + 1);
      expect(run.trace.at(-1)).toBe(run.cost);
      expect(run.cost - run.offset).toBeCloseTo(run.objective, 9);
    }
    expect(result.best.objective).toBe(Math.min(...result.runs.map(({ objective }) => objective)));
    expect(new Set(steps.map(({ start }) => start))).toEqual(new Set([0, 1]));
    expect(steps.filter(({ done }) => done)).toHaveLength(2);
    expect(steps.some(({ cost }) => typeof cost === "number")).toBe(true);
  });

  it("fits with every advanced setting of a differential evolution the form gives", async () => {
    const { problem } = await open("Perelson_Science1996");
    const { options, errors } = fitRequest({
      ...defaultSettings({ cores: 2 }),
      starts: "1",
      algorithm: "differentialEvolution",
      maxIterations: "3",
      population: "6",
      evolutionSeed: "2",
      ditherLow: "0.4",
      ditherHigh: "0.9",
      crossover: "0.8",
      evolutionTolerance: "0.001",
      evolutionAbsoluteTolerance: "0",
      polish: true,
      costTolerance: "1e-6",
      stepTolerance: "1e-6",
      gradientTolerance: "1e-6",
    });
    expect(errors).toEqual({});
    const result = await runFit({ problem, options });
    expect(result.runs).toHaveLength(1);
    expect(Number.isFinite(result.best.objective)).toBe(true);
    expect(result.best.trace.length).toBeGreaterThan(1);
  });

  it("stops a fit which is cancelled at the next step of every start", async () => {
    const { problem } = await open("Boehm_JProteomeRes2014");
    const controller = new AbortController();
    const after = [0, 0];
    const result = await runFit({
      problem,
      options: { starts: 2, seed: 1 },
      signal: controller.signal,
      onStep: ({ start, step }) => {
        if (controller.signal.aborted) after[start] += 1;
        else if (step === 2) controller.abort();
      },
    });
    // the steps in flight end, and every start stops at its next ask: no wall clock, which a
    // busy runner stretches
    for (const steps of after) expect(steps).toBeLessThanOrEqual(2);
    expect(result.stopped).toBe(true);
    expect(result.runs.every(({ status }) => status === "UserRequested")).toBe(true);
  });

  it("keeps the problem of a session open when another is refused", async () => {
    const session = createSession({ core, wasm, createWorker });
    try {
      const files = exampleFiles("Perelson_Science1996");
      await session.open({ files, yaml: "problem.yaml", workers: 2 });
      const v1 = { ...files, "problem.yaml": "format_version: 1\nparameter_file: parameters.tsv\n" };
      await expect(session.open({ files: v1, yaml: "problem.yaml", workers: 2 })).rejects.toThrow(/format version 1/);
      const result = await session.fit({ options: { starts: 1 } });
      expect(result.runs).toHaveLength(1);
      expect(result.evaluation.llh).toBeCloseTo(-result.best.objective, 6);
    } finally {
      await session.close();
    }
  });

  it("gives a failed start as a run with its error, and a result whose evaluation failed", async () => {
    const session = createSession({ core, wasm, createWorker });
    try {
      await session.open({ files: exampleFiles("Boehm_JProteomeRes2014"), yaml: "problem.yaml", workers: 2 });
      const { problem } = session;
      const simulate = problem.engine.simulate.bind(problem.engine);
      let calls = 0;
      problem.engine.simulate = async (planned, signal) => {
        calls += 1;
        const call = calls;
        const results = await simulate(planned, signal);
        // past the evaluations of the two starts, a failure of a step of one of them
        return call === 9 ? results.map(() => ({ error: "the engine broke", kind: "engine" })) : results;
      };
      problem.evaluate = async () => {
        throw new Error("the evaluation broke");
      };
      const result = await session.fit({ options: { starts: 2, seed: 1 } });
      const failed = result.runs.filter(({ status }) => status === "Failed");
      expect(failed).toHaveLength(1);
      expect(failed[0]).toMatchObject({ error: expect.stringMatching(/the engine broke/), converged: false, trace: [] });
      expect(result.best.status).not.toBe("Failed");
      expect(result.evaluation).toBeNull();
      expect(result.evaluationError).toMatch(/the evaluation broke/);
    } finally {
      await session.close();
    }
  });

  it("predicts the dense curves of the best point of a fit, and keeps the fit where the prediction fails", async () => {
    const session = createSession({ core, wasm, createWorker });
    try {
      await session.open({ files: exampleFiles("Perelson_Science1996"), yaml: "problem.yaml", workers: 2 });
      const result = await session.fit({ options: { starts: 1, maxIterations: 2 } });
      expect(result.curves.length).toBeGreaterThan(0);
      const [curve] = result.curves;
      expect(curve).toMatchObject({ observable: expect.any(String) });
      expect(curve.time.length).toBeGreaterThanOrEqual(200);
      expect(curve.values.length).toBe(curve.time.length);
      expect(Array.isArray(curve.time) && Array.isArray(curve.values)).toBe(true);
      session.problem.predict = async () => [{ observable: "obs_V", time: new Float64Array([0, 1]), values: new Float64Array([3, 2]), sigma: new Float64Array([0.1, 0.2]), distribution: "log-normal" }];
      const withNoise = await session.fit({ options: { starts: 1, maxIterations: 2 } });
      expect(withNoise.curves[0]).toEqual({ observable: "obs_V", time: [0, 1], values: [3, 2], sigma: [0.1, 0.2], distribution: "log-normal" });
      session.problem.predict = async () => {
        throw new Error("the prediction broke");
      };
      const fallback = await session.fit({ options: { starts: 1, maxIterations: 2 } });
      expect(fallback.curves).toBeNull();
      expect(fallback.evaluation).not.toBeNull();
    } finally {
      await session.close();
    }
  });

  describe.each(["Boehm_JProteomeRes2014", "Boehm_JProteomeRes2014_CellML"])("the analyses of %s", (id) => {
    let session;
    let x;

    beforeAll(async () => {
      session = createSession({ core, wasm, createWorker });
      const { summary } = await session.open({ files: exampleFiles(id), yaml: "problem.yaml", workers: 2 });
      x = summary.parameters.map(({ nominal }) => nominal);
    });

    afterAll(() => session?.close());

    it("give the Fisher information at a point with the intervals of the level", async () => {
      const fisher = await session.fisher({ x, options: { level: 0.9 } });
      expect(fisher.parameters).toHaveLength(9);
      expect(fisher.level).toBe(0.9);
      expect(fisher.standardErrors).toHaveLength(9);
      expect(fisher.correlation).toHaveLength(9);
    });

    it("profile two parameters with the objective of the point first and every point as it comes", async () => {
      const points = [];
      let minimum = null;
      const profiles = await session.profile({
        x,
        options: { parameters: ["log10_Epo_degradation_BaF3", "log10_k_exp_hetero"], maxPoints: 3 },
        onMinimum: (value) => (minimum = value),
        onPoint: (point) => points.push(point),
      });
      // the objective of the profiles at their point, which a lower one of a profile replaces
      expect(minimum).toBeCloseTo((await session.fisher({ x })).objective, 9);
      expect(profiles.minimum).toBeLessThanOrEqual(minimum + 1e-9);
      expect(profiles.profiles.map(({ parameter }) => parameter)).toEqual(["log10_Epo_degradation_BaF3", "log10_k_exp_hetero"]);
      expect(points.length).toBeGreaterThan(0);
      expect(points.at(-1)).toMatchObject({ scansDone: 4, scans: 4 });
      expect(points[0].x).toBeUndefined();
    });

    it("profile from the objective of the point given", async () => {
      let minimum = null;
      await session.profile({ x, minimum: 123, options: { parameters: ["log10_k_phos"], maxPoints: 2 }, onMinimum: (value) => (minimum = value) });
      expect(minimum).toBe(123);
    });

    it("stop a profile which is cancelled, with the reason of the abort", async () => {
      const controller = new AbortController();
      const running = session.profile({ x, options: { parameters: ["log10_k_exp_hetero"] }, signal: controller.signal, onPoint: () => controller.abort() });
      await expect(running).rejects.toMatchObject({ name: "AbortError" });
    });

    it("give the Sobol indices of the objective with the progress of every batch", async () => {
      const progress = [];
      const sobol = await session.sensitivity({ options: { method: "sobol", samples: 8 }, onProgress: (p) => progress.push(p) });
      expect(sobol.method).toBe("sobol");
      expect(sobol.outputs[0].name).toBe("objective");
      expect(sobol.outputs[0].S1).toHaveLength(9);
      expect(sobol.evaluations).toBe(8 * (9 + 2));
      expect(progress.at(-1)).toMatchObject({ done: sobol.evaluations, total: sobol.evaluations });
    });

    it("give the elementary effects of Morris of an observable", async () => {
      const morris = await session.sensitivity({ options: { method: "morris", samples: 4, objective: false, observables: ["pSTAT5A_rel"] } });
      expect(morris.outputs.map(({ name }) => name)).toEqual(["pSTAT5A_rel"]);
      expect(morris.outputs[0].muStar).toHaveLength(9);
    });
  });

  it("names the file a problem lacks, and refuses a problem of PEtab v1", async () => {
    const { "measurements.tsv": _, ...incomplete } = exampleFiles("Perelson_Science1996");
    await expect(open("Perelson_Science1996", incomplete)).rejects.toThrow(/'measurements\.tsv'/);
    const v1 = { ...exampleFiles("Perelson_Science1996"), "problem.yaml": "format_version: 1\nparameter_file: parameters.tsv\n" };
    await expect(open("Perelson_Science1996", v1)).rejects.toThrow(/format version 1.*petab1to2/s);
  });
});
