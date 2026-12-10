/**
 * Экран «История» — лента операций и переводов со статистикой.
 *
 * Возможности:
 *   - две вкладки: «Операции» (FlashList с группировкой по датам)
 *     и «Статистика» (HistoryStats за выбранный месяц);
 *   - периоды: месяц (с перелистыванием) / 7 дней / сегодня;
 *   - фильтры по типу, счёту, категории и тегам (bottom sheet),
 *     плюс сохранённые фильтры (SavedFilters);
 *   - поиск по заметке, категории и счёту;
 *   - удаление записей: одиночное (свайп) и массовое (режим выбора
 *     через длинное нажатие), с подтверждением через ConfirmDialog;
 *   - одновременное раскрытие только одного свайп-элемента списка.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PagerView from "react-native-pager-view";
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
import { useFocusEffect, useRouter } from "expo-router";
import { FlashList } from "@shopify/flash-list";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  deleteTransactions,
  getTransactionsByRange,
  getTransactionsByMonth,
  type TransactionWithCategory,
  type TxType,
} from "../../db/transactions";
import {
  deleteTransfers,
  getTransfersByRange,
  getTransfersByMonth,
  type TransferWithAccounts,
} from "../../db/transfers";
import { getAccounts, type Account } from "../../db/accounts";
import TransactionItem from "../../components/TransactionItem";
import TransferItem from "../../components/TransferItem";
import ConfirmDialog from "../../components/ConfirmDialog";
import HistoryStats from "../../components/HistoryStats";
import EmptyState from "../../components/EmptyState";
import Skeleton from "../../components/Skeleton";
import SavedFilters from "../../components/SavedFilters";
import type { SavedFilter } from "../../db/savedFilters";
import { useToast, humanError } from "../../components/Toast";
import { extractTags, hasTag } from "../../utils/tags";

/* ------------------------------------------------------------------ */
/* Вспомогательные функции работы с датами                             */
/* ------------------------------------------------------------------ */

/** Ключ месяца в формате "YYYY-MM". */
const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Дата в формате "YYYY-MM-DD" (формат, который ждёт БД). */
const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const todayYmd = () => toYmd(new Date());

/** Начало недели «последних 7 дней» — 6 дней назад включительно. */
const weekAgoYmd = () => {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return toYmd(d);
};

/** Сдвигает ключ месяца на delta месяцев (безопасно переходит через год). */
const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
};

/** "2025-03" -> "март 2025" для заголовка периода. */
const formatMonthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("ru-RU", {
    month: "long",
    year: "numeric",
  });
};

/** "2025-03-08" -> "8 марта, сб" для заголовка секции списка. */
const formatDateLabel = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    weekday: "short",
  });
};

/* ------------------------------------------------------------------ */
/* Типы и константы                                                    */
/* ------------------------------------------------------------------ */

type HistoryTab = "operations" | "stats";
type TxFilter = "all" | TxType | "transfer";

/** Псевдо-id для виртуального пункта «Без категории». */
const NO_CATEGORY = -1;

/** Элемент ленты: обычная операция или перевод. */
type HistoryItem =
  | { kind: "tx"; data: TransactionWithCategory }
  | { kind: "transfer"; data: TransferWithAccounts };

/** Плоский элемент списка FlashList: либо заголовок-разделитель, либо запись. */
type FlatItem = { kind: "section"; date: string } | HistoryItem;

/** Стабильный ключ элемента (нужен для режима выбора). */
const itemKey = (item: FlatItem) => {
  if (item.kind === "section") return `sec-${item.date}`;
  if (item.kind === "tx") return `tx-${item.data.id}`;
  return `tr-${item.data.id}`;
};

const renderKey = (item: FlatItem) =>
  item.kind === "section"
    ? `section-${item.date}`
    : item.kind === "tx"
      ? `tx-${item.data.id}`
      : `tr-${item.data.id}`;

const renderItemType = (item: FlatItem) => item.kind;

const filterLabel = (f: TxFilter) =>
  f === "expense"
    ? "Расходы"
    : f === "income"
      ? "Доходы"
      : f === "transfer"
        ? "Переводы"
        : "Все";

const periodShort = (p: "month" | "week" | "today", m: string) =>
  p === "today" ? "Сегодня" : p === "week" ? "7 дней" : formatMonthLabel(m);

/* ------------------------------------------------------------------ */
/* Экран истории                                                       */
/* ------------------------------------------------------------------ */

export default function HistoryScreen() {
  const { colors } = useTheme();
  // Стили пересобираются только при смене темы.
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const toast = useToast();

  const firstLoad = useRef(true);
  const flashRef = useRef<any>(null);
  const scrollY = useRef(0);
  const pagerRef = useRef<any>(null);

  // --- Состояние вкладок и фильтров ---
  const [tab, setTab] = useState<HistoryTab>("operations");
  const [filter, setFilter] = useState<TxFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [accountFilter, setAccountFilter] = useState<number | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [accountSheetOpen, setAccountSheetOpen] = useState(false);
  const [typeSheetOpen, setTypeSheetOpen] = useState(false);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [query, setQuery] = useState("");

  // --- Состояние периода и данных ---
  const [month, setMonth] = useState(monthKey(new Date()));
  const [period, setPeriod] = useState<"month" | "week" | "today">("month");
  const [txs, setTxs] = useState<TransactionWithCategory[]>([]);
  const [transfers, setTransfers] = useState<TransferWithAccounts[]>([]);
  const [loading, setLoading] = useState(true);

  // --- Режим массового выбора и удаления ---
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);

  const currentMonthKey = monthKey(new Date());
  const isCurrentMonth = month === currentMonthKey;
  const selectionActive = selectedIds.size > 0;
  // Количество активных доп. фильтров — для бейджа на кнопке «Фильтры».
  const activeFilterCount =
    (accountFilter !== null ? 1 : 0) +
    (categoryFilter !== null ? 1 : 0) +
    (tagFilter !== null ? 1 : 0);

  /**
   * Загрузка операций и переводов под текущий период.
   * Ошибки не перехватываются намеренно: вызывающий код (useFocusEffect)
   * управляет индикатором, а данные остаются предыдущими.
   */
  const load = useCallback(async () => {
    if (firstLoad.current) setLoading(true);
    try {
      let t: TransactionWithCategory[];
      let tr: TransferWithAccounts[];
      if (period === "month") {
        [t, tr] = await Promise.all([
          getTransactionsByMonth(month, accountFilter),
          getTransfersByMonth(month, accountFilter),
        ]);
      } else {
        const from = period === "today" ? todayYmd() : weekAgoYmd();
        const to = todayYmd();
        [t, tr] = await Promise.all([
          getTransactionsByRange(from, to, accountFilter),
          getTransfersByRange(from, to, accountFilter),
        ]);
      }
      setTxs(t);
      setTransfers(tr);
    } finally {
      setLoading(false);
      firstLoad.current = false;
    }
  }, [month, accountFilter, period]);

  // При каждом фокусе: перезагрузка данных, список счетов и сброс выбора.
  useFocusEffect(
    useCallback(() => {
      load();
      getAccounts().then(setAccounts);
      setSelectedIds(new Set());
      // После возврата с edit/transfer восстановить позицию скролла.
      const off = scrollY.current;
      if (off > 0) {
        setTimeout(() => {
          flashRef.current?.scrollToOffset({ offset: off, animated: false });
        }, 60);
      }
    }, [load])
  );

  useEffect(() => {
    scrollY.current = 0;
    flashRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [filter, period, month, accountFilter, categoryFilter, tagFilter, query]);

  // Категории, доступные для фильтра, — собираются из загруженных операций.
  const activeCategories = useMemo(() => {
    if (filter === "transfer") return [];
    const map = new Map<
      number,
      { id: number; name: string; emoji: string | null }
    >();
    let hasNull = false;
    for (const t of txs) {
      if (filter !== "all" && t.type !== filter) continue;
      if (t.categoryId === null) {
        hasNull = true;
        continue;
      }
      if (!map.has(t.categoryId)) {
        map.set(t.categoryId, {
          id: t.categoryId,
          name: t.categoryName ?? "Без категории",
          emoji: t.categoryEmoji,
        });
      }
    }
    const list = [...map.values()];
    // Операции без категории отображаются отдельным пунктом.
    if (hasNull)
      list.push({ id: NO_CATEGORY, name: "Без категории", emoji: null });
    return list;
  }, [txs, filter]);

  /** Выбранная категория — для отображения её имени в чипе фильтра. */
  const selectedCategory = useMemo(
    () => activeCategories.find((c) => c.id === categoryFilter) ?? null,
    [activeCategories, categoryFilter]
  );

  // Теги из заметок операций (уникальные, в порядке первого появления).
  const allTags = useMemo(() => {
    if (filter === "transfer") return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const t of txs) {
      if (filter !== "all" && t.type !== filter) continue;
      for (const tag of extractTags(t.note)) {
        const key = tag.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          out.push(tag);
        }
      }
    }
    return out;
  }, [txs, filter]);

  // Применение фильтров и поиска к операциям и переводам.
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items: HistoryItem[] = [];

    // Переводы показываются только на «Все» и «Переводы»;
    // поиск — по заметке и названиям обоих счетов.
    if (filter === "all" || filter === "transfer") {
      for (const tr of transfers) {
        if (q) {
          const inNote = tr.note?.toLowerCase().includes(q) ?? false;
          const inFrom = tr.fromAccountName?.toLowerCase().includes(q) ?? false;
          const inTo = tr.toAccountName?.toLowerCase().includes(q) ?? false;
          if (!inNote && !inFrom && !inTo) continue;
        }
        items.push({ kind: "transfer", data: tr });
      }
    }

    // Операции: фильтры по типу, категории, тегу и поиску
    // (заметка или название категории).
    if (filter !== "transfer") {
      for (const t of txs) {
        if (filter !== "all" && t.type !== filter) continue;
        if (categoryFilter !== null) {
          if (categoryFilter === NO_CATEGORY) {
            if (t.categoryId !== null) continue;
          } else if (t.categoryId !== categoryFilter) continue;
        }
        if (tagFilter !== null && !hasTag(t.note, tagFilter)) continue;
        if (q) {
          const inNote = t.note?.toLowerCase().includes(q) ?? false;
          const inCategory = t.categoryName?.toLowerCase().includes(q) ?? false;
          if (!inNote && !inCategory) continue;
        }
        items.push({ kind: "tx", data: t });
      }
    }

    return items;
  }, [txs, transfers, filter, query, categoryFilter, tagFilter]);

  // Разбиение ленты на секции по датам: новые сверху.
  const flatItems = useMemo<FlatItem[]>(() => {
    const groups: Record<string, HistoryItem[]> = {};
    for (const item of filteredItems) {
      (groups[item.data.date] ??= []).push(item);
    }
    const out: FlatItem[] = [];
    for (const [date, items] of Object.entries(groups).sort(([a], [b]) =>
      b.localeCompare(a)
    )) {
      out.push({ kind: "section", date });
      out.push(...items);
    }
    return out;
  }, [filteredItems]);

  /** Смена типа операций сбрасывает фильтры категории и тега. */
  const handleSetTypeFilter = (f: TxFilter) => {
    if (f === filter) return;
    setFilter(f);
    setCategoryFilter(null);
    setTagFilter(null);
  };

  const changeMonth = (delta: number) => {
    if (period !== "month") return;
    setMonth((k) => shiftMonth(k, delta));
    setCategoryFilter(null);
    setTagFilter(null);
    setSelectedIds(new Set());
  };

  const goToToday = () => {
    setMonth(currentMonthKey);
    setCategoryFilter(null);
    setTagFilter(null);
    setSelectedIds(new Set());
  };

  /** Применение сохранённого фильтра из bottom sheet. */
  const applySavedFilter = (f: SavedFilter) => {
    setFilter(f.type);
    setCategoryFilter(f.categoryId);
    setTagFilter(f.tag);
    setSelectedIds(new Set());
  };

  /** Массовое удаление выбранных операций и переводов. */
  const confirmBulkDeleteAction = async () => {
    const keys = [...selectedIds];
    const txIds: number[] = [];
    const trIds: number[] = [];
    for (const k of keys) {
      if (k.startsWith("tx-")) txIds.push(Number(k.slice(3)));
      else if (k.startsWith("tr-")) trIds.push(Number(k.slice(3)));
    }
    try {
      if (txIds.length > 0) await deleteTransactions(txIds);
      if (trIds.length > 0) await deleteTransfers(trIds);
      setConfirmBulkDelete(false);
      setSelectedIds(new Set());
      await load();
      toast.show(
        keys.length === 1 ? "Удалено" : `Удалено ${keys.length}`,
        "success"
      );
    } catch (e) {
      console.error("Не удалось удалить:", e);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  // Текст пустого состояния — отражает, какой именно фильтр дал пусто.
  const hasQuery = query.trim().length > 0;
  const emptyText = hasQuery
    ? "Ничего не найдено"
    : period === "today"
      ? "За сегодня операций нет"
      : period === "week"
        ? "За последние 7 дней операций нет"
        : tagFilter !== null
          ? `Нет операций с тегом #${tagFilter}`
          : categoryFilter === NO_CATEGORY
            ? "Нет операций без категории"
            : categoryFilter !== null
              ? "Нет операций по этой категории"
              : filter === "transfer"
                ? "За этот месяц переводов нет"
                : filter === "all"
                  ? "За этот месяц операций нет"
                  : filter === "expense"
                    ? "За этот месяц расходов нет"
                    : "За этот месяц доходов нет";

  const handleTxPress = useCallback(
    (tx: TransactionWithCategory) => {
      if (selectionActive) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          const k = `tx-${tx.id}`;
          if (next.has(k)) next.delete(k);
          else next.add(k);
          return next;
        });
        return;
      }
      router.push({ pathname: "/edit/[id]", params: { id: String(tx.id) } });
    },
    [selectionActive, router]
  );

  const handleTxLongPress = useCallback((tx: TransactionWithCategory) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const k = `tx-${tx.id}`;
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }, []);

  const handleTransferPress = useCallback(
    (tr: TransferWithAccounts) => {
      if (selectionActive) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          const k = `tr-${tr.id}`;
          if (next.has(k)) next.delete(k);
          else next.add(k);
          return next;
        });
        return;
      }
      router.push({ pathname: "/transfer", params: { id: String(tr.id) } });
    },
    [selectionActive, router]
  );

  const handleTransferLongPress = useCallback((tr: TransferWithAccounts) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      const k = `tr-${tr.id}`;
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }, []);

  return (
    <View style={styles.container}>
      {/* Шапка: в режиме выбора — панель выделения, иначе — заголовок, */}
      {/* вкладки, период, поиск и фильтры. */}
      {selectionActive ? (
        <View style={styles.selectionBar}>
          <TouchableOpacity
            onPress={() => setSelectedIds(new Set())}
            hitSlop={8}
          >
            <Text style={styles.selectionCancel}>Отмена</Text>
          </TouchableOpacity>
          <Text style={styles.selectionCount}>Выбрано: {selectedIds.size}</Text>
          <TouchableOpacity
            style={styles.selectionDeleteBtn}
            onPress={() => setConfirmBulkDelete(true)}
            activeOpacity={0.8}
          >
            <Text style={styles.selectionDeleteText}>Удалить</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <View style={styles.titleRow}>
            <Text style={styles.title}>История</Text>
          </View>

          {/* Переключатель «Операции / Статистика». */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tab, tab === "operations" && styles.tabActive]}
              onPress={() => {
                setTab("operations");
                pagerRef.current?.setPage(0);
              }}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === "operations" && styles.tabTextActive,
                ]}
              >
                Операции
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tab, tab === "stats" && styles.tabActive]}
              onPress={() => {
                setTab("stats");
                pagerRef.current?.setPage(1);
              }}
            >
              <Text
                style={[
                  styles.tabText,
                  tab === "stats" && styles.tabTextActive,
                ]}
              >
                Статистика
              </Text>
            </TouchableOpacity>
          </View>

          {tab === "operations" && (
            <>
              {searchOpen ? (
                <View style={styles.searchExpanded}>
                  <Ionicons name="search" size={16} color={colors.textMuted} />
                  <TextInput
                    style={styles.searchExpandedInput}
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Поиск по заметке, категории, счёту"
                    placeholderTextColor={colors.textMuted}
                    autoFocus
                    autoCorrect={false}
                    returnKeyType="search"
                  />
                  <TouchableOpacity
                    onPress={() => {
                      setSearchOpen(false);
                      setQuery("");
                    }}
                    hitSlop={8}
                  >
                    <Ionicons name="close" size={18} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.toolbar}>
                  <TouchableOpacity
                    style={styles.toolbarIconBtn}
                    onPress={() => setSearchOpen(true)}
                    hitSlop={6}
                  >
                    <Ionicons
                      name="search"
                      size={18}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.toolbarBtn,
                      accountFilter !== null && styles.toolbarBtnActive,
                    ]}
                    onPress={() => setAccountSheetOpen(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.toolbarBtnText,
                        accountFilter !== null && styles.toolbarBtnTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {accountFilter === null
                        ? "Счёт"
                        : (accounts.find((a) => a.id === accountFilter)?.name ??
                          "Счёт")}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={
                        accountFilter !== null
                          ? colors.onAccent
                          : colors.textMuted
                      }
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.toolbarBtn,
                      filter !== "all" && styles.toolbarBtnActive,
                    ]}
                    onPress={() => setTypeSheetOpen(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.toolbarBtnText,
                        filter !== "all" && styles.toolbarBtnTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {filterLabel(filter)}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={
                        filter !== "all" ? colors.onAccent : colors.textMuted
                      }
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.toolbarBtn,
                      period !== "month" && styles.toolbarBtnActive,
                    ]}
                    onPress={() => setDateSheetOpen(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.toolbarBtnText,
                        period !== "month" && styles.toolbarBtnTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {periodShort(period, month)}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={12}
                      color={
                        period !== "month" ? colors.onAccent : colors.textMuted
                      }
                    />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.toolbarIconBtn}
                    onPress={() => setFiltersOpen(true)}
                    hitSlop={6}
                  >
                    <Ionicons
                      name="options-outline"
                      size={18}
                      color={colors.textSecondary}
                    />
                    {activeFilterCount > 0 && (
                      <View style={styles.filtersBadge}>
                        <Text style={styles.filtersBadgeText}>
                          {activeFilterCount}
                        </Text>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>
              )}

              {(categoryFilter !== null || tagFilter !== null) && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0, flexShrink: 0 }}
                  contentContainerStyle={styles.activeFiltersRow}
                >
                  {categoryFilter !== null && (
                    <View style={styles.activeFilterChip}>
                      <Text style={styles.activeFilterText}>
                        {categoryFilter === NO_CATEGORY
                          ? "Без категории"
                          : (selectedCategory?.name ?? "Категория")}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setCategoryFilter(null)}
                        hitSlop={6}
                      >
                        <Ionicons
                          name="close"
                          size={14}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  )}
                  {tagFilter !== null && (
                    <View style={styles.activeFilterChip}>
                      <Text style={styles.activeFilterText}>#{tagFilter}</Text>
                      <TouchableOpacity
                        onPress={() => setTagFilter(null)}
                        hitSlop={6}
                      >
                        <Ionicons
                          name="close"
                          size={14}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  )}
                </ScrollView>
              )}
            </>
          )}
        </>
      )}

      {/* Тело экрана: скелетон -> список операций либо блок статистики. */}

      <PagerView
        ref={pagerRef}
        style={{ flex: 1 }}
        initialPage={0}
        onPageSelected={(e) => {
          const index = e.nativeEvent.position;
          setTab(index === 0 ? "operations" : "stats");
        }}
        scrollEnabled={!selectionActive}
      >
        <View key="operations" style={{ flex: 1 }}>
          {loading ? (
            <View style={styles.skeletonList}>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <View key={i} style={styles.skeletonRow}>
                  <Skeleton width={40} height={40} borderRadius={radius.m} />
                  <View style={styles.skeletonTextBlock}>
                    <Skeleton width="70%" height={14} borderRadius={6} />
                    <Skeleton width="40%" height={12} borderRadius={6} />
                  </View>
                  <Skeleton width={60} height={16} borderRadius={6} />
                </View>
              ))}
            </View>
          ) : (
            <FlashList
              ref={flashRef}
              data={flatItems}
              keyExtractor={renderKey}
              getItemType={renderItemType}
              extraData={selectedIds}
              onScroll={(e) => {
                scrollY.current = e.nativeEvent.contentOffset.y;
              }}
              scrollEventThrottle={16}
              renderItem={({ item }) => {
                if (item.kind === "section") {
                  return (
                    <Text style={styles.sectionHeader}>
                      {formatDateLabel(item.date)}
                    </Text>
                  );
                }
                const key = itemKey(item);
                const selected = selectedIds.has(key);
                if (item.kind === "tx") {
                  return (
                    <TransactionItem
                      tx={item.data}
                      selectable={selectionActive}
                      selected={selected}
                      onPress={handleTxPress}
                      onLongPress={handleTxLongPress}
                    />
                  );
                }
                return (
                  <TransferItem
                    transfer={item.data}
                    selectable={selectionActive}
                    selected={selected}
                    onPress={handleTransferPress}
                    onLongPress={handleTransferLongPress}
                  />
                );
              }}
              // Пусто из-за фильтров/поиска — просто текст,
              // совершенно пустой период — полноценный EmptyState с CTA.
              ListEmptyComponent={
                hasQuery ||
                categoryFilter !== null ||
                tagFilter !== null ||
                filter !== "all" ? (
                  <Text style={styles.empty}>{emptyText}</Text>
                ) : (
                  <EmptyState
                    icon="list-outline"
                    title="Операций нет"
                    description={
                      period === "month"
                        ? `За ${formatMonthLabel(month).toLowerCase()} ничего не записано. Добавь первую операцию или переключись на другой месяц.`
                        : period === "today"
                          ? "За сегодня ничего не записано."
                          : "За последние 7 дней ничего не записано."
                    }
                    actionLabel="Добавить операцию"
                    onAction={() => router.push("/add")}
                  />
                )
              }
              contentContainerStyle={styles.listContent}
              keyboardShouldPersistTaps="handled"
            />
          )}
        </View>

        <View key="stats" style={{ flex: 1 }}>
          <HistoryStats month={month} accountId={accountFilter} />
        </View>
      </PagerView>

      {/* Bottom sheet с фильтрами: счёт, категория, теги, сохранённые. */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          {/* Закрытие тапом по затемнению. */}
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFiltersOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Фильтры</Text>
              <TouchableOpacity
                onPress={() => setFiltersOpen(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.sheetContent}>
              {/* Счёт — показывается, только если счетов больше одного. */}

              {/* Категория — недоступна на вкладке «Переводы». */}
              {filter !== "transfer" && activeCategories.length > 0 && (
                <>
                  <Text style={styles.sheetSectionLabel}>Категория</Text>
                  <View style={styles.sheetChips}>
                    <TouchableOpacity
                      style={[
                        styles.sheetChip,
                        categoryFilter === null && styles.sheetChipActive,
                      ]}
                      onPress={() => setCategoryFilter(null)}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.sheetChipText,
                          categoryFilter === null && styles.sheetChipTextActive,
                        ]}
                      >
                        Все
                      </Text>
                    </TouchableOpacity>
                    {activeCategories.map((c) => {
                      const active = categoryFilter === c.id;
                      return (
                        <TouchableOpacity
                          key={c.id}
                          style={[
                            styles.sheetChip,
                            active && styles.sheetChipActive,
                          ]}
                          onPress={() => setCategoryFilter(c.id)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.sheetChipText,
                              active && styles.sheetChipTextActive,
                            ]}
                          >
                            {c.emoji ? `${c.emoji} ` : ""}
                            {c.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Теги из заметок — недоступны на вкладке «Переводы». */}
              {filter !== "transfer" && allTags.length > 0 && (
                <>
                  <Text style={styles.sheetSectionLabel}>Теги</Text>
                  <View style={styles.sheetChips}>
                    {allTags.map((tag) => {
                      const active = tagFilter === tag;
                      return (
                        <TouchableOpacity
                          key={tag}
                          style={[
                            styles.sheetChip,
                            active && styles.sheetChipActive,
                          ]}
                          onPress={() => setTagFilter(active ? null : tag)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.sheetChipText,
                              active && styles.sheetChipTextActive,
                            ]}
                          >
                            #{tag}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              {/* Сохранённые фильтры — недоступны на вкладке «Переводы». */}
              {filter !== "transfer" && (
                <>
                  <Text style={styles.sheetSectionLabel}>Сохранённые</Text>
                  <SavedFilters
                    current={{
                      type: filter,
                      categoryId: categoryFilter,
                      tag: tagFilter,
                    }}
                    categoryName={selectedCategory?.name ?? null}
                    onApply={(f) => {
                      applySavedFilter(f);
                      setFiltersOpen(false);
                    }}
                  />
                </>
              )}
            </ScrollView>
            <TouchableOpacity
              style={styles.sheetDone}
              onPress={() => setFiltersOpen(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.sheetDoneText}>Готово</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Sheet «Счёт» */}
      <Modal
        visible={accountSheetOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAccountSheetOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAccountSheetOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Счёт</Text>
              <TouchableOpacity
                onPress={() => setAccountSheetOpen(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={styles.sheetContent}>
              {accounts.length <= 1 ? (
                <Text style={styles.empty}>Доступен только один счёт</Text>
              ) : (
                <View style={styles.sheetChips}>
                  <TouchableOpacity
                    style={[
                      styles.sheetChip,
                      accountFilter === null && styles.sheetChipActive,
                    ]}
                    onPress={() => {
                      setAccountFilter(null);
                      setAccountSheetOpen(false);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.sheetChipText,
                        accountFilter === null && styles.sheetChipTextActive,
                      ]}
                    >
                      Все счёта
                    </Text>
                  </TouchableOpacity>
                  {accounts.map((a) => (
                    <TouchableOpacity
                      key={a.id}
                      style={[
                        styles.sheetChip,
                        accountFilter === a.id && styles.sheetChipActive,
                      ]}
                      onPress={() => {
                        setAccountFilter(a.id);
                        setAccountSheetOpen(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.sheetChipText,
                          accountFilter === a.id && styles.sheetChipTextActive,
                        ]}
                      >
                        {a.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </View>
          </View>
        </View>
      </Modal>

      {/* Sheet «Тип» */}
      <Modal
        visible={typeSheetOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setTypeSheetOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setTypeSheetOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Тип операции</Text>
              <TouchableOpacity
                onPress={() => setTypeSheetOpen(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={styles.sheetContent}>
              <View style={styles.sheetChips}>
                {(["all", "expense", "income", "transfer"] as TxFilter[]).map(
                  (f) => (
                    <TouchableOpacity
                      key={f}
                      style={[
                        styles.sheetChip,
                        filter === f && styles.sheetChipActive,
                      ]}
                      onPress={() => {
                        handleSetTypeFilter(f);
                        setTypeSheetOpen(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.sheetChipText,
                          filter === f && styles.sheetChipTextActive,
                        ]}
                      >
                        {filterLabel(f)}
                      </Text>
                    </TouchableOpacity>
                  )
                )}
              </View>
            </View>
          </View>
        </View>
      </Modal>

      {/* Sheet «Дата» */}
      <Modal
        visible={dateSheetOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setDateSheetOpen(false)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setDateSheetOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.sheetHandle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Период</Text>
              <TouchableOpacity
                onPress={() => setDateSheetOpen(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={styles.sheetContent}>
              <View style={styles.sheetChips}>
                {(["today", "week", "month"] as const).map((p) => (
                  <TouchableOpacity
                    key={p}
                    style={[
                      styles.sheetChip,
                      period === p && styles.sheetChipActive,
                    ]}
                    onPress={() => setPeriod(p)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.sheetChipText,
                        period === p && styles.sheetChipTextActive,
                      ]}
                    >
                      {p === "today"
                        ? "Сегодня"
                        : p === "week"
                          ? "7 дней"
                          : "Месяц"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {period === "month" && (
                <>
                  <Text style={styles.sheetSectionLabel}>Месяц</Text>
                  <View style={styles.monthRow}>
                    <TouchableOpacity
                      style={styles.monthBtn}
                      onPress={() => changeMonth(-1)}
                    >
                      <Text style={styles.monthArrow}>‹</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.monthLabelWrap}
                      onPress={goToToday}
                      disabled={isCurrentMonth}
                    >
                      <Text
                        style={[
                          styles.monthLabel,
                          !isCurrentMonth && styles.monthLabelLink,
                        ]}
                      >
                        {formatMonthLabel(month)}
                      </Text>
                      {!isCurrentMonth && (
                        <Text style={styles.monthHint}>
                          вернуться к текущему
                        </Text>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.monthBtn}
                      onPress={() => changeMonth(1)}
                    >
                      <Text style={styles.monthArrow}>›</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
            <TouchableOpacity
              style={styles.sheetDone}
              onPress={() => setDateSheetOpen(false)}
              activeOpacity={0.85}
            >
              <Text style={styles.sheetDoneText}>Готово</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Подтверждение массового удаления. */}
      <ConfirmDialog
        visible={confirmBulkDelete}
        title={
          selectedIds.size === 1
            ? "Удалить запись?"
            : `Удалить ${selectedIds.size} записей?`
        }
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={confirmBulkDeleteAction}
        onCancel={() => setConfirmBulkDelete(false)}
      />
    </View>
  );
}

/**
 * Чип типа операций («Все», «Расходы», …).
 * Активный цвет можно переопределить (расходы — красный, доходы — зелёный).
 *
 * Стили вынесены в отдельную фабрику: чипу нужен лишь маленький
 * набор стилей, а не весь makeStyles экрана.
 */
function FilterChip({
  label,
  active,
  activeColor,
  onPress,
}: {
  label: string;
  active: boolean;
  activeColor?: string;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  // Собираются один раз на тему.
  const styles = useMemo(() => makeChipStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[
        styles.filterChip,
        active && {
          backgroundColor: activeColor ?? colors.goldBright,
          borderColor: activeColor ?? colors.goldBright,
        },
      ]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Text
        style={[styles.filterText, active && styles.filterTextActive]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

/**
 * Стили чипа типа операций. Зависят только от палитры темы.
 */
const makeChipStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    filterChip: {
      flex: 1,
      minHeight: 32,
      paddingHorizontal: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    filterText: {
      ...typeStyles.caption,
      fontSize: 12,
      lineHeight: 16,
      color: colors.textSecondary,
      fontWeight: "600",
      textAlign: "center",
    },
    filterTextActive: { color: colors.onAccent },
  });

/* ------------------------------------------------------------------ */
/* Стили                                                               */
/* ------------------------------------------------------------------ */

/**
 * Стили экрана. Зависят только от палитры темы,
 * поэтому собираются один раз на тему, а не на каждый рендер.
 */
const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    /* --- Основа --- */
    container: { flex: 1, backgroundColor: colors.background },
    title: {
      ...typeStyles.h1,
      color: colors.textPrimary,
    },
    titleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      marginBottom: 16,
    },

    /* --- Панель массового выбора --- */
    selectionBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
      marginBottom: 12,
      gap: 12,
    },
    selectionCancel: {
      ...typeStyles.body,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    selectionCount: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "700",
    },
    selectionDeleteBtn: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.expense,
    },
    selectionDeleteText: {
      ...typeStyles.caption,
      color: colors.onAccent,
      fontWeight: "700",
    },

    /* --- Вкладки «Операции / Статистика» --- */
    tabsRow: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    tab: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: radius.m,
      alignItems: "center",
      backgroundColor: colors.surface,
    },
    tabActive: { backgroundColor: colors.goldBright },
    tabText: {
      ...typeStyles.body,
      color: colors.textMuted,
      fontWeight: "600",
    },
    tabTextActive: { color: colors.onAccent },

    /* --- Переключение периода и месяцев --- */
    periodRow: {
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    periodChip: {
      paddingHorizontal: 14,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    periodChipActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    periodText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    periodTextActive: { color: colors.onAccent, fontWeight: "700" },
    periodLabel: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    monthRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      marginBottom: 12,
    },
    monthBtn: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    monthArrow: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      lineHeight: 22,
    },
    monthLabelWrap: { alignItems: "center" },
    monthLabel: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textTransform: "capitalize",
    },
    monthLabelLink: { color: colors.gold },
    monthHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 2,
    },

    /* --- Поиск --- */
    searchRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    searchInput: {
      flex: 1,
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 10,
      paddingRight: 36,
    },
    clearBtn: {
      position: "absolute",
      right: 26,
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
    },
    clearText: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 16,
    },

    /* --- Чипы фильтров --- */
    filterRow: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    /* --- Кнопка «Фильтры» с бейджем количества --- */
    filtersBtn: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    filtersBadge: {
      position: "absolute",
      top: -4,
      right: -4,
      minWidth: 16,
      height: 16,
      paddingHorizontal: 4,
      borderRadius: 8,
      backgroundColor: colors.goldBright,
      alignItems: "center",
      justifyContent: "center",
    },
    filtersBadgeText: {
      ...typeStyles.caption,
      fontSize: 10,
      lineHeight: 12,
      color: colors.onAccent,
      fontWeight: "700",
    },

    /* --- Активные фильтры (горизонтальный ряд чипов) --- */
    activeFiltersRow: {
      gap: 6,
      paddingHorizontal: 16,
      paddingRight: 24,
      marginBottom: 8,
      alignItems: "center",
    },
    activeFilterChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingLeft: 10,
      paddingRight: 8,
      paddingVertical: 5,
      borderRadius: radius.pill,
      backgroundColor: colors.iceDeep,
    },
    activeFilterText: {
      ...typeStyles.caption,
      fontSize: 12,
      color: colors.onAccent,
      fontWeight: "600",
    },

    /* --- Список операций --- */
    sectionHeader: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textTransform: "capitalize",
      marginTop: 16,
      marginBottom: 8,
      paddingHorizontal: 16,
    },
    listContent: {
      paddingHorizontal: 16,
      paddingBottom: 96,
    },
    empty: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 32,
    },

    /* --- Скелетон загрузки --- */
    skeletonList: {
      paddingHorizontal: 16,
      paddingTop: 8,
      gap: 8,
    },
    skeletonRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      gap: 12,
    },
    skeletonTextBlock: {
      flex: 1,
      gap: 6,
    },

    /* --- Bottom sheet фильтров --- */
    sheetOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      maxHeight: "80%",
      paddingBottom: 24,
    },
    sheetHandle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginTop: 8,
    },
    sheetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    sheetTitle: { ...typeStyles.h2, color: colors.textPrimary },
    sheetContent: { paddingHorizontal: 16, paddingBottom: 16, gap: 4 },
    sheetSectionLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 12,
      marginBottom: 8,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "600",
    },
    sheetChips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    sheetChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    sheetChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    sheetChipText: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    sheetChipTextActive: { color: colors.onAccent, fontWeight: "700" },
    sheetDone: {
      marginHorizontal: 16,
      marginTop: 8,
      paddingVertical: 14,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
      alignItems: "center",
    },
    sheetDoneText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
    toolbar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    toolbarBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      height: 36,
      paddingHorizontal: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    toolbarBtnActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    toolbarBtnText: {
      ...typeStyles.caption,
      fontSize: 12,
      color: colors.textSecondary,
      fontWeight: "600",
      flexShrink: 1,
    },
    toolbarBtnTextActive: { color: colors.onAccent },
    toolbarIconBtn: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    searchExpanded: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginBottom: 8,
      paddingHorizontal: 12,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.ice,
    },
    searchExpandedInput: {
      flex: 1,
      ...typeStyles.body,
      color: colors.textPrimary,
      padding: 0,
      height: 32,
    },
  });
