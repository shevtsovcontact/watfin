import { useCallback, useMemo, useState, useEffect } from "react";
import { onRefreshStats } from "../utils/refreshBus";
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
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import {
  getCategoryStats,
  getMonthlyTotals,
  getMonthlyTotalsRange,
  getCategoryAverages,
  type CategoryStat,
  type CategoryAvg,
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
import { getRatesOrNull, needsConversion } from "../db/convert";
import MonthlyChart from "./MonthlyChart";
import CategoryDonut from "./CategoryDonut";
import { isValidCode, codeForSymbol } from "../utils/currencies";

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const monthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("ru-RU", {
    month: "long",
    year: "numeric",
  });
};

const prevMonthKey = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

const monthsWord = (n: number) =>
  n === 1 ? "месяц" : n <= 4 ? "месяца" : "месяцев";

type BudgetEditorState = {
  budgetId: number | null;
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
  // Валюта для конвертации: если theme держит код — берём его,
  // если ещё старый символ — восстанавливаем код. Не доверяем формату.
  const target = isValidCode(currency)
    ? currency
    : (codeForSymbol(currency) ?? "BYN");

  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [type, setType] = useState<TxType>("expense");
  const [stats, setStats] = useState<CategoryStat[]>([]);
  const [totals, setTotals] = useState({ income: 0, expense: 0, balance: 0 });
  const [prevTotals, setPrevTotals] = useState({
    income: 0,
    expense: 0,
    balance: 0,
  });
  const [totalsIncomplete, setTotalsIncomplete] = useState(false);
  const [budgets, setBudgets] = useState<BudgetWithCategory[]>([]);
  const [range, setRange] = useState<MonthlyTotal[]>([]);
  const [avgs, setAvgs] = useState<CategoryAvg[]>([]);
  const [ratesMissing, setRatesMissing] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);

  const [editor, setEditor] = useState<BudgetEditorState>(null);
  const [limitInput, setLimitInput] = useState("");

  const load = useCallback(() => {
    let alive = true;
    const prev = prevMonthKey(month);
    Promise.all([
      getCategoryStats(month, type, accountId, target),
      getMonthlyTotals(month, accountId, target),
      getMonthlyTotals(prev, accountId, target),
      getBudgetsForMonth(month, target),
      getMonthlyTotalsRange(12, undefined, accountId, target),
      getCategoryAverages(month, accountId, target),
      getRatesOrNull(),
      needsConversion(target),
    ]).then(([s, t, p, b, r, av, rates, mixed]) => {
      if (!alive) return;
      setStats(s);
      setTotals(t);
      setTotalsIncomplete(t.incomplete);
      setPrevTotals(p);
      setBudgets(b);
      setRange(r);
      setAvgs(av);
      setRatesMissing(rates === null && mixed);
    });
    return () => {
      alive = false;
    };
  }, [month, type, accountId, target]);

  useFocusEffect(load);

  useEffect(() => onRefreshStats(load), [load]);

  const sum = stats.reduce((acc, s) => acc + s.total, 0);
  const accent = type === "income" ? colors.income : colors.expense;
  const balanceDelta = totals.balance - prevTotals.balance;
  const hasDelta =
    !totalsIncomplete && (prevTotals.income > 0 || prevTotals.expense > 0);

  const budgetByCategory = useMemo(
    () => new Map(budgets.map((b) => [b.categoryId, b])),
    [budgets]
  );

  const avgMap = useMemo(
    () => new Map(avgs.map((a) => [a.categoryId, a])),
    [avgs]
  );

  const openEditor = (
    categoryId: number,
    categoryName: string,
    categoryEmoji: string | null,
    existing: BudgetWithCategory | undefined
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
      {ratesMissing && (
        <View style={styles.ratesBanner}>
          <Ionicons
            name="cloud-offline-outline"
            size={20}
            color={colors.gold}
          />
          <Text style={styles.ratesBannerText}>
            Курсы не загружены — суммы в разных валютах не конвертируются.
            Обнови в Настройки → Данные.
          </Text>
        </View>
      )}

      <View style={styles.balanceCard}>
        <View style={styles.balanceHeader}>
          <Text style={styles.balanceMonth}>{monthLabel(month)}</Text>
          <TouchableOpacity
            onPress={() => router.push("/yearly")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Срез за год"
          >
            <Ionicons name="calendar-outline" size={18} color={colors.gold} />
          </TouchableOpacity>
        </View>
        <Text style={styles.balanceValue}>
          {totalsIncomplete ? "—" : `${fmt(totals.balance)} ${currency}`}
        </Text>
        {hasDelta && (
          <View
            style={[
              styles.deltaChip,
              {
                backgroundColor:
                  balanceDelta >= 0
                    ? colors.iceDeep + "22"
                    : colors.expense + "22",
              },
            ]}
          >
            <Ionicons
              name={balanceDelta >= 0 ? "trending-up" : "trending-down"}
              size={14}
              color={balanceDelta >= 0 ? colors.income : colors.expense}
            />
            <Text
              style={[
                styles.deltaText,
                {
                  color: balanceDelta >= 0 ? colors.income : colors.expense,
                },
              ]}
            >
              {balanceDelta >= 0 ? "+" : "−"}
              {fmt(Math.abs(balanceDelta))} {currency} к пред. месяцу
            </Text>
          </View>
        )}
        <View style={styles.balanceStatsRow}>
          <View style={styles.balanceStatItem}>
            <View
              style={[
                styles.balanceStatDot,
                { backgroundColor: colors.income },
              ]}
            />
            <View>
              <Text style={styles.balanceStatLabel}>Доход</Text>
              <Text style={[styles.balanceStatValue, { color: colors.income }]}>
                {totalsIncomplete ? "—" : `+${fmt(totals.income)} ${currency}`}
              </Text>
            </View>
          </View>
          <View style={styles.balanceStatItem}>
            <View
              style={[
                styles.balanceStatDot,
                { backgroundColor: colors.expense },
              ]}
            />
            <View>
              <Text style={styles.balanceStatLabel}>Расход</Text>
              <Text
                style={[styles.balanceStatValue, { color: colors.expense }]}
              >
                {totalsIncomplete ? "—" : `−${fmt(totals.expense)} ${currency}`}
              </Text>
            </View>
          </View>
        </View>
      </View>

      <View style={styles.segment}>
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            type === "expense" && { backgroundColor: colors.expense },
          ]}
          onPress={() => setType("expense")}
          activeOpacity={0.7}
        >
          <Ionicons
            name="arrow-down"
            size={14}
            color={type === "expense" ? colors.onAccent : colors.textSecondary}
          />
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
          <Text
            style={[
              styles.segmentAmount,
              type === "expense" && { color: colors.onAccent },
            ]}
            numberOfLines={1}
          >
            {fmt(totals.expense)}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.segmentBtn,
            type === "income" && { backgroundColor: colors.income },
          ]}
          onPress={() => setType("income")}
          activeOpacity={0.7}
        >
          <Ionicons
            name="arrow-up"
            size={14}
            color={type === "income" ? colors.onAccent : colors.textSecondary}
          />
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
          <Text
            style={[
              styles.segmentAmount,
              type === "income" && { color: colors.onAccent },
            ]}
            numberOfLines={1}
          >
            {fmt(totals.income)}
          </Text>
        </TouchableOpacity>
      </View>

      {stats.length > 0 && (
        <View style={styles.structureCard}>
          <View style={styles.structureHeader}>
            <Text style={styles.structureLabel}>Структура</Text>
            {stats.length > 3 && (
              <TouchableOpacity
                onPress={() => setShowAllCategories((v) => !v)}
                hitSlop={8}
              >
                <Text style={styles.structureLink}>
                  {showAllCategories ? "Скрыть" : "Все →"}
                </Text>
              </TouchableOpacity>
            )}
          </View>
          <CategoryDonut stats={stats} type={type} compact hideTitle />

          {showAllCategories && (
            <View style={styles.fullList}>
              {stats.map((s) => {
                const pct = sum > 0 ? (s.total / sum) * 100 : 0;
                return (
                  <View key={String(s.categoryId)} style={styles.fullRow}>
                    <Text style={styles.fullEmoji}>
                      {s.categoryEmoji || "•"}
                    </Text>
                    <Text style={styles.fullName} numberOfLines={1}>
                      {s.categoryName ?? "Без категории"}
                    </Text>
                    <Text style={styles.fullAmount}>
                      {fmt(s.total)} {currency}
                    </Text>
                    <Text style={styles.fullPct}>{pct.toFixed(0)}%</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      <MonthlyChart data={range} />

      {stats.length === 0 && (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Ionicons
              name="pie-chart-outline"
              size={28}
              color={colors.textMuted}
            />
          </View>
          <Text style={styles.emptyTitle}>
            {type === "expense" ? "Расходов нет" : "Доходов нет"}
          </Text>
          <Text style={styles.emptyHint}>
            За {monthLabel(month).toLowerCase()} не было{" "}
            {type === "expense" ? "расходов" : "доходов"}
          </Text>
        </View>
      )}

      {stats.length > 0 && (
        <View style={styles.categoriesSection}>
          <Text style={styles.sectionLabel}>По категориям</Text>
          {stats.map((s) => {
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
                          budget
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
                    {s.incomplete ? "≈" : ""}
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
                <View style={styles.pctRow}>
                  <Text style={styles.pct}>{pct.toFixed(1)}%</Text>
                </View>
                {type === "expense" &&
                  s.categoryId !== null &&
                  (() => {
                    const a = avgMap.get(s.categoryId);
                    if (!a || a.avg <= 0) return null;
                    if (a.incomplete) {
                      return (
                        <Text
                          style={[
                            styles.trendLine,
                            { color: colors.textMuted },
                          ]}
                        >
                          Средние неполные — нет курсов
                        </Text>
                      );
                    }
                    const diff = Math.round(((s.total - a.avg) / a.avg) * 100);
                    return (
                      <Text
                        style={[
                          styles.trendLine,
                          {
                            color:
                              diff === 0
                                ? colors.textMuted
                                : diff > 0
                                  ? colors.expense
                                  : colors.income,
                          },
                        ]}
                      >
                        В среднем {fmt(a.avg)} {currency}/мес за{" "}
                        {a.monthsCounted} {monthsWord(a.monthsCounted)} —{" "}
                        {diff === 0
                          ? "в норме"
                          : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}% к среднему`}
                      </Text>
                    );
                  })()}
              </View>
            );
          })}
        </View>
      )}

      {type === "expense" && (
        <View style={styles.budgetsSection}>
          <Text style={styles.sectionLabel}>Бюджеты</Text>
          {budgets.length === 0 ? (
            <View style={styles.budgetEmpty}>
              <Ionicons
                name="flag-outline"
                size={20}
                color={colors.textMuted}
              />
              <Text style={styles.budgetEmptyText}>
                Лимиты не заданы. Установи их тапом{" "}
                <Text style={{ color: colors.gold, fontWeight: "700" }}>
                  «+ Лимит»
                </Text>{" "}
                в списке категорий выше
              </Text>
            </View>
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
                      b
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

      {/* Модалка редактирования бюджета */}
      <Modal
        visible={editor !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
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

    // Balance card
    balanceCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
      gap: 12,
    },
    balanceMonth: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textTransform: "capitalize",
      flex: 1,
    },
    balanceValue: {
      ...typeStyles.balance,
      color: colors.goldBright,
      textAlign: "center",
    },
    deltaChip: {
      alignSelf: "center",
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
    },
    deltaText: {
      ...typeStyles.caption,
      fontWeight: "600",
    },
    balanceStatsRow: {
      flexDirection: "row",
      justifyContent: "space-around",
      marginTop: 8,
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    balanceStatItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    balanceStatDot: { width: 8, height: 8, borderRadius: 4 },
    balanceStatLabel: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 11,
    },
    balanceStatValue: {
      ...typeStyles.amount,
      fontSize: 14,
      fontWeight: "700",
    },

    // Segment
    segment: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      padding: 4,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: radius.pill,
    },
    segmentText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    segmentAmount: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontVariant: ["tabular-nums"],
      fontSize: 12,
    },

    // Categories section
    categoriesSection: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      gap: 12,
    },
    sectionLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    categoryRow: {
      backgroundColor: colors.background,
      borderRadius: radius.m,
      padding: 12,
      gap: 8,
      marginBottom: 8,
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
    pctRow: { alignItems: "flex-end" },
    pct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "right",
    },
    trendLine: {
      ...typeStyles.caption,
      fontSize: 11,
      color: colors.textMuted,
    },
    // Budgets section
    budgetsSection: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      gap: 12,
    },
    budgetEmpty: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      paddingVertical: 8,
    },
    budgetEmptyText: {
      ...typeStyles.caption,
      color: colors.textMuted,
      flex: 1,
      lineHeight: 18,
    },

    // Empty card
    emptyCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 32,
      alignItems: "center",
      gap: 8,
    },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 4,
    },
    emptyTitle: { ...typeStyles.h2, color: colors.textPrimary },
    emptyHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
    },

    // Modal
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
    ratesBanner: {
      flexDirection: "row",
      alignItems: "flex-start",
      gap: 10,
      padding: 12,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.gold,
    },
    ratesBannerText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      flex: 1,
      lineHeight: 18,
    },
    yearLink: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      alignSelf: "center",
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
    },
    yearLinkText: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },
    balanceHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 8,
    },
    structureCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      gap: 12,
    },
    structureHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    structureLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
    },
    structureLink: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },
    fullList: { gap: 8, marginTop: 4 },
    fullRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    fullEmoji: { fontSize: 16 },
    fullName: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      flex: 1,
    },
    fullAmount: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      fontVariant: ["tabular-nums"],
      fontWeight: "600",
    },
    fullPct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontVariant: ["tabular-nums"],
      minWidth: 36,
      textAlign: "right",
    },
    chartCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
    },
  });
