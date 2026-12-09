/**
 * Экран «Главное» — сводка и последние операции.
 *
 * Устройство:
 *   - если счетов несколько, страницы собираются в горизонтальный пейджер:
 *     первая — сводная «Все счета» (суммы в валюте отображения),
 *     остальные — по одному на счёт (суммы в валюте счёта);
 *   - на каждой странице: карточка баланса, предупреждение о счетах
 *     без курса (только на сводной), ближайшие регулярные операции,
 *     последние транзакции с группировкой по дням;
 *   - быстрые шаблоны операций (QuickTemplates) и шторка быстрого
 *     добавления (QuickAddSheet) привязаны к текущей странице пейджера;
 *   - данные перезагружаются при каждом фокусе на экране.
 */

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
  Modal,
  Pressable,
  TextInput,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import Skeleton from "../../components/Skeleton";
import QuickTemplates from "../../components/QuickTemplates";
import QuickAddSheet from "../../components/QuickAddSheet";
import ConfirmDialog from "@/components/ConfirmDialog";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  getMonthlyTotals,
  getRecentTransactions,
  getAccountBalance,
  deleteTransaction,
  type TransactionWithCategory,
} from "../../db/transactions";
import { getUpcomingRules, type UpcomingRule } from "../../db/recurring";
import { parseLocalDate, toLocalYmd } from "../../utils/dates";
import { getAccounts, getDefaultAccount } from "../../db/accounts";
import { getBalanceSummary, getMonthTotalsConverted } from "../../db/balance";
import { symbolFor } from "../../utils/currencies";
import { getActiveGoal, type Goal } from "../../db/goals";
import { adjustGoal } from "../../db/goals";

/** Тип ссылки на горизонтальный пейджер страниц. */
type ScrollViewInstance = ComponentRef<typeof ScrollView>;

/**
 * Страница пейджера: один счёт или сводная «Все счета».
 * Суммы уже приведены к валюте страницы (`currency`).
 */
type Page = {
  key: string;
  /** null — сводная страница по всем счетам. */
  accountId: number | null;
  label: string;
  /** Код валюты, в которой показываются суммы страницы. */
  currency: string;
  totals: { income: number; expense: number; balance: number };
  recent: TransactionWithCategory[];
  /** Счетов без курса (актуально только для сводной страницы). */
  incomplete: number;
  upcoming: UpcomingRule[];
  usdBalance: number | null;
};

/** Форматирование числа: разделители по локали, без лишних нулей. */
const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

/** Сколько последних операций показывается на странице. */
const RECENT_LIMIT = 7;

/** Группировка операций по дате с сохранением порядка появления. */
const groupByDate = (items: TransactionWithCategory[]) => {
  const groups = new Map<string, TransactionWithCategory[]>();
  for (const t of items) {
    const arr = groups.get(t.date);
    if (arr) arr.push(t);
    else groups.set(t.date, [t]);
  }
  return [...groups.entries()].map(([date, data]) => ({ date, data }));
};

const deadlineInfo = (
  ymd: string
): { text: string; color: "muted" | "warn" | "error" } => {
  const [y, m, d] = ymd.split("-").map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const diff = Math.round((target.getTime() - now.getTime()) / 86400000);
  if (diff < 0) return { text: "просрочено", color: "error" };
  if (diff === 0) return { text: "сегодня", color: "warn" };
  if (diff === 1) return { text: "завтра", color: "warn" };
  if (diff <= 3) return { text: `через ${diff} дня`, color: "warn" };
  return { text: `${diff} дн.`, color: "muted" };
};

/**
 * Заголовок дня: «Сегодня» / «Вчера» либо «8 марта, сб».
 */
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

/** Сколько полных дней осталось до даты (от сегодняшнего полуночи). */
const daysUntil = (ymd: string) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round(
    (parseLocalDate(ymd).getTime() - today.getTime()) / 86400000
  );
};

/** Человекочитаемая подпись «через N дней» с учётом склонений. */
const relLabel = (n: number) => {
  if (n <= 0) return "сегодня";
  if (n === 1) return "завтра";
  if (n === 2) return "послезавтра";
  // 2–4 (кроме 12–14) — «дня», иначе «дней».
  const mod10 = n % 10;
  const word = mod10 >= 2 && mod10 <= 4 && (n < 12 || n > 14) ? "дня" : "дней";
  return `через ${n} ${word}`;
};

export default function HomeScreen() {
  const { colors, currencyCode } = useTheme();
  const router = useRouter();
  // Стили пересобираются только при смене темы.
  const styles = useMemo(() => makeStyles(colors), [colors]);
  // Ширина экрана = ширина страницы пейджера.
  const { width: SCREEN_W } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [pages, setPages] = useState<Page[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "tx";
    id: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [topGoal, setTopGoal] = useState<Goal | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjustInput, setAdjustInput] = useState("");
  const [adjustSaving, setAdjustSaving] = useState(false);
  const [balanceHidden, setBalanceHidden] = useState(true);

  /**
   * Сборка страниц.
   * Для каждого счёта — итоги месяца, баланс и регулярки в валюте счёта.
   * Если счетов больше одного, первой добавляется сводная страница,
   * где всё конвертируется в валюту отображения.
   */
  const load = useCallback(async () => {
    setLoading(true);
    setError(null); // сбрасываем прошлую ошибку
    try {
      const usdSummary = await getBalanceSummary("USD");
      let accs = await getAccounts();
      // На первом запуске счёта нет — создаём счёт по умолчанию.
      if (accs.length === 0) {
        await getDefaultAccount();
        accs = await getAccounts();
      }
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;

      // Страницы отдельных счетов — суммы в валюте самого счёта.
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
            usdBalance: accs.length === 1 ? usdSummary.total : null,
          };
        })
      );

      // Сводная страница — всё в валюте отображения.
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
          label: "Все счета",
          currency: currencyCode,
          totals: {
            income: totals.income,
            expense: totals.expense,
            balance: summary.total,
          },
          recent,
          incomplete: summary.incomplete,
          upcoming: upcomingAll,
          usdBalance: usdSummary.total,
        });
      }

      setPages(built);
      // Индекс не должен «улететь», если страниц стало меньше (удалён счёт).
      setPageIndex((prev) => Math.min(prev, Math.max(0, built.length - 1)));
    } catch (e: any) {
      console.error("Home load error:", e);
      setError(e?.message ?? String(e));
    } finally {
      setLoading(false);
    }
  }, [currencyCode]);

  // Данные перезагружаются при каждом возврате на экран.
  useFocusEffect(
    useCallback(() => {
      load();
      getActiveGoal().then(setTopGoal);
    }, [load])
  );

  const showPager = pages.length > 1;
  // Защита на случай рассинхронизации индекса и числа страниц.
  const safeIndex = Math.min(pageIndex, Math.max(0, pages.length - 1));

  /** Определение текущей страницы по моменту окончания прокрутки. */
  const onMomentum = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_W);
    if (idx !== pageIndex) setPageIndex(idx);
  };

  /** Переход на страницу по тапу на точку-индикатор. */
  const goTo = (idx: number) => {
    setPageIndex(idx);
    scrollRef.current?.scrollTo({ x: idx * SCREEN_W, animated: true });
  };

  if (error) {
    return (
      <View style={[styles.screen, { padding: 20, justifyContent: "center" }]}>
        <Text style={{ color: "red", fontSize: 16, textAlign: "center" }}>
          Ошибка загрузки данных:{"\n"}
          {error}
        </Text>
        <TouchableOpacity
          style={{
            marginTop: 20,
            padding: 12,
            backgroundColor: colors.surface,
            borderRadius: 8,
            alignItems: "center",
          }}
          onPress={load}
        >
          <Text style={{ color: colors.textPrimary, fontWeight: "600" }}>
            Повторить
          </Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Скелетон: пока данные не загружены или счетов ещё нет.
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

  /**
   * Превращение списка операций в плоскую ленту с заголовками дней.
   */
  const flatRecent = (items: TransactionWithCategory[]) =>
    groupByDate(items).flatMap((g) => [
      { kind: "header" as const, date: g.date },
      ...g.data.map((t) => ({ kind: "tx" as const, data: t })),
    ]);

  const saveAdjust = async () => {
    if (!topGoal || adjustSaving) return;
    const amt = Number(adjustInput.replace(",", "."));
    if (Number.isNaN(amt) || amt <= 0) return;
    setAdjustSaving(true);
    try {
      await adjustGoal(topGoal.id, amt);
      setAdjustOpen(false);
      setAdjustInput("");
      setTopGoal(await getActiveGoal());
    } catch (e) {
      console.error(e);
    } finally {
      setAdjustSaving(false);
    }
  };

  const toggleBalance = () => {
    setBalanceHidden((v) => !v);
  };

  return (
    <View style={styles.screen}>
      {/* Индикатор страниц пейджера. */}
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

      {/* Горизонтальный пейджер страниц. Ключ по числу страниц
          пересоздаёт скролл после добавления/удаления счёта. */}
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
                  {/* Карточка баланса с доходами/расходами за месяц. */}
                  <TouchableOpacity
                    style={styles.balanceCard}
                    onPress={toggleBalance}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={
                      balanceHidden ? "Показать баланс" : "Скрыть баланс"
                    }
                  >
                    <View style={styles.balanceHeader}>
                      <Text style={styles.balanceLabel}>
                        {showPager ? `Баланс · ${page.label}` : "Баланс"}
                      </Text>
                      <Ionicons
                        name={balanceHidden ? "eye-off-outline" : "eye-outline"}
                        size={18}
                        color={colors.textMuted}
                      />
                    </View>
                    <Text style={styles.balance}>
                      {balanceHidden
                        ? "•••••"
                        : `${fmt(page.totals.balance)} ${symbolFor(page.currency)}`}
                    </Text>
                    {page.usdBalance != null &&
                      page.currency !== "USD" &&
                      !balanceHidden && (
                        <Text style={styles.balanceUsd}>
                          ≈ {fmt(page.usdBalance)} $
                        </Text>
                      )}
                    <View style={styles.balanceRow}>
                      <View style={styles.balanceCol}>
                        <Text style={styles.income}>
                          {fmt(page.totals.income)} {symbolFor(page.currency)}
                        </Text>
                        <Text style={styles.balanceSub}>доходы за месяц</Text>
                      </View>
                      <View style={styles.balanceCol}>
                        <Text style={styles.expense}>
                          −{fmt(page.totals.expense)} {symbolFor(page.currency)}
                        </Text>
                        <Text style={styles.balanceSub}>расходы за месяц</Text>
                      </View>
                    </View>
                  </TouchableOpacity>

                  {/* Предупреждение о счетах без курса — только на сводной. */}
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

                  {/* Ближайшие регулярные операции (на неделю вперёд). */}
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

                  {topGoal &&
                    (page.accountId === null || pages.length === 1) &&
                    (() => {
                      const pct =
                        topGoal.targetAmount > 0
                          ? Math.min(
                              100,
                              (topGoal.savedAmount / topGoal.targetAmount) * 100
                            )
                          : 0;
                      const sym = symbolFor(topGoal.currency);
                      const dl = topGoal.deadline
                        ? deadlineInfo(topGoal.deadline)
                        : null;
                      return (
                        <TouchableOpacity
                          style={styles.goalCard}
                          onPress={() => router.push("/settings/goals")}
                          activeOpacity={0.7}
                        >
                          <View
                            style={[
                              styles.goalIcon,
                              {
                                backgroundColor:
                                  topGoal.color ?? colors.surfaceLight,
                              },
                            ]}
                          >
                            <Ionicons
                              name={
                                (topGoal.icon as keyof typeof Ionicons.glyphMap) ??
                                "flag-outline"
                              }
                              size={18}
                              color={colors.onAccent}
                            />
                          </View>
                          <View style={styles.goalBody}>
                            <View style={styles.goalTopRow}>
                              <Text style={styles.goalName} numberOfLines={1}>
                                {topGoal.name}
                              </Text>
                              {dl && (
                                <Text
                                  style={[
                                    styles.goalDeadline,
                                    {
                                      color:
                                        dl.color === "error"
                                          ? colors.expense
                                          : dl.color === "warn"
                                            ? colors.gold
                                            : colors.textMuted,
                                    },
                                  ]}
                                >
                                  {dl.text}
                                </Text>
                              )}
                            </View>
                            <View style={styles.goalMetaRow}>
                              <Text style={styles.goalMeta}>
                                {fmt(topGoal.savedAmount)} из{" "}
                                {fmt(topGoal.targetAmount)} {sym}
                              </Text>
                              <Text style={styles.goalPct}>
                                {pct.toFixed(0)}%
                              </Text>
                            </View>
                            <View style={styles.goalBarBg}>
                              <View
                                style={[
                                  styles.goalBarFill,
                                  {
                                    width: `${pct}%`,
                                    backgroundColor:
                                      topGoal.color ?? colors.ice,
                                  },
                                ]}
                              />
                            </View>
                          </View>
                          <TouchableOpacity
                            style={styles.circleBtn}
                            onPress={() => {
                              setAdjustInput("");
                              setAdjustOpen(true);
                            }}
                            hitSlop={8}
                            activeOpacity={0.7}
                          >
                            <Ionicons
                              name="add"
                              size={18}
                              color={colors.income}
                            />
                          </TouchableOpacity>
                        </TouchableOpacity>
                      );
                    })()}

                  {/* Заголовок секции последних операций + кнопка добавления. */}
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>Последние операции</Text>
                    <TouchableOpacity
                      style={styles.circleBtn}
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
                // Заголовок дня.
                if (item.kind === "header") {
                  return (
                    <Text style={styles.dayHeader}>
                      {fmtDayHeader(item.date)}
                    </Text>
                  );
                }
                // Строка операции: иконка категории, название, заметка, сумма.
                const tx = item.data;
                const isIncome = tx.type === "income";
                return (
                  <TouchableOpacity
                    style={styles.txRow}
                    activeOpacity={0.7}
                    onPress={() =>
                      router.push({
                        pathname: "/edit/[id]",
                        params: { id: String(tx.id) },
                      })
                    }
                    onLongPress={() =>
                      setPendingDelete({ kind: "tx", id: tx.id })
                    }
                    delayLongPress={350}
                  >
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
                      {/* Счёт показывается только на сводной странице. */}
                      {page.accountId == null && tx.accountName && (
                        <Text style={styles.txAccountName}>
                          {tx.accountName}
                        </Text>
                      )}
                    </View>
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                // Совсем пусто — онбординг с кнопкой добавления.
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

      {/* Быстрые шаблоны и шторка быстрого добавления
          работают с счётом текущей страницы пейджера. */}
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
      <Modal
        visible={adjustOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAdjustOpen(false)}
      >
        <View style={styles.adjustOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAdjustOpen(false)}
          />
          <View style={styles.adjustSheet}>
            <View style={styles.adjustHandle} />
            <Text style={styles.adjustTitle}>
              Пополнить «{topGoal?.name ?? ""}»
            </Text>
            <View style={styles.adjustAmountRow}>
              <TextInput
                style={styles.adjustInput}
                value={adjustInput}
                onChangeText={(t) => setAdjustInput(t.replace(/[^\d.,]/g, ""))}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
                autoFocus
              />
              <Text style={styles.adjustCurrency}>
                {topGoal ? symbolFor(topGoal.currency) : ""}
              </Text>
            </View>
            <TouchableOpacity
              style={[
                styles.adjustSaveBtn,
                {
                  opacity: Number(adjustInput.replace(",", ".")) > 0 ? 1 : 0.4,
                },
              ]}
              onPress={saveAdjust}
              disabled={
                !(Number(adjustInput.replace(",", ".")) > 0) || adjustSaving
              }
              activeOpacity={0.85}
            >
              <Text style={styles.adjustSaveText}>Пополнить</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <ConfirmDialog
        visible={pendingDelete !== null}
        title="Удалить операцию?"
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={async () => {
          if (!pendingDelete) return;
          try {
            await deleteTransaction(pendingDelete.id);
            setPendingDelete(null);
            await load();
          } catch (e) {
            console.error(e);
          }
        }}
        onCancel={() => setPendingDelete(null)}
      />
    </View>
  );
}

/**
 * Стили экрана. Зависят только от палитры темы,
 * поэтому собираются один раз на тему, а не на каждый рендер.
 */
const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    /* --- Основа --- */
    screen: { flex: 1, backgroundColor: colors.background },
    page: { paddingHorizontal: 16 },
    listContent: { paddingBottom: 8 },

    /* --- Индикатор пейджера --- */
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

    /* --- Карточка баланса --- */
    balanceCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      paddingVertical: 22,
      alignItems: "center",
      marginBottom: 24,
    },
    balanceLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
    },
    balanceHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      width: "100%",
      marginBottom: 8,
    },
    balance: { ...typeStyles.balance, color: colors.goldBright },
    balanceRow: { flexDirection: "row", gap: 24, marginTop: 12 },
    balanceCol: { alignItems: "center", gap: 2 },
    balanceSub: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 11,
    },
    income: { ...typeStyles.amount, color: colors.income },
    expense: { ...typeStyles.amount, color: colors.expense },

    /* --- Предупреждение о неполном своде --- */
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
      ...typeStyles.caption,
      color: colors.gold,
      textAlign: "center",
      flexShrink: 1,
    },

    /* --- Регулярные операции --- */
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
      ...typeStyles.caption,
      fontSize: 12,
      color: colors.textMuted,
      fontWeight: "600",
      minWidth: 52,
    },
    upcomingName: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      flex: 1,
    },
    upcomingAmount: {
      ...typeStyles.caption,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },

    /* --- Секция «Последние операции» --- */
    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 4,
    },
    sectionTitle: { ...typeStyles.h2, color: colors.textPrimary },
    circleBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },

    /* --- Строка операции --- */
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
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    txNote: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    txAmount: {
      ...typeStyles.amount,
      fontVariant: ["tabular-nums"],
    },
    txAmountBlock: { alignItems: "flex-end" },
    txAccountName: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 10,
      marginTop: 1,
    },

    /* --- Пустое состояние --- */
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
    emptyTitle: { ...typeStyles.h2, color: colors.textPrimary },
    emptyHint: {
      ...typeStyles.caption,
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
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },

    /* --- Заголовки дней --- */
    dayHeader: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textTransform: "capitalize",
      marginTop: 12,
      marginBottom: 6,
      paddingHorizontal: 2,
    },

    /* --- Скелетон загрузки --- */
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

    /* --- Контейнер быстрых шаблонов --- */
    templatesBottom: {
      paddingHorizontal: 16,
      paddingTop: 8,
      paddingBottom: 88,
      backgroundColor: colors.background,
    },
    goalCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      padding: 12,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      marginBottom: 16,
    },
    goalIcon: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    goalBody: { flex: 1, gap: 4 },
    goalTopRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
    },
    goalName: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
      flex: 1,
    },
    goalPct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    goalBarBg: {
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.surfaceLight,
      overflow: "hidden",
    },
    goalBarFill: { height: "100%", borderRadius: 3 },
    goalMeta: {
      ...typeStyles.caption,
      color: colors.textMuted,
    },
    goalDeadline: {
      ...typeStyles.caption,
      fontSize: 11,
      fontWeight: "700",
      marginLeft: 8,
    },
    goalMetaRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    adjustOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    adjustSheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      paddingHorizontal: 20,
      paddingBottom: 28,
      paddingTop: 8,
    },
    adjustHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginBottom: 12,
    },
    adjustTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
      marginBottom: 16,
    },
    adjustAmountRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      marginBottom: 16,
    },
    adjustInput: {
      flex: 1,
      ...typeStyles.balance,
      fontSize: 36,
      color: colors.textPrimary,
      textAlign: "right",
      paddingVertical: 12,
    },
    adjustCurrency: {
      ...typeStyles.h2,
      color: colors.textMuted,
      marginLeft: 8,
    },
    adjustSaveBtn: {
      paddingVertical: 16,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
      alignItems: "center",
    },
    adjustSaveText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
    balanceUsd: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 12,
      marginTop: 2,
    },
  });
