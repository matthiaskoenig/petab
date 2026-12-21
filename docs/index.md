# PEtab in your browser

[![PEtab](images/PEtab.png){ .petab-logo width="134" }](https://petab.readthedocs.io/en/latest/)
[![PEtab SciML](images/petab-sciml-light.png#only-light){ .sciml-logo width="114" }![PEtab SciML](images/petab-sciml-dark.png#only-dark){ .sciml-logo width="114" }](opening.md#petab-sciml)
[Open the dashboard](https://petab.de/){ .md-button .md-button--primary }

The dashboard opens a [PEtab](https://petab.readthedocs.io/en/latest/) v2 problem in the page, links its tables to each other, fits it and analyses the identifiability and the sensitivity of its parameters. Everything runs in your browser: your own problem never leaves your machine.

The dashboard supports [**SBML and CellML models**](opening.md#model-formats). It opens SBML directly and converts CellML to SBML with [sbml2cellml](https://github.com/matthiaskoenig/sbml2cellml) in the browser before running the same PEtab workflow.

It runs on the engine of [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core), compiled to WebAssembly: the models are compiled in the page and simulated on a pool of workers.

## What it does

- **[Open a problem](opening.md)**: your own, as files, a folder, a zip or a link; one of six [examples](examples.md); or a problem of the [PEtab benchmark collection](benchmark.md).
- **[Explore it](exploring.md)**: its README and its counts, and its tables with every id linked to where it is defined and used, under one search.
- **[Fit it](fitting.md)** from several starts at once, and read the results: the best parameters, every run, and the plots of the fit report.
- **[Analyse it](analyses.md)**: the Fisher information and the profile likelihood of its parameters, and their global sensitivity.

The guides use screenshots from the dashboard. Select any screenshot to see it at full size.

## Links

- The dashboard: <https://petab.de/>
- Its source: [matthiaskoenig/petab](https://github.com/matthiaskoenig/petab) (MIT)
- [PEtab standard](https://petab.readthedocs.io/en/latest/)
- [PEtab SciML standard](https://petab-sciml.readthedocs.io/latest/)
- The engine: [sbmlsim-core](https://github.com/matthiaskoenig/sbmlsim-core) and its [documentation](https://matthiaskoenig.github.io/sbmlsim-core/)
- The Levenberg-Marquardt of a fit: [basin](https://github.com/jolars/basin) [4.2.0](https://github.com/jolars/basin/releases/tag/v4.2.0), numerical optimization in Rust by Johan Larsson. Please cite [Larsson 2026](https://doi.org/10.48550/arXiv.2608.11279), *Basin: Efficient and extensible numerical optimization in Rust*, arXiv:2608.11279, when you fit with it.

&copy; 2026 Matthias König, [livermetabolism.com](https://livermetabolism.com)
