import { useCallback, useMemo, useState } from "react";
import {
  FlatList,
  StyleSheet,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Skeleton from "../../components/Skeleton";
import { getAccounts, type Account } from "../../db/accounts";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type } from "../../theme/fonts";
import {
  getMonthlyTotals,
  getRecentTransactions,
  type Transaction,
} from "../../db/transactions";
import EmptyState from "../../components/EmptyState";
import QuickTemplates from "../../components/QuickTemplates";

export default function HomeScreen() {
  const { colors, currency } = useTheme();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [totals, setTotals] = useState({ income: 0, expense: 0, balance: 0 });
  const [recent, setRecent] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountFilter, setAccountFilter] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const now = new Date();
      const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      setTotals(await getMonthlyTotals(month, accountFilter));
      setRecent(await getRecentTransactions(10, accountFilter));
    } finally {
      setLoading(false);
    }
  }, [accountFilter]);

  useFocusEffect(
    useCallback(() => {
      load();
      getAccounts().then(setAccounts);
    }, [load]),
  );

  const fmt = (n: number) =>
    n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>Баланс за месяц</Text>
        {loading ? (
          <Skeleton width={160} height={42} borderRadius={12} />
        ) : (
          <Text style={styles.balance}>
            {fmt(totals.balance)} {currency}
          </Text>
        )}
        <View style={styles.row}>
          {loading ? (
            <>
              <Skeleton width={80} height={20} borderRadius={8} />
              <Skeleton width={80} height={20} borderRadius={8} />
            </>
          ) : (
            <>
              <Text style={styles.income}>
                +{fmt(totals.income)} {currency}
              </Text>
              <Text style={styles.expense}>
                −{fmt(totals.expense)} {currency}
              </Text>
            </>
          )}
        </View>
      </View>

      {accounts.length > 1 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.accountRow}
        >
          <TouchableOpacity
            style={[
              styles.accountChip,
              accountFilter === null && styles.accountChipActive,
            ]}
            onPress={() => setAccountFilter(null)}
            activeOpacity={0.7}
          >
            <Text
              style={[
                styles.accountChipText,
                accountFilter === null && styles.accountChipTextActive,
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
                style={[styles.accountChip, active && styles.accountChipActive]}
                onPress={() => setAccountFilter(a.id)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.accountChipText,
                    active && styles.accountChipTextActive,
                  ]}
                >
                  {a.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      <QuickTemplates onAdded={load} />

      <Text style={styles.sectionTitle}>Последние операции</Text>

      {loading ? (
        <View style={styles.skeletonList}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.skeletonItem}>
              <Skeleton width="60%" height={16} borderRadius={6} />
              <Skeleton width={70} height={16} borderRadius={6} />
            </View>
          ))}
        </View>
      ) : (
        <FlatList
          style={{ flex: 1 }}
          data={recent}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <View style={styles.txItem}>
              <Text style={styles.txNote}>{item.note ?? "Без заметки"}</Text>
              <Text
                style={
                  item.type === "income" ? styles.txIncome : styles.txExpense
                }
              >
                {item.type === "income" ? "+" : "−"}
                {fmt(item.amount)} {currency}
              </Text>
            </View>
          )}
          ListEmptyComponent={
            <EmptyState
              icon="wallet-outline"
              title="Пока пусто"
              description="Добавь первую операцию — доход или расход, и он появится здесь."
              actionLabel="Добавить операцию"
              onAction={() => router.push("/add")}
            />
          }
        />
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
      paddingHorizontal: 16,
      paddingBottom: 96,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
      alignItems: "center",
      marginBottom: 24,
    },
    cardLabel: {
      ...type.caption,
      color: colors.textSecondary,
      marginBottom: 8,
    },
    balance: { ...type.balance, color: colors.goldBright },
    row: { flexDirection: "row", gap: 24, marginTop: 12 },
    income: { ...type.amount, color: colors.income },
    expense: { ...type.amount, color: colors.expense },
    sectionTitle: {
      ...type.h2,
      color: colors.textPrimary,
      marginBottom: 12,
    },
    txItem: {
      flexDirection: "row",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 16,
      marginBottom: 8,
    },
    txNote: { ...type.body, color: colors.textPrimary, flex: 1 },
    txIncome: {
      ...type.amount,
      fontVariant: ["tabular-nums"],
      color: colors.income,
    },
    txExpense: {
      ...type.amount,
      fontVariant: ["tabular-nums"],
      color: colors.expense,
    },
    skeletonList: {
      gap: 8,
    },
    skeletonItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 16,
    },
    accountRow: {
      gap: 6,
      paddingRight: 16,
      marginBottom: 16,
    },
    accountChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    accountChipActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    accountChipText: {
      ...type.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    accountChipTextActive: { color: colors.onAccent, fontWeight: "700" },
  });
