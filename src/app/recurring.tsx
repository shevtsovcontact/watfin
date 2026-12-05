import { useCallback, useMemo, useState } from "react";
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
import { router, useFocusEffect } from "expo-router";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import { getCategories, type Category } from "../db/categories";
import { getAccounts, getDefaultAccount, type Account } from "../db/accounts";
import {
  createRecurringRule,
  deleteRecurringRule,
  getRecurringRules,
  toggleRecurringRule,
  type RecurringFrequency,
  type RecurringRule,
} from "../db/recurring";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import { useToast, humanError } from "../components/Toast";

const FREQ_LABELS: Record<RecurringFrequency, string> = {
  daily: "День",
  weekly: "Неделя",
  monthly: "Месяц",
  yearly: "Год",
};

const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const fmtDate = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

export default function RecurringScreen() {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountId, setAccountId] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [toDelete, setToDelete] = useState<RecurringRule | null>(null);

  // form state
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [interval, setIntervalStr] = useState("1");
  const [startDate, setStartDate] = useState(todayYmd());
  const [anchorDay, setAnchorDay] = useState("");
  const [endDate, setEndDate] = useState<string | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setRules(await getRecurringRules());
    const [accs, def] = await Promise.all([getAccounts(), getDefaultAccount()]);
    setAccounts(accs);
    setAccountId((prev) => prev ?? def.id);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const loadCategories = useCallback(async (t: "income" | "expense") => {
    setCategories(await getCategories(t));
    setCategoryId(null);
  }, []);

  const openForm = () => {
    setTxType("expense");
    setAmount("");
    setNote("");
    setFrequency("monthly");
    setIntervalStr("1");
    setStartDate(todayYmd());
    setAnchorDay("");
    setEndDate(null);
    loadCategories("expense");
    getDefaultAccount().then((def) => setAccountId(def.id));
    setFormOpen(true);
  };

  const changeType = (t: "income" | "expense") => {
    setTxType(t);
    loadCategories(t);
  };

  const parsedAmount = useMemo(
    () => Number(amount.replace(",", ".")),
    [amount]
  );
  const intervalNum = useMemo(
    () => Number(interval.replace(/[^\d]/g, "")),
    [interval]
  );
  const canSave =
    !Number.isNaN(parsedAmount) &&
    parsedAmount > 0 &&
    categoryId !== null &&
    intervalNum > 0;

  const save = async () => {
    if (!canSave || saving || categoryId === null) return;
    setSaving(true);
    try {
      await createRecurringRule({
        amount: parsedAmount,
        type: txType,
        categoryId,
        accountId,
        note: note.trim() || null,
        frequency,
        interval: intervalNum,
        startDate,
        endDate,
        anchorDay:
          (frequency === "monthly" || frequency === "yearly") &&
          Number(anchorDay) >= 1 &&
          Number(anchorDay) <= 31
            ? Number(anchorDay)
            : null,
      });
      setFormOpen(false);
      await load();
      toast.show("Правило создано", "success");
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось создать правило"), "error");
    } finally {
      setSaving(false);
    }
  };

  const onToggle = async (rule: RecurringRule) => {
    try {
      await toggleRecurringRule(rule.id, rule.isActive === 0);
      await load();
    } catch (e) {
      toast.show(humanError(e, "Не удалось переключить"), "error");
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteRecurringRule(toDelete.id);
      setToDelete(null);
      await load();
      toast.show("Правило удалено", "success");
    } catch (e) {
      setToDelete(null);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Регулярные</Text>
        <TouchableOpacity onPress={openForm} hitSlop={8}>
          <Ionicons name="add" size={26} color={colors.gold} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {rules.length === 0 ? (
          <EmptyState
            icon="repeat-outline"
            title="Правил нет"
            description="Создай правило — и операции будут добавляться автоматически: зарплата, подписки, аренда."
            actionLabel="Создать правило"
            onAction={openForm}
          />
        ) : (
          rules.map((r) => (
            <View
              key={r.id}
              style={[styles.ruleCard, r.isActive === 0 && { opacity: 0.55 }]}
            >
              <View style={styles.ruleRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ruleTitle}>
                    {r.note || (r.type === "income" ? "Доход" : "Расход")}
                  </Text>
                  <Text style={styles.ruleMeta}>
                    {fmt(r.amount)} {currency} · каждые {r.interval}{" "}
                    {FREQ_LABELS[r.frequency].toLowerCase()}
                  </Text>
                  <Text style={styles.ruleMeta}>
                    Следующая: {fmtDate(r.nextDate)}
                    {r.endDate ? ` · до ${fmtDate(r.endDate)}` : ""}
                  </Text>
                </View>
                <View style={styles.ruleActions}>
                  <TouchableOpacity
                    onPress={() => onToggle(r)}
                    hitSlop={8}
                    style={styles.iconBtn}
                  >
                    <Ionicons
                      name={r.isActive ? "pause-circle" : "play-circle"}
                      size={28}
                      color={r.isActive ? colors.gold : colors.textMuted}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setToDelete(r)}
                    hitSlop={8}
                    style={styles.iconBtn}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={22}
                      color={colors.expense}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      {/* Модалка создания */}
      <Modal
        visible={formOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFormOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFormOpen(false)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Новое правило</Text>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              style={{ maxHeight: 520 }}
            >
              {/* Тип */}
              <View style={styles.segment}>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    txType === "expense" && { backgroundColor: colors.expense },
                  ]}
                  onPress={() => changeType("expense")}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      txType === "expense" && { color: colors.onAccent },
                    ]}
                  >
                    Расход
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    txType === "income" && { backgroundColor: colors.ice },
                  ]}
                  onPress={() => changeType("income")}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      txType === "income" && { color: colors.onAccent },
                    ]}
                  >
                    Доход
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.label}>Сумма</Text>
              <TextInput
                style={styles.input}
                value={amount}
                onChangeText={(t) => setAmount(t.replace(/[^\d.,]/g, ""))}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
              />

              <Text style={styles.label}>Категория</Text>
              <View style={styles.chips}>
                {categories.map((c) => (
                  <TouchableOpacity
                    key={c.id}
                    style={[
                      styles.chip,
                      categoryId === c.id && styles.chipActive,
                    ]}
                    onPress={() => setCategoryId(c.id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        categoryId === c.id && styles.chipTextActive,
                      ]}
                    >
                      {c.emoji ? `${c.emoji} ` : ""}
                      {c.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {accounts.length > 1 && (
                <>
                  <Text style={styles.label}>Счёт</Text>
                  <View style={styles.chips}>
                    {accounts.map((a) => (
                      <TouchableOpacity
                        key={a.id}
                        style={[
                          styles.chip,
                          accountId === a.id && styles.chipActive,
                        ]}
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
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              <Text style={styles.label}>Периодичность</Text>
              <View style={styles.chips}>
                {(["daily", "weekly", "monthly", "yearly"] as const).map(
                  (f) => (
                    <TouchableOpacity
                      key={f}
                      style={[
                        styles.chip,
                        frequency === f && styles.chipActive,
                      ]}
                      onPress={() => setFrequency(f)}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          frequency === f && styles.chipTextActive,
                        ]}
                      >
                        {FREQ_LABELS[f]}
                      </Text>
                    </TouchableOpacity>
                  )
                )}
              </View>

              <Text style={styles.label}>Каждые N периодов</Text>
              <TextInput
                style={styles.input}
                value={interval}
                onChangeText={(t) => setIntervalStr(t.replace(/[^\d]/g, ""))}
                keyboardType="number-pad"
                placeholder="1"
                placeholderTextColor={colors.textMuted}
              />

              <Text style={styles.label}>Начало</Text>
              <TouchableOpacity
                style={styles.input}
                onPress={() => setShowStartPicker(true)}
              >
                <Text style={styles.inputText}>{fmtDate(startDate)}</Text>
              </TouchableOpacity>

              {(frequency === "monthly" || frequency === "yearly") && (
                <>
                  <Text style={styles.label}>День месяца (1–31)</Text>
                  <TextInput
                    style={styles.input}
                    value={anchorDay}
                    onChangeText={(t) =>
                      setAnchorDay(t.replace(/[^\d]/g, "").slice(0, 2))
                    }
                    placeholder="Из даты начала"
                    placeholderTextColor={colors.textMuted}
                    keyboardType="number-pad"
                    maxLength={2}
                  />
                </>
              )}

              <Text style={styles.label}>Окончание</Text>
              <TouchableOpacity
                style={styles.input}
                onPress={() => setShowEndPicker(true)}
              >
                <Text style={styles.inputText}>
                  {endDate ? fmtDate(endDate) : "Бессрочно"}
                </Text>
              </TouchableOpacity>
              {endDate && (
                <TouchableOpacity
                  onPress={() => setEndDate(null)}
                  style={{ marginTop: 4 }}
                >
                  <Text style={styles.link}>Убрать окончание</Text>
                </TouchableOpacity>
              )}

              <Text style={styles.label}>Заметка</Text>
              <TextInput
                style={styles.input}
                value={note}
                onChangeText={setNote}
                placeholder="Например: Netflix"
                placeholderTextColor={colors.textMuted}
              />

              {showStartPicker && (
                <DateTimePicker
                  value={new Date(startDate)}
                  mode="date"
                  onChange={(_, d) => {
                    setShowStartPicker(false);
                    if (d) {
                      setStartDate(
                        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
                      );
                    }
                  }}
                />
              )}
              {showEndPicker && (
                <DateTimePicker
                  value={endDate ? new Date(endDate) : new Date()}
                  mode="date"
                  onChange={(_, d) => {
                    setShowEndPicker(false);
                    if (d) {
                      setEndDate(
                        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
                      );
                    }
                  }}
                />
              )}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setFormOpen(false)}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { opacity: canSave ? 1 : 0.4 }]}
                onPress={save}
                disabled={!canSave || saving}
              >
                <Text style={styles.saveText}>Создать</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить правило?"
        message={
          toDelete
            ? `${fmt(toDelete.amount)} ${currency} · ${FREQ_LABELS[toDelete.frequency]}`
            : undefined
        }
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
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
    content: { padding: 16, paddingBottom: 96, gap: 8 },
    ruleCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 14,
    },
    ruleRow: { flexDirection: "row", alignItems: "center" },
    ruleTitle: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    ruleMeta: { ...typeStyles.caption, color: colors.textMuted, marginTop: 2 },
    ruleActions: { flexDirection: "row", gap: 4 },
    iconBtn: { padding: 6 },
    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      padding: 16,
      maxHeight: "90%",
    },
    modalTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      marginBottom: 12,
      textAlign: "center",
    },
    segment: {
      flexDirection: "row",
      backgroundColor: colors.background,
      borderRadius: radius.pill,
      padding: 4,
      marginBottom: 12,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: radius.pill,
      alignItems: "center",
    },
    segmentText: {
      ...typeStyles.body,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    label: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 12,
      marginBottom: 6,
    },
    input: {
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    inputText: { ...typeStyles.body, color: colors.textPrimary },
    chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: { backgroundColor: colors.iceDeep, borderColor: colors.ice },
    chipText: { ...typeStyles.caption, color: colors.textPrimary },
    chipTextActive: { color: colors.onAccent, fontWeight: "700" },
    link: { ...typeStyles.caption, color: colors.gold, fontWeight: "600" },
    modalActions: { flexDirection: "row", gap: 10, marginTop: 16 },
    cancelBtn: {
      flex: 1,
      paddingVertical: 14,
      alignItems: "center",
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.textMuted,
    },
    cancelText: { ...typeStyles.body, color: colors.textMuted },
    saveBtn: {
      flex: 1,
      paddingVertical: 14,
      alignItems: "center",
      borderRadius: radius.m,
      backgroundColor: colors.goldBright,
    },
    saveText: { ...typeStyles.body, color: colors.onAccent, fontWeight: "700" },
  });
