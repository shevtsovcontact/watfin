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
import { useColorScheme } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import {
  ThemeContext,
  colors,
  lightColors,
  DEFAULT_CURRENCY,
  DEFAULT_CURRENCY_CODE,
  type ThemeMode,
  type ResolvedMode,
} from "../theme/theme";
import { codeForSymbol, symbolFor } from "../utils/currencies";
import { getSetting, setSetting } from "../db/settings";
import { refreshRatesIfStale } from "../db/rates";
import { ToastProvider } from "../components/Toast";
import { processRecurringRules } from "../db/recurring";
import Onboarding from "../components/Onboarding";
import BiometricGate from "../components/BiometricGate";
import BackupReminder from "../components/BackupReminder";
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <RootLayoutInner />
    </SafeAreaProvider>
  );
}

function RootLayoutInner() {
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
  const [currency, setCurrencyState] = useState<string>(DEFAULT_CURRENCY);
  const [currencyCode, setCurrencyCodeState] = useState<string>(
    DEFAULT_CURRENCY_CODE
  );
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);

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
    if (!settingsLoaded) return;
    refreshRatesIfStale().catch(() => {
      // нет сети — молча, кнопка в настройках остаётся ручным резервом
    });
  }, [settingsLoaded]);

  useEffect(() => {
    Promise.all([
      getSetting("theme_mode"),
      getSetting("currency"),
      getSetting("display_currency"),
      getSetting("onboarded_v1"),
    ])
      .then(([tm, cur, dc, onb]) => {
        if (tm === "light" || tm === "dark" || tm === "system")
          setModeState(tm);
        if (cur) setCurrencyState(cur);
        if (dc) setCurrencyCodeState(dc);
        else if (cur) {
          const c = codeForSymbol(cur);
          if (c) setCurrencyCodeState(c);
        }
        if (onb !== "1") setNeedsOnboarding(true);
      })
      .catch((e) => {
        console.error("Ошибка загрузки настроек:", e);
      })
      .finally(() => {
        setSettingsLoaded(true); // <- Всегда скрываем сплэш
      });
  }, []);

  const resolvedMode: ResolvedMode =
    mode === "system" ? (systemScheme === "light" ? "light" : "dark") : mode;

  const setMode = useCallback((m: ThemeMode) => {
    setModeState(m);
    setSetting("theme_mode", m);
  }, []);

  const setCurrency = useCallback((c: string) => {
    setCurrencyState(c);
    setSetting("currency", c);
  }, []);

  const setCurrencyCode = useCallback((c: string) => {
    setCurrencyCodeState(c);
    const sym = symbolFor(c);
    setCurrencyState(sym); // символ в памяти — экраны обновятся сразу
    setSetting("display_currency", c);
    setSetting("currency", sym);
  }, []);

  const finishOnboarding = useCallback(async () => {
    setNeedsOnboarding(false);
    await setSetting("onboarded_v1", "1");
  }, []);

  const themeValue = useMemo(
    () => ({
      mode,
      resolvedMode,
      colors: resolvedMode === "dark" ? colors : lightColors,
      setMode,
      currency,
      setCurrency,
      currencyCode,
      setCurrencyCode,
    }),
    [
      mode,
      resolvedMode,
      setMode,
      currency,
      setCurrency,
      currencyCode,
      setCurrencyCode,
    ]
  );

  useEffect(() => {
    if ((fontsLoaded || fontError) && settingsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded, fontError, settingsLoaded]);

  if ((!fontsLoaded && !fontError) || !settingsLoaded) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeContext.Provider value={themeValue}>
        <ToastProvider>
          <BackupReminder ready={settingsLoaded} />
          <StatusBar style={resolvedMode === "dark" ? "light" : "dark"} />
          <BiometricGate>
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
                options={{
                  presentation: "formSheet",
                  headerShown: false,
                  sheetAllowedDetents: [0.9],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 24,
                }}
              />
              <Stack.Screen
                name="transfer"
                options={{
                  presentation: "formSheet",
                  headerShown: false,
                  sheetAllowedDetents: [0.9],
                  sheetGrabberVisible: true,
                  sheetCornerRadius: 24,
                }}
              />
              <Stack.Screen name="recurring" options={{ headerShown: false }} />
              <Stack.Screen
                name="settings/categories"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="settings/accounts"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="settings/goals"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="settings/rates"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="settings/tags"
                options={{ headerShown: false }}
              />
              <Stack.Screen
                name="search"
                options={{ presentation: "modal", headerShown: false }}
              />
              <Stack.Screen
                name="yearly"
                options={{ presentation: "modal", headerShown: false }}
              />
            </Stack>
          </BiometricGate>
          {needsOnboarding && <Onboarding onDone={finishOnboarding} />}
        </ToastProvider>
      </ThemeContext.Provider>
    </GestureHandlerRootView>
  );
}
