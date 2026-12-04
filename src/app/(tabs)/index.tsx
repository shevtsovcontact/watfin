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
import EmptyState from "../../components/EmptyState";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type } from "../../theme/fonts";
import {
  getMonthlyTotals,
  getRecentTransactions,
  type Transaction,
} from "../../db/transactions";
import { getTransferDelta } from "../../db/transfers";
import { getAccounts, getDefaultAccount } from "../../db/accounts";

type ScrollViewInstance = ComponentRef<typeof ScrollView>;

type Page = {
  key: string;
  accountId: number | null;
  label: string;
  totals: { income: number; expense: number; balance: number };
  recent: Transaction[];
};

export default function HomeScreen() {
  const { colors, currency } = useTheme();
  const router = useRouter();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { width: SCREEN_W } = useWindowDimensions();
  const scrollRef = useRef<ScrollViewInstance>(null);

  const [pages, setPages] = useState<Page[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);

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

      const pageDefs =
        accs.length > 1
          ? [
              {
                key: "all",
                accountId: null as number | null,
                label: "Все счёта",
              },
              ...accs.map((a) => ({
                key: `acc-${a.id}`,
                accountId: a.id as number | null,
                label: a.name,
              })),
            ]
          : accs.map((a) => ({
              key: `acc-${a.id}`,
              accountId: a.id as number | null,
              label: a.name,
            }));

      const built = await Promise.all(
        pageDefs.map(async (def) => {
          const base = await getMonthlyTotals(month, def.accountId);
          const delta = await getTransferDelta(month, def.accountId);
          return {
            ...def,
            totals: { ...base, balance: base.balance + delta },
            recent: await getRecentTransactions(10, def.accountId),
          };
        }),
      );
      setPages(built);
      // клампим индекс при смене числа страниц (удалили счёт)
      setPageIndex((prev) => Math.min(prev, Math.max(0, built.length - 1)));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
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

  const fmt = (n: number) =>
    n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

  if (loading || pages.length === 0) {
    return (
      <View style={styles.screen}>
        <View style={styles.page}>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Баланс за месяц</Text>
            <Skeleton width={160} height={42} borderRadius={12} />
            <View style={styles.row}>
              <Skeleton width={80} height={20} borderRadius={8} />
              <Skeleton width={80} height={20} borderRadius={8} />
            </View>
          </View>
          <View style={styles.skeletonList}>
            {[0, 1, 2, 3, 4].map((i) => (
              <View key={i} style={styles.skeletonItem}>
                <Skeleton width="60%" height={16} borderRadius={6} />
                <Skeleton width={70} height={16} borderRadius={6} />
              </View>
            ))}
          </View>
        </View>
      </View>
    );
  }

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

      <View style={styles.templatesWrap}>
        <QuickTemplates onAdded={load} />
      </View>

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
            <View style={styles.card}>
              <Text style={styles.cardLabel}>
                {showPager ? `Баланс · ${page.label}` : "Баланс за месяц"}
              </Text>
              <Text style={styles.balance}>
                {fmt(page.totals.balance)} {currency}
              </Text>
              <View style={styles.row}>
                <Text style={styles.income}>
                  +{fmt(page.totals.income)} {currency}
                </Text>
                <Text style={styles.expense}>
                  −{fmt(page.totals.expense)} {currency}
                </Text>
              </View>
            </View>

            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Последние операции</Text>
              <TouchableOpacity
                style={styles.addBtn}
                onPress={() => router.push("/add")}
                activeOpacity={0.8}
                accessibilityRole="button"
                accessibilityLabel="Добавить операцию"
              >
                <Ionicons name="add" size={20} color={colors.onAccent} />
              </TouchableOpacity>
            </View>

            <FlatList
              style={{ flex: 1 }}
              data={page.recent}
              keyExtractor={(item) => String(item.id)}
              contentContainerStyle={{ paddingBottom: 96 }}
              renderItem={({ item }) => (
                <View style={styles.txItem}>
                  <Text style={styles.txNote}>
                    {item.note ?? "Без заметки"}
                  </Text>
                  <Text
                    style={
                      item.type === "income"
                        ? styles.txIncome
                        : styles.txExpense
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
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    dotsRow: {
      flexDirection: "row",
      justifyContent: "center",
      alignItems: "center",
      gap: 6,
      paddingTop: 8,
      paddingBottom: 6,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.border,
    },
    dotActive: {
      backgroundColor: colors.goldBright,
      width: 20,
    },
    templatesWrap: {
      paddingHorizontal: 16,
    },
    page: {
      paddingHorizontal: 16,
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
    skeletonList: { gap: 8 },
    skeletonItem: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 16,
    },
    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    addBtn: {
      alignItems: "center",
      justifyContent: "center",
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.goldBright,
    },
  });
