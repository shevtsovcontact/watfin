import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";

import { useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  getTransactionById,
  updateTransaction,
  type TransactionWithCategory,
} from "../../db/transactions";
import TransactionForm from "../../components/TransactionForm";
import { emitRefreshStats } from "../../utils/refreshBus";

export default function EditScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { id } = useLocalSearchParams<{ id: string }>();
  const txId = Number(id);

  const [tx, setTx] = useState<TransactionWithCategory | null>(null);
  const [error, setError] = useState<string | null>(() =>
    Number.isFinite(txId) ? null : "Некорректный id"
  );

  useEffect(() => {
    if (!Number.isFinite(txId)) return;
    let alive = true;
    getTransactionById(txId)
      .then((row) => {
        if (!alive) return;
        if (!row) setError("Операция не найдена");
        else setTx(row);
      })
      .catch((e) => {
        if (alive) setError(String(e));
      });
    return () => {
      alive = false;
    };
  }, [txId]);

  if (error) {
    return (
      <View style={styles.centered}>
        <Text style={styles.error}>{error}</Text>
      </View>
    );
  }
  if (!tx) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator color={colors.goldBright} />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Редактировать</Text>
      <TransactionForm
        submitLabel="Сохранить"
        initialValues={{
          amount: tx.amount,
          type: tx.type,
          categoryId: tx.categoryId ?? undefined,
          accountId: tx.accountId ?? undefined,
          note: tx.note ?? "",
          date: tx.date,
          receiptUri: tx.receiptUri ?? null,
        }}
        onSave={async (values) => {
          await updateTransaction(tx.id, values);
          emitRefreshStats();
          router.back();
        }}
      />
    </View>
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
    centered: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
    },
    error: { ...typeStyles.body, color: colors.expense },
  });
