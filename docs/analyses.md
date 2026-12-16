# Identifiability and sensitivity

Both analyses run on the workers of the fit, and both can run before a fit.

## Identifiability

**Identifiability** analyses a point: the best fit, or the nominal values before a fit.

- **Fisher information**: the standard error and the normal interval of every parameter, the rank of the information, and the correlations of the parameters as a matrix of discs, whose colour is the correlation and whose area its size.
- **Profile likelihood** of chosen parameters: every point is drawn as it is walked, and the result gives the interval and the identifiability of every parameter at the confidence level.

## Sensitivity

**Sensitivity** gives the global sensitivity of the objective and of chosen observables over the bounds of the parameters: the first order (S1) and total order (ST) indices of Sobol as grouped bars side by side for each parameter, or the elementary effects of Morris as bars and tables. Sobol error bars show one bootstrap standard deviation. Missing uncertainty has no error bar.

Each output has its own panel. Long parameter names remain readable along the vertical axis. On a narrow screen a plot much wider than the screen scrolls sideways; a fade at the edge shows that there is more.

These are [the analyses at a point](https://matthiaskoenig.github.io/sbmlsim-core/petab/#analyses-at-a-point) of sbmlsim-core.
