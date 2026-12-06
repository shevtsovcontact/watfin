import { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { MonthlyTotal } from "../db/transactions";

const MONTHS_SHORT = [
  "янв",
  "фев",
  "мар",
  "апр",
  "май",
  "июн",
  "июл",
  "авг",
  "сен",
  "окт",
  "ноя",
  "дек",
];

const fmtShort = (n: number) => {
  if (n === 0) return "0";
  if (n >= 1000) return `${(n / 1000).toFixed(1)}к`;
  return n.toLocaleString("ru-RU", { maximumFractionDigits: 0 });
};

export default function MonthlyChart({
  data,
  hideTitle = false,
}: {
  data: MonthlyTotal[];
  hideTitle?: boolean;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [range, setRange] = useState<6 | 12>(6);

  const visible = useMemo(() => data.slice(-range), [data, range]);
  const max = useMemo(
    () => Math.max(1, ...visible.flatMap((d) => [d.income, d.expense])),
    [visible]
  );
  const hasData = visible.some((d) => d.income > 0 || d.expense > 0);
  const hasIncomplete = visible.some((d) => d.incomplete);
  const lastIdx = visible.length - 1;

  const totalIncome = visible.reduce((acc, d) => acc + d.income, 0);
  const totalExpense = visible.reduce((acc, d) => acc + d.expense, 0);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            {!hideTitle && <Text style={styles.title}>Динамика</Text>}
            {hasIncomplete && (
              <View style={styles.incompleteBadge}>
                <Text style={styles.incompleteText}>≈</Text>
              </View>
            )}
          </View>
          <View style={styles.toggle}>
            {([6, 12] as const).map((r) => (
              <TouchableOpacity
                key={r}
                style={[
                  styles.toggleBtn,
                  range === r && styles.toggleBtnActive,
                ]}
                onPress={() => setRange(r)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.toggleText,
                    range === r && styles.toggleTextActive,
                  ]}
                >
                  {r} мес
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendDot, { backgroundColor: colors.income }]}
          />
          <Text style={styles.legendText}>Доход</Text>
          <Text style={[styles.legendValue, { color: colors.income }]}>
            +{fmtShort(totalIncome)}
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendDot, { backgroundColor: colors.expense }]}
          />
          <Text style={styles.legendText}>Расход</Text>
          <Text style={[styles.legendValue, { color: colors.expense }]}>
            −{fmtShort(totalExpense)}
          </Text>
        </View>
      </View>

      <View style={styles.chart}>
        {visible.map((d, idx) => {
          const [, m] = d.month.split("-").map(Number);
          const incomePct =
            d.income > 0 ? Math.max(3, (d.income / max) * 100) : 0;
          const expensePct =
            d.expense > 0 ? Math.max(3, (d.expense / max) * 100) : 0;
          const isCurrent = idx === lastIdx;
          return (
            <View key={d.month} style={styles.col}>
              <View style={styles.barArea}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: hasData ? `${incomePct}%` : "30%",
                      backgroundColor: hasData
                        ? d.incomplete
                          ? colors.textMuted
                          : colors.income
                        : colors.surfaceLight,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.bar,
                    {
                      height: hasData ? `${expensePct}%` : "50%",
                      backgroundColor: hasData
                        ? d.incomplete
                          ? colors.textMuted
                          : colors.expense
                        : colors.surfaceLight,
                    },
                  ]}
                />
              </View>
              <Text
                style={[
                  styles.monthLabel,
                  isCurrent && styles.monthLabelCurrent,
                ]}
                numberOfLines={1}
              >
                {MONTHS_SHORT[m - 1] ?? "?"}
              </Text>
            </View>
          );
        })}
      </View>

      {!hasData && (
        <Text style={styles.emptyHint}>
          Добавь операции — здесь появится динамика
        </Text>
      )}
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
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },
    toggle: {
      flexDirection: "row",
      backgroundColor: colors.background,
      borderRadius: radius.pill,
      padding: 2,
    },
    toggleBtn: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    toggleBtnActive: { backgroundColor: colors.goldBright },
    toggleText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    toggleTextActive: { color: colors.onAccent },

    legend: { flexDirection: "row", gap: 16 },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendText: { ...typeStyles.caption, color: colors.textSecondary },
    legendValue: {
      ...typeStyles.caption,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },

    chart: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 4,
      paddingTop: 4,
    },
    col: { flex: 1, alignItems: "center", gap: 6 },
    barArea: {
      flexDirection: "row",
      alignItems: "flex-end",
      justifyContent: "center",
      height: 100,
      width: "100%",
      gap: 3,
    },
    bar: { flex: 1, borderRadius: 2 },
    monthLabel: {
      ...typeStyles.caption,
      fontSize: 10,
      lineHeight: 13,
      color: colors.textMuted,
    },
    monthLabelCurrent: {
      color: colors.textPrimary,
      fontWeight: "700",
    },
    emptyHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
      paddingTop: 4,
    },
    headerLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    incompleteBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.gold,
    },
    incompleteText: {
      ...typeStyles.caption,
      fontSize: 11,
      lineHeight: 14,
      color: colors.gold,
      fontWeight: "700",
    },
  });
