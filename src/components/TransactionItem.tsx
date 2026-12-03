import { useMemo } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { TransactionWithCategory } from "../db/transactions";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";

type Props = {
  tx: TransactionWithCategory;
  onPress?: () => void;
  onLongPress?: () => void;
  onDelete?: () => void;
  selectable?: boolean;
  selected?: boolean;
};

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default function TransactionItem({
  tx,
  onPress,
  onLongPress,
  onDelete,
  selectable = false,
  selected = false,
}: Props) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isIncome = tx.type === "income";

  const row = (
    <TouchableOpacity
      style={[styles.row, selectable && selected && styles.rowSelected]}
      activeOpacity={0.7}
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={350}
    >
      {selectable && (
        <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
          {selected && (
            <Ionicons name="checkmark" size={14} color={colors.onAccent} />
          )}
        </View>
      )}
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

  if (!onDelete || selectable) return row;

  return (
    <ReanimatedSwipeable
      renderRightActions={() => (
        <TouchableOpacity
          style={styles.deleteAction}
          onPress={onDelete}
          activeOpacity={0.8}
        >
          <Ionicons name="trash-outline" size={22} color={colors.onAccent} />
        </TouchableOpacity>
      )}
      rightThreshold={40}
      overshootRight={false}
      friction={2}
    >
      {row}
    </ReanimatedSwipeable>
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
      borderWidth: 1,
      borderColor: "transparent",
    },
    rowSelected: {
      borderColor: colors.goldBright,
    },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 11,
      borderWidth: 2,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    checkboxSelected: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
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
    deleteAction: {
      width: 80,
      marginLeft: 8,
      marginBottom: 8,
      borderRadius: radius.m,
      backgroundColor: colors.expense,
      alignItems: "center",
      justifyContent: "center",
    },
  });
