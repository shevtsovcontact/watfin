import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { CategoryStat, TxType } from "../db/transactions";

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

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

type Props = {
  stats: CategoryStat[];
  type: TxType;
  compact?: boolean;
  hideTitle?: boolean;
};

export default function CategoryDonut({
  stats,
  type,
  compact = false,
  hideTitle = false,
}: Props) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors, compact), [colors, compact]);
  const hasIncomplete = stats.some((s) => s.incomplete);

  const size = compact ? 130 : 180;
  const stroke = compact ? 14 : 22;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const maxSlices = compact ? 3 : 5;

  const total = useMemo(
    () => stats.reduce((acc, s) => acc + s.total, 0),
    [stats]
  );

  const slices = useMemo(() => {
    if (total <= 0) return [];
    const sorted = [...stats].sort((a, b) => b.total - a.total);
    const top = sorted.slice(0, maxSlices);
    const rest = sorted.slice(maxSlices);
    const base = top.map((s, i) => ({
      key: String(s.categoryId ?? `none-${i}`),
      label: s.categoryName ?? "Без категории",
      emoji: s.categoryEmoji,
      value: s.total,
      color: s.incomplete
        ? colors.textMuted
        : (s.categoryColor ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length]),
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
    let acc = 0;
    return base.map((s) => {
      const len = (s.value / total) * c;
      const dashOffset = -acc;
      acc += len;
      return { ...s, len, dashOffset };
    });
  }, [stats, total, colors.textMuted, c, maxSlices]);

  if (total <= 0) {
    if (compact) return null;
    return (
      <View style={styles.card}>
        <View style={styles.titleRow}>
          {!hideTitle && <Text style={styles.title}>По категориям</Text>}
          {hasIncomplete && (
            <View style={styles.incompleteBadge}>
              <Text style={styles.incompleteText}>≈ нет курсов</Text>
            </View>
          )}
        </View>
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
            Добавь операции, чтобы увидеть распределение
          </Text>
        </View>
      </View>
    );
  }

  const content = (
    <View style={styles.row}>
      <View style={styles.donutWrap}>
        <View style={{ transform: [{ rotate: "-90deg" }] }}>
          <Svg width={size} height={size}>
            <Circle
              cx={size / 2}
              cy={size / 2}
              r={r}
              stroke={colors.surfaceLight}
              strokeWidth={stroke}
              fill="none"
            />
            {slices.map((s) => (
              <Circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={r}
                stroke={s.color}
                strokeWidth={stroke}
                fill="none"
                strokeDasharray={`${s.len} ${c - s.len}`}
                strokeDashoffset={s.dashOffset}
              />
            ))}
          </Svg>
        </View>
        {!compact && (
          <View style={styles.center} pointerEvents="none">
            <Text style={styles.centerLabel}>
              {type === "expense" ? "Расход" : "Доход"}
            </Text>
            <Text style={styles.centerValue} numberOfLines={1}>
              {fmt(total)} {currency}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.legend}>
        {slices.map((s) => (
          <View key={s.key} style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: s.color }]} />
            <Text style={styles.legendName} numberOfLines={1}>
              {s.emoji ? `${s.emoji} ` : ""}
              {s.label}
            </Text>
            {s.color === colors.textMuted && (
              <Text style={styles.legendApprox}>≈</Text>
            )}
            <Text style={styles.legendPct}>
              {((s.value / total) * 100).toFixed(0)}%
            </Text>
          </View>
        ))}
      </View>
    </View>
  );

  if (compact) return content;

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        {!hideTitle && <Text style={styles.title}>По категориям</Text>}
        {hasIncomplete && (
          <View style={styles.incompleteBadge}>
            <Text style={styles.incompleteText}>≈ нет курсов</Text>
          </View>
        )}
      </View>
      {content}
    </View>
  );
}

const makeStyles = (colors: ThemeColors, compact: boolean) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      gap: 12,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    donutWrap: {
      width: compact ? 130 : 180,
      height: compact ? 130 : 180,
      justifyContent: "center",
    },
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
    legend: { flex: 1, gap: compact ? 6 : 8 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    dot: { width: 8, height: 8, borderRadius: 4 },
    legendName: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      flex: 1,
    },
    legendPct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontVariant: ["tabular-nums"],
      fontWeight: "600",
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
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 22,
    },
    incompleteBadge: {
      marginLeft: "auto",
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.gold,
    },
    incompleteText: {
      ...typeStyles.caption,
      fontSize: 10,
      lineHeight: 14,
      color: colors.gold,
      fontWeight: "700",
    },
    legendApprox: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontWeight: "700",
      marginRight: 4,
    },
  });
