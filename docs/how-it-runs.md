# How it runs

The dashboard is a static page: there is no server, and nothing of a problem leaves the browser.

For a [CellML model](opening.md#model-formats), the worker first loads the WebAssembly converter from [sbml2cellml](https://github.com/matthiaskoenig/sbml2cellml) and converts a copy to SBML. Downloads keep the original model and YAML.

It runs the [JavaScript host of sbmlsim-core](https://matthiaskoenig.github.io/sbmlsim-core/javascript/), the npm package [`sbmlsim-core`](https://www.npmjs.com/package/sbmlsim-core):

- `compiler.wasm` reads the problem, compiles its models and runs the optimizers of a fit, the Levenberg-Marquardt from [basin](https://github.com/jolars/basin) [4.2.0](https://github.com/jolars/basin/releases/tag/v4.2.0) ([Larsson 2026](https://doi.org/10.48550/arXiv.2608.11279)),
- `engine.wasm` simulates them on a pool of workers,
- `plot.wasm` draws every figure, a `figure/1` spec of the [fit plots](https://matthiaskoenig.github.io/sbmlsim-core/fitplots/).

A fit is `PetabProblem.fit` of the host, the fit of `sbmlsim-core petab --fit` on the command line. The analyses are [the analyses at a point](https://matthiaskoenig.github.io/sbmlsim-core/petab/#analyses-at-a-point) of the same host, in the worker of the fit with their simulations on its pool.

The footer shows the PEtab dashboard version and the short commit hash. Select the hash to inspect the exact code on GitHub. Select the sbmlsim-core or sbml2cellml version to see the release notes for the engine or the CellML converter.

## PEtab in sbmlsim-core

[PEtab](https://matthiaskoenig.github.io/sbmlsim-core/petab/) in the documentation of sbmlsim-core describes the reader, the objective, the fit and the analyses of a problem, and the tests against the benchmark collection, which the dashboard shares.
