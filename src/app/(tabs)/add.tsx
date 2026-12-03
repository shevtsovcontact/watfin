import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";

import { useTheme, type ThemeColors } from "../../theme/theme";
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
  });
