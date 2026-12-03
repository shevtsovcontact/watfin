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

export default function MonthlyChart({ data }: { data: MonthlyTotal[] }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [range, setRange] = useState<6 | 12>(6);

  const visible = useMemo(() => data.slice(-range), [data, range]);
  const max = useMemo(
    () => Math.max(1, ...visible.flatMap((d) => [d.income, d.expense])),
    [visible],
  );
  const hasData = visible.some((d) => d.income > 0 || d.expense > 0);
  const lastIdx = visible.length - 1;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.title}>Динамика</Text>
        <View style={styles.toggle}>
          {([6, 12] as const).map((r) => (
            <TouchableOpacity
              key={r}
              style={[styles.toggleBtn, range === r && styles.toggleBtnActive]}
              onPress={() => setRange(r)}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.toggleText,
                  range === r && styles.toggleTextActive,
                ]}
              >
                {r} мес.
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendDot, { backgroundColor: colors.income }]}
          />
          <Text style={styles.legendText}>Доход</Text>
        </View>
        <View style={styles.legendItem}>
          <View
            style={[styles.legendDot, { backgroundColor: colors.expense }]}
          />
          <Text style={styles.legendText}>Расход</Text>
        </View>
      </View>

      {hasData ? (
        <View style={styles.chart}>
          {visible.map((d, idx) => {
            const [, m] = d.month.split("-").map(Number);
            const incomePct =
              d.income > 0 ? Math.max(2, (d.income / max) * 100) : 0;
            const expensePct =
              d.expense > 0 ? Math.max(2, (d.expense / max) * 100) : 0;
            return (
              <View key={d.month} style={styles.col}>
                <View style={styles.barArea}>
                  <View
                    style={[
                      styles.bar,
                      {
                        height: `${incomePct}%`,
                        backgroundColor: colors.income,
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.bar,
                      {
                        height: `${expensePct}%`,
                        backgroundColor: colors.expense,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.monthLabel,
                    idx === lastIdx && styles.monthLabelCurrent,
                  ]}
                  numberOfLines={1}
                >
                  {MONTHS_SHORT[m - 1] ?? "?"}
                </Text>
              </View>
            );
          })}
        </View>
      ) : (
        <Text style={styles.empty}>За последние {range} мес. данных нет</Text>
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
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    legendText: { ...typeStyles.caption, color: colors.textSecondary },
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
    empty: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      paddingVertical: 32,
    },
  });
