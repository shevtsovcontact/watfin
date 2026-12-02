import { useCallback, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";

import { currency, radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import {
  getCategoryStats,
  getMonthlyTotals,
  type CategoryStat,
  type TxType,
} from "../db/transactions";

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default function HistoryStats({ month }: { month: string }) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [type, setType] = useState<TxType>("expense");
  const [stats, setStats] = useState<CategoryStat[]>([]);
  const [totals, setTotals] = useState({ income: 0, expense: 0, balance: 0 });

  const load = useCallback(() => {
    let alive = true;
    Promise.all([getCategoryStats(month, type), getMonthlyTotals(month)]).then(
      ([s, t]) => {
        if (!alive) return;
        setStats(s);
        setTotals(t);
      },
    );
    return () => {
      alive = false;
    };
  }, [month, type]);

  useFocusEffect(load);

  const sum = stats.reduce((acc, s) => acc + s.total, 0);
  const accent = type === "income" ? colors.income : colors.expense;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.summaryCard}>
        <Text style={styles.summaryLabel}>Баланс за месяц</Text>
        <Text style={styles.summaryBalance}>
          {fmt(totals.balance)} {currency}
        </Text>
        <View style={styles.summaryRow}>
          <Text style={[styles.summaryAmount, { color: colors.income }]}>
            +{fmt(totals.income)} {currency}
          </Text>
          <Text style={[styles.summaryAmount, { color: colors.expense }]}>
            −{fmt(totals.expense)} {currency}
          </Text>
        </View>
      </View>

      <View style={styles.segment}>
        <Text
          onPress={() => setType("expense")}
          style={[
            styles.segmentBtn,
            type === "expense" && {
              backgroundColor: colors.expense,
              color: colors.onAccent,
            },
          ]}
        >
          Расходы
        </Text>
        <Text
          onPress={() => setType("income")}
          style={[
            styles.segmentBtn,
            type === "income" && {
              backgroundColor: colors.ice,
              color: colors.onAccent,
            },
          ]}
        >
          Доходы
        </Text>
      </View>

      <Text style={styles.totalLine}>
        {type === "expense" ? "Потрачено" : "Получено"}: {fmt(sum)} {currency}
      </Text>

      {stats.length === 0 ? (
        <Text style={styles.empty}>За этот месяц данных нет</Text>
      ) : (
        stats.map((s) => {
          const pct = sum > 0 ? (s.total / sum) * 100 : 0;
          return (
            <View key={String(s.categoryId)} style={styles.categoryRow}>
              <View style={styles.rowHeader}>
                <View style={styles.nameBlock}>
                  <Text style={styles.emoji}>{s.categoryEmoji || "•"}</Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {s.categoryName ?? "Без категории"}
                  </Text>
                </View>
                <Text style={[styles.amount, { color: accent }]}>
                  {fmt(s.total)} {currency}
                </Text>
              </View>
              <View style={styles.barBg}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${pct}%`,
                      backgroundColor: s.categoryColor ?? accent,
                    },
                  ]}
                />
              </View>
              <Text style={styles.pct}>{pct.toFixed(1)}%</Text>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    content: { paddingHorizontal: 16, paddingBottom: 96, gap: 12 },
    summaryCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
      alignItems: "center",
      marginBottom: 8,
    },
    summaryLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginBottom: 8,
    },
    summaryBalance: { ...typeStyles.balance, color: colors.goldBright },
    summaryRow: { flexDirection: "row", gap: 24, marginTop: 12 },
    summaryAmount: { ...typeStyles.amount },

    segment: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      padding: 4,
      marginBottom: 4,
    },
    segmentBtn: {
      flex: 1,
      textAlign: "center",
      paddingVertical: 10,
      borderRadius: radius.pill,
      overflow: "hidden",
      ...typeStyles.body,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    totalLine: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginBottom: 4,
    },

    categoryRow: {
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      gap: 8,
    },
    rowHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    nameBlock: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      flex: 1,
      marginRight: 8,
    },
    emoji: { fontSize: 18 },
    name: { ...typeStyles.body, color: colors.textPrimary, flex: 1 },
    amount: { ...typeStyles.amount, fontVariant: ["tabular-nums"] },

    barBg: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceLight,
      overflow: "hidden",
    },
    barFill: { height: "100%", borderRadius: 3 },
    pct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "right",
    },
    empty: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 32,
    },
  });
