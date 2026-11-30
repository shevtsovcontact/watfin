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

import { colors, radius, currency } from "../theme/theme";
import { fonts, type as typeStyles } from "../theme/fonts";
import { getCategories, type Category } from "../db/categories";
import type { TxType } from "../db/transactions";

export type TransactionFormValues = {
  amount: number;
  type: TxType;
  categoryId: number;
  note: string | null;
  date: string; // YYYY-MM-DD
};

type Props = {
  initialValues?: Partial<TransactionFormValues>;
  submitLabel?: string;
  focusTrigger?: number;
  onSave: (values: TransactionFormValues) => Promise<void>;
};

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
};

const parseLocalDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d);
};

const toLocalYmd = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate(),
  ).padStart(2, "0")}`;

export default function TransactionForm({
  initialValues,
  submitLabel = "Сохранить",
  focusTrigger = 0,
  onSave,
}: Props) {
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
  const [note, setNote] = useState(initialValues?.note ?? "");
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
        note: note.trim() || null,
        date: toLocalYmd(date),
      });
    } finally {
      setSaving(false);
    }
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
      {/* Тип */}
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

      {/* Сумма */}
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

      {/* Категории */}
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

      {/* Дата */}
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

      {/* Заметка */}
      <Text style={styles.sectionTitle}>Заметка</Text>
      <TextInput
        style={[styles.field, styles.fieldInput]}
        value={note}
        onChangeText={setNote}
        placeholder="Например: обед с друзьями"
        placeholderTextColor={colors.textMuted}
      />

      {/* Сохранить */}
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

const styles = StyleSheet.create({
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
  segmentTextActive: { color: colors.background, fontWeight: "700" },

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
    color: colors.goldBright,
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
    color: colors.goldBright,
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
  chipTextActive: { color: colors.background, fontWeight: "700" },
  hint: { ...typeStyles.caption, color: colors.textMuted },

  field: {
    backgroundColor: colors.surface,
    borderRadius: radius.m,
    padding: 14,
  },
  fieldText: { ...typeStyles.body, color: colors.textPrimary },
  fieldInput: { ...typeStyles.body, color: colors.textPrimary },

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
    color: colors.background,
  },
});
