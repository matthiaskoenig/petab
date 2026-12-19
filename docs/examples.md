# Examples

Six problems ship with the page, so they open without a download. Their files, READMEs and licenses are in [`examples/`](https://github.com/matthiaskoenig/petab/tree/main/examples) of the repository.

Under each title, the dashboard lists any extensions declared in the problem YAML and their versions.

| Example | PEtab extensions |
| --- | --- |
| Boehm 2014 (SBML and CellML) | None |
| Learning a decay rate | [PEtab SciML 0.1.0](opening.md#petab-sciml) |
| Perelson 1996 | None |
| Midazolam, estimated error model | sbmlsim 0.9.0 |
| Hydrochlorothiazide, intravenous | sbmlsim 0.8.0 |

The icon at the end of each row identifies the model format. The compact SB icon stands for SBML. The first two examples let you compare the same problem in SBML and CellML.

[![Examples with extension names, versions, measurement counts and model formats.](images/screenshots/examples.png){ .screenshot loading="lazy" width="459" }](images/screenshots/examples.png)

## Boehm 2014, STAT5 dimerization

`?example=Boehm_JProteomeRes2014` · Boehm et al., J. Proteome Res. 13 (2014) 5685 · BSD-3-Clause

A problem of the PEtab benchmark collection: three observables which are formulas over several species, 48 measurements, and a published optimum (log-likelihood -138.2) which a fit reaches.

## Boehm 2014, STAT5 dimerization (CellML)

[`?example=Boehm_JProteomeRes2014_CellML`](https://petab.de/?example=Boehm_JProteomeRes2014_CellML) · Boehm et al., J. Proteome Res. 13 (2014) 5685 · BSD-3-Clause

Compare this problem with the [original SBML example](https://petab.de/?example=Boehm_JProteomeRes2014). The CellML problem stores `model.cellml` and uses the same parameter, observable and measurement tables. The conversion uses dimensionless variables because some units are missing from the original SBML. Both problems give a log-likelihood of -138.222 at the nominal parameters.

## SciML, learning a decay rate

[`?example=sciml_decay`](https://petab.de/?example=sciml_decay) · 16 synthetic measurements · one neural network

At each solver step the network uses the concentration `S` to predict the rate constant `k = weight × tanh(S) + bias` for the reaction. Run a fit to recover the weight of 0.65 and bias of 0.12. Download **Weights** from the best fit and replace `weights.hdf5` in the [downloaded problem](exploring.md) to start the next fit from those values.

## Perelson 1996, HIV decay

`?example=Perelson_Science1996` · Perelson et al., Science 271 (1996) 1582 · BSD-3-Clause

The smallest problem: the viral load of HIV-1 over the first week of a protease inhibitor, a decay of two compartments, 16 measurements.

## Midazolam, estimated error model

`?example=midazolam_error_model` · 2 studies of [pkdb_models](https://github.com/matthiaskoenig/pkdb_models) · CC BY-SA 4.0 (model), MIT (tables)

A whole-body pharmacokinetic model of midazolam with log-normal noise whose SD is estimated per group of observables (`sigma_s` of midazolam and 1-hydroxymidazolam in plasma) beside five parameters of the model: 100 measurements, exported by sbmlsim with `ErrorModel(kind="log")`. Best known log-likelihood 944.7131.

## Hydrochlorothiazide, intravenous

`?example=hctz_iv` · Beermann et al. 1976, fitted in sbmlsim · CC BY 4.0 (model), MIT (tables)

A whole-body pharmacokinetic model of 228 kB compiled in the browser, with three parameters over decades and 11 measurements. Log-likelihood -10.1238 at the nominal values.
