<script setup>
import cellml from "../assets/brand/cellml.png";
import sbml from "../assets/brand/sbml.ico";

defineProps({ format: { type: String, required: true } });
</script>

<template>
  <img class="model-format" :class="{ cellml: format === 'CellML' }" :src="format === 'CellML' ? cellml : sbml"
    :alt="format" :title="format" width="20" height="20" />
</template>

<style scoped>
.model-format {
  display: block;
  flex: none;
  object-fit: contain;
}

.cellml {
  width: 46px;
  background: white;
  padding: 2px;
  border-radius: 4px;
}
</style>
