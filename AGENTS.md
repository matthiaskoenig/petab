# Agent instructions

The PEtab dashboard: a Vue app (Vite) which runs the engine, the compiler and the renderer of
[sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core) from its npm package. See
[README.md](README.md) for what it does and how it is built.

## Workflow

- `main` accepts pull requests only; every change goes through a pull request against `main`.
- Before a pull request: `npm run lint`, `npm test`, `npm run build` and `npm run check:browser`
  pass, `uvx ruff check scripts` and `uvx ruff format --check scripts` for the python script, and
  `uvx zensical build --clean` for the documentation (`docs/`, `zensical.toml`).
- Commit messages in the style of the history: `feat: ...`, `fix: ...`, `docs: ...`, `ci: ...`,
  `chore: ...`, with a body which says why.
- A change of the page is checked in a browser at a wide and a narrow width, light and dark.

## sbmlsim-core

- The dashboard consumes sbmlsim-core as the released npm package `sbmlsim-core` only, never
  files of a checkout of sbmlsim-core. It is kept at the latest release: bump it in
  `package.json` and `package-lock.json`, then `uv run scripts/petab_benchmark.py baseline`.
- A bug of the engine, the fit or a plot of the fit report (`crates/fitplots`) is fixed in
  sbmlsim-core and reaches the dashboard with its next release. `SBMLSIM_CORE_RUNTIME=DIR npm test`
  runs the tests against the runtime of a build of sbmlsim-core (`sbmlsim-core runtime -o DIR`).

## Generated files

Never edit by hand:

- `benchmark/index.json` (`uv run scripts/petab_benchmark.py index`)
- `benchmark/baseline.json` (`uv run scripts/petab_benchmark.py baseline`)
- `package-lock.json` (npm)
- `public/benchmark/`, `dist/`, `site/` and `pages/`, which are not committed (`npm run benchmark`,
  `npm run build`, `uvx zensical build`, `scripts/assemble-pages.mjs`)
