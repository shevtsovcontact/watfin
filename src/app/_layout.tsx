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

import {
  ThemeContext,
  colors,
  lightColors,
  type ThemeMode,
} from "../theme/theme";
import { getSetting, setSetting } from "../db/settings";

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

  const [mode, setModeState] = useState<ThemeMode>("dark");
  const [settingsLoaded, setSettingsLoaded] = useState(false);

  useEffect(() => {
    getSetting("theme_mode").then((v) => {
      if (v === "light" || v === "dark") setModeState(v);
      setSettingsLoaded(true);
    });
  }, []);

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    setSetting("theme_mode", m);
  }, []);

  const themeValue = useMemo(
    () => ({
      mode,
      colors: mode === "dark" ? colors : lightColors,
      setMode,
    }),
    [mode, setMode],
  );

  useEffect(() => {
    if ((fontsLoaded || fontError) && settingsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError, settingsLoaded]);

  if ((!fontsLoaded && !fontError) || !settingsLoaded) return null;

  return (
    <ThemeContext.Provider value={themeValue}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} />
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
      </Stack>
    </ThemeContext.Provider>
  );
}
