# Benchmark collection

The first page lists the 35 problems of the [PEtab benchmark collection](https://github.com/PEtab-dev/petab-benchmark-problems) (BSD-3-Clause) at the commit `c44d5ede`, which the tests of sbmlsim-core pin. The list is searchable by id, journal and description, and filtered by the outcome of each problem in those tests:

| Outcome | Meaning |
| --- | --- |
| Verified | its simulations and its log-likelihood agree with the collection and AMICI |
| Differs | they do not, with the reason |
| Not tested | `Froehlich_CellSystems2018`, which the tests leave out |

Select an outcome to narrow the list, then select **Open** on a row. The **Format** column shows the model type. The compact SB icon stands for SBML. The word **converted** refers to a conversion of the PEtab files from v1 to v2.

[![Benchmark search and outcome filters above the Problem, Format, Measurements, Estimated and Outcome columns.](images/screenshots/benchmark.png){ .screenshot loading="lazy" }](images/screenshots/benchmark.png)

A problem is downloaded when it is opened. The collection has two problems in PEtab v2 (`Boehm_JProteomeRes2014` and `Schwen_PONE2014`), which are downloaded from `raw.githubusercontent.com` at the commit. The other 32 are in PEtab v1 there; the site serves their PEtab v2 files, marked *converted*. The build uses the official PEtab package to convert those files. Simulations and fits run in the browser with sbmlsim-core WebAssembly.

The index of the list, [`benchmark/index.json`](https://github.com/matthiaskoenig/petab/blob/main/benchmark/index.json), is written by `uv run scripts/petab_benchmark.py index` from the downloaded collection and the outcomes of the tests of sbmlsim-core, [`benchmark/baseline.json`](https://github.com/matthiaskoenig/petab/blob/main/benchmark/baseline.json), which `uv run scripts/petab_benchmark.py baseline` takes from the release of sbmlsim-core the dashboard runs.
