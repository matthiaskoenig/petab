# Exploring a problem

The problem page shows the overview beside the tables. On a phone, the tables appear below the overview. The tabs lead to the fit and analyses.

Select **Download PEtab problem** to save a ZIP of the original YAML, tables and models, with the README and license when available. CellML models stay in CellML. You can reopen the ZIP with **Files or zip**. The download keeps the original parameter values even after a fit.

## The overview

The overview is the README of the problem (or the description of the benchmark collection), its reference and license, where its files come from, and its counts: the observables, experiments, conditions and measurements, the estimated and the fixed parameters, and the species, reactions, compartments, parameters and events of its models, read from their SBML. For [CellML models](opening.md#model-formats), the counts and model identifiers come from the converted SBML. The YAML shown in the overview keeps the original CellML declaration.

[![Boehm with its SBML model and source on the left, measurements on the right, and Download PEtab problem beside Fit.](images/screenshots/problem.png){ .screenshot loading="lazy" }](images/screenshots/problem.png)

## SciML networks

For a hybrid problem, the overview shows each network's inputs, layers, outputs and estimated parameter count. **Used in** identifies whether the network sets initial values, contributes to rate equations or predicts observations. The downloaded ZIP retains the original HDF5 files, including after a fit.

## The tables

The tables (measurements, observables, parameters, experiments, conditions, mappings and the ids of the model, whichever the problem has) are tabs with their row counts beside the overview, sortable by every column.

Every id is a link: a name in a cell goes to the row which defines it, the id in its defining cell lists the rows of every table which use it, and back and forward retrace the way.

## The search

The search beside the title (++slash++ goes to it) filters the overview and every table at once: the passages of the README and the rows of every table which hold all its words, with the count of the matching rows on the tab of every table and the words marked where they are. Clearing it gives everything back.

Try `pSTAT5A_rel` in the [Boehm example](https://petab.de/?example=Boehm_JProteomeRes2014). The search finds 16 measurements, one observable and one parameter. Select a tab to inspect its matches.

[![Boehm search highlighting pSTAT5A_rel in the measurements and showing 18 matching rows in three tables.](images/screenshots/search.png){ .screenshot loading="lazy" }](images/screenshots/search.png)

## Noise parameters

A parameter which only the noise formulas of the observables or the noise parameters of the measurements use, such as the `log10_sd_*` of Boehm, is a noise parameter. The parameter tables, the best fit, the Fisher information, the profiles and the elementary effects mark it with a badge.

An error model which sbmlsim exports (`ErrorModel`, e.g. `sqrt(sd^2 + sigma_s__<group>^2)` with log-normal noise) names its kind and its group in the extension `sbmlsim` of the YAML, and the badge shows both. The [estimated error model of midazolam](examples.md#midazolam-estimated-error-model) is such a problem.

[![Midazolam parameter table with noise badges and the two log-normal error groups.](images/screenshots/noise.png){ .screenshot loading="lazy" }](images/screenshots/noise.png)
