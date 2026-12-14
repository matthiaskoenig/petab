# How it runs

The dashboard is a static page: there is no server, and nothing of a problem leaves the browser.

It runs the [JavaScript host of sbmlsim-core](https://matthiaskoenig.github.io/sbmlsim-core/javascript/), the npm package [`sbmlsim-core`](https://www.npmjs.com/package/sbmlsim-core):

- `compiler.wasm` reads the problem and compiles its models,
- `engine.wasm` simulates them on a pool of workers,
- `plot.wasm` draws every figure, a `figure/1` spec of the [fit plots](https://matthiaskoenig.github.io/sbmlsim-core/fitplots/).

A fit is `PetabProblem.fit` of the host, the fit of `sbmlsim-core petab --fit` on the command line. The analyses are [the analyses at a point](https://matthiaskoenig.github.io/sbmlsim-core/petab/#analyses-at-a-point) of the same host, in the worker of the fit with their simulations on its pool.

The release of sbmlsim-core the page runs is shown in its footer, linked to its release notes.

## PEtab in sbmlsim-core

[PEtab](https://matthiaskoenig.github.io/sbmlsim-core/petab/) in the documentation of sbmlsim-core describes the reader, the objective, the fit and the analyses of a problem, and the tests against the benchmark collection, which the dashboard shares.
