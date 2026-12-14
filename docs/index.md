# PEtab in your browser

[Open the dashboard](https://matthiaskoenig.github.io/petab/){ .md-button .md-button--primary }

The dashboard opens a [PEtab](https://petab.readthedocs.io/en/latest/) v2 problem in the page, links its tables to each other, fits it and analyses the identifiability and the sensitivity of its parameters. Everything runs in your browser: your own problem never leaves your machine.

It runs on the engine of [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core), compiled to WebAssembly: the models are compiled in the page and simulated on a pool of workers.

## What it does

- **[Open a problem](opening.md)**: your own, as files, a folder, a zip or a link; one of four [examples](examples.md); or a problem of the [PEtab benchmark collection](benchmark.md).
- **[Explore it](exploring.md)**: its README and its counts, and its tables with every id linked to where it is defined and used, under one search.
- **[Fit it](fitting.md)** from several starts at once, and read the results: the best parameters, every run, and the plots of the fit report.
- **[Analyse it](analyses.md)**: the Fisher information and the profile likelihood of its parameters, and their global sensitivity.

## Links

- The dashboard: <https://matthiaskoenig.github.io/petab/>
- Its source: [matthiaskoenig/petab](https://github.com/matthiaskoenig/petab) (MIT)
- The PEtab standard: <https://petab.readthedocs.io/en/latest/>
- The engine: [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core) and its [documentation](https://matthiaskoenig.github.io/sbmlsim-core/)

&copy; 2026 Matthias König, [livermetabolism.com](https://livermetabolism.com)
