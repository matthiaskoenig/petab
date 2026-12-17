// The lint of the app, its scripts and its tests: the recommended rules of ESLint and the
// essential ones of Vue.

import js from "@eslint/js";
import vue from "eslint-plugin-vue";
import globals from "globals";

export default [
  { ignores: ["dist/", "public/", "node_modules/", "site/", "pages/"] },
  js.configs.recommended,
  ...vue.configs["flat/essential"],
  {
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: {
        ...globals.browser,
        __PETAB_VERSION__: "readonly",
        __PETAB_COMMIT__: "readonly",
        __SBMLSIM_CORE_VERSION__: "readonly",
        __SBML2CELLML_VERSION__: "readonly",
      },
    },
  },
  {
    // the rest of an object without a key, `const { [key]: _, ...rest } = object`
    rules: { "no-unused-vars": ["error", { varsIgnorePattern: "^_$", ignoreRestSiblings: true }] },
  },
  {
    // the coefficients of AS 241 as published, in more digits than a double holds
    files: ["src/core/analyses.js"],
    rules: { "no-loss-of-precision": "off" },
  },
  {
    // the name of the component of the icons, one word as the element it draws
    files: ["src/components/Icon.vue"],
    rules: { "vue/multi-word-component-names": "off" },
  },
  {
    files: ["src/worker/**"],
    languageOptions: { globals: { ...globals.worker } },
  },
  {
    files: ["scripts/**", "test/**", "*.config.js"],
    languageOptions: { globals: { ...globals.node } },
  },
];
