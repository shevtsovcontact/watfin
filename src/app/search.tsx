import { useCallback, useEffect, useMemo, useState } from "react";
import {
  FlatList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import {
  searchTransactions,
  searchTransactionsByAmount,
  parseAmountQuery,
  type TransactionWithCategory,
} from "../db/transactions";
import TransactionItem from "../components/TransactionItem";

const fmtDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

export default function SearchScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const params = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(params.q ?? "");
  const [results, setResults] = useState<TransactionWithCategory[]>([]);
  const [resultsQuery, setResultsQuery] = useState("");

  useEffect(() => {
    const q = query.trim();
    if (!q) return;
    let alive = true;
    const t = setTimeout(() => {
      const amountQ = parseAmountQuery(q);
      const run = amountQ
        ? searchTransactionsByAmount(amountQ)
        : searchTransactions(q);
      run
        .then((rows) => {
          if (!alive) return;
          setResults(rows);
          setResultsQuery(q);
        })
        .catch((e) => console.error("search error:", e));
    }, 200);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  const handleChange = (t: string) => {
    setQuery(t);
    if (!t.trim()) {
      setResults([]);
      setResultsQuery("");
    }
  };

  const open = useCallback((id: number) => {
    router.push({ pathname: "/edit/[id]", params: { id: String(id) } });
  }, []);

  const hasQuery = query.trim().length > 0;
  const loading = hasQuery && resultsQuery !== query.trim();

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={handleChange}
            placeholder="Заметка, категория, счёт или сумма"
            placeholderTextColor={colors.textMuted}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
          />
          {hasQuery && (
            <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
              <Ionicons
                name="close-circle"
                size={16}
                color={colors.textMuted}
              />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {hasQuery && !loading && (
        <Text style={styles.count}>
          {results.length === 0
            ? "Ничего не найдено"
            : `Найдено: ${results.length}`}
        </Text>
      )}

      <FlatList
        data={results}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View>
            <Text style={styles.date}>{fmtDate(item.date)}</Text>
            <TransactionItem tx={item} onPress={() => open(item.id)} />
          </View>
        )}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        ListEmptyComponent={
          !hasQuery ? (
            <Text style={styles.empty}>
              Введи текст или сумму: 25, &gt;100, &lt;50, 25-50
            </Text>
          ) : undefined
        }
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    searchBox: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
    },
    searchInput: {
      flex: 1,
      ...typeStyles.body,
      color: colors.textPrimary,
      padding: 0,
    },
    count: {
      ...typeStyles.caption,
      color: colors.textMuted,
      paddingHorizontal: 16,
      marginBottom: 4,
    },
    date: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textTransform: "capitalize",
      paddingHorizontal: 4,
      paddingTop: 12,
      paddingBottom: 6,
    },
    listContent: { paddingHorizontal: 16, paddingBottom: 96 },
    empty: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 48,
    },
  });
