import { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  deleteTransaction,
  deleteTransactions,
  getTransactionsByMonth,
  type TransactionWithCategory,
  type TxType,
} from "../../db/transactions";
import { getAccounts, type Account } from "../../db/accounts";
import TransactionItem from "../../components/TransactionItem";
import ConfirmDialog from "../../components/ConfirmDialog";
import HistoryStats from "../../components/HistoryStats";
import EmptyState from "../../components/EmptyState";
import Skeleton from "../../components/Skeleton";
import { useToast, humanError } from "../../components/Toast";
import { extractTags, hasTag } from "../../utils/tags";
import SavedFilters from "../../components/SavedFilters";
import type { SavedFilter } from "../../db/savedFilters";

const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;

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
type TxFilter = "all" | TxType;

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
  const [categoryPickerOpen, setCategoryPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(monthKey(new Date()));
  const [txs, setTxs] = useState<TransactionWithCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<number | null>(null);

  const currentMonthKey = monthKey(new Date());
  const isCurrentMonth = month === currentMonthKey;
  const selectionActive = selectedIds.size > 0;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setTxs(await getTransactionsByMonth(month, accountFilter));
    } finally {
      setLoading(false);
    }
  }, [month, accountFilter]);

  useFocusEffect(
    useCallback(() => {
      load();
      getAccounts().then(setAccounts);
      setSelectedIds(new Set()); // сброс выбора при возврате на экран
    }, [load]),
  );

  const activeCategories = useMemo(() => {
    const map = new Map<
      number,
      { id: number; name: string; emoji: string | null }
    >();
    for (const t of txs) {
      if (filter !== "all" && t.type !== filter) continue;
      if (t.categoryId === null) continue;
      if (!map.has(t.categoryId)) {
        map.set(t.categoryId, {
          id: t.categoryId,
          name: t.categoryName ?? "Без категории",
          emoji: t.categoryEmoji,
        });
      }
    }
    return [...map.values()];
  }, [txs, filter]);

  const selectedCategory = useMemo(
    () => activeCategories.find((c) => c.id === categoryFilter) ?? null,
    [activeCategories, categoryFilter],
  );
  const allTags = useMemo(() => {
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

  const filteredTxs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return txs.filter((t) => {
      if (filter !== "all" && t.type !== filter) return false;
      if (categoryFilter !== null && t.categoryId !== categoryFilter)
        return false;
      if (tagFilter !== null && !hasTag(t.note, tagFilter)) return false;
      if (!q) return true;
      const inNote = t.note?.toLowerCase().includes(q) ?? false;
      const inCategory = t.categoryName?.toLowerCase().includes(q) ?? false;
      return inNote || inCategory;
    });
  }, [txs, filter, query, categoryFilter, tagFilter]);

  const sections = useMemo(() => {
    const groups: Record<string, TransactionWithCategory[]> = {};
    for (const tx of filteredTxs) (groups[tx.date] ??= []).push(tx);
    return Object.entries(groups)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, data]) => ({ title: date, data }));
  }, [filteredTxs]);

  const handleSetTypeFilter = (f: TxFilter) => {
    if (f === filter) return;
    setFilter(f);
    setCategoryFilter(null);
    setTagFilter(null);
  };

  const applySavedFilter = (f: SavedFilter) => {
    setFilter(f.type);
    setCategoryFilter(f.categoryId);
    setTagFilter(f.tag);
    setSelectedIds(new Set());
  };

  const changeMonth = (delta: number) => {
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

  const toggleSelection = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePress = (id: number) => {
    if (selectionActive) {
      toggleSelection(id);
    } else {
      router.push({
        pathname: "/edit/[id]",
        params: { id: String(id) },
      });
    }
  };

  const handleLongPress = (id: number) => {
    toggleSelection(id);
  };

  const confirmBulkDeleteAction = async () => {
    const ids = [...selectedIds];
    try {
      await deleteTransactions(ids);
      setConfirmBulkDelete(false);
      setSelectedIds(new Set());
      await load();
      toast.show(
        ids.length === 1
          ? "Операция удалена"
          : `Удалено ${ids.length} операций`,
        "success",
      );
    } catch (e) {
      console.error("Не удалось удалить операции:", e);
      toast.show(humanError(e, "Не удалось удалить операции"), "error");
    }
  };

  const confirmSingleDelete = async () => {
    if (pendingDeleteId === null) return;
    const id = pendingDeleteId;
    try {
      await deleteTransaction(id);
      setPendingDeleteId(null);
      await load();
      toast.show("Операция удалена", "success");
    } catch (e) {
      console.error("Не удалось удалить операцию:", e);
      setPendingDeleteId(null);
      toast.show(humanError(e, "Не удалось удалить операцию"), "error");
    }
  };

  const hasQuery = query.trim().length > 0;
  const emptyText = hasQuery
    ? "Ничего не найдено"
    : tagFilter !== null
      ? `Нет операций с тегом #${tagFilter}`
      : categoryFilter !== null
        ? "Нет операций по этой категории"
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
          <Text style={styles.title}>История</Text>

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

          {tab === "operations" && (
            <>
              <View style={styles.searchRow}>
                <TextInput
                  style={styles.searchInput}
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Поиск по заметке или категории"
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
              </View>

              {accounts.length > 1 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.filterRow}
                >
                  <TouchableOpacity
                    style={[
                      styles.filterChip,
                      accountFilter === null && {
                        backgroundColor: colors.goldBright,
                        borderColor: colors.goldBright,
                      },
                    ]}
                    onPress={() => setAccountFilter(null)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        accountFilter === null && styles.filterTextActive,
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
                          styles.filterChip,
                          active && {
                            backgroundColor: colors.iceDeep,
                            borderColor: colors.ice,
                          },
                        ]}
                        onPress={() => setAccountFilter(a.id)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.filterText,
                            active && styles.filterTextActive,
                          ]}
                        >
                          {a.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              <SavedFilters
                current={{
                  type: filter,
                  categoryId: categoryFilter,
                  tag: tagFilter,
                }}
                categoryName={selectedCategory?.name ?? null}
                onApply={applySavedFilter}
              />

              {allTags.length > 0 && (
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.tagRow}
                >
                  {allTags.map((tag) => {
                    const active = tagFilter === tag;
                    return (
                      <TouchableOpacity
                        key={tag}
                        style={[styles.tagChip, active && styles.tagChipActive]}
                        onPress={() => setTagFilter(active ? null : tag)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.tagText,
                            active && styles.tagTextActive,
                          ]}
                        >
                          #{tag}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}

              {activeCategories.length > 0 && (
                <View style={styles.categoryTriggerRow}>
                  <TouchableOpacity
                    style={[
                      styles.categoryTrigger,
                      categoryFilter !== null && styles.categoryTriggerActive,
                    ]}
                    onPress={() => setCategoryPickerOpen(true)}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.categoryTriggerText,
                        categoryFilter !== null &&
                          styles.categoryTriggerTextActive,
                      ]}
                      numberOfLines={1}
                    >
                      {selectedCategory
                        ? `${selectedCategory.emoji ? `${selectedCategory.emoji} ` : ""}${selectedCategory.name}`
                        : "Все категории"}
                    </Text>
                    <Text
                      style={[
                        styles.categoryTriggerChevron,
                        categoryFilter !== null &&
                          styles.categoryTriggerTextActive,
                      ]}
                    >
                      ▾
                    </Text>
                  </TouchableOpacity>
                  {categoryFilter !== null && (
                    <TouchableOpacity
                      style={styles.categoryClearBtn}
                      onPress={() => setCategoryFilter(null)}
                      hitSlop={8}
                    >
                      <Text style={styles.clearText}>✕</Text>
                    </TouchableOpacity>
                  )}
                </View>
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
          <SectionList
            sections={sections}
            keyExtractor={(item) => String(item.id)}
            renderSectionHeader={({ section }) => (
              <Text style={styles.sectionHeader}>
                {formatDateLabel(section.title)}
              </Text>
            )}
            renderItem={({ item }) => (
              <TransactionItem
                tx={item}
                selectable={selectionActive}
                selected={selectedIds.has(item.id)}
                onPress={() => handlePress(item.id)}
                onLongPress={() => handleLongPress(item.id)}
                onDelete={() => setPendingDeleteId(item.id)}
              />
            )}
            ListEmptyComponent={
              hasQuery || categoryFilter !== null || filter !== "all" ? (
                <Text style={styles.empty}>{emptyText}</Text>
              ) : (
                <EmptyState
                  icon="list-outline"
                  title="Операций нет"
                  description={`За ${formatMonthLabel(month).toLowerCase()} ничего не записано. Добавь первую операцию или переключись на другой месяц.`}
                  actionLabel="Добавить операцию"
                  onAction={() => router.push("/add")}
                />
              )
            }
            contentContainerStyle={styles.listContent}
            stickySectionHeadersEnabled={false}
            keyboardShouldPersistTaps="handled"
          />
        )
      ) : (
        <HistoryStats month={month} accountId={accountFilter} />
      )}

      {/* Модалка выбора категории */}
      <Modal
        visible={categoryPickerOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCategoryPickerOpen(false)}
      >
        <View style={styles.pickerOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCategoryPickerOpen(false)}
          />
          <View style={styles.pickerCard}>
            <Text style={styles.pickerTitle}>Категория</Text>
            <ScrollView
              style={styles.pickerList}
              keyboardShouldPersistTaps="handled"
            >
              <TouchableOpacity
                style={[
                  styles.pickerItem,
                  categoryFilter === null && styles.pickerItemActive,
                ]}
                onPress={() => {
                  setCategoryFilter(null);
                  setCategoryPickerOpen(false);
                }}
              >
                <Text
                  style={[
                    styles.pickerItemText,
                    categoryFilter === null && styles.pickerItemTextActive,
                  ]}
                >
                  Все категории
                </Text>
              </TouchableOpacity>
              {activeCategories.map((c) => (
                <TouchableOpacity
                  key={c.id}
                  style={[
                    styles.pickerItem,
                    categoryFilter === c.id && styles.pickerItemActive,
                  ]}
                  onPress={() => {
                    setCategoryFilter(c.id);
                    setCategoryPickerOpen(false);
                  }}
                >
                  <Text
                    style={[
                      styles.pickerItemText,
                      categoryFilter === c.id && styles.pickerItemTextActive,
                    ]}
                  >
                    {c.emoji ? `${c.emoji} ` : ""}
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={confirmBulkDelete}
        title={
          selectedIds.size === 1
            ? "Удалить операцию?"
            : `Удалить ${selectedIds.size} операций?`
        }
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={confirmBulkDeleteAction}
        onCancel={() => setConfirmBulkDelete(false)}
      />
      <ConfirmDialog
        visible={pendingDeleteId !== null}
        title="Удалить операцию?"
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={confirmSingleDelete}
        onCancel={() => setPendingDeleteId(null)}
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
      <Text style={[styles.filterText, active && styles.filterTextActive]}>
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
      marginBottom: 16,
      paddingHorizontal: 16,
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
    tagRow: {
      gap: 6,
      paddingHorizontal: 16,
      paddingRight: 24,
      marginBottom: 8,
    },
    tagChip: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    tagChipActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    tagText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    tagTextActive: { color: colors.onAccent, fontWeight: "700" },
    filterChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    filterText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    filterTextActive: { color: colors.onAccent },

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
  });
