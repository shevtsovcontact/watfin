import { memo, useMemo, useState, useRef } from "react";
import { router } from "expo-router";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { splitNoteByTags } from "../utils/tags";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { TransactionWithCategory } from "../db/transactions";
import { symbolFor } from "../utils/currencies";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";

type Props = {
  tx: TransactionWithCategory;
  onPress?: (tx: TransactionWithCategory) => void;
  onLongPress?: (tx: TransactionWithCategory) => void;
  onDelete?: (tx: TransactionWithCategory) => void;
  onSwipeOpen?: (handle: SwipeHandle | null) => void;
  selectable?: boolean;
  selected?: boolean;
};

export type SwipeHandle = { close: () => void };

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default memo(function TransactionItem({
  tx,
  onPress,
  onLongPress,
  onDelete,
  onSwipeOpen,
  selectable = false,
  selected = false,
}: Props) {
  const { colors } = useTheme();
  const cur = symbolFor(tx.currency ?? "");
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const isIncome = tx.type === "income";
  const [receiptOpen, setReceiptOpen] = useState(false);
  const hasReceipt = !!tx.receiptUri;
  const swipeRef = useRef<any>(null);

  const row = (
    <TouchableOpacity
      style={[styles.row, selectable && selected && styles.rowSelected]}
      activeOpacity={0.7}
      onPress={onPress ? () => onPress(tx) : undefined}
      onLongPress={onLongPress ? () => onLongPress(tx) : undefined}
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
        {hasReceipt && !selectable && (
          <TouchableOpacity
            style={styles.receiptBadge}
            onPress={() => setReceiptOpen(true)}
            hitSlop={8}
            activeOpacity={0.7}
          >
            <Ionicons
              name="receipt-outline"
              size={10}
              color={colors.onAccent}
            />
          </TouchableOpacity>
        )}
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.category} numberOfLines={1}>
          {tx.categoryName ?? "Без категории"}
        </Text>
        {tx.note ? (
          <Text style={styles.note} numberOfLines={1}>
            {splitNoteByTags(tx.note).map((p, i) =>
              p.type === "tag" ? (
                <Text
                  key={i}
                  style={styles.noteTag}
                  onPress={(e) => {
                    e.stopPropagation();
                    router.push({
                      pathname: "/search",
                      params: { q: p.value },
                    });
                  }}
                >
                  #{p.value}
                </Text>
              ) : (
                <Text key={i}>{p.value}</Text>
              )
            )}
          </Text>
        ) : null}
      </View>
      <View style={styles.amountBlock}>
        <Text
          style={[
            styles.amount,
            { color: isIncome ? colors.income : colors.expense },
          ]}
        >
          {isIncome ? "+" : "−"}
          {fmt(tx.amount)} {cur}
        </Text>
        {tx.accountName && (
          <Text style={styles.accountName}>{tx.accountName}</Text>
        )}
      </View>
    </TouchableOpacity>
  );

  const receiptModal = hasReceipt ? (
    <Modal
      visible={receiptOpen}
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={() => setReceiptOpen(false)}
    >
      <View style={styles.modalBackdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          activeOpacity={1}
          onPress={() => setReceiptOpen(false)}
        />
        <Image
          source={{ uri: tx.receiptUri ?? undefined }}
          style={styles.modalImage}
          contentFit="contain"
        />
        <TouchableOpacity
          style={styles.modalClose}
          onPress={() => setReceiptOpen(false)}
          hitSlop={12}
        >
          <Ionicons name="close" size={22} color={colors.onAccent} />
        </TouchableOpacity>
      </View>
    </Modal>
  ) : null;

  const content =
    !onDelete || selectable ? (
      row
    ) : (
      <ReanimatedSwipeable
        ref={swipeRef}
        onSwipeableWillOpen={() => onSwipeOpen?.(swipeRef.current)}
        renderRightActions={() => (
          <TouchableOpacity
            style={styles.deleteAction}
            onPress={onDelete ? () => onDelete(tx) : undefined}
            activeOpacity={0.8}
          >
            <Ionicons name="trash-outline" size={22} color={colors.onAccent} />
          </TouchableOpacity>
        )}
        rightThreshold={40}
        overshootRight
        friction={2}
      >
        {row}
      </ReanimatedSwipeable>
    );

  return (
    <>
      {content}
      {receiptModal}
    </>
  );
});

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
    receiptBadge: {
      position: "absolute",
      top: -4,
      right: -4,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.ice,
      alignItems: "center",
      justifyContent: "center",
      borderWidth: 1,
      borderColor: colors.surface,
    },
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
    noteTag: {
      color: colors.gold,
      fontWeight: "600",
    },
    amount: {
      ...typeStyles.amount,
      fontVariant: ["tabular-nums"],
    },
    amountBlock: { alignItems: "flex-end" },
    accountName: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 10,
      marginTop: 1,
    },
    deleteAction: {
      width: 80,
      marginBottom: 8,
      borderRadius: radius.m,
      backgroundColor: colors.expense,
      alignItems: "center",
      justifyContent: "center",
    },
    modalBackdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.92)",
      alignItems: "center",
      justifyContent: "center",
    },
    modalImage: {
      width: "92%",
      height: "82%",
      borderRadius: radius.m,
    },
    modalClose: {
      position: "absolute",
      top: 56,
      right: 24,
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: "rgba(255,255,255,0.15)",
      alignItems: "center",
      justifyContent: "center",
    },
    swipeWrap: {
      marginBottom: 8,
      borderRadius: radius.m,
      overflow: "hidden",
    },
  });
