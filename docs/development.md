# Development

The dashboard is a Vue app built with Vite, in [matthiaskoenig/petab](https://github.com/matthiaskoenig/petab). It needs Node 22 or newer:

```bash
npm ci
npm run dev             # the dashboard at http://localhost:5173
npm run lint            # ESLint
npm test                # the tests, which run the engine and plot.wasm of sbmlsim-core
npm run build           # the site in dist/
npm run check:browser   # the built site in headless Chrome
```

The dashboard uses the `sbmlsim-core` npm package and its WebAssembly modules for simulation, fitting and analysis. No Python simulator is required.

To include the benchmark collection, run `uv run scripts/petab_benchmark.py download` and then `npm run benchmark`. The first command uses the official PEtab Python package to convert v1 files to v2 in the dashboard cache (`~/.cache/petab-dashboard/<commit>/`). The second copies the converted data into `public/benchmark/`. Set `PETAB_BENCHMARK_PATH` for both commands to use a custom collection directory. Without these files the page lists the converted problems but cannot open them.

The PEtab package version is pinned to reproduce the benchmark files byte for byte. Run `uv run scripts/petab_benchmark.py index` to regenerate the problem counts, references and outcomes from the collection and the sbmlsim-core baseline.

`npm test` runs against the runtime of the installed npm package, or of a build of sbmlsim-core with `SBMLSIM_CORE_RUNTIME=DIR` (`sbmlsim-core runtime -o DIR`).

The footer reads the dashboard version from `package.json` and the commit from `GITHUB_SHA` in GitHub Actions or Git HEAD locally. A source archive without either shows “commit unavailable”. Set the dashboard version with `npm version --no-git-tag-version <version>` before merging a version change.

## Documentation

This documentation is built by [Zensical](https://zensical.org) from `docs/` and `zensical.toml`:

```bash
uvx zensical serve      # at http://localhost:8000
uvx zensical build      # into site/
```

## Updating sbmlsim-core

The dashboard runs the latest release of sbmlsim-core. Dependabot opens a pull request for every new release; by hand:

```bash
npm install sbmlsim-core@latest
uv run scripts/petab_benchmark.py baseline   # the outcomes of the benchmark tests of that release
```

## Updating sbml2cellml

The worker loads the [sbml2cellml](https://github.com/matthiaskoenig/sbml2cellml) WebAssembly module on the first CellML problem. The repository includes the module and its license in `src/assets/sbml2cellml/` so normal builds need no Rust toolchain or external converter service.

The module was built from [release 0.7.0](https://github.com/matthiaskoenig/sbml2cellml/tree/0.7.0) with the release's Rust toolchain and lockfile. To reproduce it, run the following in a clean checkout of that tag with `DASHBOARD` set to the absolute path of this repository.

```bash
uv run --no-project python scripts/build_wasm.py
install -m 644 docs/converter/sbml2cellml.wasm "$DASHBOARD/src/assets/sbml2cellml/"
cp LICENSE "$DASHBOARD/src/assets/sbml2cellml/LICENSE.txt"
```

The footer reads the converter version from the first line of `src/assets/sbml2cellml/THIRD_PARTY.txt`. When upgrading, update that version, the release link and the dependency notices in `src/assets/sbml2cellml/THIRD_PARTY.txt`. From the dashboard repository, run `node scripts/boehm-cellml.mjs` to regenerate the CellML problem from the SBML example. The warning about incomplete unit annotations is expected. Run `npm test` to compare the simulations and log-likelihoods, then `npm run build` and `npm run check:browser` to check the packaged converter.

## Deployment

`pages.yml` builds the app and this documentation on every pull request, and from `main` deploys both to GitHub Pages: the app at the root of <https://petab.de/>, the documentation under `/docs/`. `scripts/assemble-pages.mjs` puts the two together and refuses a build of the app which would hide a file of the documentation.
