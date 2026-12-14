# Fitting

**Fit** runs a multi-start optimization: the first start is the nominal point of the parameter table, the others are drawn in the bounds (on the log10 scale where the bounds are positive). The starts run at once on the workers of the page, and the objective of every iteration of every start is drawn as it runs. A fit can be cancelled at any step.

## Settings

| Setting | Meaning |
| --- | --- |
| Starts, Seed | how many starts, and the seed of the drawn ones |
| Algorithm | the optimizer of the engine; **Advanced** shows every setting of the chosen one |
| Max iterations, Time limit | when a start stops |
| Relative tol., Absolute tol. | the tolerances of the integrator |
| Workers | how many simulations run at once |

An empty field is the default of the engine, which the field shows in grey.

## Results

**Results** gives the best fit: its objective, log-likelihood and χ², how many starts converged, and its distance from the reference of an example or a benchmark problem. Below come the best parameters within their bounds, every run with its status, the noise of every error group at the best fit, and the plots of the [fit report](https://matthiaskoenig.github.io/sbmlsim-core/fitplots/):

- **Optimization**: the waterfall of the starts and the cost of every iteration of every start.
- **Fit quality**: goodness of fit, Bland-Altman, the standardized residuals per observable and per error group, and the cost per observable.
- **Parameters and observables**: the best fit within the bounds, and the data with the prediction of the best fit as a curve of every experiment.

A plot expands to the full window (++escape++ closes it) and downloads as SVG and PNG. The plots take the noise of every observable from its observable table, so the residuals and the cost of a log-normal or log-laplace noise are the ones of the logarithms, which its sigma weights. **JSON** downloads the whole result.
