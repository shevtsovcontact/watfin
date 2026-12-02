import { useCallback, useMemo, useState } from "react";
import {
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
  getTransactionsByMonth,
  type TransactionWithCategory,
  type TxType,
} from "../../db/transactions";
import TransactionItem from "../../components/TransactionItem";
import ConfirmDialog from "../../components/ConfirmDialog";
import HistoryStats from "../../components/HistoryStats";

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

  const [tab, setTab] = useState<HistoryTab>("operations");
  const [filter, setFilter] = useState<TxFilter>("all");
  const [query, setQuery] = useState("");
  const [month, setMonth] = useState(monthKey(new Date()));
  const [txs, setTxs] = useState<TransactionWithCategory[]>([]);
  const [toDelete, setToDelete] = useState<TransactionWithCategory | null>(
    null,
  );

  const load = useCallback(async () => {
    setTxs(await getTransactionsByMonth(month));
  }, [month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const filteredTxs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return txs.filter((t) => {
      if (filter !== "all" && t.type !== filter) return false;
      if (!q) return true;
      const inNote = t.note?.toLowerCase().includes(q) ?? false;
      const inCategory = t.categoryName?.toLowerCase().includes(q) ?? false;
      return inNote || inCategory;
    });
  }, [txs, filter, query]);

  const sections = useMemo(() => {
    const groups: Record<string, TransactionWithCategory[]> = {};
    for (const tx of filteredTxs) (groups[tx.date] ??= []).push(tx);
    return Object.entries(groups)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, data]) => ({ title: date, data }));
  }, [filteredTxs]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    await deleteTransaction(toDelete.id);
    setToDelete(null);
    await load();
  };

  const hasQuery = query.trim().length > 0;
  const emptyText = hasQuery
    ? "Ничего не найдено"
    : filter === "all"
      ? "За этот месяц операций нет"
      : filter === "expense"
        ? "За этот месяц расходов нет"
        : "За этот месяц доходов нет";

  return (
    <View style={styles.container}>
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
            style={[styles.tabText, tab === "stats" && styles.tabTextActive]}
          >
            Статистика
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.monthRow}>
        <TouchableOpacity
          style={styles.monthBtn}
          onPress={() => setMonth((k) => shiftMonth(k, -1))}
        >
          <Text style={styles.monthArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.monthLabel}>{formatMonthLabel(month)}</Text>
        <TouchableOpacity
          style={styles.monthBtn}
          onPress={() => setMonth((k) => shiftMonth(k, 1))}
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
              onPress={() => setFilter("all")}
            />
            <FilterChip
              label="Расходы"
              active={filter === "expense"}
              activeColor={colors.expense}
              onPress={() => setFilter("expense")}
            />
            <FilterChip
              label="Доходы"
              active={filter === "income"}
              activeColor={colors.income}
              onPress={() => setFilter("income")}
            />
          </View>
        </>
      )}

      {tab === "operations" ? (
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
              onPress={() =>
                router.push({
                  pathname: "/edit/[id]",
                  params: { id: String(item.id) },
                })
              }
              onLongPress={() => setToDelete(item)}
            />
          )}
          ListEmptyComponent={<Text style={styles.empty}>{emptyText}</Text>}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          keyboardShouldPersistTaps="handled"
        />
      ) : (
        <HistoryStats month={month} />
      )}

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить операцию?"
        message={
          toDelete
            ? `${toDelete.categoryName ?? "Без категории"} · ${toDelete.amount}`
            : undefined
        }
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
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
    monthLabel: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textTransform: "capitalize",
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
      marginBottom: 12,
    },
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
  });
