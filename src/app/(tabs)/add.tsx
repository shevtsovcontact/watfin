import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { addTransaction } from "../../db/transactions";
import { getBudgetProgress } from "../../db/budgets";
import TransactionForm from "../../components/TransactionForm";
import { useToast } from "../../components/Toast";
import { emitRefreshStats } from "../../utils/refreshBus";

export default function AddScreen() {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const params = useLocalSearchParams<{ type?: string }>();
  const initialType: "expense" | "income" =
    params.type === "income" || params.type === "expense"
      ? params.type
      : "expense";

  const [formKey, setFormKey] = useState(0);
  const [focusTrigger, setFocusTrigger] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusTrigger((k) => k + 1);
    }, [])
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Новая операция</Text>
        <TouchableOpacity
          style={styles.transferBtn}
          onPress={() => router.push("/transfer")}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Перевод между счетами"
        >
          <Ionicons name="swap-horizontal" size={20} color={colors.gold} />
        </TouchableOpacity>
      </View>
      <TransactionForm
        key={`${formKey}-${initialType}`}
        initialValues={{ type: initialType }}
        focusTrigger={focusTrigger}
        submitLabel="Сохранить"
        saveBottomOffset={88}
        onSave={async (values) => {
          await addTransaction(values);
          emitRefreshStats();
          setFormKey((k) => k + 1);
          if (values.type === "expense") {
            const month = values.date.slice(0, 7);
            try {
              const progress = await getBudgetProgress(
                values.categoryId,
                month
              );
              if (progress && progress.spent > progress.limitAmount) {
                toast.show(
                  `Лимит ${progress.limitAmount} ${currency} превышен — потрачено ${progress.spent} ${currency}`,
                  "error"
                );
              }
            } catch (e) {
              console.error("Не удалось проверить бюджет:", e);
            }
          }
          router.replace("/");
        }}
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
      paddingVertical: 12,
    },
    title: {
      ...typeStyles.h1,
      color: colors.textPrimary,
    },
    transferBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
  });
