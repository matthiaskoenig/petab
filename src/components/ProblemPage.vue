<script setup>
// The open problem on a page of its own: what it is (its README or description, its reference,
// license and source, its counts and the size of its model, the notes of its opening) and its
// tables, linked to each other. One search filters both: the passages of the overview and the
// rows of every table which hold its words, the words marked.
import { computed, inject, markRaw, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { citationOf, COLLECTION, formatBytes, referenceLink, sourceUrl, statusOf } from "../core/benchmark.js";
import { problemZip } from "../core/files.js";
import { downloadBlob, fileName } from "../download.js";
import { markdown, plainText } from "../core/markdown.js";
import { debounce, highlight, matches, searchIndex, searchTables, terms } from "../core/search.js";
import { DOCUMENTATION_URL } from "../docs.js";
import Icon from "./Icon.vue";
import MarkdownText from "./MarkdownText.vue";
import ModelFormat from "./ModelFormat.vue";
import SciMLLogo from "./SciMLLogo.vue";
import ProblemTables from "./ProblemTables.vue";

const store = inject("store");
const { state } = store;

const problem = computed(() => state.problem);
const busy = computed(() => state.busy !== null);

function downloadProblem() {
  try {
    const name = fileName(problem.value.example?.id ?? problem.value.title) || "problem";
    const zip = problemZip(problem.value);
    downloadBlob(new Blob([zip], { type: "application/zip" }), `${name}.zip`);
  } catch (error) {
    state.error = { title: "The problem could not be downloaded", message: error.message };
  }
}

/** The repository of the examples of the dashboard. */
const EXAMPLES_URL = "https://github.com/matthiaskoenig/petab/tree/main/examples";

// the search: the text of the field, and its words once the typing paused
const query = ref("");
const words = ref([]);
const searchField = ref(null);
const apply = debounce((text) => (words.value = terms(text)), 150);
watch(query, (text) => {
  if (!text.trim()) {
    apply.cancel();
    words.value = [];
  } else apply(text);
});
onBeforeUnmount(() => apply.cancel());

function clearSearch() {
  query.value = "";
  searchField.value?.focus();
}

/** `/` goes to the search, as on GitHub; Escape in the field clears it. */
function onKey(event) {
  if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
  const target = event.target;
  if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
  event.preventDefault();
  searchField.value?.focus();
}
onMounted(() => document.addEventListener("keydown", onKey));
onBeforeUnmount(() => document.removeEventListener("keydown", onKey));

/** The texts of the rows of every table, lowered once for the problem. */
const texts = computed(() => markRaw(searchIndex(problem.value.index.tables)));
const found = computed(() => (words.value.length > 0 ? markRaw(searchTables(texts.value, words.value)) : null));

// what the problem is
const kind = computed(() => ({ example: "Example", benchmark: "Benchmark collection", upload: "Your problem", url: "From a link" })[problem.value.source]);
const benchmark = computed(() => problem.value.benchmark);
const status = computed(() => (benchmark.value ? statusOf(benchmark.value) : null));

/** The host of a link, the link itself where it is none. */
function hostOf(link) {
  try {
    return new URL(link).host;
  } catch {
    return link;
  }
}

const byline = computed(() => {
  if (problem.value.example) return problem.value.example.citation;
  if (benchmark.value) {
    const { author, journal, year } = citationOf(benchmark.value.id);
    return [author, journal, year].filter(Boolean).join(" · ");
  }
  if (problem.value.url) return `Downloaded from ${hostOf(problem.value.url)}`;
  return "Opened from the files of this machine";
});

const references = computed(() => (benchmark.value?.references ?? []).map(referenceLink));

const license = computed(() => {
  if (problem.value.example) return { label: problem.value.example.license, text: problem.value.license };
  if (problem.value.license) return { label: "License", text: problem.value.license };
  if (benchmark.value) {
    return { label: COLLECTION.license, href: `https://github.com/${COLLECTION.repository}/blob/${COLLECTION.commit}/LICENSE` };
  }
  return null;
});

const source = computed(() => {
  if (problem.value.example) return { label: `examples/${problem.value.example.id}`, href: `${EXAMPLES_URL}/${problem.value.example.id}` };
  if (benchmark.value) return { label: `${COLLECTION.repository} @ ${COLLECTION.commit.slice(0, 8)}`, href: sourceUrl(benchmark.value) };
  if (problem.value.url) return { label: problem.value.url, href: problem.value.url };
  return { label: "the files you opened" };
});

// the overview as blocks: the README without its title, which the page has, else the description
const blocks = computed(() => {
  const readme = problem.value.readme;
  if (readme) {
    const parsed = markdown(readme);
    return parsed[0]?.type === "heading" && parsed[0].level === 1 ? parsed.slice(1) : parsed;
  }
  const text = problem.value.example?.note ?? benchmark.value?.description;
  return text ? [{ type: "paragraph", inline: [{ kind: "text", text }] }] : [];
});
const blockTexts = computed(() => blocks.value.map((block) => plainText([block]).toLowerCase()));
/** The passages which hold the words of the search: a block, of a table the rows which do. */
const shownBlocks = computed(() => {
  if (words.value.length === 0) return blocks.value;
  return blocks.value.flatMap((block, k) => {
    if (block.type === "table") {
      const rows = block.rows.filter((row) => matches(plainText([{ type: "list", items: row }]).toLowerCase(), words.value));
      return rows.length > 0 ? [{ ...block, rows }] : [];
    }
    return matches(blockTexts.value[k], words.value) ? [block] : [];
  });
});
/** A long README folds until it is opened: longer than about 30 lines of the column of the overview. */
const LONG = 900;
const long = computed(() => blockTexts.value.reduce((n, text) => n + text.length, 0) > LONG);
const unfolded = ref(false);
const folded = computed(() => long.value && !unfolded.value && words.value.length === 0);

const summary = computed(() => problem.value.summary);
const networkUse = {
  rhs: "Model dynamics",
  observable: "Observables",
  pre_initialization: "Pre-initialization",
  "rhs+observable": "Model dynamics and observables",
};

// Conversion changes the language in the engine's YAML. Identify each original
// model by its location so a problem can have both formats.
const modelFiles = computed(() => {
  const converted = new Set(summary.value.conversions?.map(({ path }) => path));
  return Object.entries(summary.value.tables.yaml.model_files ?? {}).map(([id, { location }]) => ({
    id,
    location,
    format: converted.has(location) ? "CellML" : "SBML",
  }));
});

/** The number of the distinct ids of a column of a table. */
function distinct(table, column) {
  return new Set((summary.value.tables[table]?.rows ?? []).map((row) => row[column]).filter(Boolean)).size;
}

const counts = computed(() => {
  const tables = summary.value.tables;
  const parameters = tables.parameters?.rows ?? [];
  const noise = summary.value.parameters.filter(({ id }) => problem.value.noise?.has(id)).length;
  return [
    ["Observables", tables.observables?.rows.length ?? 0],
    ["Experiments", distinct("experiments", "experimentId")],
    ["Conditions", distinct("conditions", "conditionId")],
    ["Measurements", summary.value.measurements],
    ["Estimated", summary.value.parameters.length, noise > 0 ? `Estimated parameters, ${noise} of them of the noise` : "Estimated parameters"],
    ["Fixed", parameters.filter((row) => String(row.estimate).toLowerCase() === "false").length, "Fixed parameters"],
  ];
});

/** The size of the models, read from their SBML: the elements of every kind. */
const modelSize = computed(() => {
  const by = {};
  for (const entity of problem.value.entities.values()) {
    const name = typeof entity === "string" ? entity : entity.kind;
    by[name] = (by[name] ?? 0) + 1;
  }
  const count = (n, one, many) => [n, n === 1 ? one : many];
  return [
    count(by.species ?? 0, "species", "species"),
    count(by.reaction ?? 0, "reaction", "reactions"),
    count(by.compartment ?? 0, "compartment", "compartments"),
    count(by.parameter ?? 0, "parameter", "parameters"),
    count(by.event ?? 0, "event", "events"),
  ].map(([value, label]) => [label, value]);
});

const overviewMatches = computed(() => (words.value.length === 0 ? 0 : shownBlocks.value.length));
const rowMatches = computed(() => (found.value ? Object.values(found.value).reduce((n, rows) => n + rows.length, 0) : 0));
const tableCount = computed(() => (found.value ? Object.values(found.value).filter((rows) => rows.length > 0).length : 0));

const searchSummary = computed(() => {
  if (words.value.length === 0) return null;
  if (rowMatches.value === 0 && overviewMatches.value === 0) return `Nothing matches “${words.value.join(" ")}”.`;
  const parts = [];
  if (rowMatches.value > 0) {
    parts.push(`${rowMatches.value.toLocaleString("en")} ${rowMatches.value === 1 ? "row" : "rows"} in ${tableCount.value} ${tableCount.value === 1 ? "table" : "tables"}`);
  }
  if (overviewMatches.value > 0) parts.push(`${overviewMatches.value} ${overviewMatches.value === 1 ? "passage" : "passages"} of the overview`);
  return parts.join(", ");
});

const mark = (text) => highlight(text, words.value);

/** What the page says beside the README: the reference of a fit, and for a problem of the
 * collection its outcome in the tests and its files. */
const notes = computed(() => {
  const rows = [];
  const conversions = summary.value.conversions ?? [];
  if (conversions.length) {
    const warnings = conversions.flatMap(({ path, warnings }) => warnings.map((text) => `${path}: ${text}`));
    if (warnings.length) rows.push(["Warnings", warnings.join(" ")]);
  }
  const reference = problem.value.reference;
  if (reference) {
    const what = reference.kind === "optimum" ? "best known log-likelihood" : `log-likelihood${reference.by ? ` of ${reference.by}` : ""} at the nominal values`;
    rows.push(["Reference", `${reference.llh} (${what})`]);
  }
  if (benchmark.value && status.value) {
    rows.push(["Outcome", status.value.reason ? `${status.value.text} ${status.value.reason}` : status.value.text]);
    const files = benchmark.value.files;
    const bytes = files.reduce((n, file) => n + file.bytes, 0);
    const from = benchmark.value.encoding === "collection" ? "downloaded from GitHub" : "converted from PEtab v1 to v2, served with this page";
    rows.push(["Files", `${files.length} files, ${formatBytes(bytes)}, ${from}`]);
  }
  return rows;
});
</script>

<template>
  <article class="page">
    <header class="head">
      <div class="head-text">
        <div class="title">
          <h1>{{ problem.title }}</h1>
          <span class="badge" :class="problem.source === 'upload' || problem.source === 'url' ? '' : 'accent'">{{ kind }}</span>
          <span v-if="status" class="badge" :class="status.tone" :title="status.text">{{ status.label }}</span>
        </div>
        <p class="byline">
          <span><template v-for="(part, q) in mark(byline)" :key="q"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></span>
          <a v-for="link in references" :key="link.href" :href="link.href" target="_blank" rel="noopener noreferrer">{{ link.label }}</a>
        </p>
      </div>
      <div class="head-tools">
        <label class="search">
          <Icon name="search" />
          <input ref="searchField" v-model="query" class="input" type="search" placeholder="Search the problem"
            name="search" aria-label="Search the problem" autocomplete="off" spellcheck="false" @keydown.esc="query = ''" @keydown.enter="apply.flush()" />
          <kbd v-if="!query" class="hint" aria-hidden="true">/</kbd>
          <button v-else class="clear" type="button" aria-label="Clear the search" title="Clear the search" @click="clearSearch">
            <Icon name="close" />
          </button>
        </label>
        <button class="button" type="button" title="Download the original PEtab files as a ZIP" @click="downloadProblem">
          <Icon name="download" />Download PEtab problem
        </button>
        <button class="button primary" type="button" :disabled="busy" @click="state.view = 'fit'"><Icon name="play" />Fit</button>
        <p v-if="searchSummary" class="search-summary" :class="{ none: rowMatches + overviewMatches === 0 }" aria-live="polite">
          {{ searchSummary }}
        </p>
      </div>
    </header>

    <div class="body">
      <aside class="overview" aria-label="Overview">
        <div class="card facts-card">
          <dl class="stats">
            <div v-for="[label, value, title] in counts" :key="label" class="stat" :title="title">
              <dt>{{ label }}</dt>
              <dd>{{ value.toLocaleString("en") }}</dd>
            </div>
          </dl>
          <h2 class="section">
            {{ summary.models.length === 1 ? "Model" : `${summary.models.length} models` }}
            <span class="model-ids">
              <template v-for="(model, m) in summary.models" :key="model"><template v-if="m > 0">, </template><code><template v-for="(part, q) in mark(model)" :key="q"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></code></template>
            </span>
          </h2>
          <ul class="sizes">
            <li v-for="[label, value] in modelSize" :key="label"><b>{{ value.toLocaleString("en") }}</b> {{ label }}</li>
          </ul>
          <a v-if="summary.networks?.length" class="sciml-guide" :href="`${DOCUMENTATION_URL}opening/#petab-sciml`"
            target="_blank" rel="noopener noreferrer" aria-label="PEtab SciML guide">
            <SciMLLogo />
          </a>
          <section v-for="network in summary.networks" :key="network.id" class="network">
            <h2 class="section">SciML network <code>{{ network.id }}</code></h2>
            <dl class="meta">
              <div><dt>Used in</dt><dd>{{ networkUse[network.pattern] ?? network.pattern }}</dd></div>
              <div><dt>Inputs</dt><dd><code>{{ network.inputs.join(", ") }}</code></dd></div>
              <div><dt>Layers</dt><dd>{{ network.layers.join(" → ") }}</dd></div>
              <div><dt>Outputs</dt><dd><code>{{ network.outputs.join(", ") }}</code></dd></div>
              <div><dt>Params</dt><dd>{{ network.estimated.toLocaleString("en") }} of {{ network.parameters.toLocaleString("en") }} estimated</dd></div>
            </dl>
          </section>
          <dl class="meta">
            <div>
              <dt>Format</dt>
              <dd class="formats">
                <div v-for="{ id, location, format } in modelFiles" :key="id" class="model-file">
                  <code>{{ location }}</code>
                  <a :href="format === 'CellML' ? 'https://www.cellml.org/' : 'https://www.sbml.org/'" target="_blank" rel="noopener noreferrer">
                    <ModelFormat :format="format" />
                  </a>
                </div>
                <span v-if="summary.conversions?.length">
                  CellML converted to SBML by <a href="https://github.com/matthiaskoenig/sbml2cellml" target="_blank" rel="noopener noreferrer">sbml2cellml</a>
                </span>
              </dd>
            </div>
            <div v-if="license">
              <dt>License</dt>
              <dd>
                <a v-if="license.href" :href="license.href" target="_blank" rel="noopener noreferrer">{{ license.label }}</a>
                <details v-else-if="license.text" class="license">
                  <summary>{{ license.label }}</summary>
                  <MarkdownText :blocks="markdown(license.text)" />
                </details>
                <span v-else>{{ license.label }}</span>
              </dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>
                <a v-if="source.href" :href="source.href" target="_blank" rel="noopener noreferrer">{{ source.label }}</a>
                <span v-else>{{ source.label }}</span>
              </dd>
            </div>
            <div>
              <dt>YAML</dt>
              <dd>
                <details class="yaml">
                  <summary>{{ problem.yaml }}</summary>
                  <pre>{{ problem.yamlText }}</pre>
                </details>
              </dd>
            </div>
            <div>
              <dt>Engine</dt>
              <dd>{{ summary.simulations.toLocaleString("en") }} {{ summary.simulations === 1 ? "simulation" : "simulations" }} per evaluation,
                on {{ problem.workers }} {{ problem.workers === 1 ? "worker" : "workers" }}</dd>
            </div>
          </dl>
        </div>
        <div v-if="problem.fallback" class="alert warn">
          <Icon name="alert" />
          <p class="alert-message">{{ problem.fallback }}</p>
        </div>
        <div v-if="blocks.length > 0 || notes.length > 0" class="card about">
          <div v-if="blocks.length > 0" class="about-body" :class="{ folded }">
            <MarkdownText v-if="shownBlocks.length > 0" :blocks="shownBlocks" :words="words" />
            <p v-else class="card-note">No passage of the overview matches.</p>
          </div>
          <button v-if="long && words.length === 0" class="button small quiet unfold" type="button" @click="unfolded = !unfolded">
            {{ unfolded ? "Show less" : "Show the whole README" }}
          </button>
          <dl v-if="notes.length > 0" class="notes">
            <div v-for="[label, text] in notes" :key="label">
              <dt>{{ label }}</dt>
              <dd><template v-for="(part, q) in mark(text)" :key="q"><mark v-if="part.match">{{ part.text }}</mark><template v-else>{{ part.text }}</template></template></dd>
            </div>
          </dl>
        </div>
      </aside>

      <section class="tables" aria-label="Tables">
        <ProblemTables :key="problem.title + problem.yaml" :words="words" :found="found" @navigate="query = ''" />
      </section>
    </div>
  </article>
</template>

<style scoped>
.page {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  min-width: 0;
}

/* the title of the problem with its search and its fit on the same row */
.head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem 1.5rem;
}

.head-text {
  display: grid;
  gap: 0.15rem;
  min-width: 0;
}

.title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem 0.6rem;
  min-width: 0;
}

.title h1 {
  margin: 0;
  font-size: 1.375rem;
  line-height: 1.3;
  font-weight: 650;
  letter-spacing: -0.01em;
  overflow-wrap: anywhere;
}

.byline {
  display: flex;
  flex-wrap: wrap;
  gap: 0.15rem 0.9rem;
  margin: 0;
  color: var(--muted);
  font-size: 0.875rem;
}

.byline a {
  font-family: var(--mono);
  font-size: 0.82rem;
  overflow-wrap: anywhere;
}

.head-tools {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 0.5rem;
  flex: 0 0 39rem;
  min-width: 0;
}

.search {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 0;
}

.search > .icon {
  position: absolute;
  left: 0.7rem;
  color: var(--faint);
  pointer-events: none;
}

.search .input {
  width: 100%;
  padding-left: 2.2rem;
  padding-right: 2.4rem;
}

.search .input::-webkit-search-cancel-button {
  display: none;
}

.hint,
.clear {
  position: absolute;
  right: 0.55rem;
}

.hint {
  padding: 0 0.4rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-small);
  color: var(--faint);
  font: 0.75rem/1.4 var(--mono);
}

.clear {
  display: inline-flex;
  padding: 0.25rem;
  border: 0;
  border-radius: var(--radius-small);
  background: none;
  color: var(--muted);
  cursor: pointer;
}

.clear:hover {
  background: var(--hover);
  color: var(--text);
}

/* what the search found, under the field */
.search-summary {
  grid-column: 1 / -1;
  margin: 0;
  color: var(--muted);
  font-size: 0.8rem;
}

.search-summary.none {
  color: var(--warn);
}

/* the overview in a column at the left, the tables in the rest of the page */
.body {
  display: grid;
  grid-template-columns: minmax(20rem, 26rem) minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}

/* the overview ends with the tables above the footer, as high as the window leaves it below the
   header, the tabs and the title (DataTable.vue), and scrolls itself where it is higher */
.overview {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
  max-height: max(20rem, calc(100vh - 12.5rem - var(--footer-height, 0px)));
  overflow-y: auto;
  scrollbar-width: thin;
}

.about {
  display: grid;
  min-width: 0;
}

.about-body {
  padding: 0.75rem 0.9rem;
  min-width: 0;
  font-size: 0.9rem;
}

.about-body.folded {
  max-height: 18rem;
  overflow: hidden;
  -webkit-mask-image: linear-gradient(to bottom, #000 70%, transparent);
  mask-image: linear-gradient(to bottom, #000 70%, transparent);
}

.about-body .card-note {
  margin: 0;
}

.button.quiet.unfold {
  justify-self: start;
  margin: -0.3rem 0 0.5rem 0.3rem;
  color: var(--text);
}

.notes {
  display: grid;
  gap: 0.3rem;
  margin: 0;
  padding: 0.6rem 0.9rem 0.7rem;
  border-top: 1px solid var(--border);
  font-size: 0.84rem;
}

.notes:first-child {
  border-top: 0;
}

.notes > div {
  display: grid;
  grid-template-columns: 4.5rem minmax(0, 1fr);
  gap: 0.6rem;
}

.notes dt {
  color: var(--muted);
}

.notes dd {
  margin: 0;
  overflow-wrap: anywhere;
}

.facts-card {
  display: grid;
  gap: 0.5rem;
  padding: 0.75rem 0.9rem 0.85rem;
}

.facts-card h2.section {
  margin: 0.15rem 0 0;
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  min-width: 0;
}

.sciml-guide {
  justify-self: start;
  margin-top: 0.5rem;
}

.network {
  min-width: 0;
}

.network h2 {
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}

.network h2 code {
  letter-spacing: normal;
  text-transform: none;
}

.model-ids {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

.model-ids code {
  font-size: 0.8rem;
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.4rem;
  margin: 0;
}

.sizes {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.sizes li {
  padding: 0.1rem 0.5rem;
  border-radius: var(--radius-small);
  background: var(--surface);
  color: var(--muted);
  font-size: 0.8rem;
}

.sizes b {
  color: var(--text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.stat {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
  padding: 0.35rem 0.55rem;
  border-radius: var(--radius-small);
  background: var(--surface);
}

/* the labels are short enough for a tile at every width; a long one breaks, never cut */
.stat dt {
  font-size: 0.72rem;
  line-height: 1.3;
  overflow-wrap: anywhere;
  color: var(--muted);
}

.stat dd {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  line-height: 1.3;
}

.meta {
  display: grid;
  gap: 0.35rem;
  margin: 0.25rem 0 0;
  padding-top: 0.6rem;
  border-top: 1px solid var(--border);
  font-size: 0.84rem;
}

.meta > div {
  display: grid;
  grid-template-columns: 4.5rem minmax(0, 1fr);
  gap: 0.6rem;
}

.formats {
  gap: 0.35rem;
}

.model-file {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.model-file a {
  flex: none;
}

.meta dt {
  color: var(--muted);
}

.meta dd {
  display: grid;
  margin: 0;
  min-width: 0;
  overflow-wrap: anywhere;
}

.meta details summary {
  cursor: pointer;
  color: var(--link);
  text-decoration: underline;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}

.meta details[open] summary {
  margin-bottom: 0.4rem;
}

.yaml summary {
  font-family: var(--mono);
  font-size: 0.82rem;
}

.yaml pre {
  margin: 0;
  max-height: 16rem;
  overflow: auto;
  padding: 0.5rem 0.6rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-small);
  background: var(--surface);
  font: 0.76rem/1.5 var(--mono);
}

.license :deep(.markdown) {
  gap: 0.4rem;
  font-size: 0.8rem;
  line-height: 1.5;
}

.license :deep(h2) {
  display: none;
}

.tables {
  min-width: 0;
}

/* a narrower window stacks the overview above the tables */
@media (max-width: 1000px) {
  .body {
    grid-template-columns: minmax(0, 1fr);
  }

  .overview {
    max-height: none;
    overflow: visible;
  }

  .stats {
    grid-template-columns: repeat(6, minmax(0, 1fr));
  }

  .head {
    flex-direction: column;
    align-items: stretch;
  }

  .head-tools {
    flex-basis: auto;
  }
}

@media (max-width: 760px) {
  .title h1 {
    font-size: 1.2rem;
  }

  .stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media (max-width: 600px) {
  .head-tools {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .search {
    grid-column: 1 / -1;
  }

  .hint {
    display: none;
  }
}
</style>
