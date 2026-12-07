import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Animated, PanResponder, StyleSheet, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";

export type ToastType = "success" | "error" | "info";

type ToastContextValue = {
  show: (message: string, type?: ToastType) => void;
};

const ToastContext = createContext<ToastContextValue>({ show: () => {} });

export const useToast = () => useContext(ToastContext);

type ToastState = { message: string; type: ToastType };

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const insets = useSafeAreaInsets();

  const [toast, setToast] = useState<ToastState | null>(null);
  const [opacity] = useState(() => new Animated.Value(0));
  const [translateY] = useState(() => new Animated.Value(-20));
  const [swipeY] = useState(() => new Animated.Value(0));
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    },
    []
  );

  const hide = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: -20,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setToast(null);
      swipeY.setValue(0);
    });
  }, [opacity, translateY, swipeY]);

  const show = useCallback(
    (message: string, type: ToastType = "info") => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
      setToast({ message, type });
      opacity.setValue(0);
      translateY.setValue(-20);
      swipeY.setValue(0);
      Animated.parallel([
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start();
      hideTimer.current = setTimeout(hide, 2000);
    },
    [opacity, translateY, swipeY, hide]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, g) =>
          g.dy < -5 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => {
          if (g.dy < 0) swipeY.setValue(g.dy);
        },
        onPanResponderRelease: (_, g) => {
          if (g.dy < -40) {
            hide();
          } else {
            Animated.spring(swipeY, {
              toValue: 0,
              useNativeDriver: true,
              tension: 200,
              friction: 15,
            }).start();
          }
        },
      }),
    [swipeY, hide]
  );

  const value = useMemo(() => ({ show }), [show]);

  const bg =
    toast?.type === "success"
      ? colors.ice
      : toast?.type === "error"
        ? colors.expense
        : colors.surfaceLight;

  const textColor =
    toast?.type === "success" || toast?.type === "error"
      ? colors.onAccent
      : colors.textPrimary;

  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <Animated.View
          {...panResponder.panHandlers}
          style={[
            styles.container,
            {
              top: insets.top + 8,
              opacity,
              transform: [{ translateY: Animated.add(translateY, swipeY) }],
              backgroundColor: bg,
            },
          ]}
        >
          <Text style={[styles.text, { color: textColor }]} numberOfLines={2}>
            {toast.message}
          </Text>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export function humanError(e: unknown, fallback: string): string {
  if (__DEV__) {
    const raw = e instanceof Error ? e.message : String(e);
    return `${fallback}: ${raw.replace(/^Error:\s*/i, "")}`;
  }
  return fallback;
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: {
      position: "absolute",
      left: 16,
      right: 16,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: radius.m,
      shadowColor: "#000",
      shadowOpacity: 0.15,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 4 },
      elevation: 6,
      zIndex: 9999,
    },
    text: {
      ...typeStyles.body,
      fontWeight: "600",
      textAlign: "center",
    },
  });
