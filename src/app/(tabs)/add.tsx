// app/(tabs)/add.tsx
import { StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";

import { colors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { addTransaction } from "../../db/transactions";
import TransactionForm from "../../components/TransactionForm";

export default function AddScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Операции</Text>
      <TransactionForm
        submitLabel="Сохранить"
        onSave={async (values) => {
          await addTransaction(values);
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
