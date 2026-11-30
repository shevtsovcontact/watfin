// eslint.config.js
const expoConfig = require("eslint-config-expo/flat");
const { defineConfig } = require("eslint/config");

module.exports = defineConfig([
  expoConfig, // defineConfig сам разворачивает вложенные массивы
  {
    rules: {
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);
