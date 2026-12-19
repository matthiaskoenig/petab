<script setup>
import dark from "../../docs/images/petab-sciml-dark.png";
import light from "../../docs/images/petab-sciml-light.png";
import { theme } from "../theme.js";
</script>

<template>
  <img class="sciml-logo" :src="theme === 'dark' ? dark : light" alt="PEtab SciML" width="87" height="32" />
</template>

<style scoped>
.sciml-logo {
  display: block;
  max-width: 100%;
  height: auto;
}
</style>
