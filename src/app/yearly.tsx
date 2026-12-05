import { useCallback, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import {
  getCategoryStats,
  getMonthlyTotals,
  getMonthlyTotalsRange,
  type CategoryStat,
  type MonthlyTotal,
  type TxType,
} from "../db/transactions";
import { isValidCode, codeForSymbol, symbolFor } from "../utils/currencies";
import MonthlyChart from "../components/MonthlyChart";
import CategoryDonut from "../components/CategoryDonut";

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const currentYear = () => new Date().getFullYear();

export default function YearlyScreen() {
  const { colors, currency } = useTheme();
  const target = isValidCode(currency)
    ? currency
    : (codeForSymbol(currency) ?? "BYN");
  const symbol = symbolFor(target);
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [year, setYear] = useState(currentYear());
  const [type, setType] = useState<TxType>("expense");
  const [stats, setStats] = useState<CategoryStat[]>([]);
  const [totals, setTotals] = useState({ income: 0, expense: 0, balance: 0 });
  const [range, setRange] = useState<MonthlyTotal[]>([]);

  const load = useCallback(() => {
    let alive = true;
    const yearStr = String(year);
    Promise.all([
      getCategoryStats(yearStr, type, null, target),
      getMonthlyTotals(yearStr, null, target),
      getMonthlyTotalsRange(12, `${year}-12`, null, target),
    ]).then(([s, t, r]) => {
      if (!alive) return;
      setStats(s);
      setTotals(t);
      setRange(r);
    });
    return () => {
      alive = false;
    };
  }, [year, type, target]);

  useFocusEffect(load);

  const sum = stats.reduce((acc, s) => acc + s.total, 0);
  const accent = type === "income" ? colors.income : colors.expense;
  const isCurrentYear = year === currentYear();
  const canNext = year < currentYear();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Год</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.yearRow}>
          <TouchableOpacity
            style={styles.yearBtn}
            onPress={() => setYear((y) => y - 1)}
          >
            <Text style={styles.yearArrow}>‹</Text>
          </TouchableOpacity>
          <View style={styles.yearLabelWrap}>
            <Text style={styles.yearLabel}>{year}</Text>
            {isCurrentYear && <Text style={styles.yearHint}>текущий год</Text>}
          </View>
          <TouchableOpacity
            style={[styles.yearBtn, !canNext && { opacity: 0.4 }]}
            onPress={() => canNext && setYear((y) => y + 1)}
            disabled={!canNext}
          >
            <Text style={styles.yearArrow}>›</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.balanceCard}>
          <Text style={styles.balanceLabel}>Баланс за {year}</Text>
          <Text style={styles.balanceValue}>
            {fmt(totals.balance)} {symbol}
          </Text>
          <View style={styles.balanceRow}>
            <Text style={[styles.balanceAmt, { color: colors.income }]}>
              +{fmt(totals.income)} {symbol}
            </Text>
            <Text style={[styles.balanceAmt, { color: colors.expense }]}>
              −{fmt(totals.expense)} {symbol}
            </Text>
          </View>
        </View>

        <MonthlyChart data={range} />

        <View style={styles.segment}>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              type === "expense" && { backgroundColor: colors.expense },
            ]}
            onPress={() => setType("expense")}
          >
            <Text
              style={[
                styles.segmentText,
                type === "expense" && {
                  color: colors.onAccent,
                  fontWeight: "700",
                },
              ]}
            >
              Расходы
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[
              styles.segmentBtn,
              type === "income" && { backgroundColor: colors.income },
            ]}
            onPress={() => setType("income")}
          >
            <Text
              style={[
                styles.segmentText,
                type === "income" && {
                  color: colors.onAccent,
                  fontWeight: "700",
                },
              ]}
            >
              Доходы
            </Text>
          </TouchableOpacity>
        </View>

        <CategoryDonut stats={stats} type={type} />

        {stats.length > 0 && (
          <View style={styles.listCard}>
            <Text style={styles.listLabel}>По категориям за год</Text>
            {stats.map((s) => {
              const pct = sum > 0 ? (s.total / sum) * 100 : 0;
              return (
                <View key={String(s.categoryId)} style={styles.row}>
                  <View style={styles.rowHeader}>
                    <Text style={styles.emoji}>{s.categoryEmoji || "•"}</Text>
                    <Text style={styles.name} numberOfLines={1}>
                      {s.categoryName ?? "Без категории"}
                    </Text>
                    <Text style={[styles.amount, { color: accent }]}>
                      {fmt(s.total)} {symbol}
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
            })}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: { ...typeStyles.h1, color: colors.textPrimary },
    content: { paddingHorizontal: 16, paddingBottom: 48, gap: 12 },

    yearRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    yearBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    yearArrow: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      lineHeight: 22,
    },
    yearLabelWrap: { alignItems: "center" },
    yearLabel: { ...typeStyles.h2, color: colors.textPrimary },
    yearHint: { ...typeStyles.caption, color: colors.textMuted },

    balanceCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
      alignItems: "center",
    },
    balanceLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginBottom: 8,
    },
    balanceValue: { ...typeStyles.balance, color: colors.goldBright },
    balanceRow: { flexDirection: "row", gap: 24, marginTop: 12 },
    balanceAmt: { ...typeStyles.amount },

    segment: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: radius.pill,
      alignItems: "center",
    },
    segmentText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },

    listCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      gap: 12,
    },
    listLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    row: {
      backgroundColor: colors.background,
      borderRadius: radius.m,
      padding: 12,
      gap: 6,
    },
    rowHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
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
    pct: { ...typeStyles.caption, color: colors.textMuted, textAlign: "right" },
  });
