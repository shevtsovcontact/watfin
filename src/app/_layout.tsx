import { useCallback, useEffect, useMemo, useState } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  useFonts,
  Unbounded_700Bold,
  Unbounded_500Medium,
} from "@expo-google-fonts/unbounded";
import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
} from "@expo-google-fonts/manrope";
import * as SplashScreen from "expo-splash-screen";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useColorScheme } from "react-native";
import {
  ThemeContext,
  colors,
  lightColors,
  type ThemeMode,
  type ResolvedMode,
} from "../theme/theme";
import { getSetting, setSetting } from "../db/settings";
import { ToastProvider } from "../components/Toast";
import { processRecurringRules } from "../db/recurring";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Unbounded_700Bold,
    Unbounded_500Medium,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });

  const insets = useSafeAreaInsets();

  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    if (!settingsLoaded) return;
    processRecurringRules()
      .then((count) => {
        if (count > 0) {
          console.log(`[recurring] создано транзакций: ${count}`);
        }
      })
      .catch((e) => {
        console.error("[recurring] ошибка обработки правил:", e);
      });
  }, [settingsLoaded]);

  useEffect(() => {
    getSetting("theme_mode").then((v) => {
      if (v === "light" || v === "dark" || v === "system") setModeState(v);
      setSettingsLoaded(true);
    });
  }, []);

  const resolvedMode: ResolvedMode =
    mode === "system" ? (systemScheme === "light" ? "light" : "dark") : mode;

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    setSetting("theme_mode", m);
  }, []);

  const themeValue = useMemo(
    () => ({
      mode,
      resolvedMode,
      colors: resolvedMode === "dark" ? colors : lightColors,
      setMode,
    }),
    [mode, resolvedMode, setMode],
  );

  useEffect(() => {
    if ((fontsLoaded || fontError) && settingsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError, settingsLoaded]);

  if ((!fontsLoaded && !fontError) || !settingsLoaded) return null;

  return (
    <ThemeContext.Provider value={themeValue}>
      <ToastProvider>
        <StatusBar style={resolvedMode === "dark" ? "light" : "dark"} />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: {
              backgroundColor: themeValue.colors.background,
              paddingTop: insets.top + 16,
            },
            headerTintColor: themeValue.colors.textPrimary,
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="edit/[id]"
            options={{ presentation: "modal", headerShown: false }}
          />
          <Stack.Screen name="recurring" options={{ headerShown: false }} />
        </Stack>
      </ToastProvider>
    </ThemeContext.Provider>
  );
}
