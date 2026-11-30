// app/(tabs)/add.tsx
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { colors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { addTransaction } from "../../db/transactions";
import TransactionForm from "../../components/TransactionForm";

export default function AddScreen() {
  // ключ для принудительного ремоунта формы после сохранения
  const [formKey, setFormKey] = useState(0);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Операции</Text>
      <TransactionForm
        key={formKey}
        submitLabel="Сохранить"
        onSave={async (values) => {
          await addTransaction(values);
          setFormKey((k) => k + 1); // сбрасываем поля
          router.replace({
            pathname: "/(tabs)",
            params: { refresh: Date.now().toString() },
          });
        }}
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
});
