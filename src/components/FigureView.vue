<script setup>
// A `figure/1` spec drawn by plot.wasm into the page, interactive (`attachFigure`), at the width
// of its container so its text keeps its size: a new spec updates the figure in place. A figure
// of a fixed `height` is drawn at that height; a plot of the report (`layout`) is laid out for
// its box (`core/layout.js`), built again for the width it is drawn at with its `build`, and an
// `expanded` one fills the height of its container too. The colours of its elements follow the
// theme of the page (`themed`). A figure laid out wider than its box is scaled down to it by
// little, `MOST_SCALE` at most, so its text stays readable; a wider one, and a matrix of discs
// (`isMatrix`), which is laid out for its cells, scroll sideways in it at their size, a fade at
// an edge saying that there is more.
import { nextTick, onBeforeUnmount, onMounted, ref, toRaw, watch } from "vue";

import { isMatrix, sizeFigure, themed } from "../core/layout.js";
import { loadHost, loadRenderer } from "../runtime.js";
import { theme } from "../theme.js";

const props = defineProps({
  spec: { type: Object, default: null },
  build: { type: Function, default: null },
  height: { type: Number, default: 300 },
  layout: { type: Boolean, default: false },
  expanded: { type: Boolean, default: false },
  label: { type: String, default: "figure" },
});

/** The most a figure wider than its box is scaled down to fit it: its text at 80 % of its size. */
const MOST_SCALE = 1.25;

const container = ref(null);
const failure = ref(null);
const loading = ref(true);
/** Whether the figure scrolls sideways, and whether there is more of it left and right. */
const scrolls = ref(false);
const more = ref({ left: false, right: false });
let handle = null;
let box = { width: 0, height: 0 };
let observer = null;
let frame = 0;

function sized(spec, plot) {
  // a plain object: the figure clones what it draws, which a reactive proxy is not
  const raw = themed(toRaw(spec), theme.value);
  const build = props.build && ((width) => themed(props.build(width), theme.value));
  if (props.layout) return sizeFigure(raw, { width: box.width, height: box.height, expanded: props.expanded }, plot, build);
  return { ...raw, width: Math.max(280, Math.round(box.width)), height: props.height };
}

async function draw() {
  if (!props.spec || !container.value || box.width === 0) return;
  try {
    const [core, plot] = await Promise.all([loadHost(), loadRenderer()]);
    if (!container.value || !props.spec) return;
    const spec = sized(props.spec, plot);
    if (handle) handle.update(spec);
    else handle = core.attachFigure(container.value, plot, spec, { select: false });
    const over = spec.width / box.width;
    scrolls.value = props.layout && spec.width > box.width + 1 && (isMatrix(spec) || over > MOST_SCALE);
    // the edges once the figure is drawn and scrolls
    await nextTick();
    requestAnimationFrame(edges);
    failure.value = null;
  } catch (error) {
    failure.value = error.message;
  } finally {
    loading.value = false;
  }
}

/** Where the figure which scrolls has more of it beyond the edges of its box. */
function edges() {
  const element = container.value;
  if (!element || !scrolls.value) {
    more.value = { left: false, right: false };
    return;
  }
  const end = element.scrollWidth - element.clientWidth;
  more.value = { left: element.scrollLeft > 1, right: element.scrollLeft < end - 1 };
}

function schedule() {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
}

onMounted(() => {
  observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    // the height of the container is the one of the figure but in the full window
    if (Math.abs(width - box.width) < 1 && (!props.expanded || Math.abs(height - box.height) < 1)) return;
    box = { width, height };
    schedule();
  });
  observer.observe(container.value);
});

watch([() => props.spec, theme], schedule);

onBeforeUnmount(() => {
  cancelAnimationFrame(frame);
  observer?.disconnect();
  handle?.dispose();
  handle = null;
});
</script>

<template>
  <div class="figure-frame" :class="{ expanded, 'more-left': more.left, 'more-right': more.right }"
    :style="expanded ? undefined : { minHeight: `${layout ? 200 : height}px` }">
    <div ref="container" class="figure" :class="{ scrolls }" role="img" :aria-label="label" :tabindex="scrolls ? 0 : undefined"
      @scroll.passive="edges"></div>
    <div v-if="failure" class="figure-state error">The figure could not be drawn: {{ failure }}</div>
    <div v-else-if="loading && spec" class="figure-state"><span class="spinner"></span>Drawing</div>
  </div>
</template>

<style scoped>
.figure-frame {
  position: relative;
}

.figure-frame.expanded,
.figure-frame.expanded .figure {
  height: 100%;
}

/* a figure of the full window which its panels keep from filling its height starts at its top */
.figure-frame.expanded .figure {
  display: flex;
  flex-direction: column;
  justify-content: flex-start;
}

/* a figure which scrolls sideways: a fade at the edge beyond which there is more of it */
.figure-frame::before,
.figure-frame::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  z-index: 1;
  width: 2.5rem;
  pointer-events: none;
  opacity: 0;
  transition: opacity 0.15s;
}

.figure-frame::before {
  left: 0;
  background: linear-gradient(to right, var(--raised), transparent);
}

.figure-frame::after {
  right: 0;
  background: linear-gradient(to left, var(--raised), transparent);
}

.figure-frame.more-left::before,
.figure-frame.more-right::after {
  opacity: 1;
}

.figure.scrolls {
  overflow-x: auto;
  scrollbar-width: thin;
}

.figure-state {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  color: var(--muted);
}

.figure-state.error {
  color: var(--danger);
  padding: 1rem;
  text-align: center;
}
</style>
