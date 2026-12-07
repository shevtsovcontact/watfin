import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import { getCategories, type Category } from "../db/categories";
import { addTransaction, type TxType } from "../db/transactions";
import {
  getAccountById,
  getDefaultAccount,
  type Account,
} from "../db/accounts";
import { symbolFor } from "../utils/currencies";
import { useToast, humanError } from "./Toast";
import { todayYmd } from "../utils/dates";
import { emitRefreshStats } from "../utils/refreshBus";

type Props = {
  visible: boolean;
  onClose: () => void;
  accountId: number | null;
  onAdded?: () => void;
};

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default function QuickAddSheet({
  visible,
  onClose,
  accountId,
  onAdded,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const router = useRouter();

  const [txType, setTxType] = useState<TxType>("expense");
  const [amount, setAmount] = useState("");
  const [categories, setCategories] = useState<Category[]>([]);
  const [acc, setAcc] = useState<Account | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      setAmount("");
      setTxType("expense");
      const cats = await getCategories("expense");
      setCategories(cats);
      if (accountId != null) {
        const a = await getAccountById(accountId);
        setAcc(a ?? (await getDefaultAccount()));
      } else {
        setAcc(await getDefaultAccount());
      }
    })();
  }, [visible, accountId]);

  const changeType = useCallback((t: TxType) => {
    setTxType(t);
    getCategories(t).then(setCategories);
  }, []);

  const parsedAmount = useMemo(
    () => Number(amount.replace(",", ".")),
    [amount]
  );
  const amountValid = !Number.isNaN(parsedAmount) && parsedAmount > 0;
  const canSave = amountValid && categories.length > 0 && !saving;
  const symbol = acc ? symbolFor(acc.currency) : "";
  const amountColor = txType === "income" ? colors.income : colors.expense;

  const saveWith = async (categoryId: number) => {
    if (!canSave) return;
    setSaving(true);
    try {
      await addTransaction({
        amount: parsedAmount,
        type: txType,
        categoryId,
        accountId: acc?.id ?? undefined,
        note: null,
        date: todayYmd(),
        receiptUri: null,
      });
      emitRefreshStats();
      toast.show(
        `${txType === "income" ? "+" : "−"}${fmt(parsedAmount)} ${symbol}`,
        "success"
      );
      onAdded?.();
      onClose();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось добавить"), "error");
    } finally {
      setSaving(false);
    }
  };

  const openFull = () => {
    onClose();
    router.push("/add");
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <Text style={styles.title}>Быстрое добавление</Text>
            <TouchableOpacity onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <View style={styles.segment}>
            <TouchableOpacity
              style={[
                styles.segBtn,
                txType === "expense" && { backgroundColor: colors.expense },
              ]}
              onPress={() => changeType("expense")}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.segText,
                  txType === "expense" && {
                    color: colors.onAccent,
                    fontWeight: "700",
                  },
                ]}
              >
                Расход
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.segBtn,
                txType === "income" && { backgroundColor: colors.income },
              ]}
              onPress={() => changeType("income")}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.segText,
                  txType === "income" && {
                    color: colors.onAccent,
                    fontWeight: "700",
                  },
                ]}
              >
                Доход
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.amountRow}>
            <TextInput
              style={[
                styles.amountInput,
                { color: amount.length > 0 ? amountColor : colors.textMuted },
              ]}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^\d.,]/g, ""))}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
              autoFocus
            />
            <Text
              style={[
                styles.currency,
                { color: amount.length > 0 ? amountColor : colors.textMuted },
              ]}
            >
              {symbol}
            </Text>
          </View>

          <View style={styles.quickAmounts}>
            {[5, 10, 25, 50, 100].map((v) => (
              <TouchableOpacity
                key={v}
                style={styles.quickAmountChip}
                onPress={() => setAmount(String(v))}
                activeOpacity={0.7}
              >
                <Text style={styles.quickAmountText}>{v}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Категория</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.catScroll}
            keyboardShouldPersistTaps="handled"
          >
            {categories.map((c) => (
              <TouchableOpacity
                key={c.id}
                style={[styles.catTile, !canSave && { opacity: 0.4 }]}
                onPress={() => saveWith(c.id)}
                disabled={!canSave}
                activeOpacity={0.7}
              >
                <Text style={styles.catEmoji}>{c.emoji || "•"}</Text>
                <Text style={styles.catName} numberOfLines={1}>
                  {c.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <TouchableOpacity
            style={styles.fullBtn}
            onPress={openFull}
            activeOpacity={0.7}
          >
            <Ionicons name="create-outline" size={16} color={colors.gold} />
            <Text style={styles.fullText}>Полная форма</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      paddingBottom: 24,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginTop: 8,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },

    segment: {
      flexDirection: "row",
      backgroundColor: colors.background,
      borderRadius: radius.pill,
      padding: 4,
      gap: 4,
      marginHorizontal: 16,
      marginBottom: 8,
    },
    segBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: radius.pill,
      alignItems: "center",
    },
    segText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },

    amountRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 16,
    },
    amountInput: {
      ...typeStyles.balance,
      fontSize: 44,
      lineHeight: 52,
      textAlign: "center",
      minWidth: 80,
      padding: 0,
      includeFontPadding: false,
    },
    currency: {
      ...typeStyles.balance,
      fontSize: 28,
      lineHeight: 52,
      includeFontPadding: false,
    },

    label: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginHorizontal: 16,
      marginBottom: 8,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "600",
    },

    catScroll: { gap: 8, paddingHorizontal: 16, paddingRight: 24 },
    catTile: {
      width: 76,
      paddingVertical: 12,
      borderRadius: radius.m,
      backgroundColor: colors.background,
      alignItems: "center",
      gap: 4,
    },
    catEmoji: { fontSize: 24 },
    catName: {
      ...typeStyles.caption,
      fontSize: 11,
      lineHeight: 14,
      color: colors.textPrimary,
      textAlign: "center",
      paddingHorizontal: 2,
    },

    fullBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      marginTop: 16,
      marginHorizontal: 16,
      paddingVertical: 12,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.border,
    },
    fullText: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },
    quickAmounts: {
      flexDirection: "row",
      gap: 6,
      paddingHorizontal: 16,
      marginBottom: 8,
      justifyContent: "center",
    },
    quickAmountChip: {
      flex: 1,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
    },
    quickAmountText: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      fontWeight: "700",
    },
  });
