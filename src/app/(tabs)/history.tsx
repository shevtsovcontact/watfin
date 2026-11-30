import { useCallback, useEffect, useMemo, useState } from "react";
import {
  SectionList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";

import { colors, radius } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  deleteTransaction,
  getTransactionsByMonth,
  type TransactionWithCategory,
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

export default function HistoryScreen() {
  const router = useRouter();
  const [tab, setTab] = useState<HistoryTab>("operations");
  const [month, setMonth] = useState(monthKey(new Date()));
  const [txs, setTxs] = useState<TransactionWithCategory[]>([]);
  const [toDelete, setToDelete] = useState<TransactionWithCategory | null>(
    null,
  );

  const load = useCallback(async () => {
    setTxs(await getTransactionsByMonth(month));
  }, [month]);

  useEffect(() => {
    load();
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const sections = useMemo(() => {
    const groups: Record<string, TransactionWithCategory[]> = {};
    for (const tx of txs) (groups[tx.date] ??= []).push(tx);
    return Object.entries(groups)
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([date, data]) => ({ title: date, data }));
  }, [txs]);

  const confirmDelete = async () => {
    if (!toDelete) return;
    await deleteTransaction(toDelete.id);
    setToDelete(null);
    await load();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>История</Text>

      {/* Под-табы */}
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

      {/* Переключатель месяца (общий для обеих вкладок) */}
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
          ListEmptyComponent={
            <Text style={styles.empty}>За этот месяц операций нет</Text>
          }
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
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

const styles = StyleSheet.create({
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
  tabText: { ...typeStyles.body, color: colors.textMuted, fontWeight: "600" },
  tabTextActive: { color: colors.background },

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
