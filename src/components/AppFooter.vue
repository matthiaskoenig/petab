<script setup>
// The footer of the dashboard, as on every web app and tool of the lab: what the page is, its
// documentation, where its code is, the engine and converter releases, and whose lab develops it, with a link
// to the website of the lab. It is pinned to the bottom of the window, so the name of the page is always shown:
// the content scrolls above it, and its height, which wraps on a narrow screen, is
// `--footer-height` of the root, which the page keeps clear of it.
import { onBeforeUnmount, onMounted, ref } from "vue";

import { DOCUMENTATION_URL } from "../docs.js";

const REPOSITORY_URL = "https://github.com/matthiaskoenig/petab";
const CORE_URL = "https://github.com/matthiaskoenig/sbmlsim-core";
const CONVERTER_URL = "https://github.com/matthiaskoenig/sbml2cellml";
const DOCS_URL = "https://matthiaskoenig.github.io/sbmlsim-core/";
const LAB_URL = "https://livermetabolism.com";

// The versions and the source revision are fixed at build time.
const dashboardVersion = __PETAB_VERSION__;
const commit = __PETAB_COMMIT__;
const coreVersion = __SBMLSIM_CORE_VERSION__;
const converterVersion = __SBML2CELLML_VERSION__;
const coreRelease = `${CORE_URL}/releases/tag/v${coreVersion}`;
const converterRelease = `${CONVERTER_URL}/releases/tag/${converterVersion}`;

const footer = ref(null);
let observer = null;

onMounted(() => {
  const root = document.documentElement;
  const measure = () => root.style.setProperty("--footer-height", `${footer.value.getBoundingClientRect().height}px`);
  measure();
  observer = new ResizeObserver(measure);
  observer.observe(footer.value);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  document.documentElement.style.removeProperty("--footer-height");
});
</script>

<template>
  <footer ref="footer" class="footer" data-testid="app-footer">
    <div class="footer-inner">
      <span class="dashboard">
        <span class="nowrap">
          <strong>PEtab v{{ dashboardVersion }}</strong> · commit
          <a v-if="commit" :href="`${REPOSITORY_URL}/commit/${commit}`" :title="commit" target="_blank" rel="noopener"><code>{{ commit.slice(0, 7) }}</code></a>
          <span v-else>unavailable</span>
        </span> <span class="nowrap">
          <a :href="DOCUMENTATION_URL" target="_blank" rel="noopener">Documentation</a>
          · <a :href="REPOSITORY_URL" target="_blank" rel="noopener">GitHub</a> (MIT)
        </span>
      </span>
      <span class="footer-part">
        <span class="engine nowrap">
          <span class="wide-only">built with </span><a :href="DOCS_URL" target="_blank" rel="noopener">sbmlsim-core</a> <a :href="coreRelease" target="_blank" rel="noopener">{{ coreVersion }}</a> ·
          <a :href="CONVERTER_URL" target="_blank" rel="noopener">sbml2cellml</a> <a :href="converterRelease" target="_blank" rel="noopener">{{ converterVersion }}</a>
        </span> <span class="nowrap">
          &copy; 2018 - 2026 Matthias König · <a :href="LAB_URL" target="_blank" rel="noopener">livermetabolism.com</a>
        </span>
      </span>
    </div>
  </footer>
</template>

<style scoped>
/* pinned to the bottom of the window across its whole width, above the content which scrolls
   under it (the sticky tabs and table headers, z-index up to 5) and below the dialog of an
   expanded plot, which is in the top layer */
.footer {
  position: sticky;
  bottom: 0;
  z-index: 6;
  width: 100%;
  border-top: 1px solid var(--border);
  background: var(--bg);
  color: var(--muted);
  font-size: 0.78rem;
}
/* as wide as the page above it (`--page-max` and `--page-pad` of the shell) */
.footer-inner {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.125rem 1.5rem;
  max-width: var(--page-max, 1400px);
  margin: 0 auto;
  padding: 0.5rem var(--page-pad, 1.5rem) calc(0.5rem + env(safe-area-inset-bottom, 0px));
}
/* the links: ink-muted with the vermilion underline of every link, ink on hover */
.footer a {
  color: inherit;
  text-decoration-color: var(--accent);
  text-underline-offset: 0.2em;
}
.footer a:hover {
  color: var(--text);
}
.dashboard, .footer-part {
  display: flex;
  flex-wrap: wrap;
  gap: 0.125rem 1rem;
}
.dashboard code {
  font: inherit;
  font-family: var(--mono);
}
.nowrap {
  white-space: nowrap;
}
/* On small phones put the versions together and keep each group intact. */
@media (max-width: 370px) {
  .footer-inner {
    column-gap: 0.75rem;
  }
  .dashboard, .footer-part {
    display: contents;
  }
  .dashboard > :first-child, .engine {
    order: -1;
  }
}
@media (max-width: 480px) {
  .wide-only {
    display: none;
  }
}
@media (max-width: 760px) {
  .footer-inner {
    padding-block: 0.375rem calc(0.375rem + env(safe-area-inset-bottom, 0px));
  }
}
</style>
