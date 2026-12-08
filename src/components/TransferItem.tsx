import { memo, useMemo, useRef } from "react";
import { router } from "expo-router";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { splitNoteByTags } from "../utils/tags";
import { Ionicons } from "@expo/vector-icons";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { TransferWithAccounts } from "../db/transfers";
import { symbolFor } from "../utils/currencies";

type Props = {
  transfer: TransferWithAccounts;
  onPress?: (t: TransferWithAccounts) => void;
  onLongPress?: (t: TransferWithAccounts) => void;
  onDelete?: (t: TransferWithAccounts) => void;
  onSwipeOpen?: (handle: SwipeHandle | null) => void;
  selectable?: boolean;
  selected?: boolean;
};

export type SwipeHandle = { close: () => void };

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default memo(function TransferItem({
  transfer,
  onPress,
  onLongPress,
  onDelete,
  onSwipeOpen,
  selectable = false,
  selected = false,
}: Props) {
  const { colors } = useTheme();
  const fromCur = symbolFor(transfer.fromCurrency ?? "");
  const toCur = symbolFor(transfer.toCurrency ?? "");
  const sameCur = transfer.fromCurrency === transfer.toCurrency;
  const toPart =
    transfer.toAmount != null && !sameCur
      ? ` → ${fmt(transfer.toAmount)} ${toCur}`
      : "";
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const swipeRef = useRef<any>(null);

  const row = (
    <TouchableOpacity
      style={[styles.row, selectable && selected && styles.rowSelected]}
      activeOpacity={0.7}
      onPress={onPress ? () => onPress(transfer) : undefined}
      onLongPress={onLongPress ? () => onLongPress(transfer) : undefined}
      delayLongPress={350}
    >
      {selectable && (
        <View style={[styles.checkbox, selected && styles.checkboxSelected]}>
          {selected && (
            <Ionicons name="checkmark" size={14} color={colors.onAccent} />
          )}
        </View>
      )}
      <View style={[styles.icon, { backgroundColor: colors.iceDeep }]}>
        <Ionicons name="swap-horizontal" size={20} color={colors.onAccent} />
      </View>
      <View style={styles.textBlock}>
        <Text style={styles.category} numberOfLines={1}>
          {transfer.fromAccountName ?? "?"} → {transfer.toAccountName ?? "?"}
        </Text>
        {transfer.note ? (
          <Text style={styles.note} numberOfLines={1}>
            {splitNoteByTags(transfer.note).map((p, i) =>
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
      <Text style={styles.amount}>
        {fmt(transfer.amount)}
        {fromCur} {toPart}
      </Text>
    </TouchableOpacity>
  );

  if (!onDelete || selectable) return row;

  return (
    <View style={styles.swipeWrap}>
      <ReanimatedSwipeable
        ref={swipeRef}
        onSwipeableWillOpen={() => onSwipeOpen?.(swipeRef.current)}
        renderRightActions={() => (
          <TouchableOpacity
            style={styles.deleteAction}
            onPress={onDelete ? () => onDelete(transfer) : undefined}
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
    </View>
  );
});

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      padding: 12,
      borderRadius: radius.m,
    },
    rowSelected: { borderWidth: 1, borderColor: colors.goldBright, margin: -1 },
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
      color: colors.textPrimary,
    },
    swipeWrap: {
      marginBottom: 8,
      borderRadius: radius.m,
      overflow: "hidden",
    },
    deleteAction: {
      width: 80,
      borderRadius: radius.m,
      backgroundColor: colors.expense,
      alignItems: "center",
      justifyContent: "center",
    },
  });
