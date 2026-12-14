# Opening a problem

The first page opens a problem. A problem which is open stays open while you choose another: **Open another** in the header comes back to this page, and **Back to** returns to the open one.

## Your problem

Drop the files of a PEtab v2 problem on the page, or choose them with **Files or zip** or **Folder**: its YAML, its TSV tables, its SBML models and its README. A folder keeps the paths of its files; a zip is unpacked in the page. The files are read in the browser and never uploaded.

Where an upload holds several YAML files, the one named `problem.yaml` is opened. A problem of PEtab v1 is refused; `petab.v2.petab1to2` of the Python package `petab` converts it.

## From a link

Paste the link to the YAML of a problem, or to a zip of it, and press **Open**. For a YAML, the page fetches the tables and models it names beside it. A link to a file on GitHub (`github.com/.../blob/...`) is read from its raw content.

The host has to permit reads from another site (CORS), which GitHub does and not every web server does.

## An example or a benchmark problem

Below come the four [examples](examples.md) of the dashboard, which ship with the page, and the problems of the [PEtab benchmark collection](benchmark.md), which are downloaded when opened.

## Links to a problem

The address of the page follows the open problem, so it can be bookmarked and shared:

| Link | Opens |
| --- | --- |
| [`?example=Boehm_JProteomeRes2014`](https://matthiaskoenig.github.io/petab/?example=Boehm_JProteomeRes2014) | an example |
| [`?benchmark=Bachmann_MSB2011`](https://matthiaskoenig.github.io/petab/?benchmark=Bachmann_MSB2011) | a problem of the benchmark collection |
| `?url=<link>` | the problem behind a link, its YAML or its zip |

A problem opened from your own files has no link: only your machine has it.
