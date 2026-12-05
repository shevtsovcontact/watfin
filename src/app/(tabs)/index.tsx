import { useCallback, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import {
  FlatList,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import Skeleton from "../../components/Skeleton";
import QuickTemplates from "../../components/QuickTemplates";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type } from "../../theme/fonts";
import {
  getMonthlyTotals,
  getRecentTransactions,
  getAccountBalance,
  type TransactionWithCategory,
} from "../../db/transactions";
import { getUpcomingRules, type UpcomingRule } from "../../db/recurring";
import { parseLocalDate, toLocalYmd } from "../../utils/dates";
import { getAccounts, getDefaultAccount } from "../../db/accounts";
import { getBalanceSummary, getMonthTotalsConverted } from "../../db/balance"; // v11
import { symbolFor } from "../../utils/currencies"; // v11
import QuickAddSheet from "../../components/QuickAddSheet";

type ScrollViewInstance = ComponentRef<typeof ScrollView>;

type Page = {
  key: string;
  accountId: number | null;
  label: string;
  currency: string; // v11: код валюты, в которой показываются суммы страницы
  totals: { income: number; expense: number; balance: number };
  recent: TransactionWithCategory[];
  incomplete: number; // v11: счетов без курса (только для сводной страницы)
  upcoming: UpcomingRule[];
};

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const RECENT_LIMIT = 7;

const groupByDate = (items: TransactionWithCategory[]) => {
  const groups = new Map<string, TransactionWithCategory[]>();
  for (const t of items) {
    const arr = groups.get(t.date);
    if (arr) arr.push(t);
    else groups.set(t.date, [t]);
  }
  return [...groups.entries()].map(([date, data]) => ({ date, data }));
};

const fmtDayHeader = (ymd: string) => {
  const today = toLocalYmd(new Date());
  const yesterday = toLocalYmd(new Date(Date.now() - 86_400_000));
  if (ymd === today) return "Сегодня";
  if (ymd === yesterday) return "Вчера";
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    weekday: "short",
  });
};

const daysUntil = (ymd: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round(
    (parseLocalDate(ymd).getTime() - today.getTime()) / 86400000
  );
};

const relLabel = (n: number) => {
  if (n <= 0) return "сегодня";
  if (n === 1) return "завтра";
  if (n === 2) return "послезавтра";
  const mod10 = n % 10;
  const word = mod10 >= 2 && mod10 <= 4 && (n < 12 || n > 14) ? "дня" : "дней";
  return `через ${n} ${word}`;
};

export default function HomeScreen() {
  const { colors, currencyCode } = useTheme(); // v11: символ теперь из symbolFor()
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: SCREEN_W } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [pages, setPages] = useState<Page[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [quickAddOpen, setQuickAddOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      let accs = await getAccounts();
      if (accs.length === 0) {
        await getDefaultAccount();
        accs = await getAccounts();
      }
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

      // Страницы отдельных счетов — суммы в валюте самого счёта
      const built: Page[] = await Promise.all(
        accs.map(async (a) => {
          const base = await getMonthlyTotals(month, a.id);
          const balance = await getAccountBalance(a.id);
          const upcoming = await getUpcomingRules(7, a.id);
          return {
            key: `acc-${a.id}`,
            accountId: a.id,
            label: a.name,
            currency: a.currency,
            totals: { ...base, balance },
            recent: await getRecentTransactions(RECENT_LIMIT, a.id),
            incomplete: 0,
            upcoming,
          };
        })
      );

      // Сводная страница — всё в валюте отображения
      if (accs.length > 1) {
        const [summary, totals, recent, upcomingAll] = await Promise.all([
          getBalanceSummary(currencyCode),
          getMonthTotalsConverted(month, currencyCode),
          getRecentTransactions(RECENT_LIMIT, null),
          getUpcomingRules(7),
        ]);
        built.unshift({
          key: "all",
          accountId: null,
          label: "Все счёта",
          currency: currencyCode,
          totals: {
            income: totals.income,
            expense: totals.expense,
            balance: summary.total,
          },
          recent,
          incomplete: summary.incomplete,
          upcoming: upcomingAll,
        });
      }

      setPages(built);
      setPageIndex((prev) => Math.min(prev, Math.max(0, built.length - 1)));
    } finally {
      setLoading(false);
    }
  }, [currencyCode]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const showPager = pages.length > 1;
  const safeIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));

  const onMomentum = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
    if (idx !== pageIndex) setPageIndex(idx);
  };

  const goTo = (idx: number) => {
    setPageIndex(idx);
    scrollRef.current?.scrollTo({ x: idx * SCREEN_W, animated: true });
  };

  if (loading || pages.length === 0) {
    return (
      <View style={styles.screen}>
        <View style={styles.page}>
          <View style={styles.balanceCard}>
            <Text style={styles.balanceLabel}>Баланс</Text>
            <Skeleton width={160} height={42} borderRadius={12} />
            <View style={styles.balanceRow}>
              <Skeleton width={80} height={20} borderRadius={8} />
              <Skeleton width={80} height={20} borderRadius={8} />
            </View>
          </View>
          <View style={styles.skeletonList}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={styles.skeletonRow}>
                <Skeleton width={40} height={40} borderRadius={radius.m} />
                <View style={styles.skeletonTextBlock}>
                  <Skeleton width="60%" height={14} borderRadius={6} />
                  <Skeleton width="40%" height={12} borderRadius={6} />
                </View>
                <Skeleton width={60} height={16} borderRadius={6} />
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

  const flatRecent = (items: TransactionWithCategory[]) =>
    groupByDate(items).flatMap((g) => [
      { kind: "header" as const, date: g.date },
      ...g.data.map((t) => ({ kind: "tx" as const, data: t })),
    ]);

  return (
    <View style={styles.screen}>
      {showPager && (
        <View style={styles.dotsRow}>
          {pages.map((p, i) => (
            <TouchableOpacity
              key={p.key}
              onPress={() => goTo(i)}
              hitSlop={10}
              style={[styles.dot, i === safeIndex && styles.dotActive]}
              accessibilityRole="button"
              accessibilityLabel={`Переключить на ${p.label}`}
            />
          ))}
        </View>
      )}

      <ScrollView
        ref={scrollRef}
        key={pages.length}
        contentOffset={{ x: safeIndex * SCREEN_W, y: 0 }}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onMomentum}
        scrollEnabled={showPager}
        style={{ flex: 1 }}
        contentContainerStyle={{ flexGrow: 1 }}
      >
        {pages.map((page) => (
          <View key={page.key} style={[styles.page, { width: SCREEN_W }]}>
            <FlatList
              data={flatRecent(page.recent)}
              keyExtractor={(item) =>
                item.kind === "header" ? `h-${item.date}` : String(item.data.id)
              }
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.listContent}
              ListHeaderComponent={
                <>
                  <View style={styles.balanceCard}>
                    <Text style={styles.balanceLabel}>
                      {showPager ? `Баланс · ${page.label}` : "Баланс"}
                    </Text>
                    <Text style={styles.balance}>
                      {fmt(page.totals.balance)} {symbolFor(page.currency)}
                    </Text>
                    <View style={styles.balanceRow}>
                      <View style={styles.balanceCol}>
                        <Text style={styles.income}>
                          +{fmt(page.totals.income)} {symbolFor(page.currency)}
                        </Text>
                        <Text style={styles.balanceSub}>доходы · месяц</Text>
                      </View>
                      <View style={styles.balanceCol}>
                        <Text style={styles.expense}>
                          −{fmt(page.totals.expense)} {symbolFor(page.currency)}
                        </Text>
                        <Text style={styles.balanceSub}>расходы · месяц</Text>
                      </View>
                    </View>
                  </View>

                  {page.incomplete > 0 && (
                    <TouchableOpacity
                      style={styles.incompleteWrap}
                      onPress={() => router.push("/settings")}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityLabel="Обновить курсы в настройках"
                    >
                      <Ionicons
                        name="alert-circle-outline"
                        size={16}
                        color={colors.gold}
                      />
                      <Text style={styles.incompleteHint}>
                        Нет курса для {page.incomplete}{" "}
                        {page.incomplete === 1 ? "счёта" : "счетов"} — свод
                        неполный. Обновить курсы
                      </Text>
                    </TouchableOpacity>
                  )}

                  {page.upcoming.length > 0 && (
                    <View style={styles.upcomingList}>
                      {page.upcoming.map((r) => (
                        <TouchableOpacity
                          key={r.id}
                          style={styles.upcomingRow}
                          onPress={() => router.push("/recurring")}
                          activeOpacity={0.7}
                          accessibilityRole="button"
                          accessibilityLabel="Открыть регулярные операции"
                        >
                          <Ionicons
                            name="notifications-outline"
                            size={14}
                            color={colors.textMuted}
                          />
                          <Text style={styles.upcomingWhen} numberOfLines={1}>
                            {relLabel(daysUntil(r.nextDate))}
                          </Text>
                          <Text style={styles.upcomingName} numberOfLines={1}>
                            {r.categoryEmoji ? `${r.categoryEmoji} ` : ""}
                            {r.note || "Регулярная"}
                          </Text>
                          <Text
                            style={[
                              styles.upcomingAmount,
                              {
                                color:
                                  r.type === "income"
                                    ? colors.income
                                    : colors.expense,
                              },
                            ]}
                            numberOfLines={1}
                          >
                            {r.type === "income" ? "+" : "−"}
                            {fmt(r.amount)}{" "}
                            {symbolFor(r.accountCurrency ?? page.currency)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}

                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Последние операции</Text>
                    <TouchableOpacity
                      style={styles.addBtn}
                      onPress={() => setQuickAddOpen(true)}
                      activeOpacity={0.8}
                      accessibilityRole="button"
                      accessibilityLabel="Добавить операцию"
                    >
                      <Ionicons name="add" size={20} color={colors.gold} />
                    </TouchableOpacity>
                  </View>
                </>
              }
              renderItem={({ item }) => {
                if (item.kind === "header") {
                  return (
                    <Text style={styles.dayHeader}>
                      {fmtDayHeader(item.date)}
                    </Text>
                  );
                }
                const tx = item.data;
                const isIncome = tx.type === "income";
                return (
                  <View style={styles.txRow}>
                    <View
                      style={[
                        styles.txIcon,
                        {
                          backgroundColor:
                            tx.categoryColor ?? colors.surfaceLight,
                        },
                      ]}
                    >
                      <Text style={styles.txEmoji}>
                        {tx.categoryEmoji || "•"}
                      </Text>
                    </View>
                    <View style={styles.txTextBlock}>
                      <Text style={styles.txCategory} numberOfLines={1}>
                        {tx.categoryName ?? "Без категории"}
                      </Text>
                      {tx.note ? (
                        <Text style={styles.txNote} numberOfLines={1}>
                          {tx.note}
                        </Text>
                      ) : null}
                    </View>
                    <View style={styles.txAmountBlock}>
                      <Text
                        style={[
                          styles.txAmount,
                          { color: isIncome ? colors.income : colors.expense },
                        ]}
                      >
                        {isIncome ? "+" : "−"}
                        {fmt(tx.amount)}{" "}
                        {symbolFor(tx.currency ?? page.currency)}
                      </Text>
                      {page.accountId == null && tx.accountName && (
                        <Text style={styles.txAccountName}>
                          {tx.accountName}
                        </Text>
                      )}
                    </View>
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <View style={styles.emptyIcon}>
                    <Ionicons
                      name="wallet-outline"
                      size={28}
                      color={colors.textMuted}
                    />
                  </View>
                  <Text style={styles.emptyTitle}>Пока пусто</Text>
                  <Text style={styles.emptyHint}>
                    Добавь первую операцию — доход или расход
                  </Text>
                  <TouchableOpacity
                    style={styles.emptyBtn}
                    onPress={() => router.push("/add")}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.emptyBtnText}>Добавить операцию</Text>
                  </TouchableOpacity>
                </View>
              }
            />
          </View>
        ))}
      </ScrollView>

      <View style={styles.templatesBottom}>
        <QuickTemplates
          onAdded={load}
          accountId={pages[safeIndex]?.accountId ?? null}
        />
      </View>
      <QuickAddSheet
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        accountId={pages[safeIndex]?.accountId ?? null}
        onAdded={load}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },

    dotsRow: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 5,
      paddingTop: 6,
      paddingBottom: 8,
    },
    dot: {
      width: 5,
      height: 5,
      borderRadius: 2.5,
      backgroundColor: colors.border,
    },
    dotActive: {
      width: 14,
      backgroundColor: colors.goldBright,
    },

    page: { paddingHorizontal: 16 },
    listContent: { paddingBottom: 8 },

    balanceCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
      alignItems: "center",
      marginBottom: 24,
    },
    balanceLabel: {
      ...type.caption,
      color: colors.textSecondary,
      marginBottom: 8,
    },
    balance: { ...type.balance, color: colors.goldBright },
    balanceRow: { flexDirection: "row", gap: 24, marginTop: 12 },
    income: { ...type.amount, color: colors.income },
    expense: { ...type.amount, color: colors.expense },

    incompleteWrap: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      marginTop: -12,
      marginBottom: 20,
      paddingHorizontal: 12,
    },
    incompleteHint: {
      ...type.caption,
      color: colors.gold,
      textAlign: "center",
      flexShrink: 1,
    },

    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    sectionTitle: { ...type.h2, color: colors.textPrimary },
    addBtn: {
      width: 30,
      height: 30,
      borderRadius: 15,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },

    txRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      marginBottom: 8,
      gap: 12,
    },
    txIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.m,
      alignItems: "center",
      justifyContent: "center",
    },
    txEmoji: { fontSize: 20 },
    txTextBlock: { flex: 1 },
    txCategory: {
      ...type.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    txNote: {
      ...type.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    txAmount: {
      ...type.amount,
      fontVariant: ["tabular-nums"],
    },
    txAmountBlock: { alignItems: "flex-end" },
    txAccountName: {
      ...type.caption,
      color: colors.textMuted,
      fontSize: 10,
      marginTop: 1,
    },
    emptyWrap: { alignItems: "center", paddingVertical: 24, gap: 6 },
    emptyIcon: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 6,
    },
    emptyTitle: { ...type.h2, color: colors.textPrimary },
    emptyHint: {
      ...type.caption,
      color: colors.textMuted,
      textAlign: "center",
      marginBottom: 12,
    },
    emptyBtn: {
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
    },
    emptyBtnText: {
      ...type.body,
      color: colors.onAccent,
      fontWeight: "700",
    },

    skeletonList: { gap: 8 },
    skeletonRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      gap: 12,
    },
    skeletonTextBlock: { flex: 1, gap: 6 },

    templatesBottom: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 88,
      backgroundColor: colors.background,
    },
    balanceCol: { alignItems: "center", gap: 2 },
    balanceSub: { ...type.caption, color: colors.textMuted, fontSize: 11 },
    upcomingCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 14,
      marginBottom: 24,
    },
    upcomingTitle: {
      ...type.caption,
      color: colors.textSecondary,
      fontWeight: "700",
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 8,
    },
    upcomingEmoji: { fontSize: 20 },
    upcomingText: { flex: 1 },
    upcomingDate: {
      ...type.caption,
      color: colors.textMuted,
      marginTop: 1,
    },
    dayHeader: {
      ...type.caption,
      color: colors.textSecondary,
      textTransform: "capitalize",
      marginTop: 12,
      marginBottom: 6,
      paddingHorizontal: 2,
    },
    upcomingList: {
      gap: 6,
      marginBottom: 16,
    },
    upcomingRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
    },
    upcomingWhen: {
      ...type.caption,
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: "600",
      minWidth: 52,
    },
    upcomingName: {
      ...type.caption,
      color: colors.textSecondary,
      flex: 1,
    },
    upcomingAmount: {
      ...type.caption,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
  });
