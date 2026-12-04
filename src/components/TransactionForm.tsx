import { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { fonts, type as typeStyles } from "../theme/fonts";
import { getCategories, type Category } from "../db/categories";
import { getAccounts, type Account } from "../db/accounts";
import { getRecentTransactions, type TxType } from "../db/transactions";
import { extractTags, hasTag } from "../utils/tags";
import { parseLocalDate, toLocalYmd } from "../utils/dates";

export type TransactionFormValues = {
  amount: number;
  type: TxType;
  categoryId: number;
  accountId?: number | null;
  note: string | null;
  date: string;
};

type Props = {
  initialValues?: Partial<TransactionFormValues>;
  submitLabel?: string;
  focusTrigger?: number;
  onSave: (values: TransactionFormValues) => Promise<void>;
};

export default function TransactionForm({
  initialValues,
  submitLabel = "Сохранить",
  focusTrigger = 0,
  onSave,
}: Props) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [txType, setTxType] = useState<TxType>(
    initialValues?.type ?? "expense",
  );
  const [amount, setAmount] = useState(
    initialValues?.amount ? String(initialValues.amount) : "",
  );
  const [categories, setCategories] = useState<Category[]>([]);
  const [categoryId, setCategoryId] = useState<number | null>(
    initialValues?.categoryId ?? null,
  );
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | null>(
    initialValues?.accountId ?? null,
  );
  const [note, setNote] = useState(initialValues?.note ?? "");
  const [recentTags, setRecentTags] = useState<string[]>([]);
  const [date, setDate] = useState<Date>(() =>
    initialValues?.date ? parseLocalDate(initialValues.date) : new Date(),
  );
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    getCategories(txType).then((rows) => {
      if (!alive) return;
      setCategories(rows);
      setCategoryId((prev) =>
        prev !== null && rows.some((r) => r.id === prev) ? prev : null,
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
          .map((e) => e.tag),
      );
    });
    return () => {
      alive = false;
    };
  }, [focusTrigger]);

  const parsedAmount = useMemo(
    () => Number(amount.replace(",", ".")),
    [amount],
  );
  const isAmountValid = !Number.isNaN(parsedAmount) && parsedAmount > 0;
  const canSave = isAmountValid && categoryId !== null && !saving;
  const amountColor = txType === "income" ? colors.income : colors.expense;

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
      });
    } finally {
      setSaving(false);
    }
  };

  const addTag = (tag: string) => {
    if (hasTag(note, tag)) return;
    const trimmed = note.trim();
    setNote(trimmed ? `${trimmed} #${tag}` : `#${tag}`);
  };

  const fmtDate = useMemo(
    () =>
      date.toLocaleDateString("ru-RU", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }),
    [date],
  );

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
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

      <View style={styles.amountBlock}>
        <TextInput
          style={{ ...styles.amountInput, color: amountColor }}
          value={amount}
          onChangeText={(t) => setAmount(t.replace(/[^\d.,]/g, ""))}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          multiline={false}
        />
        <Text style={{ ...styles.currency, color: amountColor }}>
          {currency}
        </Text>
      </View>

      {accounts.length > 1 && (
        <>
          <Text style={styles.sectionTitle}>Счёт</Text>
          <View style={styles.chips}>
            {accounts.map((a) => (
              <Pressable
                key={a.id}
                style={[styles.chip, accountId === a.id && styles.chipActive]}
                onPress={() => setAccountId(a.id)}
              >
                <Text
                  style={[
                    styles.chipText,
                    accountId === a.id && styles.chipTextActive,
                  ]}
                >
                  {a.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}

      <Text style={styles.sectionTitle}>Категория</Text>
      <View style={styles.chips}>
        {categories.map((c) => (
          <Pressable
            key={c.id}
            style={[styles.chip, categoryId === c.id && styles.chipActive]}
            onPress={() => setCategoryId(c.id)}
          >
            <Text
              style={[
                styles.chipText,
                categoryId === c.id && styles.chipTextActive,
              ]}
            >
              {c.emoji ? `${c.emoji} ${c.name}` : c.name}
            </Text>
          </Pressable>
        ))}
        {categories.length === 0 && (
          <Text style={styles.hint}>
            Категории пустые — добавь в настройках
          </Text>
        )}
      </View>

      <Text style={styles.sectionTitle}>Дата</Text>
      <Pressable style={styles.field} onPress={() => setShowPicker(true)}>
        <Text style={styles.fieldText}>{fmtDate}</Text>
      </Pressable>
      {showPicker && (
        <DateTimePicker
          value={date}
          mode="date"
          display="default"
          onChange={(_, d) => {
            setShowPicker(false);
            if (d) setDate(d);
          }}
        />
      )}

      <Text style={styles.sectionTitle}>Заметка</Text>
      <TextInput
        style={[styles.field, styles.fieldInput]}
        value={note}
        onChangeText={setNote}
        placeholder="Например: обед с друзьями"
        placeholderTextColor={colors.textMuted}
      />

      {recentTags.length > 0 && (
        <>
          <Text style={styles.tagHint}>
            Недавние теги — тап добавит в заметку
          </Text>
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

      <Pressable
        style={({ pressed }) => [
          styles.saveBtn,
          (!canSave || pressed) && styles.saveBtnDisabled,
        ]}
        onPress={handleSave}
      >
        <Text style={styles.saveText}>{submitLabel}</Text>
      </Pressable>
    </ScrollView>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 16, gap: 8, paddingBottom: 96 },

    segment: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      padding: 4,
      marginBottom: 16,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: radius.pill,
      alignItems: "center",
    },
    segmentExpense: { backgroundColor: colors.expense },
    segmentIncome: { backgroundColor: colors.ice },
    segmentText: {
      ...typeStyles.body,
      fontFamily: fonts.medium,
      color: colors.textSecondary,
    },
    segmentTextActive: { color: colors.onAccent, fontWeight: "700" },

    amountBlock: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "flex-end",
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
      marginBottom: 16,
      paddingHorizontal: 20,
      paddingRight: 24,
    },
    amountInput: {
      ...typeStyles.balance,
      flex: 1,
      textAlign: "right",
      padding: 0,
      paddingVertical: 0,
      height: typeStyles.balance.fontSize * 1.2,
      textAlignVertical: "center",
      includeFontPadding: false,
    },
    currency: {
      ...typeStyles.balance,
      marginLeft: 8,
      height: typeStyles.balance.fontSize * 1.2,
      lineHeight: typeStyles.balance.fontSize * 1.2,
      textAlignVertical: "center",
      includeFontPadding: false,
    },

    sectionTitle: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 8,
      marginBottom: 8,
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.iceDeep, borderColor: colors.ice },
    chipText: { ...typeStyles.body, color: colors.textPrimary },
    chipTextActive: { color: colors.onAccent, fontWeight: "700" },
    hint: { ...typeStyles.caption, color: colors.textMuted },

    field: {
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 14,
    },
    fieldText: { ...typeStyles.body, color: colors.textPrimary },
    fieldInput: { ...typeStyles.body, color: colors.textPrimary },
    tagHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 6,
    },
    tagScroll: { gap: 6, paddingTop: 6, paddingRight: 16 },
    tagChip: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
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
      backgroundColor: colors.gold,
      borderRadius: radius.pill,
      paddingVertical: 16,
      alignItems: "center",
      marginTop: 24,
    },
    saveBtnDisabled: { backgroundColor: colors.goldDeep, opacity: 0.6 },
    saveText: {
      ...typeStyles.h2,
      fontFamily: fonts.bold,
      color: colors.onAccent,
    },
  });
