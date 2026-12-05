import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { CategoryStat, TxType } from "../db/transactions";

const SIZE = 180;
const STROKE = 22;
const R = (SIZE - STROKE) / 2;
const C = 2 * Math.PI * R;

const FALLBACK_COLORS = [
  "#3B82F6",
  "#8B5CF6",
  "#EC4899",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#22C55E",
  "#64748B",
];

const MAX_SLICES = 5;

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default function CategoryDonut({
  stats,
  type,
  hideTitle = false,
}: {
  stats: CategoryStat[];
  type: TxType;
  hideTitle?: boolean;
}) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const total = useMemo(
    () => stats.reduce((acc, s) => acc + s.total, 0),
    [stats]
  );

  const slices = useMemo(() => {
    if (total <= 0) return [];
    const sorted = [...stats].sort((a, b) => b.total - a.total);
    const top = sorted.slice(0, MAX_SLICES);
    const rest = sorted.slice(MAX_SLICES);
    const base = top.map((s, i) => ({
      key: String(s.categoryId ?? `none-${i}`),
      label: s.categoryName ?? "Без категории",
      emoji: s.categoryEmoji,
      value: s.total,
      color: s.categoryColor ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length],
    }));
    if (rest.length > 0) {
      base.push({
        key: "__other__",
        label: "Другое",
        emoji: "…",
        value: rest.reduce((acc, s) => acc + s.total, 0),
        color: colors.textMuted,
      });
    }
    // precompute dasharray/dashoffset, чтобы не мутировать в JSX
    let acc = 0;
    return base.map((s) => {
      const len = (s.value / total) * C;
      const dashOffset = -acc;
      acc += len;
      return { ...s, len, dashOffset };
    });
  }, [stats, total, colors.textMuted]);

  if (total <= 0) {
    return (
      <View style={styles.card}>
        {!hideTitle && <Text style={styles.title}>По категориям</Text>}
        <View style={styles.emptyWrap}>
          <View style={styles.emptyIcon}>
            <Ionicons
              name="pie-chart-outline"
              size={32}
              color={colors.textMuted}
            />
          </View>
          <Text style={styles.emptyTitle}>
            {type === "expense" ? "Расходов нет" : "Доходов нет"}
          </Text>
          <Text style={styles.emptyHint}>
            Добавь операции, чтобы увидеть распределение по категориям
          </Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      {!hideTitle && <Text style={styles.title}>По категориям</Text>}
      <View style={styles.row}>
        <View style={styles.donutWrap}>
          <View style={{ transform: [{ rotate: "-90deg" }] }}>
            <Svg width={SIZE} height={SIZE}>
              <Circle
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={R}
                stroke={colors.surfaceLight}
                strokeWidth={STROKE}
                fill="none"
              />
              {slices.map((s) => (
                <Circle
                  key={s.key}
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  stroke={s.color}
                  strokeWidth={STROKE}
                  fill="none"
                  strokeDasharray={`${s.len} ${C - s.len}`}
                  strokeDashoffset={s.dashOffset}
                />
              ))}
            </Svg>
          </View>
          <View style={styles.center} pointerEvents="none">
            <Text style={styles.centerLabel}>
              {type === "expense" ? "Расход" : "Доход"}
            </Text>
            <Text style={styles.centerValue} numberOfLines={1}>
              {fmt(total)} {currency}
            </Text>
          </View>
        </View>

        <View style={styles.legend}>
          {slices.map((s) => (
            <View key={s.key} style={styles.legendItem}>
              <View style={[styles.dot, { backgroundColor: s.color }]} />
              <Text style={styles.legendName} numberOfLines={1}>
                {s.emoji ? `${s.emoji} ` : ""}
                {s.label}
              </Text>
              <Text style={styles.legendPct}>
                {((s.value / total) * 100).toFixed(0)}%
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      gap: 12,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },
    row: { flexDirection: "row", alignItems: "center", gap: 12 },
    donutWrap: { width: SIZE, height: SIZE, justifyContent: "center" },
    center: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: "center",
      justifyContent: "center",
    },
    centerLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginBottom: 2,
    },
    centerValue: {
      ...typeStyles.amount,
      color: colors.textPrimary,
      fontWeight: "700",
    },
    legend: { flex: 1, gap: 6 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    legendName: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      flex: 1,
    },
    legendPct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontVariant: ["tabular-nums"],
    },
    emptyWrap: {
      alignItems: "center",
      paddingVertical: 20,
      gap: 6,
    },
    emptyIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 6,
    },
    emptyTitle: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    emptyHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
      paddingHorizontal: 16,
    },
  });
