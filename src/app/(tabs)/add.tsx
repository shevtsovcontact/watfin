import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";

import { useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { addTransaction } from "../../db/transactions";
import TransactionForm from "../../components/TransactionForm";

export default function AddScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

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
