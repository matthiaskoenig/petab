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

The converted problems of the benchmark collection are not committed: `uv run scripts/petab_benchmark.py download` downloads and converts the collection into the cache of sbmlsim (`~/.cache/sbmlsim/petab-benchmark/`), and `npm run benchmark` copies the conversions into `public/benchmark/`. Without them the page lists those problems and says that the build carries no conversions.

`npm test` runs against the runtime of the installed npm package, or of a build of sbmlsim-core with `SBMLSIM_CORE_RUNTIME=DIR` (`sbmlsim-core runtime -o DIR`).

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

## Deployment

`pages.yml` builds the app and this documentation on every pull request, and from `main` deploys both to GitHub Pages: the app at the root of <https://matthiaskoenig.github.io/petab/>, the documentation under `/docs/`. `scripts/assemble-pages.mjs` puts the two together and refuses a build of the app which would hide a file of the documentation.
