import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View, TouchableOpacity } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useTheme, type ThemeColors, radius } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { addTransaction } from "../../db/transactions";
import { getBudgetProgress } from "../../db/budgets";
import TransactionForm from "../../components/TransactionForm";
import { useToast } from "../../components/Toast";

export default function AddScreen() {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [formKey, setFormKey] = useState(0);
  const [focusTrigger, setFocusTrigger] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setFocusTrigger((k) => k + 1);
    }, []),
  );

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Операции</Text>
      <TouchableOpacity
        style={styles.transferBtn}
        onPress={() => router.push("/transfer")}
        activeOpacity={0.7}
      >
        <Ionicons name="swap-horizontal" size={18} color={colors.gold} />
        <Text style={styles.transferBtnText}>Перевод между счетами</Text>
      </TouchableOpacity>
      <TransactionForm
        key={formKey}
        focusTrigger={focusTrigger}
        submitLabel="Сохранить"
        onSave={async (values) => {
          await addTransaction(values);
          setFormKey((k) => k + 1);
          if (values.type === "expense") {
            const month = values.date.slice(0, 7);
            try {
              const progress = await getBudgetProgress(
                values.categoryId,
                month,
              );
              if (progress && progress.spent > progress.limitAmount) {
                toast.show(
                  `Лимит ${progress.limitAmount} ${currency} превышен — потрачено ${progress.spent} ${currency}`,
                  "error",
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
    title: {
      ...typeStyles.h1,
      color: colors.textPrimary,
      marginBottom: 16,
      paddingHorizontal: 16,
    },
    transferBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      marginHorizontal: 16,
      marginBottom: 12,
      paddingVertical: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    transferBtnText: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },
  });
