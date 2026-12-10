import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import { Image } from "expo-image";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { fonts, type as typeStyles } from "../theme/fonts";
import { getCategories, type Category } from "../db/categories";
import { getAccounts, type Account } from "../db/accounts";
import { getRecentTransactions, type TxType } from "../db/transactions";
import { extractTags, hasTag } from "../utils/tags";
import { parseLocalDate, toLocalYmd, todayYmd } from "../utils/dates";
import { symbolFor } from "../utils/currencies";
import CategoryPicker from "./CategoryPicker";
import {
  markTempBackground,
  clearTempBackground,
} from "../utils/tempBackground";

export type TransactionFormValues = {
  amount: number;
  type: TxType;
  categoryId: number;
  accountId?: number | null;
  note: string | null;
  date: string;
  receiptUri?: string | null;
};

type Props = {
  initialValues?: Partial<TransactionFormValues>;
  submitLabel?: string;
  focusTrigger?: number;
  onSave: (values: TransactionFormValues) => Promise<void>;
  saveBottomOffset?: number;
};

export default function TransactionForm({
  initialValues,
  submitLabel = "Сохранить",
  focusTrigger = 0,
  onSave,
  saveBottomOffset = 0,
}: Props) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [txType, setTxType] = useState<TxType>(
    initialValues?.type ?? "expense"
  );
  const [amount, setAmount] = useState(
    initialValues?.amount ? String(initialValues.amount) : ""
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(
    initialValues?.categoryId ?? null
  );
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | null>(
    initialValues?.accountId ?? null
  );
  const selectedAcc = accounts.find((a) => a.id === accountId);
  const displaySymbol = selectedAcc?.currency
    ? symbolFor(selectedAcc.currency)
    : currency;
  const [note, setNote] = useState(initialValues?.note ?? "");
  const [receiptUri, setReceiptUri] = useState<string | null>(
    initialValues?.receiptUri ?? null
  );
  const [recentTags, setRecentTags] = useState<string[]>([]);
  const [date, setDate] = useState<Date>(() =>
    initialValues?.date ? parseLocalDate(initialValues.date) : new Date()
  );
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getCategories(txType).then((rows) => {
      if (!alive) return;
      setCategories(rows);
      setCategoryId((prev) =>
        prev !== null && rows.some((r) => r.id === prev) ? prev : null
      );
    });
    return () => {
      alive = false;
    };
  }, [txType, focusTrigger]);

  useEffect(() => {
    let alive = true;
    getAccounts().then((rows) => {
      if (!alive) return;
      setAccounts(rows);
      setAccountId((prev) => {
        if (prev !== null && rows.some((r) => r.id === prev)) return prev;
        const def = rows.find((r) => r.isDefault === 1) ?? rows[0];
        return def?.id ?? null;
      });
    });
    return () => {
      alive = false;
    };
  }, [focusTrigger]);

  useEffect(() => {
    let alive = true;
    getRecentTransactions(200).then((rows) => {
      if (!alive) return;
      const counter = new Map<string, { tag: string; count: number }>();
      for (const t of rows) {
        for (const tag of extractTags(t.note)) {
          const key = tag.toLowerCase();
          const cur = counter.get(key);
          if (cur) cur.count += 1;
          else counter.set(key, { tag, count: 1 });
        }
      }
      setRecentTags(
        [...counter.values()]
          .sort((a, b) => b.count - a.count)
          .slice(0, 12)
          .map((e) => e.tag)
      );
    });
    return () => {
      alive = false;
    };
  }, [focusTrigger]);

  const parsedAmount = useMemo(
    () => Number(amount.replace(",", ".")),
    [amount]
  );
  const isAmountValid = !Number.isNaN(parsedAmount) && parsedAmount > 0;
  const canSave = isAmountValid && categoryId !== null && !saving;
  const amountColor = txType === "income" ? colors.income : colors.expense;

  const handleCategoryCreated = useCallback(
    async (newId: number) => {
      const rows = await getCategories(txType);
      setCategories(rows);
      setCategoryId(newId);
    },
    [txType]
  );

  const handleSave = async () => {
    if (!canSave || categoryId === null) return;
    setSaving(true);
    try {
      await onSave({
        amount: parsedAmount,
        type: txType,
        categoryId,
        accountId,
        note: note.trim() || null,
        date: toLocalYmd(date),
        receiptUri,
      });
    } finally {
      setSaving(false);
    }
  };

  const yesterdayYmd = () => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return toLocalYmd(d);
  };

  const todayStr = toLocalYmd(date);
  const isToday = todayStr === todayYmd();
  const isYesterday = todayStr === yesterdayYmd();
  const isOther = !isToday && !isYesterday;

  const fmtDate = useMemo(
    () =>
      date.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [date]
  );

  const addTag = (tag: string) => {
    if (hasTag(note, tag)) return;
    const trimmed = note.trim();
    setNote(trimmed ? `${trimmed} #${tag}` : `#${tag}`);
  };

  const pickReceipt = async () => {
    markTempBackground();
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) return;
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.6,
      });
      if (!res.canceled) setReceiptUri(res.assets[0].uri);
    } finally {
      clearTempBackground();
    }
  };

  return (
    <View style={styles.wrapper}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 100 + saveBottomOffset },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.segment}>
          <Pressable
            style={[
              styles.segmentBtn,
              txType === "expense" && styles.segmentExpense,
            ]}
            onPress={() => setTxType("expense")}
          >
            <Ionicons
              name="remove"
              size={18}
              color={
                txType === "expense" ? colors.onAccent : colors.textSecondary
              }
            />
            <Text
              style={[
                styles.segmentText,
                txType === "expense" && styles.segmentTextActive,
              ]}
            >
              Расход
            </Text>
          </Pressable>
          <Pressable
            style={[
              styles.segmentBtn,
              txType === "income" && styles.segmentIncome,
            ]}
            onPress={() => setTxType("income")}
          >
            <Ionicons
              name="add"
              size={18}
              color={
                txType === "income" ? colors.onAccent : colors.textSecondary
              }
            />
            <Text
              style={[
                styles.segmentText,
                txType === "income" && styles.segmentTextActive,
              ]}
            >
              Доход
            </Text>
          </Pressable>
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
            multiline={false}
          />
          <Text
            style={[
              styles.currency,
              { color: amount.length > 0 ? amountColor : colors.textMuted },
            ]}
          >
            {displaySymbol}
          </Text>
        </View>

        {accounts.length > 1 && (
          <>
            <Text style={styles.sectionTitle}>Счёт</Text>
            <View style={styles.accountRow}>
              {accounts.map((a) => {
                const active = accountId === a.id;
                return (
                  <Pressable
                    key={a.id}
                    style={[
                      styles.accountChip,
                      active && styles.accountChipActive,
                    ]}
                    onPress={() => setAccountId(a.id)}
                  >
                    <Text
                      style={[
                        styles.accountChipText,
                        active && styles.accountChipTextActive,
                      ]}
                    >
                      {a.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}

        <Text style={styles.sectionTitle}>Категория</Text>
        <CategoryPicker
          categories={categories}
          value={categoryId}
          onChange={setCategoryId}
          onCategoryCreated={handleCategoryCreated}
          categoryType={txType}
        />

        {categories.length === 0 && (
          <Text style={styles.hint}>
            Категории пустые — добавь в настройках
          </Text>
        )}

        <Text style={styles.sectionTitle}>Дата</Text>
        <View style={styles.dateReceiptRow}>
          <View style={styles.dateChipsRow}>
            <Pressable
              style={[styles.dateChip, isToday && styles.dateChipActive]}
              onPress={() => setDate(new Date())}
            >
              <Text
                style={[
                  styles.dateChipText,
                  isToday && styles.dateChipTextActive,
                ]}
              >
                Сегодня
              </Text>
            </Pressable>
            <Pressable
              style={[styles.dateChip, isYesterday && styles.dateChipActive]}
              onPress={() => {
                const d = new Date();
                d.setDate(d.getDate() - 1);
                setDate(d);
              }}
            >
              <Text
                style={[
                  styles.dateChipText,
                  isYesterday && styles.dateChipTextActive,
                ]}
              >
                Вчера
              </Text>
            </Pressable>
            <Pressable
              style={[
                styles.dateChip,
                styles.dateChipOther,
                isOther && styles.dateChipActive,
              ]}
              onPress={() => setShowPicker(true)}
            >
              <Ionicons
                name="calendar-outline"
                size={14}
                color={isOther ? colors.onAccent : colors.textSecondary}
              />
              <Text
                style={[
                  styles.dateChipText,
                  isOther && styles.dateChipTextActive,
                ]}
                numberOfLines={1}
              >
                {isOther ? fmtDate : "Другая"}
              </Text>
            </Pressable>
          </View>
          <Pressable
            style={styles.receiptSquare}
            onPress={receiptUri ? () => setReceiptUri(null) : pickReceipt}
          >
            {receiptUri ? (
              <>
                <Image
                  source={{ uri: receiptUri }}
                  style={styles.receiptThumb}
                  contentFit="cover"
                />
                <View style={styles.receiptRemoveBadge}>
                  <Ionicons name="close" size={10} color={colors.onAccent} />
                </View>
              </>
            ) : (
              <Ionicons
                name="camera-outline"
                size={20}
                color={colors.textSecondary}
              />
            )}
          </Pressable>
        </View>
        {showPicker && (
          <DateTimePicker
            value={date}
            mode="date"
            display="default"
            onValueChange={(_, d) => {
              setShowPicker(false);
              if (d) setDate(d);
            }}
          />
        )}

        <Text style={styles.sectionTitle}>Заметка</Text>
        <TextInput
          style={styles.noteInput}
          value={note}
          onChangeText={setNote}
          placeholder="Например: обед с друзьями"
          placeholderTextColor={colors.textMuted}
          multiline
        />

        {recentTags.length > 0 && (
          <>
            <Text style={styles.tagHint}>Недавние теги</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tagScroll}
              keyboardShouldPersistTaps="handled"
            >
              {recentTags.map((tag) => {
                const active = hasTag(note, tag);
                return (
                  <Pressable
                    key={tag}
                    style={[styles.tagChip, active && styles.tagChipActive]}
                    onPress={() => addTag(tag)}
                    disabled={active}
                  >
                    <Text
                      style={[
                        styles.tagChipText,
                        active && styles.tagChipTextActive,
                      ]}
                    >
                      #{tag}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}
      </ScrollView>
      <View
        style={[styles.footer, { bottom: saveBottomOffset + 12 }]}
        pointerEvents="box-none"
      >
        <Pressable
          style={({ pressed }) => [
            styles.saveBtn,
            (!canSave || pressed) && styles.saveBtnDisabled,
          ]}
          onPress={handleSave}
          disabled={!canSave}
        >
          <Text style={styles.saveText}>{submitLabel}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 16 },
    wrapper: { flex: 1 },
    footer: {
      position: "absolute",
      left: 16,
      right: 16,
      paddingTop: 12,
    },

    segment: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      padding: 4,
      marginBottom: 12,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      height: 44, // фикс высоты
      borderRadius: radius.pill,
    },
    segmentExpense: { backgroundColor: colors.expense },
    segmentIncome: { backgroundColor: colors.ice },
    segmentText: {
      ...typeStyles.body,
      fontFamily: fonts.medium,
      color: colors.textSecondary,
    },
    segmentTextActive: { color: colors.onAccent, fontWeight: "700" },

    amountRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 16,
      gap: 8,
    },
    amountInput: {
      ...typeStyles.balance,
      fontSize: 48,
      lineHeight: 56,
      textAlign: "center",
      minWidth: 80,
      padding: 0,
      includeFontPadding: false,
    },
    currency: {
      ...typeStyles.balance,
      fontSize: 32,
      lineHeight: 56,
      includeFontPadding: false,
    },

    sectionTitle: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 10,
      marginBottom: 6,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "600",
    },

    accountRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    accountChip: {
      paddingHorizontal: 14,
      height: 44, // было 8+8+16 (~32)
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    accountChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    accountChipText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    accountChipTextActive: { color: colors.onAccent, fontWeight: "700" },

    categoryGrid: {
      gap: 8,
    },
    categoryRow: {
      flexDirection: "row",
      gap: 8,
    },
    categoryTile: {
      flex: 1,
      aspectRatio: 1,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      gap: 4,
      borderWidth: 1,
      borderColor: "transparent",
    },
    categoryTileEmpty: {
      flex: 1,
    },
    categoryTileActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    categoryEmoji: { fontSize: 24 },
    categoryName: {
      ...typeStyles.caption,
      fontSize: 10,
      lineHeight: 13,
      color: colors.textPrimary,
      textAlign: "center",
      paddingHorizontal: 2,
    },
    categoryNameActive: {
      color: colors.onAccent,
      fontWeight: "700",
    },
    hint: { ...typeStyles.caption, color: colors.textMuted, marginTop: 8 },

    dateChipsRow: {
      flex: 1,
      flexDirection: "row",
      gap: 6,
    },
    dateChip: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingHorizontal: 12,
      height: 44, // было 46
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    dateChipOther: {
      flex: 1,
    },
    dateChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    dateChipText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    dateChipTextActive: {
      color: colors.onAccent,
      fontWeight: "700",
    },

    noteInput: {
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 14,
      minHeight: 56,
      textAlignVertical: "top",
    },

    tagHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 12,
      marginBottom: 6,
    },
    tagScroll: { gap: 6, paddingBottom: 4 },
    tagChip: {
      height: 32, // было padding 4+4+14 (~22)
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    tagChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    tagChipText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    tagChipTextActive: {
      color: colors.onAccent,
      fontWeight: "700",
    },

    saveBtn: {
      backgroundColor: colors.goldBright,
      borderRadius: radius.pill,
      paddingVertical: 16,
      alignItems: "center",
    },
    saveBtnDisabled: { backgroundColor: colors.goldDeep, opacity: 0.5 },
    saveText: {
      ...typeStyles.h2,
      fontFamily: fonts.bold,
      color: colors.onAccent,
    },
    receiptBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 12,
      paddingHorizontal: 14,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: "dashed",
    },
    dateReceiptRow: {
      flexDirection: "row",
      gap: 8,
      alignItems: "stretch",
    },
    receiptSquare: {
      width: 44, // было 46 — выравниваем по высоте с date chips
      height: 44,
      borderRadius: radius.m, // оставляем «мягкий квадрат» — функционально это превью фото
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
      overflow: "hidden",
    },
    receiptThumb: {
      width: 44,
      height: 44,
    },
    receiptRemoveBadge: {
      position: "absolute",
      top: 2,
      right: 2,
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: colors.expense,
      alignItems: "center",
      justifyContent: "center",
    },
  });
