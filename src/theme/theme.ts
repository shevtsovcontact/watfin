import { createContext, useContext } from "react";

// без `as const`: иначе lightColors с другим background не совместится по типу
export const colors = {
  background: "#1B1C22",
  surface: "#2A2B33",
  surfaceLight: "#33354F",
  border: "#3D3F4A",

  textPrimary: "#F2F4F8",
  textSecondary: "#9CA3B5",
  textMuted: "#5C6270",

  ice: "#61EBFF",
  iceSoft: "#A6FBF8",
  iceDeep: "#3193C8",
  gold: "#D39F3B",
  goldBright: "#FFE26D",
  goldDeep: "#975F0F",

  income: "#61EBFF",
  expense: "#E86A5E",

  // текст/иконки на акцентных фонах (золото, лёд, коралл) — всегда тёмный
  onAccent: "#1B1C22",
};

export type ThemeColors = typeof colors;

export const lightColors: ThemeColors = {
  ...colors,
  background: "#F4F6F9",
  surface: "#FFFFFF",
  surfaceLight: "#E9EDF3",
  border: "#DDE2EA",
  textPrimary: "#22242C",
  textSecondary: "#5C6270",
  textMuted: "#8A8F9C",
  ice: "#1BA7C9",
  income: "#0E8CA8",
  gold: "#B8831F",
  // onAccent остаётся "#1B1C22"
};

export const spacing = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;
export const radius = { s: 8, m: 14, l: 22, pill: 999 } as const;
export const DEFAULT_CURRENCY = "Б";
export const DEFAULT_CURRENCY_CODE = "BYN";
export const CURRENCY_OPTIONS = ["Б", "₽", "$", "€", "₸", "₴", "£", "¥"];

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedMode = "dark" | "light";

export const ThemeContext = createContext<{
  mode: ThemeMode;
  resolvedMode: ResolvedMode;
  colors: ThemeColors;
  setMode: (m: ThemeMode) => void;
  currency: string; // символ для отображения (легаси-поле, работает как раньше)
  setCurrency: (c: string) => void;
  currencyCode: string; // v11: код ISO (BYN, USD...) — для конвертаций
  setCurrencyCode: (c: string) => void;
}>({
  mode: "system",
  resolvedMode: "dark",
  colors,
  setMode: () => {},
  currency: DEFAULT_CURRENCY,
  setCurrency: () => {},
  currencyCode: DEFAULT_CURRENCY_CODE,
  setCurrencyCode: () => {},
});

export const useTheme = () => useContext(ThemeContext);
