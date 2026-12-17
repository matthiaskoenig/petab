# Boehm 2014, STAT5 dimerization (CellML)

This example uses the **CellML 2.0** conversion of the [Boehm SBML model](https://petab.de/?example=Boehm_JProteomeRes2014). Both problems use the same three observables, 48 measurements and parameter table from the [PEtab benchmark collection](https://github.com/PEtab-dev/petab-benchmark-problems/tree/c44d5ede9bf979db5aa8ae4e94fc31fba9776675/problems/Boehm_JProteomeRes2014/v2) (BSD-3-Clause).

> Boehm ME, Adlung L, Schilling M, Roth S, Klingmüller U, Lehmann WD.
> *Identification of isoform-specific dynamics in phosphorylation-dependent STAT5 dimerization by quantitative mass spectrometry and mathematical modeling.*
> J Proteome Res. 2014;13(12):5685-94. https://doi.org/10.1021/pr5006923

The model describes STAT5A and STAT5B dimerization after stimulation with erythropoietin. The CellML equations encode the reaction dynamics directly. When you open the problem, [sbml2cellml](https://github.com/matthiaskoenig/sbml2cellml) converts them to SBML parameters and rules. This changes the model counts in the overview.

The original SBML lacks units for some parameters, so the converter uses dimensionless variables. The numerical values and time scale are unchanged.
