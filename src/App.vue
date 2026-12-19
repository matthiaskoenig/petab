<script setup>
// The shell of the dashboard: the header with the open problem, the tabs of its views, the
// error of the last action, and the views. The query of the page links to an example or a
// problem of the benchmark collection (`?example=<id>`, `?benchmark=<id>`), which it opens.
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from "vue";

import petabLogo from "../docs/images/PEtab.png";
import AppFooter from "./components/AppFooter.vue";
import FitView from "./components/FitView.vue";
import Icon from "./components/Icon.vue";
import IdentifiabilityView from "./components/IdentifiabilityView.vue";
import LandingView from "./components/LandingView.vue";
import ProblemPage from "./components/ProblemPage.vue";
import ResultsView from "./components/ResultsView.vue";
import SciMLLogo from "./components/SciMLLogo.vue";
import SensitivityView from "./components/SensitivityView.vue";
import { DOCUMENTATION_URL, PETAB_SCIML_URL, PETAB_URL } from "./docs.js";
import { Engine } from "./engine.js";
import { createStore, linkedProblem, problemLink, VIEWS } from "./store.js";

const store = createStore({ engine: new Engine(), cores: navigator.hardwareConcurrency || 4, base: import.meta.env.BASE_URL });
provide("store", store);
const { state } = store;

const embedded = window.self !== window.top;
const fullscreen = ref(false);

const enabled = computed(() => ({
  problem: true,
  fit: Boolean(state.problem),
  results: Boolean(state.result),
  identifiability: Boolean(state.problem),
  sensitivity: Boolean(state.problem),
}));

/** The view whose work runs: its tab shows a spinner. */
const RUNS = { fitting: "fit", fisher: "identifiability", profile: "identifiability", sensitivity: "sensitivity" };

const chips = computed(() => {
  const summary = state.problem?.summary;
  if (!summary) return [];
  return [
    [summary.models.length, summary.models.length === 1 ? "model" : "models"],
    [summary.measurements, "measurements"],
    [summary.simulations, summary.simulations === 1 ? "simulation" : "simulations"],
    [summary.parameters.length, "estimated"],
  ];
});

/** The query of the link to the open problem, which the address of the page carries. */
const link = computed(() => problemLink(state.problem));
watch(link, (query) => {
  const url = new URL(window.location.href);
  url.search = query;
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
});

/** The page which opens a problem shows, the one of the open problem otherwise. */
const landing = computed(() => state.view === "open" || (state.view === "problem" && !state.problem));

/** The tabs of the views, which a page without an open problem has no use for. */
const tabbed = computed(() => Boolean(state.problem));

/** The width of the page, which the header, the tabs, the content and the footer share: a narrow
 * column to open a problem, and one wide container for every view of an open problem, so their
 * edges line up from tab to tab. */
const width = computed(() => (landing.value ? "narrow" : "wide"));

// the tab of the view shown is in sight, also where the tabs scroll on a narrow screen
watch(
  () => state.view,
  async (view) => {
    await nextTick();
    document.getElementById(`tab-${view}`)?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  },
);

function show(view) {
  if (enabled.value[view]) state.view = view;
}

function onKey(event, k) {
  const keys = VIEWS.filter(({ key }) => enabled.value[key]).map(({ key }) => key);
  const at = keys.indexOf(VIEWS[k].key);
  if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
  const next = keys[(at + (event.key === "ArrowRight" ? 1 : keys.length - 1)) % keys.length];
  show(next);
  document.getElementById(`tab-${next}`)?.focus();
}

async function toggleFullscreen() {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen?.();
}

const onFullscreen = () => (fullscreen.value = Boolean(document.fullscreenElement));
onMounted(() => {
  document.addEventListener("fullscreenchange", onFullscreen);
  const linked = linkedProblem(window.location.search);
  if (linked) store.openLinked(linked);
});
onBeforeUnmount(() => document.removeEventListener("fullscreenchange", onFullscreen));
</script>

<template>
  <div class="shell" :class="[`width-${width}`, { embedded }]">
    <header class="top" :class="{ ruled: !tabbed }">
      <div class="top-inner">
        <a class="brand" href="./" aria-label="PEtab landing page">
          <img class="petab-logo" :src="petabLogo" alt="PEtab" width="102" height="32" />
        </a>
        <a class="sciml-guide" :href="`${DOCUMENTATION_URL}opening/#petab-sciml`" target="_blank" rel="noopener noreferrer"
          title="PEtab SciML guide (a new tab)" aria-label="PEtab SciML guide">
          <SciMLLogo />
        </a>
        <!-- the open problem as context on the other views; the page of the problem has its title
             and its counts itself -->
        <div v-if="state.problem && state.view !== 'problem'" class="current" :title="state.problem.title">
          <span class="current-title">{{ state.problem.title }}</span>
          <span class="chips">
            <span v-for="[value, label] in chips" :key="label" class="chip"><b>{{ value.toLocaleString("en") }}</b> {{ label }}</span>
          </span>
        </div>
        <div class="top-actions">
          <a class="top-link" :href="DOCUMENTATION_URL" target="_blank" rel="noopener" title="The documentation of the dashboard (a new tab)"
            aria-label="Documentation" data-testid="documentation">
            <Icon name="book" /><span class="hide-narrow">Documentation</span>
          </a>
          <a class="top-link standard" :href="PETAB_URL" target="_blank" rel="noopener" title="The PEtab standard (a new tab)"
            aria-label="The PEtab standard" data-testid="petab-standard">
            <Icon name="external" /><span>PEtab<span class="standard-suffix"> standard</span></span>
          </a>
          <a class="top-link standard" :href="PETAB_SCIML_URL" target="_blank" rel="noopener" title="The PEtab SciML standard (a new tab)"
            aria-label="The PEtab SciML standard" data-testid="petab-sciml-standard">
            <Icon name="external" /><span>PEtab SciML<span class="standard-suffix"> standard</span></span>
          </a>
          <a v-if="embedded" class="top-link" :href="`./${link}`" target="_blank" rel="noopener" title="Open in a new tab">
            <Icon name="external" /><span class="hide-narrow">New tab</span>
          </a>
          <button v-if="embedded" class="top-link" type="button" :title="fullscreen ? 'Leave full screen' : 'Full screen'"
            @click="toggleFullscreen">
            <Icon :name="fullscreen ? 'collapse' : 'expand'" /><span class="hide-narrow">{{ fullscreen ? "Exit" : "Full screen" }}</span>
          </button>
        </div>
      </div>
    </header>

    <nav v-if="tabbed" class="tabs" role="tablist" aria-label="Views">
      <div class="tabs-inner">
        <button v-for="(view, k) in VIEWS" :id="`tab-${view.key}`" :key="view.key" class="tab" type="button" role="tab"
          :aria-selected="state.view === view.key" :tabindex="state.view === view.key || (landing && view.key === 'problem') ? 0 : -1"
          :disabled="!enabled[view.key]" @click="show(view.key)" @keydown="onKey($event, k)">
          {{ view.label }}
          <span v-if="RUNS[state.busy] === view.key" class="spinner tab-spinner"><span class="sr-only">running</span></span>
        </button>
      </div>
    </nav>

    <main class="main" :class="{ landing }" :role="landing ? undefined : 'tabpanel'"
      :aria-labelledby="landing ? undefined : `tab-${state.view}`" :aria-label="landing ? 'Open a problem' : undefined">
      <div v-if="state.error" class="alert" role="alert">
        <Icon name="alert" />
        <div>
          <p class="alert-title">{{ state.error.title }}</p>
          <p class="alert-message">{{ state.error.message }}</p>
        </div>
        <button class="button quiet small" type="button" aria-label="Dismiss" @click="store.dismissError()">
          <Icon name="close" />
        </button>
      </div>
      <LandingView v-if="landing" />
      <ProblemPage v-else-if="state.view === 'problem'" :key="state.problem.title + state.problem.yaml" />
      <FitView v-else-if="state.view === 'fit' && state.problem" />
      <ResultsView v-else-if="state.view === 'results' && state.result" />
      <IdentifiabilityView v-else-if="state.view === 'identifiability' && state.problem && state.analysisSettings" />
      <SensitivityView v-else-if="state.view === 'sensitivity' && state.problem && state.analysisSettings" />
    </main>
    <AppFooter />
  </div>
</template>

<style scoped>
.shell {
  /* the height of the tabs, under which the search of a problem stays */
  --tabs-height: calc(2.75rem + 1px);
  /* the width of the page with its padding, which the header, the tabs, the content and the
     footer share: every view of a problem in one container, wide for the tables and the plots
     and bounded on a very large screen */
  --page-max: 1600px;
  --page-pad: 1.5rem;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.shell.width-narrow {
  --page-max: calc(64rem + 2 * var(--page-pad));
}

/* the bar of the header and the tabs: on the surface, apart from the canvas of the content, and
   closed by a hairline with a soft shadow under it */
.top {
  background: var(--raised);
  color: var(--text);
}

.top.ruled,
.tabs {
  border-bottom: 1px solid var(--border);
  box-shadow: 0 1px 3px color-mix(in srgb, var(--brand-ink) 7%, transparent);
}

.top-inner {
  display: flex;
  align-items: center;
  gap: 0.75rem 1.25rem;
  max-width: var(--page-max);
  min-height: 56px;
  margin: 0 auto;
  padding: 12px var(--page-pad);
}

.brand,
.sciml-guide {
  flex: none;
}

.petab-logo {
  display: block;
}

:root[data-theme="dark"] .petab-logo {
  filter: brightness(1.5) contrast(0.85);
}

.current {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  padding-left: 1.25rem;
  border-left: 1px solid var(--border);
}

.current-title {
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 4rem;
}

/* the chips which do not fit beside the title wrap into a second row, which is hidden, so no
   chip is cut through */
.chips {
  display: flex;
  gap: 0.4rem;
  flex-wrap: wrap;
  /* one chip high: its font size, line height and padding */
  height: calc(0.78rem * 1.5 + 0.1rem);
  overflow: hidden;
}

.chip {
  padding: 0.05rem 0.5rem;
  line-height: 1.5;
  border-radius: var(--radius-small);
  background: var(--surface-strong);
  color: var(--muted);
  font-size: 0.78rem;
  white-space: nowrap;
}

.chip b {
  color: var(--text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

/* the text of the last link ends where the content below does */
.top-actions {
  display: flex;
  align-items: center;
  gap: 0.25rem;
  margin-left: auto;
  margin-right: -0.5rem;
  flex: none;
}

/* the links and actions of the header: quiet text with an icon, ink on hover */
.top-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.375rem 0.5rem;
  border: 0;
  border-radius: var(--radius-small);
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 0.875rem;
  line-height: 1.25rem;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}

.top-link:hover:not(:disabled) {
  color: var(--text);
  background: var(--hover);
}

.top-link:disabled {
  opacity: 0.5;
  cursor: default;
}

.top-link[aria-pressed="true"] {
  color: var(--text);
  background: var(--selected);
}

.tabs {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--raised);
}

.tabs-inner {
  display: flex;
  gap: 0.25rem;
  max-width: var(--page-max);
  margin: 0 auto;
  /* the first tab's label lines up with the mark above it */
  padding: 0 calc(var(--page-pad) - 0.9rem);
  overflow-x: auto;
  scrollbar-width: none;
}

.tab {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  height: 2.75rem;
  padding: 0 0.9rem;
  border: 0;
  background: none;
  color: var(--muted);
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.tab::after {
  content: "";
  position: absolute;
  left: 0.6rem;
  right: 0.6rem;
  bottom: -1px;
  height: 2px;
  background: transparent;
}

.tab:hover:not(:disabled) {
  color: var(--text);
}

/* the selected tab: ink, marked by a vermilion line */
.tab[aria-selected="true"] {
  color: var(--text);
}

.tab[aria-selected="true"]::after {
  background: var(--accent);
}

.tab:disabled {
  color: var(--faint);
  opacity: 0.6;
  cursor: default;
}

.tab-spinner {
  width: 0.8rem;
  height: 0.8rem;
}


.main {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  align-content: start;
  width: 100%;
  max-width: var(--page-max);
  margin: 0 auto;
  padding: 1rem var(--page-pad) 2rem;
  flex: 1;
}

/* the page which opens a problem breathes below the header */
.main.landing {
  padding-block: 3.5rem 4rem;
}

/* Keep the standards distinguishable when the full link labels no longer fit. */
@media (max-width: 1000px) {
  .standard .icon,
  .standard-suffix,
  .embedded .hide-narrow {
    display: none;
  }
}

@media (max-width: 760px) {
  .shell {
    /* whole pixels, on which the edges of the mark and of the cards fall */
    --page-pad: 12px;
  }

  .top-inner {
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }

  .current {
    order: 3;
    flex-basis: 100%;
    padding-left: 0;
    border-left: 0;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  .chips {
    height: auto;
  }

  .tabs-inner {
    gap: 0;
    padding: 0 calc(var(--page-pad) - 0.65rem);
  }

  .tab {
    padding-inline: 0.65rem;
  }

  .main {
    padding-block: 1rem 2rem;
  }

  .main.landing {
    padding-block: 2rem 2.5rem;
  }

  .top-link {
    padding-inline: 0.375rem;
  }

  .hide-narrow {
    display: none;
  }
}

@media (max-width: 420px) {
  .top-inner {
    column-gap: 0.5rem;
  }

  .brand img,
  .sciml-guide img {
    width: auto;
    height: 24px;
  }

  .top-actions {
    gap: 0;
  }

  .top-link {
    font-size: 0.8125rem;
  }
}
</style>
