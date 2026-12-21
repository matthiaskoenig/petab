# PEtab dashboard

Explore and fit [PEtab](https://petab.readthedocs.io/en/latest/) v2 problems in your browser: <https://petab.de/>

The dashboard opens a PEtab v2 problem in the page, links its tables to each other, fits it with the engine of [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core) and analyses the identifiability and the sensitivity of its parameters. Everything runs in the browser: your own problem never leaves the machine.

The dashboard supports **SBML** and **CellML** models. It opens SBML directly and converts self-contained CellML models to SBML in the browser with [sbml2cellml](https://github.com/matthiaskoenig/sbml2cellml) before fitting and analysis. See [model formats](docs/opening.md#model-formats) or compare Boehm 2014 in [SBML](https://petab.de/?example=Boehm_JProteomeRes2014) and [CellML](https://petab.de/?example=Boehm_JProteomeRes2014_CellML).

You can also fit small neural networks coupled to an SBML model using [PEtab SciML](docs/opening.md#petab-sciml). Try [learning a decay rate](https://petab.de/?example=sciml_decay) and download the fitted weights as HDF5.

Open your own problem (files, a folder, a zip or a link), one of six examples, or a problem of the [PEtab benchmark collection](https://github.com/PEtab-dev/petab-benchmark-problems).

**Documentation: <https://petab.de/docs/>** (built from [`docs/`](docs/) by Zensical).

## Development

Node 22 or newer:

```bash
npm ci
npm run dev             # the dashboard at http://localhost:5173
npm run lint            # ESLint
npm test                # the tests, which run the engine and plot.wasm of sbmlsim-core
npm run build           # the site in dist/
npm run check:browser   # the built site in headless Chrome
uvx zensical serve      # the documentation at http://localhost:8000
```

The dashboard uses the `sbmlsim-core` npm package and its WebAssembly modules for simulation, fitting and analysis. No Python simulator is required. The Levenberg-Marquardt of a fit is the one of [basin](https://github.com/jolars/basin) [4.2.0](https://github.com/jolars/basin/releases/tag/v4.2.0) by Johan Larsson ([Larsson 2026](https://doi.org/10.48550/arXiv.2608.11279)), which sbmlsim-core compiles into its WebAssembly modules.

To include the benchmark collection, run `uv run scripts/petab_benchmark.py download` and then `npm run benchmark`. The first command uses the official PEtab Python package to convert v1 files to v2 in the dashboard cache (`~/.cache/petab-dashboard/<commit>/`). The second copies the converted data into `public/benchmark/`.

The dashboard runs the latest release of sbmlsim-core. Dependabot opens a pull request for every new release; by hand:

```bash
npm install sbmlsim-core@latest
uv run scripts/petab_benchmark.py baseline   # the outcomes of the benchmark tests of that release
```

`ci.yml` runs the lint, the tests, the build and the browser check on every pull request and push to `main`. `pages.yml` builds the dashboard with the conversions of the benchmark collection and the documentation on every pull request, and deploys both to GitHub Pages from `main`: the dashboard at the root, the documentation under `/docs/`.

## License

MIT, see [LICENSE](LICENSE). The examples (in [`examples/`](examples/)) and the problems of the benchmark collection carry their own licenses, the fonts the SIL Open Font License 1.1 (`src/assets/fonts/`), and the WebAssembly modules of sbmlsim-core the notices of their third-party code (`assets/THIRD_PARTY.txt` of the site).

The dashboard was developed in `apps/petab-dashboard` of [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core), whose history it keeps.

&copy; 2026 Matthias König, [livermetabolism.com](https://livermetabolism.com)
