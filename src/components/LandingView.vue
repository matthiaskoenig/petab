<script setup>
// The page which opens a problem: first the reader's own problem, dropped or chosen as files, a
// folder or a zip, or fetched from a link; then the examples of the dashboard and the problems of
// the PEtab benchmark collection to browse and search.
import { computed, inject, ref } from "vue";

import { BENCHMARK, citationOf, COLLECTION, formatBytes, statusOf } from "../core/benchmark.js";
import { EXAMPLES } from "../core/examples.js";
import { highlight, matches, terms } from "../core/search.js";
import { DOCUMENTATION_URL, PETAB_URL } from "../docs.js";
import Icon from "./Icon.vue";
import ModelFormat from "./ModelFormat.vue";

const store = inject("store");
const { state } = store;

const dragging = ref(false);
const filesInput = ref(null);
const folderInput = ref(null);

const opening = computed(() => state.busy === "opening");
const busy = computed(() => state.busy !== null);
/** The problem being opened, whose card shows a spinner. */
const pending = ref(null);

/** Whether a click on a link should open it in the page, not in a new tab or window. */
const inPage = (event) => !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button > 0);

async function openExample(event, id) {
  if (!inPage(event)) return;
  event.preventDefault();
  pending.value = `example:${id}`;
  try {
    await store.openExample(id);
  } finally {
    pending.value = null;
  }
}

async function openBenchmark(event, id) {
  if (!inPage(event)) return;
  event.preventDefault();
  pending.value = `benchmark:${id}`;
  try {
    await store.openBenchmark(id);
  } finally {
    pending.value = null;
  }
}

// the benchmark collection: its problems with what they are, searched and filtered by outcome
const entries = BENCHMARK.map((entry) => {
  const citation = citationOf(entry.id);
  const status = statusOf(entry);
  const size = (entry.files ?? []).reduce((n, file) => n + file.bytes, 0);
  return {
    entry,
    format: entry.files?.some(({ name }) => /\.cellml$/i.test(name)) ? "CellML" : "SBML",
    citation,
    status,
    size,
    text: [entry.id, citation.journal, citation.year, entry.description, status.label, ...(entry.references ?? [])].join(" ").toLowerCase(),
  };
});

const FILTERS = [
  { key: "all", label: "All" },
  { key: "pass", label: "Verified" },
  { key: "tolerance", label: "Differs" },
  { key: "other", label: "Not tested or unsupported" },
];
const filter = ref("all");
const filterCounts = computed(() => ({
  all: entries.length,
  pass: entries.filter(({ entry }) => entry.status === "pass").length,
  tolerance: entries.filter(({ entry }) => entry.status === "tolerance").length,
  other: entries.filter(({ entry }) => entry.status !== "pass" && entry.status !== "tolerance").length,
}));

const query = ref("");
const words = computed(() => terms(query.value));
const shown = computed(() =>
  entries.filter(({ entry, text }) => {
    if (filter.value === "pass" || filter.value === "tolerance") {
      if (entry.status !== filter.value) return false;
    } else if (filter.value === "other" && (entry.status === "pass" || entry.status === "tolerance")) return false;
    return matches(text, words.value);
  }),
);
const mark = (text) => highlight(text, words.value);

async function choose(event) {
  const files = [...event.target.files];
  event.target.value = "";
  if (files.length > 0) await store.openUpload(files);
}

/** The files of a dropped entry of the file system, a folder walked with the paths of its files. */
async function walk(entry, prefix = "") {
  if (entry.isFile) {
    const file = await new Promise((resolve, reject) => entry.file(resolve, reject));
    return [{ file, path: `${prefix}${file.name}` }];
  }
  const reader = entry.createReader();
  const children = [];
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) break;
    children.push(...batch);
  }
  const nested = await Promise.all(children.map((child) => walk(child, `${prefix}${entry.name}/`)));
  return nested.flat();
}

async function drop(event) {
  dragging.value = false;
  if (busy.value) return;
  const items = [...(event.dataTransfer?.items ?? [])];
  const dropped = items.map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
  const chosen = dropped.length > 0 ? (await Promise.all(dropped.map((entry) => walk(entry)))).flat() : [...event.dataTransfer.files];
  if (chosen.length > 0) await store.openUpload(chosen);
}

function leave(event) {
  if (!event.currentTarget.contains(event.relatedTarget)) dragging.value = false;
}

/** The link to a problem the reader typed. */
const url = ref("");

async function openUrl() {
  const link = url.value.trim();
  if (!link || busy.value) return;
  pending.value = "url";
  try {
    if (await store.openUrl(link)) url.value = "";
  } finally {
    pending.value = null;
  }
}

const COMMIT_URL = `https://github.com/${COLLECTION.repository}/tree/${COLLECTION.commit}`;
</script>

<template>
  <div class="landing" @dragover.prevent="dragging = !busy" @dragenter.prevent="dragging = !busy" @dragleave="leave" @drop.prevent="drop">
    <section class="intro">
      <div>
        <h1>Explore and fit a PEtab problem</h1>
        <p>
          Open a <a :href="PETAB_URL" target="_blank" rel="noopener">PEtab</a> v2 problem with an <strong>SBML</strong> or <strong>CellML</strong> model.
          Explore its tables, fit the model and analyse its parameters in your browser.
          <a :href="DOCUMENTATION_URL" target="_blank" rel="noopener">How it works</a>
        </p>
      </div>
      <button v-if="state.problem && !opening" class="button quiet back" type="button" @click="state.view = 'problem'">
        <Icon name="back" /><span>Back to {{ state.problem.title }}</span>
      </button>
    </section>

    <section v-if="opening" class="loading" aria-live="polite">
      <span class="spinner big"></span>
      <div>
        <p class="loading-title">Opening the problem</p>
        <p class="hint">{{ state.stage || "Starting the engine" }}</p>
      </div>
    </section>

    <section class="own" aria-labelledby="own-title">
      <div class="dropzone" :class="{ dragging }">
        <Icon name="upload" class="drop-icon" />
        <h2 id="own-title" class="drop-title">Open your problem</h2>
        <p class="drop-text">Drop its YAML, tables and models here: files, a folder or a zip.</p>
        <div class="drop-actions">
          <button class="button primary" type="button" :disabled="busy" @click="filesInput.click()"><Icon name="file" />Files or zip</button>
          <button class="button" type="button" :disabled="busy" @click="folderInput.click()"><Icon name="folder" />Folder</button>
        </div>
        <p class="hint">CellML models are converted to SBML in your browser. Nothing is uploaded.</p>
        <input ref="filesInput" class="sr-only" type="file" name="files" multiple accept=".yaml,.yml,.tsv,.xml,.sbml,.cellml,.hdf5,.h5,.zip,.md" tabindex="-1"
          aria-label="Files or zip of a PEtab problem" @change="choose" />
        <input ref="folderInput" class="sr-only" type="file" name="folder" webkitdirectory tabindex="-1" aria-label="Folder of a PEtab problem"
          @change="choose" />
      </div>

      <div class="sources">
        <div>
          <h3>From a link</h3>
          <p class="hint">The link to its YAML or its zip. The host has to permit reads from another site.</p>
          <form class="url" @submit.prevent="openUrl">
            <input v-model="url" class="input" type="url" name="url" inputmode="url" spellcheck="false" autocomplete="off"
              placeholder="https://example.org/problem.yaml" aria-label="Link to a PEtab problem" />
            <button class="button" type="submit" :disabled="busy || url.trim() === ''">
              <span v-if="pending === 'url'" class="spinner small" aria-label="opening"></span>
              <template v-else>Open</template>
            </button>
          </form>
        </div>

        <div>
          <h3 id="examples-title">Or an example</h3>
          <p class="hint">Each example lists the PEtab extensions it uses.</p>
          <ul class="examples" aria-labelledby="examples-title">
            <li v-for="example in EXAMPLES" :key="example.id">
              <a class="example" :class="{ current: state.problem?.example?.id === example.id }" :href="`?example=${example.id}`"
                :title="`${example.citation}. ${example.note}`" :aria-disabled="busy" :data-example="example.id" @click="openExample($event, example.id)">
                <span>
                  <span class="example-title">{{ example.title }}</span>
                  <span v-if="example.extensions" class="example-extensions">
                    <span v-for="(version, id) in example.extensions" :key="id">{{ id === "sciml" ? "PEtab SciML" : id }} {{ version }}</span>
                  </span>
                </span>
                <span v-if="pending === `example:${example.id}`" class="spinner small" aria-label="opening"></span>
                <span v-else-if="state.problem?.example?.id === example.id" class="example-meta open"><Icon name="check" />open</span>
                <span v-else class="example-meta">{{ example.measurements }} measurements</span>
                <ModelFormat :format="example.format" />
              </a>
            </li>
          </ul>
        </div>
      </div>
    </section>

    <section class="benchmark" aria-labelledby="benchmark-title">
      <h3 id="benchmark-title">Or a problem of the PEtab benchmark collection</h3>
      <p class="hint">
        {{ entries.length }} problems of
        <a :href="COMMIT_URL" target="_blank" rel="noopener noreferrer">{{ COLLECTION.repository }}</a>, downloaded when opened,
        with their outcome in the tests of sbmlsim-core.
      </p>
      <div class="benchmark-tools">
        <label class="search">
          <Icon name="search" />
          <input v-model="query" class="input" type="search" placeholder="Search the collection" name="benchmark-search" aria-label="Search the benchmark collection"
            autocomplete="off" spellcheck="false" @keydown.esc="query = ''" />
        </label>
        <div class="filters" role="group" aria-label="Outcome">
          <button v-for="option in FILTERS" :key="option.key" type="button" class="filter" :aria-pressed="filter === option.key"
            @click="filter = option.key">
            {{ option.label }}<span class="count">{{ filterCounts[option.key] }}</span>
          </button>
        </div>
      </div>

      <div class="problems">
        <div class="problem-row problem-header" aria-hidden="true">
          <span>Problem</span>
          <span class="format">Format</span>
          <span class="num">Measurements</span>
          <span class="num">Estimated</span>
          <span>Outcome</span>
          <span></span>
        </div>
        <ul class="problem-list">
          <li v-for="{ entry, format, citation, status, size } in shown" :key="entry.id" class="problem-row"
            :class="{ current: state.problem?.benchmark?.id === entry.id }">
            <div class="problem-name">
              <a v-if="status.openable" :href="`?benchmark=${entry.id}`" class="title-link mono" @click="openBenchmark($event, entry.id)">
                <template v-for="(part, q) in mark(entry.id)" :key="q"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
              </a>
              <span v-else class="mono">{{ entry.id }}</span>
              <span class="citation">{{ citation.journal }} {{ citation.year }}<span v-if="entry.encoding === 'converted'"
                title="Converted from PEtab v1 to PEtab v2 when preparing the benchmark collection"> · converted</span></span>
              <p class="description" :title="entry.description">
                <template v-for="(part, q) in mark(entry.description)" :key="q"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template>
              </p>
            </div>
            <span class="format" data-label="Format">
              <ModelFormat v-if="entry.files?.length" :format="format" />
              <span v-else aria-label="Format unknown">-</span>
            </span>
            <span class="num" data-label="Measurements">{{ entry.counts ? entry.counts.measurements.toLocaleString("en") : "-" }}</span>
            <span class="num" data-label="Estimated">{{ entry.counts ? entry.counts.estimated.toLocaleString("en") : "-" }}</span>
            <span class="outcome">
              <span class="badge" :class="status.tone" :title="status.reason ? `${status.text} ${status.reason}` : status.text">{{ status.label }}</span>
            </span>
            <span class="row-action">
              <span v-if="pending === `benchmark:${entry.id}`" class="spinner" aria-label="opening"></span>
              <span v-else-if="state.problem?.benchmark?.id === entry.id" class="badge ok"><Icon name="check" />Open</span>
              <button v-else-if="status.openable" class="button small quiet" type="button" :disabled="busy" :title="`Download ${formatBytes(size)} and open`"
                @click="openBenchmark($event, entry.id)">Open</button>
              <span v-else class="unavailable" :title="status.reason ?? status.text">Not available</span>
            </span>
          </li>
        </ul>
        <div v-if="shown.length === 0" class="no-problems">No problem of the collection matches “{{ query }}”.</div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.landing {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 3rem;
  min-width: 0;
}

.intro {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem 2rem;
}

.intro h1 {
  margin: 0;
  font-size: 1.875rem;
  line-height: 2.25rem;
  font-weight: 650;
  letter-spacing: -0.02em;
}

.intro p {
  max-width: 40rem;
  margin: 0.75rem 0 0;
  color: var(--muted);
  font-size: 1rem;
  line-height: 1.6;
}

.intro .back {
  flex: none;
  max-width: 20rem;
}

.intro .back span {
  overflow: hidden;
  text-overflow: ellipsis;
}

/* a small text below a title: what a choice is or does */
.hint {
  margin: 0.25rem 0 0;
  color: var(--muted);
  font-size: 0.8125rem;
  line-height: 1.4;
}

.hint a,
.intro p a {
  color: inherit;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}

.hint a:hover,
.intro p a:hover {
  color: var(--text);
}

.loading {
  display: flex;
  align-items: center;
  gap: 1rem;
  margin-bottom: -1rem;
}

.loading-title {
  margin: 0;
  font-weight: 600;
}

.spinner.big {
  width: 1.6rem;
  height: 1.6rem;
  border-width: 3px;
}

/* the reader's own problem: the drop zone first, the link and the examples below it */
.own {
  display: grid;
  gap: 2.5rem;
}

.dropzone {
  display: grid;
  justify-items: center;
  gap: 0.25rem;
  padding: 2.75rem 1.5rem;
  border: 2px dashed var(--border-strong);
  background: var(--raised);
  text-align: center;
  transition: border-color 0.12s, background 0.12s;
}

.dropzone.dragging {
  border-color: var(--accent);
  background: linear-gradient(var(--selected), var(--selected)), var(--raised);
}

.drop-icon {
  width: 1.75rem;
  height: 1.75rem;
  margin-bottom: 0.5rem;
  color: var(--muted);
}

.drop-title {
  margin: 0;
  font-size: 1.25rem;
  line-height: 1.75rem;
  font-weight: 650;
  letter-spacing: -0.01em;
}

.drop-text {
  margin: 0;
  color: var(--muted);
}

.drop-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 0.5rem;
  margin: 1.25rem 0 0.5rem;
}

.sources {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2.5rem;
}

h3 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
}

.url {
  display: flex;
  gap: 0.5rem;
  margin-top: 0.75rem;
}

.url .input {
  flex: 1;
  min-width: 0;
}

.url .button {
  min-width: 4.5rem;
}

.examples {
  margin: 0.5rem 0 0;
  padding: 0;
  list-style: none;
}

.examples li + li {
  border-top: 1px solid var(--border);
}

.example {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto 46px;
  align-items: center;
  gap: 0.65rem;
  padding: 0.6rem 0;
  color: var(--text);
  text-decoration: none;
}

.example:hover .example-title {
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}

.example[aria-disabled="true"] {
  pointer-events: none;
}

.example .model-format {
  justify-self: center;
}

.example-extensions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.5rem;
  margin-top: 0.125rem;
  color: var(--muted);
  font-size: 0.75rem;
}

.example-title {
  font-weight: 500;
  font-size: 0.9375rem;
}

.example.current .example-title {
  font-weight: 650;
}

.example-meta {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  color: var(--muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.example-meta.open {
  color: var(--ok);
}

.example .spinner {
  align-self: center;
}

/* the PEtab benchmark collection */
.benchmark {
  display: grid;
  min-width: 0;
}

.benchmark-tools {
  display: flex;
  align-items: center;
  gap: 0.6rem 1rem;
  flex-wrap: wrap;
  margin: 1rem 0 0.5rem;
}

.search {
  position: relative;
  display: flex;
  align-items: center;
  flex: 0 1 20rem;
  min-width: min(100%, 14rem);
}

.search .icon {
  position: absolute;
  left: 0.65rem;
  color: var(--faint);
  pointer-events: none;
}

.search .input {
  width: 100%;
  padding-left: 2.1rem;
}

.filters {
  display: flex;
  gap: 0.3rem;
  flex-wrap: wrap;
}

.filter {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-small);
  background: transparent;
  color: var(--muted);
  font-weight: 500;
  font-size: 0.8125rem;
  cursor: pointer;
}

.filter:hover {
  color: var(--text);
  border-color: var(--border-strong);
}

/* the pressed filter: ink with canvas text */
.filter[aria-pressed="true"] {
  border-color: var(--strong);
  background: var(--strong);
  color: var(--strong-text);
}

.count {
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  opacity: 0.75;
}

.problem-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.problem-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 3.5rem 6.5rem 5rem 6.5rem 4.5rem;
  gap: 1rem;
  align-items: center;
  padding: 0.6rem 0;
  border-bottom: 1px solid var(--border);
}

.problem-header {
  padding-block: 0.4rem;
  color: var(--muted);
  font-size: 0.75rem;
  font-weight: 600;
}

.format {
  display: grid;
  justify-items: center;
}

.problem-header .num {
  font-size: inherit;
}

.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
  font-size: 0.875rem;
}

.problem-name {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.2rem 0.6rem;
  min-width: 0;
}

.problem-name .mono {
  font-weight: 600;
  font-size: 0.85rem;
  overflow-wrap: anywhere;
}

.title-link {
  color: inherit;
  text-decoration: none;
}

.title-link:hover {
  color: var(--link);
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}

.citation {
  color: var(--muted);
  font-size: 0.75rem;
}

/* the description in one line, whole in its title and in a search which matches it */
.description {
  flex-basis: 100%;
  margin: 0.1rem 0 0;
  overflow: hidden;
  color: var(--muted);
  font-size: 0.8125rem;
  line-height: 1.45;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.outcome {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.4rem;
}

/* the text of the quiet button ends with the column */
.row-action {
  display: flex;
  justify-content: flex-end;
}

.row-action .button.quiet {
  margin-right: -0.6rem;
}

.unavailable {
  color: var(--faint);
  font-size: 0.75rem;
  text-align: right;
}

.no-problems {
  padding: 1.5rem 1rem;
  text-align: center;
  color: var(--muted);
}

@media (max-width: 760px) {
  .landing {
    gap: 2.25rem;
  }

  .intro {
    flex-direction: column;
  }

  .intro h1 {
    font-size: 1.5rem;
    line-height: 2rem;
  }

  .dropzone {
    padding: 2rem 1rem;
  }

  .sources {
    grid-template-columns: minmax(0, 1fr);
    gap: 2rem;
  }

  .search {
    flex-basis: 100%;
  }

  .problem-header {
    display: none;
  }

  .problem-row {
    grid-template-columns: repeat(3, minmax(0, 1fr)) auto;
    gap: 0.4rem 0.75rem;
  }

  .problem-name {
    grid-column: 1 / -2;
  }

  .problem-row > .format {
    justify-self: end;
    gap: 0.2rem;
  }

  .problem-row > .num {
    display: grid;
    text-align: left;
  }

  .problem-row > [data-label]::before {
    content: attr(data-label);
    color: var(--faint);
    font-size: 0.6875rem;
  }

  .description {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    white-space: normal;
  }
}
</style>
