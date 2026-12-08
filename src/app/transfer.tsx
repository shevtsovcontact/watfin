import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import { getAccounts, type Account } from "../db/accounts";
import { useToast, humanError } from "../components/Toast";
import { parseLocalDate, toLocalYmd } from "../utils/dates";
import {
  deleteTransfer,
  addTransfer,
  getTransferById,
  updateTransfer,
} from "../db/transfers";
import ConfirmDialog from "../components/ConfirmDialog";
import { emitRefreshStats } from "../utils/refreshBus"; // если у тебя есть такая функция

const fmtDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

function TransferHeader({
  title,
  colors,
  styles,
  onBack,
}: {
  title: string;
  colors: ThemeColors;
  styles: ReturnType<typeof makeStyles>;
  onBack: () => void;
}) {
  return (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} hitSlop={8}>
        <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
      </TouchableOpacity>
      <Text style={styles.title}>{title}</Text>
      <View style={{ width: 26 }} />
    </View>
  );
}

export default function TransferScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const editId = id ? Number(id) : null;

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [fromId, setFromId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(toLocalYmd(new Date()));
  const [showPicker, setShowPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let alive = true;
    Promise.all([
      getAccounts(),
      editId != null ? getTransferById(editId) : Promise.resolve(null),
    ]).then(([accs, existing]) => {
      if (!alive) return;
      setAccounts(accs);
      if (existing) {
        setFromId(existing.fromAccountId);
        setToId(existing.toAccountId);
        setAmount(String(existing.amount));
        setNote(existing.note ?? "");
        setDate(existing.date);
      } else if (accs.length >= 2) {
        setFromId(accs[0].id);
        setToId(accs[1].id);
      }
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [editId]);

  const parsedAmount = useMemo(
    () => Number(amount.replace(",", ".")),
    [amount]
  );
  const canSave =
    !Number.isNaN(parsedAmount) &&
    parsedAmount > 0 &&
    fromId !== null &&
    toId !== null &&
    fromId !== toId;

  const save = async () => {
    if (!canSave || saving || fromId === null || toId === null) return;
    setSaving(true);
    try {
      if (editId != null) {
        await updateTransfer(editId, {
          amount: parsedAmount,
          fromAccountId: fromId,
          toAccountId: toId,
          note: note.trim() || null,
          date,
        });
        toast.show("Перевод обновлён", "success");
      } else {
        await addTransfer({
          amount: parsedAmount,
          fromAccountId: fromId,
          toAccountId: toId,
          note: note.trim() || null,
          date,
        });
        toast.show("Перевод создан", "success");
      }
      router.back();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось сохранить перевод"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (editId == null || deleting) return;
    setDeleting(true);
    try {
      await deleteTransfer(editId);
      setConfirmDelete(false);
      emitRefreshStats?.(); // если функция есть; иначе просто убери строку
      toast.show("Перевод удалён", "success");
      router.back();
    } catch (e) {
      console.error("Не удалось удалить перевод:", e);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.container}>
        <TransferHeader
          title={editId != null ? "Перевод" : "Новый перевод"}
          colors={colors}
          styles={styles}
          onBack={() => router.back()}
        />
      </View>
    );
  }

  if (accounts.length < 2) {
    return (
      <View style={styles.container}>
        <TransferHeader
          title="Новый перевод"
          colors={colors}
          styles={styles}
          onBack={() => router.back()}
        />
        <Text style={styles.hint}>
          Для перевода нужны минимум два счёта. Создайте счёт в Настройках →
          Счета.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TransferHeader
        title={editId != null ? "Перевод" : "Новый перевод"}
        colors={colors}
        styles={styles}
        onBack={() => router.back()}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.label}>Сумма</Text>
        <TextInput
          style={styles.amountInput}
          value={amount}
          onChangeText={(t) => setAmount(t.replace(/[^\d.,]/g, ""))}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          keyboardType="decimal-pad"
          autoFocus={editId == null}
        />

        <Text style={styles.label}>Откуда</Text>
        <View style={styles.chips}>
          {accounts.map((a) => {
            const active = fromId === a.id;
            const disabled = toId === a.id;
            return (
              <TouchableOpacity
                key={a.id}
                style={[styles.chip, active && styles.chipFromActive]}
                onPress={() => setFromId(a.id)}
                disabled={disabled}
              >
                <Text
                  style={[
                    styles.chipText,
                    active && styles.chipTextActive,
                    disabled && styles.chipTextDisabled,
                  ]}
                >
                  {a.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Куда</Text>
        <View style={styles.chips}>
          {accounts.map((a) => {
            const active = toId === a.id;
            const disabled = fromId === a.id;
            return (
              <TouchableOpacity
                key={a.id}
                style={[styles.chip, active && styles.chipToActive]}
                onPress={() => setToId(a.id)}
                disabled={disabled}
              >
                <Text
                  style={[
                    styles.chipText,
                    active && styles.chipTextActive,
                    disabled && styles.chipTextDisabled,
                  ]}
                >
                  {a.name}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.label}>Дата</Text>
        <TouchableOpacity
          style={styles.field}
          onPress={() => setShowPicker(true)}
        >
          <Text style={styles.fieldText}>{fmtDate(date)}</Text>
        </TouchableOpacity>
        {showPicker && (
          <DateTimePicker
            value={parseLocalDate(date)}
            mode="date"
            onValueChange={(_, d) => {
              setShowPicker(false);
              if (d) setDate(toLocalYmd(d));
            }}
          />
        )}

        <Text style={styles.label}>Заметка</Text>
        <TextInput
          style={styles.field}
          value={note}
          onChangeText={setNote}
          placeholder="Например: перевод на карту"
          placeholderTextColor={colors.textMuted}
        />

        <TouchableOpacity
          style={[styles.saveBtn, { opacity: canSave ? 1 : 0.4 }]}
          onPress={save}
          disabled={!canSave || saving}
          activeOpacity={0.85}
        >
          <Text style={styles.saveText}>Сохранить</Text>
        </TouchableOpacity>
      </ScrollView>
      {editId != null && (
        <TouchableOpacity
          style={styles.deleteBtn}
          onPress={() => setConfirmDelete(true)}
          activeOpacity={0.7}
          disabled={deleting}
        >
          <Ionicons name="trash-outline" size={18} color={colors.expense} />
          <Text style={styles.deleteText}>Удалить перевод</Text>
        </TouchableOpacity>
      )}

      <ConfirmDialog
        visible={confirmDelete}
        title="Удалить перевод?"
        message="Отменить это действие будет нельзя"
        destructive
        onConfirm={handleDelete}
        onCancel={() => setConfirmDelete(false)}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: { ...typeStyles.h1, color: colors.textPrimary },
    content: { paddingHorizontal: 16, paddingBottom: 96, gap: 8 },
    label: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 8,
      marginBottom: 6,
    },
    amountInput: {
      ...typeStyles.balance,
      color: colors.textPrimary,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      paddingHorizontal: 20,
      paddingVertical: 16,
      textAlign: "right",
    },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    chip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipFromActive: {
      backgroundColor: colors.expense,
      borderColor: colors.expense,
    },
    chipToActive: {
      backgroundColor: colors.income,
      borderColor: colors.income,
    },
    chipText: { ...typeStyles.body, color: colors.textPrimary },
    chipTextActive: { color: colors.onAccent, fontWeight: "700" },
    chipTextDisabled: { opacity: 0.4 },
    field: {
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 14,
    },
    fieldText: { ...typeStyles.body, color: colors.textPrimary },
    hint: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 32,
      paddingHorizontal: 24,
    },
    saveBtn: {
      backgroundColor: colors.gold,
      borderRadius: radius.pill,
      paddingVertical: 16,
      alignItems: "center",
      marginTop: 24,
    },
    saveText: {
      ...typeStyles.h2,
      color: colors.onAccent,
      fontWeight: "700",
    },
    deleteBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginHorizontal: 16,
      marginTop: 8,
      marginBottom: 24,
      paddingVertical: 14,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: colors.expense,
    },
    deleteText: {
      ...typeStyles.body,
      color: colors.expense,
      fontWeight: "700",
    },
  });
