import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter, useLocalSearchParams } from "expo-router";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  addTransaction,
  getTransactionById,
  updateTransaction,
  deleteTransaction,
  type TransactionWithCategory,
} from "../../db/transactions";
import { todayYmd } from "../../utils/dates";
import { useToast, humanError } from "../../components/Toast";
import TransactionForm from "../../components/TransactionForm";
import { emitRefreshStats } from "../../utils/refreshBus";

export default function EditScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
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
  const duplicate = async () => {
    try {
      await addTransaction({
        amount: tx.amount,
        type: tx.type,
        categoryId: tx.categoryId,
        accountId: tx.accountId ?? undefined,
        note: tx.note,
        date: todayYmd(),
        receiptUri: null,
      });
      emitRefreshStats();
      toast.show("Создана копия на сегодня", "success");
      router.back();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось дублировать"), "error");
    }
  };

  const handleDelete = async () => {
    if (!tx) return;
    try {
      await deleteTransaction(tx.id);
      setConfirmDelete(false);
      toast.show("Операция удалена", "success");
      router.back();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Редактировать</Text>
        <TouchableOpacity
          onPress={duplicate}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Дублировать на сегодня"
        >
          <Ionicons name="copy-outline" size={22} color={colors.gold} />
        </TouchableOpacity>
      </View>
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
          try {
            await updateTransaction(tx.id, values);
            // Сообщаем остальным экранам (статистика, история),
            // что данные изменились.
            emitRefreshStats();
            // Тост живёт в глобальном провайдере, поэтому переживает
            // уход с экрана и показывается поверх предыдущего.
            toast.show("Изменения сохранены", "success");
            router.back();
          } catch (e) {
            console.error("Не удалось сохранить:", e);
            toast.show(humanError(e, "Не удалось сохранить"), "error");
          }
        }}
      />
      <TouchableOpacity
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          marginHorizontal: 16,
          marginTop: 8,
          marginBottom: 24,
          paddingVertical: 14,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.expense,
        }}
        onPress={() => setConfirmDelete(true)}
        activeOpacity={0.7}
      >
        <Ionicons name="trash-outline" size={18} color={colors.expense} />
        <Text style={{ color: colors.expense, fontWeight: "700" }}>
          Удалить
        </Text>
      </TouchableOpacity>

      <ConfirmDialog
        visible={confirmDelete}
        title="Удалить операцию?"
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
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
      justifyContent: "space-between",
      paddingHorizontal: 16,
      marginBottom: 16,
    },
    title: {
      ...typeStyles.h1,
      color: colors.textPrimary,
    },
    centered: {
      flex: 1,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
    },
    error: { ...typeStyles.body, color: colors.expense },
  });
