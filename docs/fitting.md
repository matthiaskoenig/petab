# Fitting

**Fit** runs a multi-start optimization: the first start is the nominal point of the parameter table, the others are drawn in the bounds (on the log10 scale where the bounds are positive). The starts run at once on the workers of the page, and the objective of every iteration of every start is drawn as it runs. A fit can be cancelled at any step.

## Settings

| Setting | Meaning |
| --- | --- |
| Starts, Seed | how many starts, and the seed of the drawn ones |
| Algorithm | the optimizer of the engine: the trust region reflective, the differential evolution, or the Levenberg-Marquardt of [basin](https://github.com/jolars/basin) [4.2.0](https://github.com/jolars/basin/releases/tag/v4.2.0) ([Larsson 2026](https://doi.org/10.48550/arXiv.2608.11279)); **Advanced** shows every setting of the chosen one |
| Max iterations, Time limit | when a start stops |
| Relative tol., Absolute tol. | the tolerances of the integrator |
| Workers | how many simulations run at once |

An empty field is the default of the engine, which the field shows in grey.

To reproduce this [Boehm fit](https://petab.de/?example=Boehm_JProteomeRes2014), set **Starts** to 6 and **Seed** to 0, then choose **Start the fit**. Each line tracks one start. In this run the nominal start gave the lowest objective. Select **See the results** to inspect it.

[![Fit settings beside the objective traces and final status of all six starts.](images/screenshots/fit.png){ .screenshot loading="lazy" }](images/screenshots/fit.png)

## Results

**Results** gives the best fit: its objective, log-likelihood and χ², how many starts converged, and its distance from the reference of an example or a benchmark problem. Below come the best parameters within their bounds, every run with its status, the noise of every error group at the best fit, and the plots of the [fit report](https://matthiaskoenig.github.io/sbmlsim-core/fitplots/):

- **Optimization**: the waterfall of the starts and the cost of every iteration of every start.
- **Fit quality**: goodness of fit, Bland-Altman, the standardized residuals per observable and per error group, and the cost per observable.
- **Parameters and observables**: the best fit within the bounds, and the data with the prediction of the best fit as a curve of every experiment.

A plot expands to the full window (++escape++ closes it) and downloads as SVG and PNG. The plots take the noise of every observable from its observable table, so the residuals and the cost of a log-normal or log-laplace noise are the ones of the logarithms, which its sigma weights. **JSON** downloads the whole result.

For a SciML problem, **Weights** downloads an HDF5 containing the fitted and frozen network parameters at the best point. In a copy of the problem, replace the weight files in `extensions.sciml.array_files` with that file. Keep the input arrays, use `array` for network nominal values, and update the estimated model parameters in the TSV separately.

**Fit statistics** gives R², RMSE, MAE and signed bias on each observable's original scale, geometric mean fold error (GMFE), average fold error (AFE), and the fraction within twofold among positive pairs. Error-model diagnostics give the mean, sample SD and RMS of standardized residuals, their squared sum, and coverage of the fitted distribution's central 95% prediction interval. Counts show how many measurements contributed. The likelihood criteria AIC, AICc and BIC count every estimated parameter, including noise parameters; they are unavailable for an incomplete evaluation. Reduced χ² is shown for normal and log-normal noise with positive degrees of freedom.

In this run all 48 measurements contributed to the likelihood. The per-observable rows let you compare prediction errors across the three observables.

[![Best fit and statistics for Boehm, including a log-likelihood of -138.2220 and four converged starts out of six.](images/screenshots/results.png){ .screenshot loading="lazy" }](images/screenshots/results.png)

**Plot settings** selects automatic, linear or logarithmic agreement axes and toggles 95% error-model observation intervals. Automatic axes are linear if any pair contains zero or a negative value. Boehm's pSTAT5A and pSTAT5B predictions start at zero, while rSTAT5A stays positive, so their automatic scales differ. Twofold guides always mean `f = 2y` and `f = y/2`; they pass through the origin on linear axes. Forced logarithmic axes report omitted nonpositive pairs.

Observation intervals use the fitted noise distribution and its evaluated scale, including measurement-specific noise. Observable plots shade bands from the noise evaluated along the dense prediction curve. When a curve has conflicting measurement-specific noise models, or its dense noise evaluation is unavailable, the plot shows intervals at measurement times. These intervals describe the scatter of a future observation conditional on the fitted parameters. Parameter uncertainty requires a separate analysis. Laplace standardized residuals use the standard deviation `sqrt(2) * sigma`; the cost per observable retains the PEtab noise scale. **JSON** also includes the statistics and plot settings.

[![Observable plots with black measurement points, blue best-fit curves and shaded 95% prediction intervals.](images/screenshots/curves.png){ .screenshot loading="lazy" }](images/screenshots/curves.png)
