// @vitest-environment jsdom
// The documentation of the dashboard, published under docs/ of its site, is linked from the pinned
// footer, in a new tab; the header links it and the PEtab standard.

import { createApp, h, nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";

import AppFooter from "../src/components/AppFooter.vue";
import { DOCUMENTATION_URL, PETAB_URL } from "../src/docs.js";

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
  it("is the documentation of the dashboard under docs/ of its site, beside the PEtab standard", () => {
    expect(DOCUMENTATION_URL).toBe("https://matthiaskoenig.github.io/petab/docs/");
    expect(PETAB_URL).toBe("https://petab.readthedocs.io/en/latest/");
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
    expect(text).toContain("PEtab · Documentation · GitHub (MIT)");
    expect(text).toMatch(/built with sbmlsim-core \d+\.\d+\.\d+ · © 2026 Matthias König · livermetabolism\.com/);
  });
});
