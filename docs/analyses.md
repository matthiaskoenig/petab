# Identifiability and sensitivity

Both analyses run on the workers of the fit, and both can run before a fit.

## Identifiability

**Identifiability** analyses a point: the best fit, or the nominal values before a fit.

- **Fisher information**: the standard error and the normal interval of every parameter, the rank of the information, and the correlations of the parameters as a matrix of discs, whose colour is the correlation and whose area its size.
- **Profile likelihood** of chosen parameters: every point is drawn as it is walked, and the result gives the interval and the identifiability of every parameter at the confidence level.

## Sensitivity

**Sensitivity** gives the global sensitivity of the objective and of chosen observables over the bounds of the parameters: the first order and total indices of Sobol as two matrices of discs, a row per parameter and a column per output, or the elementary effects of Morris as bars and tables.

A matrix gives its values in its cells where they are large enough, else its discs alone. On a narrow screen a matrix of many parameters, and a plot much wider than the screen, scroll sideways; a fade at the edge shows that there is more.

These are [the analyses at a point](https://matthiaskoenig.github.io/sbmlsim-core/petab/#analyses-at-a-point) of sbmlsim-core.
