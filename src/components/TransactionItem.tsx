import { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { currency, radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { TransactionWithCategory } from "../db/transactions";

type Props = {
  tx: TransactionWithCategory;
  onPress?: () => void;
  onLongPress?: () => void;
};

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default function TransactionItem({ tx, onPress, onLongPress }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isIncome = tx.type === "income";

  return (
    <TouchableOpacity
      style={styles.row}
      activeOpacity={0.7}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
    >
      <View
        style={[
          styles.icon,
          { backgroundColor: tx.categoryColor ?? colors.surfaceLight },
        ]}
      >
        <Text style={styles.emoji}>{tx.categoryEmoji || "•"}</Text>
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.category} numberOfLines={1}>
          {tx.categoryName ?? "Без категории"}
        </Text>
        {tx.note ? (
          <Text style={styles.note} numberOfLines={1}>
            {tx.note}
          </Text>
        ) : null}
      </View>
      <Text
        style={[
          styles.amount,
          { color: isIncome ? colors.income : colors.expense },
        ]}
      >
        {isIncome ? "+" : "−"}
        {fmt(tx.amount)} {currency}
      </Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      marginBottom: 8,
    },
    icon: {
      width: 40,
      height: 40,
      borderRadius: radius.m,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 12,
    },
    emoji: { fontSize: 20 },
    textBlock: { flex: 1, marginRight: 8 },
    category: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    note: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 2,
    },
    amount: {
      ...typeStyles.amount,
      fontVariant: ["tabular-nums"],
    },
  });
