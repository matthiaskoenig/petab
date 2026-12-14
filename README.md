# PEtab dashboard

Explore and fit [PEtab](https://petab.readthedocs.io) v2 problems in the browser: <https://matthiaskoenig.github.io/petab/>

The dashboard opens a PEtab v2 problem in the page, links its tables to each other, fits it with the engine of [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core) and analyses the identifiability and the sensitivity of its parameters. Everything runs in the browser: your own problem never leaves the machine.

## What it does

Open one of the examples, a problem of the [PEtab benchmark collection](#the-petab-benchmark-collection), or drop the files of your own problem: its YAML, its TSV tables, its SBML models and its README, as files, a folder or a zip. The query of the page links to an example or a problem of the collection, e.g. [`?example=midazolam_iv_po`](https://matthiaskoenig.github.io/petab/?example=midazolam_iv_po) or [`?benchmark=Bachmann_MSB2011`](https://matthiaskoenig.github.io/petab/?benchmark=Bachmann_MSB2011), which the page opens; the address follows the problem which is open. "Open another" in the header goes back to the choice of a problem.

An open problem is one page across the width of the window: its overview and its tables. The overview is its README (or the description of the collection), its reference and license, where its files come from, and its counts: the observables, experiments, conditions and measurements, the estimated and the fixed parameters, and the species, reactions, compartments, parameters and events of its models, read from their SBML.

The tables (measurements, observables, parameters, experiments, conditions, mappings and the ids of the model, whichever the problem has) are tabs with their row counts below the overview, sortable by every column. They show every id as a link: a name in a cell goes to the row which defines it, the id in its defining cell lists the rows of every table which use it, and back and forward retrace the way.

One search above both (`/` goes to it) filters the overview and every table at once: the passages of the README and the rows of every table which hold all its words, the count of the matching rows on the tab of every table, the words marked where they are. Clearing it gives everything back.

A fit runs from several starts at once, the nominal point and points drawn in the bounds, and draws the objective of every iteration of every start as it runs; a fit can be cancelled at any step.

The results are the best parameters within their bounds, every run with its status, the log-likelihood against the reference of an example, and the plots of the [fit report](https://matthiaskoenig.github.io/sbmlsim-core/fitplots/):

- Optimization: the waterfall of the starts and the cost of every iteration of every start.
- Fit quality: goodness of fit, Bland-Altman, the standardized residuals per observable and per error group, and the cost per observable.
- Parameters and observables: the best fit within the bounds, and the data with the prediction of the best fit as a curve of every experiment.

A plot expands to the full window (Escape closes it) and downloads as SVG and PNG. The plots take the noise of every observable from its observable table, so the residuals and the cost of a log-normal or log-laplace noise are the ones of the logarithms, which its sigma weights.

**Noise parameters.** A parameter which only the noise formulas of the observables or the noise parameters of the measurements use, such as the `log10_sd_*` of Boehm, is a noise parameter. The parameter tables, the best fit, the Fisher information, the profiles and the elementary effects mark it with a badge. An error model which sbmlsim exports (`ErrorModel`, e.g. `sqrt(sd^2 + sigma_s__<group>^2)` with log-normal noise) names its kind and its group in the extension `sbmlsim` of the YAML, and the badge shows both. The results list every error group with its noise parameters at the best fit and its standardized residuals.

Identifiability analyses a point, the best fit or the nominal values before a fit: the Fisher information with the standard error and the normal interval of every parameter, its rank, and the correlations of the parameters. The profile likelihood of chosen parameters draws every point as it is walked, and gives the interval and the identifiability of every parameter at the confidence level.

Sensitivity gives the global sensitivity of the objective and of chosen observables over the bounds of the parameters: the first order and total indices of Sobol, or the elementary effects of Morris.

An empty field of the settings is the default of the engine, which the field shows. Advanced shows every setting of the chosen optimizer.

## How it runs

The models are compiled by `compiler.wasm`, simulated by `engine.wasm` on a pool of workers, and every figure is a `figure/1` spec drawn by `plot.wasm`: the [JavaScript host of sbmlsim-core](https://matthiaskoenig.github.io/sbmlsim-core/javascript/), the npm package [`sbmlsim-core`](https://www.npmjs.com/package/sbmlsim-core). The dashboard imports its modules (`sbmlsim-core/petab`, `sbmlsim-core/pool`, `sbmlsim-core/plot`, ...) and the build emits the WebAssembly modules of the package as assets of their own. The release it runs is the one of `package-lock.json`, shown in the footer of the page.

A fit is `PetabProblem.fit` of the JavaScript host, the fit of `sbmlsim-core petab --fit`. The analyses are [the analyses at a point](https://matthiaskoenig.github.io/sbmlsim-core/petab/#analyses-at-a-point) of the same host, in the worker of the fit with their simulations on its pool.

A problem of PEtab v1 is refused; `petab.v2.petab1to2` of the Python package `petab` converts it.

## The examples

Boehm 2014 and Perelson 1996 are problems of the [PEtab benchmark collection](https://github.com/PEtab-dev/petab-benchmark-problems), under BSD-3-Clause.

The hydrochlorothiazide problem is a whole-body model of sbmlsim under CC BY 4.0, its tables under MIT.

The ¹³C-methacetin breath test, midazolam and tirzepatide are the pharmacokinetic fits of [pkdb_models](https://github.com/matthiaskoenig/pkdb_models), their training data exported with `run_petab --portable` of pkpdsim at the adopted fit. Their models are under CC BY-SA 4.0, their tables under MIT. The estimated error model of midazolam is two of its studies, exported by sbmlsim with `ErrorModel(kind="log")`.

Their files, READMEs and licenses are in [`examples/`](examples/).

## The PEtab benchmark collection

The page lists the 35 problems of the [PEtab benchmark collection](https://github.com/PEtab-dev/petab-benchmark-problems) (BSD-3-Clause) at the commit `c44d5ede`, which the tests of the collection of sbmlsim-core pin, searchable by their id, journal and description and filtered by their outcome in those tests: Verified where its simulations and its log-likelihood agree with the collection and AMICI, Differs where they do not, with the reason, and Not tested for `Froehlich_CellSystems2018`, which the tests leave out.

The collection has two problems in PEtab v2 (`Boehm_JProteomeRes2014` and `Schwen_PONE2014`): those are downloaded from `raw.githubusercontent.com` at the commit. The other 32 are in PEtab v1 there; the site serves their conversions to PEtab v2 by sbmlsim beside the page.

The index of the list, [`benchmark/index.json`](benchmark/index.json), is written by `uv run scripts/petab_benchmark.py index` from the downloaded collection and the outcomes of the tests of sbmlsim-core, [`benchmark/baseline.json`](benchmark/baseline.json), which `uv run scripts/petab_benchmark.py baseline` takes from the release of sbmlsim-core the dashboard runs. Both are committed.

## Development

Node 22 or newer:

```bash
npm ci
npm run dev             # the dashboard at http://localhost:5173
npm run lint            # ESLint
npm test                # the tests, which run the engine and plot.wasm of sbmlsim-core
npm run build           # the site in dist/
npm run check:browser   # the built site in headless Chrome
```

The examples come with the page. The converted problems of the benchmark collection are not committed: `uv run scripts/petab_benchmark.py download` downloads and converts the collection into the cache of sbmlsim (`~/.cache/sbmlsim/petab-benchmark/`), and `npm run benchmark` copies the conversions into `public/benchmark/`. Without them the page lists those problems and says that the build carries no conversions.

`npm test` runs against the runtime of the installed npm package, or of a build of sbmlsim-core with `SBMLSIM_CORE_RUNTIME=DIR` (`sbmlsim-core runtime -o DIR`).

### Updating sbmlsim-core

The dashboard runs the latest release of sbmlsim-core. Dependabot opens a pull request for every new release; by hand:

```bash
npm install sbmlsim-core@latest
uv run scripts/petab_benchmark.py baseline   # the outcomes of the benchmark tests of that release
```

## Continuous integration and deployment

`ci.yml` runs on every pull request and push to `main`: the lint (ESLint, and ruff of the python script), the tests, the build and the browser check of the built app. `pages.yml` builds the site with the conversions of the benchmark collection on every pull request and deploys it to GitHub Pages from `main`.

## License

MIT, see [LICENSE](LICENSE). The examples and the problems of the benchmark collection carry their own licenses (see above), the fonts the SIL Open Font License 1.1 (`src/assets/fonts/`), and the WebAssembly modules of sbmlsim-core the notices of their third-party code (`assets/THIRD_PARTY.txt` of the site).

The dashboard was developed in `apps/petab-dashboard` of [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core), whose history it keeps.

&copy; 2026 Matthias König, [livermetabolism.com](https://livermetabolism.com)
