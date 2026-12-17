# /// script
# requires-python = ">=3.14"
# dependencies = [
#     "petab==0.10.0",
#     "python-libsbml",
#     "pyyaml",
# ]
# ///
"""The problems of the PEtab benchmark collection for the PEtab dashboard.

    uv run scripts/petab_benchmark.py download
    uv run scripts/petab_benchmark.py baseline
    uv run scripts/petab_benchmark.py index

Download the pinned PEtab collection and AMICI reference values. Only the problems
without a native PEtab v2 encoding need conversion. The official PEtab package
converts their files offline. All simulations run in the dashboard via sbmlsim-core.

`baseline` writes the outcome of every problem in the tests of the collection of sbmlsim-core
(`crates/petab/tests/data/benchmark_baseline.json` of sbmlsim-core at the tag of the release the
dashboard runs, the version of `node_modules/sbmlsim-core`) into `benchmark/baseline.json`,
which is committed.

`index` writes the problems of the downloaded collection into the index of the dashboard,
`benchmark/index.json`, which is committed: every problem with its description (`metadata.yaml`
of the collection), the publications its SBML is described by, the counts of its tables, the size
of its model, the log-likelihood of AMICI at its nominal values and its outcome in the tests of
sbmlsim-core (`benchmark/baseline.json` and the excluded problems). A problem the collection has
in PEtab v2 is read from GitHub by the dashboard, a converted one from the copy
`npm run benchmark` takes out of the download.
"""

import argparse
import json
import os
import shutil
import sys
import urllib.request
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import libsbml
import yaml
from petab.v2.petab1to2 import petab_files_1to2

#: The collection and AMICI references used for the sbmlsim-core benchmark.
COMMIT = "c44d5ede9bf979db5aa8ae4e94fc31fba9776675"
REPOSITORY = "PEtab-dev/petab-benchmark-problems"
AMICI_URL = (
    "https://raw.githubusercontent.com/AMICI-dev/AMICI/"
    "b15fed818801c8eea6fbbfadb18f0ab39c5922b8/tests/benchmark_models/benchmark_models.yaml"
)
EXCLUDED_PROBLEMS = {
    "Froehlich_CellSystems2018": (
        "9169 experiments with a pre-equilibration each take longer than the 600 s "
        "a problem gets (28 s per experiment to the steady state)"
    )
}

ROOT = Path(__file__).resolve().parent.parent
#: the index of the PEtab dashboard
INDEX = ROOT / "benchmark" / "index.json"
#: the outcomes of the problems in the tests of the collection of sbmlsim-core
BASELINE = ROOT / "benchmark" / "baseline.json"
#: the npm package of sbmlsim-core the dashboard runs, whose release the baseline is of
CORE_PACKAGE = ROOT / "node_modules" / "sbmlsim-core" / "package.json"
#: the baseline in the repository of sbmlsim-core, at the tag of a release
CORE_BASELINE = (
    "https://raw.githubusercontent.com/matthiaskoenig/sbmlsim-core/v{version}/"
    "crates/petab/tests/data/benchmark_baseline.json"
)

#: the file of the simulations of the collection, which the dashboard does not read
SIMULATIONS = "simulations.tsv"


def _collection() -> Path:
    """Locate the dashboard cache shared with scripts/benchmark.mjs."""
    if directory := os.getenv("PETAB_BENCHMARK_PATH"):
        return Path(directory)
    cache = Path(os.getenv("XDG_CACHE_HOME") or Path.home() / ".cache")
    return cache / "petab-dashboard" / COMMIT


def _download(url: str, target: Path) -> None:
    """Fetch one pinned source file."""
    with (
        urllib.request.urlopen(url, timeout=120) as response,
        target.open("wb") as file,
    ):
        shutil.copyfileobj(response, file)


def download() -> int:
    """Prepare a complete collection before publishing it to the cache."""
    collection = _collection()
    if (collection / "amici.yaml").is_file():
        print(f"Using the cached PEtab benchmark collection in {collection}")
        return 0
    collection.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=collection.parent) as tmp:
        archive = Path(tmp) / "collection.zip"
        _download(f"https://codeload.github.com/{REPOSITORY}/zip/{COMMIT}", archive)
        root = Path(tmp) / "collection"
        prefix = f"{REPOSITORY.split('/')[-1]}-{COMMIT}/"
        with ZipFile(archive) as source:
            for member in source.namelist():
                if member.startswith(prefix + "problems/") and not member.endswith("/"):
                    target = root / member.removeprefix(prefix)
                    if not target.resolve().is_relative_to(root.resolve()):
                        raise ValueError(f"Invalid archive path: {member}")
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes(source.read(member))
        _download(AMICI_URL, root / "amici.yaml")
        for problem in sorted((root / "problems").iterdir()):
            if problem.name in EXCLUDED_PROBLEMS or (problem / "v2").is_dir():
                continue
            # Reproduce the pinned benchmark inputs without linting upstream data.
            petab_files_1to2(
                problem / "v1" / "problem.yaml",
                root / "v2" / problem.name,
                validate=False,
            )
        root.rename(collection)
    print(f"Prepared the PEtab benchmark collection in {collection}")
    return 0


def _rows(path: Path) -> list[dict[str, str]]:
    """Read the rows of a table of PEtab as dictionaries of their cells."""
    if not path.is_file():
        return []
    lines = path.read_text(encoding="utf-8").splitlines()
    if not lines:
        return []
    columns = lines[0].split("\t")
    return [
        dict(zip(columns, line.split("\t"), strict=False))
        for line in lines[1:]
        if line.strip()
    ]


def _files(problem: dict, kind: str) -> list[str]:
    """Get the files of a kind of table which the YAML of a problem names."""
    return list(problem.get(f"{kind}_files") or [])


def _table(directory: Path, problem: dict, kind: str) -> list[dict[str, str]]:
    """Read the rows of every file of a kind of table of a problem."""
    return [row for f in _files(problem, kind) for row in _rows(directory / f)]


def _distinct(rows: list[dict[str, str]], column: str) -> int:
    """Count the distinct ids of a column."""
    return len({row[column] for row in rows if row.get(column)})


def _model(path: Path) -> tuple[dict[str, int], list[str]]:
    """Get the size of a SBML model and the publications it is described by."""
    document = libsbml.readSBMLFromFile(str(path))
    model = document.getModel()
    size = {
        "species": model.getNumSpecies(),
        "reactions": model.getNumReactions(),
        "compartments": model.getNumCompartments(),
        "parameters": model.getNumParameters(),
        "events": model.getNumEvents(),
    }
    references = []
    for k in range(model.getNumCVTerms()):
        term = model.getCVTerm(k)
        if term.getBiologicalQualifierType() != libsbml.BQB_IS_DESCRIBED_BY:
            continue
        resources = term.getResources()
        references += [
            resources.getValue(i) for i in range(resources.getNumAttributes())
        ]
    return size, references


def _sum(sizes: list[dict[str, int]]) -> dict[str, int]:
    """Add the sizes of the models of a problem."""
    keys = ["species", "reactions", "compartments", "parameters", "events"]
    return {key: sum(size[key] for size in sizes) for key in keys}


def _outcome(name: str, baseline: dict) -> dict[str, str]:
    """Get the outcome of a problem in the tests of the collection of sbmlsim-core."""
    if name in EXCLUDED_PROBLEMS:
        return {"status": "excluded", "reason": EXCLUDED_PROBLEMS[name]}
    failure = baseline["expected_failures"].get(name)
    if failure is None:
        return {"status": "pass"}
    return {"status": failure["status"], "reason": failure["reason"]}


def _entry(collection: Path, name: str, baseline: dict, amici: dict):
    """Describe a problem of the collection for the index of the dashboard."""
    source = collection / "problems" / name
    metadata = yaml.safe_load((source / "metadata.yaml").read_text())
    entry: dict = {
        "id": name,
        "description": (metadata or {}).get("short_description", ""),
    }
    native = (source / "v2").is_dir()
    directory = source / "v2" if native else collection / "v2" / name
    if directory.is_dir():
        entry["encoding"] = "collection" if native else "converted"
        spec = yaml.safe_load((directory / "problem.yaml").read_text())
        files = sorted(
            f.name for f in directory.iterdir() if f.is_file() and f.name != SIMULATIONS
        )
        entry["files"] = [
            {"name": f, "bytes": (directory / f).stat().st_size} for f in files
        ]
        parameters = _table(directory, spec, "parameter")
        estimated = sum(
            1 for row in parameters if row.get("estimate", "").lower() == "true"
        )
        entry["counts"] = {
            "observables": len(_table(directory, spec, "observable")),
            "experiments": _distinct(
                _table(directory, spec, "experiment"), "experimentId"
            ),
            "conditions": _distinct(
                _table(directory, spec, "condition"), "conditionId"
            ),
            "measurements": len(_table(directory, spec, "measurement")),
            "estimated": estimated,
            "fixed": len(parameters) - estimated,
        }
        models = [
            directory / model["location"]
            for model in (spec.get("model_files") or {}).values()
        ]
    else:
        # a problem which is not converted: its model in PEtab v1
        entry["encoding"] = None
        spec = yaml.safe_load((source / "v1" / "problem.yaml").read_text())
        models = [
            source / "v1" / model
            for group in spec.get("problems", [])
            for model in group.get("sbml_files", [])
        ]
    described = [_model(model) for model in models]
    entry["model"] = _sum([size for size, _ in described])
    entry["references"] = list(
        dict.fromkeys(uri for _, uris in described for uri in uris)
    )
    llh = (amici.get(name) or {}).get("llh")
    entry["reference"] = (
        None
        if llh is None
        else {"kind": "nominal", "llh": round(llh, 4), "by": "AMICI"}
    )
    entry.update(_outcome(name, baseline))
    return entry


def fetch_baseline() -> int:
    """Write the baseline of the release of sbmlsim-core the dashboard runs."""
    if not CORE_PACKAGE.is_file():
        print(
            "error: sbmlsim-core is not installed: run 'npm ci' first", file=sys.stderr
        )
        return 1
    version = json.loads(CORE_PACKAGE.read_text())["version"]
    url = CORE_BASELINE.format(version=version)
    with urllib.request.urlopen(url, timeout=60) as answer:
        payload = json.loads(answer.read())
    if payload["suite_commit"] != COMMIT:
        print(
            f"error: the baseline of sbmlsim-core {version} is of another commit",
            file=sys.stderr,
        )
        return 1
    BASELINE.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
    print(f"wrote the baseline of sbmlsim-core {version} to {BASELINE}")
    return 0


def index() -> int:
    """Write the index of the collection for the PEtab dashboard."""
    collection = _collection()
    if not (collection / "amici.yaml").is_file():
        print(
            "error: the collection is not downloaded: run "
            "'uv run scripts/petab_benchmark.py download' first",
            file=sys.stderr,
        )
        return 1
    baseline = json.loads(BASELINE.read_text())
    if baseline["suite_commit"] != COMMIT:
        print(f"error: {BASELINE} is of another commit", file=sys.stderr)
        return 1
    amici = yaml.safe_load((collection / "amici.yaml").read_text()) or {}
    names = sorted(p.name for p in (collection / "problems").iterdir() if p.is_dir())
    payload = {
        "generator": "uv run scripts/petab_benchmark.py index",
        "repository": REPOSITORY,
        "commit": COMMIT,
        "license": "BSD-3-Clause",
        "problems": [_entry(collection, name, baseline, amici) for name in names],
    }
    INDEX.parent.mkdir(parents=True, exist_ok=True)
    INDEX.write_text(json.dumps(payload, indent=1, ensure_ascii=False) + "\n")
    opened = sum(1 for entry in payload["problems"] if entry["encoding"])
    print(f"wrote {len(names)} problems ({opened} in PEtab v2) to {INDEX}")
    return 0


def main() -> int:
    """Run the command line."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("command", choices=["download", "baseline", "index"])
    command = parser.parse_args().command
    return {"download": download, "baseline": fetch_baseline, "index": index}[command]()


if __name__ == "__main__":
    sys.exit(main())
