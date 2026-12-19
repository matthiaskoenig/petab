// @vitest-environment jsdom
// The documentation of the dashboard, published under docs/ of its site, is linked from the pinned
// footer, in a new tab; the header links it and both standards.

import { createApp, h, nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";

import { version } from "../package.json";
import AppFooter from "../src/components/AppFooter.vue";
import { DOCUMENTATION_URL, PETAB_SCIML_URL, PETAB_URL } from "../src/docs.js";

// jsdom lays nothing out: the footer measures no height
globalThis.ResizeObserver = class {
  observe() {}
  disconnect() {}
};

const mounted = [];

afterEach(() => {
  while (mounted.length > 0) mounted.pop().unmount();
  document.body.innerHTML = "";
});

describe("the documentation", () => {
  it("uses the dashboard guide and the official PEtab and PEtab SciML sites", () => {
    expect(DOCUMENTATION_URL).toBe("https://petab.de/docs/");
    expect(PETAB_URL).toBe("https://petab.readthedocs.io/en/latest/");
    expect(PETAB_SCIML_URL).toBe("https://petab-sciml.readthedocs.io/latest/");
  });

  it("is linked from the footer, in a new tab", async () => {
    const element = document.createElement("div");
    document.body.append(element);
    const app = createApp({ render: () => h(AppFooter) });
    app.mount(element);
    mounted.push(app);
    await nextTick();
    const link = [...element.querySelectorAll("a")].find((a) => a.textContent.trim() === "Documentation");
    expect(link.getAttribute("href")).toBe(DOCUMENTATION_URL);
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener");
    // the parts of the footer read as text, the library apart from its release
    const text = element.querySelector("footer").textContent.replace(/\s+/g, " ");
    expect(text).toContain(`PEtab v${version} · commit ${__PETAB_COMMIT__?.slice(0, 7) ?? "unavailable"}`);
    const commit = element.querySelector("a[href*='/commit/']");
    if (__PETAB_COMMIT__) {
      expect(commit.href).toBe(`https://github.com/matthiaskoenig/petab/commit/${__PETAB_COMMIT__}`);
      expect(commit.title).toBe(__PETAB_COMMIT__);
    } else {
      expect(commit).toBeNull();
    }
    expect(text).toContain("Documentation · GitHub (MIT)");
    expect(text).toMatch(/built with sbmlsim-core \d+\.\d+\.\d+ · sbml2cellml \d+\.\d+\.\d+ © 2018 - 2026 Matthias König · livermetabolism\.com/);
    const converter = element.querySelector("a[href*='sbml2cellml/releases/tag/']");
    expect(converter.textContent).toBe(__SBML2CELLML_VERSION__);
    expect(converter.href).toBe(`https://github.com/matthiaskoenig/sbml2cellml/releases/tag/${__SBML2CELLML_VERSION__}`);
  });
});
