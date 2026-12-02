// eslint.config.js
const expoConfig = require("eslint-config-expo/flat");

module.exports = [
  ...expoConfig,
  {
    rules: {
      "react-hooks/set-state-in-effect": "error",
    },
  },
  {
    files: ["src/hooks/use-color-scheme.web.ts"],
    rules: {
      // стандартный Expo-паттерн для SSR-гидратации, легитимный setState в эффекте
      "react-hooks/set-state-in-effect": "off",
    },
  },
];
