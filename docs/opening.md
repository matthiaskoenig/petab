# Opening a problem

Select **PEtab** in the header to return to the start page. The **PEtab SciML** logo beside it opens the [SciML guide](#petab-sciml) in a new tab.

## Your problem

Drop a PEtab v2 problem on the page or choose **Files or zip** or **Folder**. Include the YAML, TSV tables, SBML or CellML models and optional README. Folders and zip files preserve relative paths. The browser reads the files locally and never uploads them.

[![Open your problem with Files or zip, Folder, or the drop area.](images/screenshots/opening.png){ .screenshot loading="lazy" }](images/screenshots/opening.png)

If the upload contains several YAML files, the dashboard opens `problem.yaml`. Convert PEtab v1 problems to v2 first with `petab.v2.petab1to2` from the Python package `petab`.

## PEtab SciML

[![PEtab SciML](images/petab-sciml-light.png#only-light){ width="190" }](https://petab-sciml.readthedocs.io/latest/)
[![PEtab SciML](images/petab-sciml-dark.png#only-dark){ width="190" }](https://petab-sciml.readthedocs.io/latest/)

Try [Learning a decay rate](https://petab.de/?example=sciml_decay) to see how a network controls an SBML reaction. Select **Fit** and run the fit to estimate the weight and bias from 16 synthetic measurements.

Include the network YAML, hybridization and mapping tables, and all HDF5 weight and input files. When the main YAML has a different name from `problem.yaml`, the dashboard looks for a unique YAML with a top-level `format_version`. A folder or ZIP works best when files are in different directories.

The browser runs small networks locally and fits them using finite differences. Use one SBML model and PEtab SciML 0.1.0. The [core support guide](https://matthiaskoenig.github.io/sbmlsim-core/petab_sciml/) lists supported layers, including inference-mode dropout, batch normalization with stored statistics and unpadded average pooling.

Use a mapping such as `net.parameters[fc].weight[0,1]` to give an individual weight different bounds, freeze it or set a prior. The most specific row wins. A network prior applies independently to each estimated element that uses the row. See [SciML networks](exploring.md#sciml-networks) for the network summary and [fitting](fitting.md) to export the weights.

## Model formats

| Model | File | `language` in `model_files` |
| --- | --- | --- |
| SBML | `.xml` or `.sbml` | `sbml` |
| CellML 1.0, 1.1 or 2.0 | `.cellml` or `.xml` | `cellml` |

For example, the [CellML version of Boehm](https://petab.de/?example=Boehm_JProteomeRes2014_CellML) declares its model in `problem.yaml` like this.

```yaml
model_files:
  model:
    location: model.cellml
    language: cellml
```

The dashboard reads SBML directly. For CellML it runs [sbml2cellml](https://github.com/matthiaskoenig/sbml2cellml) in the browser and passes the resulting SBML and the original tables to the same PEtab engine. You can explore the tables, fit parameters, view the report and run identifiability and sensitivity analyses. The overview shows the original YAML and counts the elements in the converted SBML.

Use a self-contained CellML file. The browser converter cannot resolve external imports. Make sure the identifiers in the PEtab tables match the converted SBML identifiers. CellML variables become SBML parameters, and variables with the same name in different components may be renamed. See the [conversion limitations](https://matthiaskoenig.github.io/sbml2cellml/conversion-issues/).

Check **Format** in the problem overview to see the source model. In this example the CellML logo follows `model.cellml`. The converted model represents the dynamics with SBML parameters and rules, so the overview reports 34 parameters and zero reactions.

[![Boehm overview showing the CellML model file, conversion, source and original YAML.](images/screenshots/cellml.png){ .screenshot loading="lazy" width="378" }](images/screenshots/cellml.png)

## From a link

Paste the link to the YAML of a problem, or to a zip of it, and press **Open**. For a YAML, the page fetches the tables and models it names beside it. A link to a file on GitHub (`github.com/.../blob/...`) is read from its raw content.

[![Paste a URL for the YAML or ZIP in From a link and select Open.](images/screenshots/link.png){ .screenshot loading="lazy" width="459" }](images/screenshots/link.png)

The host has to permit reads from another site (CORS), which GitHub does and not every web server does.

## An example or a benchmark problem

Below come the six [examples](examples.md) of the dashboard, which ship with the page, and the problems of the [PEtab benchmark collection](benchmark.md), which are downloaded when opened.

## Links to a problem

The address of the page follows the open problem, so it can be bookmarked and shared:

| Link | Opens |
| --- | --- |
| [`?example=Boehm_JProteomeRes2014`](https://petab.de/?example=Boehm_JProteomeRes2014) | an example |
| [`?benchmark=Bachmann_MSB2011`](https://petab.de/?benchmark=Bachmann_MSB2011) | a problem of the benchmark collection |
| `?url=<link>` | the problem behind a link, its YAML or its zip |

A problem opened from your own files has no link: only your machine has it.
