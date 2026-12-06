import { useCallback, useMemo, useRef, useState } from "react";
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
  deleteTransaction,
  deleteTransactions,
  getTransactionsByRange,
  getTransactionsByMonth,
  type TransactionWithCategory,
  type TxType,
} from "../../db/transactions";
import {
  deleteTransfer,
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

const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

const toYmd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const todayYmd = () => toYmd(new Date());
const weekAgoYmd = () => {
  const d = new Date();
  d.setDate(d.getDate() - 6);
  return toYmd(d);
};

const shiftMonth = (key: string, delta: number) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + delta, 1));
};

const formatMonthLabel = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString("ru-RU", {
    month: "long",
    year: "numeric",
  });
};

const formatDateLabel = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    weekday: "short",
  });
};

type HistoryTab = "operations" | "stats";
type TxFilter = "all" | TxType | "transfer";
const NO_CATEGORY = -1;

type HistoryItem =
  | { kind: "tx"; data: TransactionWithCategory }
  | { kind: "transfer"; data: TransferWithAccounts };

type FlatItem = { kind: "section"; date: string } | HistoryItem;

const itemKey = (item: FlatItem) => {
  if (item.kind === "section") return `sec-${item.date}`;
  if (item.kind === "tx") return `tx-${item.data.id}`;
  return `tr-${item.data.id}`;
};

export default function HistoryScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const toast = useToast();

  const [tab, setTab] = useState<HistoryTab>("operations");
  const [filter, setFilter] = useState<TxFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [accountFilter, setAccountFilter] = useState<number | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(monthKey(new Date()));
  const [period, setPeriod] = useState<"month" | "week" | "today">("month");
  const [txs, setTxs] = useState<TransactionWithCategory[]>([]);
  const [transfers, setTransfers] = useState<TransferWithAccounts[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{
    kind: "tx" | "transfer";
    id: number;
  } | null>(null);

  const currentMonthKey = monthKey(new Date());
  const isCurrentMonth = month === currentMonthKey;
  const selectionActive = selectedIds.size > 0;
  const activeFilterCount =
    (accountFilter !== null ? 1 : 0) +
    (categoryFilter !== null ? 1 : 0) +
    (tagFilter !== null ? 1 : 0);

  const load = useCallback(async () => {
    setLoading(true);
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
    }
  }, [month, accountFilter, period]);

  useFocusEffect(
    useCallback(() => {
      load();
      getAccounts().then(setAccounts);
      setSelectedIds(new Set());
    }, [load])
  );

  const openSwipeRef = useRef<{ close: () => void } | null>(null);

  const handleSwipeOpen = (handle: { close: () => void } | null) => {
    if (openSwipeRef.current && openSwipeRef.current !== handle) {
      openSwipeRef.current.close();
    }
    openSwipeRef.current = handle;
  };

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
    if (hasNull)
      list.push({ id: NO_CATEGORY, name: "Без категории", emoji: null });
    return list;
  }, [txs, filter]);

  const selectedCategory = useMemo(
    () => activeCategories.find((c) => c.id === categoryFilter) ?? null,
    [activeCategories, categoryFilter]
  );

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

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items: HistoryItem[] = [];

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

  const toggleSelection = (key: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const handlePress = (item: HistoryItem) => {
    if (selectionActive) {
      toggleSelection(itemKey(item));
      return;
    }
    if (item.kind === "tx") {
      router.push({
        pathname: "/edit/[id]",
        params: { id: String(item.data.id) },
      });
    } else {
      router.push({
        pathname: "/transfer",
        params: { id: String(item.data.id) },
      });
    }
  };

  const handleLongPress = (item: HistoryItem) => {
    toggleSelection(itemKey(item));
  };

  const applySavedFilter = (f: SavedFilter) => {
    setFilter(f.type);
    setCategoryFilter(f.categoryId);
    setTagFilter(f.tag);
    setSelectedIds(new Set());
  };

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

  const confirmSingleDelete = async () => {
    if (!pendingDelete) return;
    try {
      if (pendingDelete.kind === "tx")
        await deleteTransaction(pendingDelete.id);
      else await deleteTransfer(pendingDelete.id);
      setPendingDelete(null);
      await load();
      toast.show(
        pendingDelete.kind === "tx" ? "Операция удалена" : "Перевод удалён",
        "success"
      );
    } catch (e) {
      console.error("Не удалось удалить:", e);
      setPendingDelete(null);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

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

  return (
    <View style={styles.container}>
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
            <TouchableOpacity
              onPress={() => router.push("/search")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Поиск по всей истории"
            >
              <Ionicons name="search" size={22} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>
          <View style={styles.tabsRow}>
            <TouchableOpacity
              style={[styles.tab, tab === "operations" && styles.tabActive]}
              onPress={() => setTab("operations")}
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
              onPress={() => setTab("stats")}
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
            <View style={styles.periodRow}>
              <TouchableOpacity
                style={[
                  styles.periodChip,
                  period === "month" && styles.periodChipActive,
                ]}
                onPress={() => setPeriod("month")}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.periodText,
                    period === "month" && styles.periodTextActive,
                  ]}
                >
                  Месяц
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.periodChip,
                  period === "week" && styles.periodChipActive,
                ]}
                onPress={() => setPeriod("week")}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.periodText,
                    period === "week" && styles.periodTextActive,
                  ]}
                >
                  7 дней
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.periodChip,
                  period === "today" && styles.periodChipActive,
                ]}
                onPress={() => setPeriod("today")}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.periodText,
                    period === "today" && styles.periodTextActive,
                  ]}
                >
                  Сегодня
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {period === "month" ? (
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
                  <Text style={styles.monthHint}>вернуться к текущему</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.monthBtn}
                onPress={() => changeMonth(1)}
              >
                <Text style={styles.monthArrow}>›</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <Text style={styles.periodLabel}>
              {period === "today" ? "Сегодня" : "Последние 7 дней"}
            </Text>
          )}

          {tab === "operations" && (
            <>
              <View style={styles.searchRow}>
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Поиск по заметке, категории или счёту"
                  placeholderTextColor={colors.textMuted}
                  autoCorrect={false}
                  returnKeyType="search"
                />
                {hasQuery && (
                  <TouchableOpacity
                    style={styles.clearBtn}
                    onPress={() => setQuery("")}
                    hitSlop={8}
                  >
                    <Text style={styles.clearText}>✕</Text>
                  </TouchableOpacity>
                )}
              </View>

              <View style={styles.filterRow}>
                <FilterChip
                  label="Все"
                  active={filter === "all"}
                  onPress={() => handleSetTypeFilter("all")}
                />
                <FilterChip
                  label="Расходы"
                  active={filter === "expense"}
                  activeColor={colors.expense}
                  onPress={() => handleSetTypeFilter("expense")}
                />
                <FilterChip
                  label="Доходы"
                  active={filter === "income"}
                  activeColor={colors.income}
                  onPress={() => handleSetTypeFilter("income")}
                />
                <FilterChip
                  label="Переводы"
                  active={filter === "transfer"}
                  activeColor={colors.iceDeep}
                  onPress={() => handleSetTypeFilter("transfer")}
                />
                <TouchableOpacity
                  style={styles.filtersBtn}
                  onPress={() => setFiltersOpen(true)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Фильтры"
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

              {(accountFilter !== null ||
                categoryFilter !== null ||
                tagFilter !== null) && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  style={{ flexGrow: 0, flexShrink: 0 }}
                  contentContainerStyle={styles.activeFiltersRow}
                >
                  {accountFilter !== null && (
                    <View style={styles.activeFilterChip}>
                      <Text style={styles.activeFilterText}>
                        {accounts.find((a) => a.id === accountFilter)?.name ??
                          "Счёт"}
                      </Text>
                      <TouchableOpacity
                        onPress={() => setAccountFilter(null)}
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

      {tab === "operations" ? (
        loading ? (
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
            data={flatItems}
            keyExtractor={itemKey}
            getItemType={(item) => item.kind}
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
                    onPress={() => handlePress(item)}
                    onLongPress={() => handleLongPress(item)}
                    onDelete={() =>
                      setPendingDelete({ kind: "tx", id: item.data.id })
                    }
                    onSwipeOpen={handleSwipeOpen}
                  />
                );
              }
              return (
                <TransferItem
                  transfer={item.data}
                  selectable={selectionActive}
                  selected={selected}
                  onPress={() => handlePress(item)}
                  onLongPress={() => handleLongPress(item)}
                  onDelete={() =>
                    setPendingDelete({ kind: "transfer", id: item.data.id })
                  }
                  onSwipeOpen={handleSwipeOpen}
                />
              );
            }}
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
        )
      ) : (
        <HistoryStats month={month} accountId={accountFilter} />
      )}

      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={styles.sheetOverlay}>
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
              {accounts.length > 1 && (
                <>
                  <Text style={styles.sheetSectionLabel}>Счёт</Text>
                  <View style={styles.sheetChips}>
                    <TouchableOpacity
                      style={[
                        styles.sheetChip,
                        accountFilter === null && styles.sheetChipActive,
                      ]}
                      onPress={() => setAccountFilter(null)}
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
                    {accounts.map((a) => {
                      const active = accountFilter === a.id;
                      return (
                        <TouchableOpacity
                          key={a.id}
                          style={[
                            styles.sheetChip,
                            active && styles.sheetChipActive,
                          ]}
                          onPress={() => setAccountFilter(a.id)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.sheetChipText,
                              active && styles.sheetChipTextActive,
                            ]}
                          >
                            {a.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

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

      <ConfirmDialog
        visible={pendingDelete !== null}
        title={
          pendingDelete?.kind === "transfer"
            ? "Удалить перевод?"
            : "Удалить операцию?"
        }
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={confirmSingleDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </View>
  );
}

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
  const styles = useMemo(() => makeStyles(colors), [colors]);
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

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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
    filterRow: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      marginBottom: 8,
    },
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

    accountRow: {
      gap: 6,
      paddingHorizontal: 16,
      paddingRight: 24,
      marginBottom: 8,
      alignItems: "center",
    },
    accountChip: {
      minHeight: 28,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    accountChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    accountChipText: {
      ...typeStyles.caption,
      fontSize: 11,
      lineHeight: 14,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    accountChipTextActive: { color: colors.onAccent, fontWeight: "700" },

    tagRow: {
      gap: 6,
      paddingHorizontal: 16,
      paddingRight: 24,
      marginBottom: 8,
      alignItems: "center",
    },
    tagChip: {
      minHeight: 26,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    tagChipActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    tagText: {
      ...typeStyles.caption,
      fontSize: 11,
      lineHeight: 14,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    tagTextActive: { color: colors.onAccent, fontWeight: "700" },

    categoryTriggerRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      marginBottom: 8,
      gap: 8,
    },
    categoryTrigger: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    categoryTriggerActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    categoryTriggerText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
      flex: 1,
    },
    categoryTriggerTextActive: { color: colors.onAccent },
    categoryTriggerChevron: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginLeft: 8,
    },
    categoryClearBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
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
      maxHeight: "70%",
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
    },
    pickerTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      marginBottom: 12,
      textAlign: "center",
    },
    pickerList: { flexGrow: 0 },
    pickerItem: {
      paddingVertical: 12,
      paddingHorizontal: 12,
      borderRadius: radius.m,
      marginBottom: 4,
    },
    pickerItemActive: { backgroundColor: colors.iceDeep },
    pickerItemText: { ...typeStyles.body, color: colors.textPrimary },
    pickerItemTextActive: {
      color: colors.onAccent,
      fontWeight: "700",
    },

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
  });
