# Identifiability and sensitivity

Both analyses run on the workers of the fit, and both can run before a fit.

## Identifiability

**Identifiability** uses the best fit when available and the nominal parameter values otherwise. The screenshots below use the [Boehm fit](fitting.md#settings).

### Fisher information

Inspect the standard errors and confidence intervals alongside the correlation matrix. Larger discs indicate stronger correlations. The information matrix here has rank 8 for 9 estimated parameters. The warning means that one direction in parameter space is poorly determined at this point.

[![Fisher information showing the rank warning, parameter intervals and red and blue correlation discs.](images/screenshots/fisher.png){ .screenshot loading="lazy" }](images/screenshots/fisher.png)

### Profile likelihood

Choose a parameter and select **Profile**. At each step the dashboard fixes that parameter and fits the others. Here the profile of `log10_sd_pSTAT5A_rel` reaches the dashed threshold on both sides of the optimum. The table below the plot gives the resulting 95% interval.

[![Profile of the pSTAT5A noise parameter crossing the threshold on both sides, with the interval highlighted in green.](images/screenshots/profiles.png){ .screenshot loading="lazy" }](images/screenshots/profiles.png)

## Sensitivity

**Sensitivity** gives the global sensitivity of the objective and of chosen observables over the bounds of the parameters: the first order (S1) and total order (ST) indices of Sobol as grouped bars side by side for each parameter, or the elementary effects of Morris as bars and tables. Sobol error bars show one bootstrap standard deviation. Missing uncertainty has no error bar.

For a first run, choose **Sobol**, select **The objective** and set **Base samples** to 128. Select **Analyse**. In the example, the blue bars show first-order effects and the orange bars show total effects. The error bars give an indication of sampling uncertainty.

[![Sobol analysis settings, 1,408 completed evaluations and paired first-order and total-order bars.](images/screenshots/sensitivity.png){ .screenshot loading="lazy" }](images/screenshots/sensitivity.png)

Choose **Morris** for an initial screening of the parameters. The blue bars show the mean absolute elementary effect. The orange bars show how much those effects vary across the sampled trajectories.

[![Morris plot comparing the mean absolute elementary effect and standard deviation for the nine parameters.](images/screenshots/morris.png){ .screenshot loading="lazy" }](images/screenshots/morris.png)

Each output has its own panel. Long parameter names remain readable along the vertical axis. On a narrow screen a plot much wider than the screen scrolls sideways; a fade at the edge shows that there is more.

These are [the analyses at a point](https://matthiaskoenig.github.io/sbmlsim-core/petab/#analyses-at-a-point) of sbmlsim-core.
