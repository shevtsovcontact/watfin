import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as LocalAuthentication from "expo-local-authentication";
import { Ionicons } from "@expo/vector-icons";
import { AppLifecycle } from "react-native-applifecycle";
import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import { isTempBackground } from "../utils/tempBackground";

export default function BiometricGate({
  children,
}: {
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const [locked, setLocked] = useState(false);
  const [supported, setSupported] = useState(false);

  const tryUnlock = useCallback(async () => {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: "Разблокировать watfin",
      cancelLabel: "Отмена",
    });
    if (res.success) setLocked(false);
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const has = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!alive) return;
      const ok = has && enrolled;
      setSupported(ok);
      if (ok) {
        setLocked(true);
        tryUnlock();
      }
    })();
    const sub = AppLifecycle.addEventListener("change", (s) => {
      // Не блокируем, если уходили в фон ради пикера/камеры/шеринга
      if (s === "active" && supported && !isTempBackground()) {
        setLocked(true);
        tryUnlock();
      }
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [supported, tryUnlock]);

  if (!supported) return <>{children}</>;

  return (
    <View style={{ flex: 1 }}>
      {children}
      {locked && (
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.lock,
            { zIndex: 9999, elevation: 9999 },
          ]}
        >
          <View style={styles.icon}>
            <Ionicons name="lock-closed" size={40} color={colors.gold} />
          </View>
          <Text style={styles.title}>watfin заблокирован</Text>
          <Text style={styles.hint}>Подтверди личность, чтобы продолжить</Text>
          <TouchableOpacity
            style={styles.btn}
            onPress={tryUnlock}
            activeOpacity={0.8}
          >
            <Ionicons name="finger-print" size={20} color={colors.onAccent} />
            <Text style={styles.btnText}>Разблокировать</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    lock: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
      padding: 32,
      gap: 8,
    },
    icon: {
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 12,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },
    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
      marginBottom: 24,
    },
    btn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 24,
      paddingVertical: 14,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
    },
    btnText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
  });
