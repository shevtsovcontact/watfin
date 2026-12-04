import { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect } from "expo-router";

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
import {
  deleteBudget,
  getBudgetsForMonth,
  setBudget,
  type BudgetWithCategory,
} from "../db/budgets";
import { useToast, humanError } from "./Toast";
import MonthlyChart from "./MonthlyChart";
import CategoryDonut from "./CategoryDonut";

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

type BudgetEditorState = {
  budgetId: number | null; // null → создаём новый
  categoryId: number;
  categoryName: string;
  categoryEmoji: string | null;
} | null;

export default function HistoryStats({
  month,
  accountId,
}: {
  month: string;
  accountId?: number | null;
}) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [type, setType] = useState<TxType>("expense");
  const [stats, setStats] = useState<CategoryStat[]>([]);
  const [totals, setTotals] = useState({ income: 0, expense: 0, balance: 0 });
  const [budgets, setBudgets] = useState<BudgetWithCategory[]>([]);
  const [range, setRange] = useState<MonthlyTotal[]>([]);

  const [editor, setEditor] = useState<BudgetEditorState>(null);
  const [limitInput, setLimitInput] = useState("");

  const load = useCallback(() => {
    let alive = true;
    Promise.all([
      getCategoryStats(month, type, accountId),
      getMonthlyTotals(month, accountId),
      getBudgetsForMonth(month),
      getMonthlyTotalsRange(12, undefined, accountId),
    ]).then(([s, t, b, r]) => {
      if (!alive) return;
      setStats(s);
      setTotals(t);
      setBudgets(b);
      setRange(r);
    });
    return () => {
      alive = false;
    };
  }, [month, type, accountId]);

  useFocusEffect(load);

  const sum = stats.reduce((acc, s) => acc + s.total, 0);
  const accent = type === "income" ? colors.income : colors.expense;

  const budgetByCategory = useMemo(
    () => new Map(budgets.map((b) => [b.categoryId, b])),
    [budgets],
  );

  const openEditor = (
    categoryId: number,
    categoryName: string,
    categoryEmoji: string | null,
    existing: BudgetWithCategory | undefined,
  ) => {
    setEditor({
      budgetId: existing?.id ?? null,
      categoryId,
      categoryName,
      categoryEmoji,
    });
    setLimitInput(existing ? String(existing.limitAmount) : "");
  };

  const saveBudget = async () => {
    if (!editor) return;
    const limit = Number(limitInput.replace(",", "."));
    if (Number.isNaN(limit) || limit <= 0) {
      toast.show("Введите сумму больше нуля", "error");
      return;
    }
    try {
      await setBudget(editor.categoryId, month, limit);
      setEditor(null);
      load();
      toast.show("Бюджет сохранён", "success");
    } catch (e) {
      console.error("Не удалось сохранить бюджет:", e);
      toast.show(humanError(e, "Не удалось сохранить бюджет"), "error");
    }
  };

  const removeBudget = async () => {
    if (!editor?.budgetId) return;
    try {
      await deleteBudget(editor.budgetId);
      setEditor(null);
      load();
      toast.show("Бюджет удалён", "success");
    } catch (e) {
      console.error("Не удалось удалить бюджет:", e);
      toast.show(humanError(e, "Не удалось удалить бюджет"), "error");
    }
  };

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

      <MonthlyChart data={range} />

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

      {type === "expense" && (
        <View style={styles.budgetBlock}>
          <Text style={styles.budgetTitle}>Бюджеты на месяц</Text>
          {budgets.length === 0 ? (
            <Text style={styles.budgetHint}>
              Лимитов пока нет — задай их тапом по «Лимит» в списке категорий
            </Text>
          ) : (
            budgets.map((b) => {
              const pct =
                b.limitAmount > 0 ? (b.spent / b.limitAmount) * 100 : 0;
              const exceeded = pct > 100;
              const barColor = exceeded
                ? colors.expense
                : pct > 80
                  ? colors.gold
                  : (b.categoryColor ?? colors.ice);
              return (
                <TouchableOpacity
                  key={b.id}
                  style={styles.categoryRow}
                  onPress={() =>
                    openEditor(
                      b.categoryId,
                      b.categoryName ?? "Без категории",
                      b.categoryEmoji,
                      b,
                    )
                  }
                  activeOpacity={0.7}
                >
                  <View style={styles.rowHeader}>
                    <View style={styles.nameBlock}>
                      <Text style={styles.emoji}>{b.categoryEmoji || "•"}</Text>
                      <Text style={styles.name} numberOfLines={1}>
                        {b.categoryName ?? "Без категории"}
                      </Text>
                    </View>
                    <Text
                      style={[
                        styles.amount,
                        { color: exceeded ? colors.expense : accent },
                      ]}
                    >
                      {fmt(b.spent)} / {fmt(b.limitAmount)} {currency}
                    </Text>
                  </View>
                  <View style={styles.barBg}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          width: `${Math.min(pct, 100)}%`,
                          backgroundColor: barColor,
                        },
                      ]}
                    />
                  </View>
                  <Text
                    style={[styles.pct, exceeded && { color: colors.expense }]}
                  >
                    {exceeded
                      ? `Превышение на ${fmt(b.spent - b.limitAmount)} ${currency}`
                      : `${pct.toFixed(0)}%`}
                  </Text>
                </TouchableOpacity>
              );
            })
          )}
        </View>
      )}

      <CategoryDonut stats={stats} type={type} />

      <Text style={styles.totalLine}>
        {type === "expense" ? "Потрачено" : "Получено"}: {fmt(sum)} {currency}
      </Text>

      {stats.length === 0 ? (
        <Text style={styles.empty}>За этот месяц данных нет</Text>
      ) : (
        stats.map((s) => {
          const pct = sum > 0 ? (s.total / sum) * 100 : 0;
          const budget =
            s.categoryId !== null
              ? budgetByCategory.get(s.categoryId)
              : undefined;
          const remaining = budget ? budget.limitAmount - budget.spent : null;
          return (
            <View key={String(s.categoryId)} style={styles.categoryRow}>
              <View style={styles.rowHeader}>
                <View style={styles.nameBlock}>
                  <Text style={styles.emoji}>{s.categoryEmoji || "•"}</Text>
                  <Text style={styles.name} numberOfLines={1}>
                    {s.categoryName ?? "Без категории"}
                  </Text>
                </View>
                {type === "expense" && s.categoryId !== null && (
                  <TouchableOpacity
                    onPress={() =>
                      openEditor(
                        s.categoryId as number,
                        s.categoryName ?? "Без категории",
                        s.categoryEmoji,
                        budget,
                      )
                    }
                    hitSlop={8}
                  >
                    <Text style={styles.limitBtn}>
                      {budget ? "🎯" : "+ Лимит"}
                    </Text>
                  </TouchableOpacity>
                )}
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
              {budget && remaining !== null && (
                <Text
                  style={[
                    styles.budgetLine,
                    remaining < 0 && { color: colors.expense },
                  ]}
                >
                  {remaining >= 0
                    ? `Осталось ${fmt(remaining)} ${currency} из лимита`
                    : `Лимит превышен на ${fmt(-remaining)} ${currency}`}
                </Text>
              )}
              <Text style={styles.pct}>{pct.toFixed(1)}%</Text>
            </View>
          );
        })
      )}

      {/* Модалка редактирования бюджета */}
      <Modal
        visible={editor !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditor(null)}
      >
        <View style={styles.pickerOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditor(null)}
          />
          <View style={styles.pickerCard}>
            <Text style={styles.pickerTitle}>
              {editor?.categoryEmoji ? `${editor.categoryEmoji} ` : ""}
              Бюджет: {editor?.categoryName}
            </Text>
            <Text style={styles.pickerLabel}>Лимит на {month}</Text>
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={limitInput}
                onChangeText={(t) => setLimitInput(t.replace(/[^\d.,]/g, ""))}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                autoFocus
              />
              <Text style={styles.inputCurrency}>{currency}</Text>
            </View>
            <View style={styles.pickerActions}>
              {editor?.budgetId != null && (
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={removeBudget}
                  activeOpacity={0.8}
                >
                  <Text style={styles.deleteBtnText}>Удалить</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={saveBudget}
                activeOpacity={0.8}
              >
                <Text style={styles.saveBtnText}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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

    budgetBlock: { gap: 8 },
    budgetTitle: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    budgetHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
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
    limitBtn: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
      marginRight: 8,
    },
    budgetLine: {
      ...typeStyles.caption,
      color: colors.textSecondary,
    },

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

    pickerOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
      padding: 24,
    },
    pickerCard: {
      width: "100%",
      maxWidth: 320,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
    },
    pickerTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      marginBottom: 4,
      textAlign: "center",
    },
    pickerLabel: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
      marginBottom: 12,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      marginBottom: 16,
    },
    input: {
      flex: 1,
      ...typeStyles.h2,
      color: colors.textPrimary,
      paddingVertical: 12,
      textAlign: "right",
    },
    inputCurrency: {
      ...typeStyles.h2,
      color: colors.textMuted,
      marginLeft: 8,
    },
    pickerActions: {
      flexDirection: "row",
      justifyContent: "flex-end",
      gap: 8,
    },
    deleteBtn: {
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.expense,
    },
    deleteBtnText: {
      ...typeStyles.body,
      color: colors.expense,
      fontWeight: "700",
    },
    saveBtn: {
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.gold,
    },
    saveBtnText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
  });
