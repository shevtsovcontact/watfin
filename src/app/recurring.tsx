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
  setAnchorDay,
  toggleRecurringRule,
  type RecurringFrequency,
  type RecurringRule,
} from "../db/recurring";
import ConfirmDialog from "../components/ConfirmDialog";
import EmptyState from "../components/EmptyState";
import { useToast, humanError } from "../components/Toast";
import CategoryPicker from "../components/CategoryPicker";
import { symbolFor } from "../utils/currencies";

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
  const [anchorEditor, setAnchorEditor] = useState<RecurringRule | null>(null);
  const [anchorInput, setAnchorInput] = useState("");

  // form state
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [interval, setIntervalStr] = useState("1");
  const [startDate, setStartDate] = useState(todayYmd());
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
  const selectedAcc = accounts.find((a) => a.id === accountId);
  const displaySymbol = selectedAcc?.currency
    ? symbolFor(selectedAcc.currency)
    : currency;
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
        anchorDay: null,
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
                  <View style={styles.ruleTitleRow}>
                    <Text style={styles.ruleTitle}>
                      {r.note || (r.type === "income" ? "Доход" : "Расход")}
                    </Text>
                    {(r.frequency === "monthly" || r.frequency === "yearly") &&
                      r.anchorDay == null && (
                        <View style={styles.anchorBadge}>
                          <Text style={styles.anchorBadgeText}>anchor ?</Text>
                        </View>
                      )}
                  </View>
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
                  {(r.frequency === "monthly" || r.frequency === "yearly") && (
                    <TouchableOpacity
                      onPress={() => {
                        setAnchorEditor(r);
                        setAnchorInput(
                          r.anchorDay != null ? String(r.anchorDay) : ""
                        );
                      }}
                      hitSlop={8}
                      style={styles.iconBtn}
                    >
                      <Ionicons
                        name="calendar-outline"
                        size={22}
                        color={
                          r.anchorDay != null
                            ? colors.textSecondary
                            : colors.gold
                        }
                      />
                    </TouchableOpacity>
                  )}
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
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setFormOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFormOpen(false)}
          />
          <View style={styles.modalCard}>
            <View style={styles.handle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Новое правило</Text>
              <TouchableOpacity onPress={() => setFormOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalBody}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.segment}>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    txType === "expense" && { backgroundColor: colors.expense },
                  ]}
                  onPress={() => changeType("expense")}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name="remove"
                    size={16}
                    color={
                      txType === "expense"
                        ? colors.onAccent
                        : colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.segmentText,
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
                    styles.segmentBtn,
                    txType === "income" && { backgroundColor: colors.income },
                  ]}
                  onPress={() => changeType("income")}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name="add"
                    size={16}
                    color={
                      txType === "income"
                        ? colors.onAccent
                        : colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.segmentText,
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
                    {
                      color:
                        amount.length > 0
                          ? txType === "income"
                            ? colors.income
                            : colors.expense
                          : colors.textMuted,
                    },
                  ]}
                  value={amount}
                  onChangeText={(t) => setAmount(t.replace(/[^\d.,]/g, ""))}
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                />
                <Text
                  style={[
                    styles.currency,
                    {
                      color:
                        amount.length > 0
                          ? txType === "income"
                            ? colors.income
                            : colors.expense
                          : colors.textMuted,
                    },
                  ]}
                >
                  {displaySymbol}
                </Text>
              </View>

              {accounts.length > 1 && (
                <>
                  <Text style={styles.label}>Счёт</Text>
                  <View style={styles.chips}>
                    {accounts.map((a) => {
                      const active = accountId === a.id;
                      return (
                        <TouchableOpacity
                          key={a.id}
                          style={[styles.chip, active && styles.chipActive]}
                          onPress={() => setAccountId(a.id)}
                          activeOpacity={0.7}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              active && styles.chipTextActive,
                            ]}
                          >
                            {a.name}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}

              <Text style={styles.label}>Категория</Text>
              <CategoryPicker
                categories={categories}
                value={categoryId}
                onChange={setCategoryId}
                categoryType={txType}
                onCategoryCreated={async (id) => {
                  setCategories(await getCategories(txType));
                  setCategoryId(id);
                }}
              />

              <Text style={styles.label}>Повтор</Text>
              <View style={styles.freqRow}>
                {(["daily", "weekly", "monthly", "yearly"] as const).map(
                  (f) => {
                    const active = frequency === f;
                    return (
                      <TouchableOpacity
                        key={f}
                        style={[styles.freqBtn, active && styles.freqBtnActive]}
                        onPress={() => setFrequency(f)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.freqText,
                            active && styles.freqTextActive,
                          ]}
                        >
                          {FREQ_LABELS[f]}
                        </Text>
                      </TouchableOpacity>
                    );
                  }
                )}
              </View>

              <View style={styles.inlineRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Каждые N периодов</Text>
                  <TextInput
                    style={styles.input}
                    value={interval}
                    onChangeText={(t) =>
                      setIntervalStr(t.replace(/[^\d]/g, ""))
                    }
                    keyboardType="number-pad"
                    placeholder="1"
                    placeholderTextColor={colors.textMuted}
                  />
                </View>
              </View>

              <Text style={styles.label}>Дата начала</Text>
              <TouchableOpacity
                style={styles.dateField}
                onPress={() => setShowStartPicker(true)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="calendar-outline"
                  size={18}
                  color={colors.textSecondary}
                />
                <Text style={styles.dateText}>{fmtDate(startDate)}</Text>
              </TouchableOpacity>

              <Text style={styles.label}>Окончание</Text>
              <TouchableOpacity
                style={styles.dateField}
                onPress={() => setShowEndPicker(true)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="calendar-outline"
                  size={18}
                  color={colors.textSecondary}
                />
                <Text style={styles.dateText}>
                  {endDate ? fmtDate(endDate) : "Бессрочно"}
                </Text>
              </TouchableOpacity>
              {endDate && (
                <TouchableOpacity
                  onPress={() => setEndDate(null)}
                  style={styles.removeEndBtn}
                  hitSlop={6}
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
                  minimumDate={new Date()}
                  onValueChange={(_, d) => {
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
                  onValueChange={(_, d) => {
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

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.saveBtn, { opacity: canSave ? 1 : 0.4 }]}
                onPress={save}
                disabled={!canSave || saving}
                activeOpacity={0.85}
              >
                <Text style={styles.saveText}>Создать</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={anchorEditor !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAnchorEditor(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAnchorEditor(null)}
          />
          <View style={styles.modalCard}>
            <View style={styles.handle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>День списания</Text>
              <TouchableOpacity
                onPress={() => setAnchorEditor(null)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalHint}>
              {anchorEditor?.note || "Правило"} · каждые{" "}
              {anchorEditor?.interval}{" "}
              {FREQ_LABELS[anchorEditor?.frequency ?? "monthly"].toLowerCase()}
            </Text>

            <View style={styles.anchorGrid}>
              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                const active = anchorInput === String(d);
                return (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.anchorCell,
                      active && styles.anchorCellActive,
                    ]}
                    onPress={() => setAnchorInput(String(d))}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.anchorText,
                        active && styles.anchorTextActive,
                      ]}
                    >
                      {d}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.modalHint}>
              Если дня нет в месяце (31 февраля) — списание в последний день
              месяца.
            </Text>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={styles.saveBtn}
                onPress={async () => {
                  if (!anchorEditor) return;
                  const n = Number(anchorInput);
                  if (n < 1 || n > 31) return;
                  try {
                    await setAnchorDay(anchorEditor.id, n);
                    setAnchorEditor(null);
                    await load();
                    toast.show("День списания обновлён", "success");
                  } catch (e) {
                    console.error(e);
                    toast.show(humanError(e, "Не удалось сохранить"), "error");
                  }
                }}
                activeOpacity={0.85}
              >
                <Text style={styles.saveText}>Сохранить</Text>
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
    ruleTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    anchorBadge: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.gold,
    },
    anchorBadgeText: {
      ...typeStyles.caption,
      fontSize: 10,
      lineHeight: 14,
      color: colors.gold,
      fontWeight: "700",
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
      paddingBottom: 20,
      maxHeight: "92%",
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginTop: 8,
    },
    modalHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    modalTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
    },
    modalBody: {
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    modalFooter: {
      paddingHorizontal: 16,
      paddingTop: 8,
    },
    segment: {
      flexDirection: "row",
      backgroundColor: colors.background,
      borderRadius: radius.pill,
      padding: 4,
      marginBottom: 8,
      gap: 4,
    },
    segmentBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
      borderRadius: radius.pill,
    },
    segmentText: {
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
      fontSize: 40,
      lineHeight: 48,
      textAlign: "center",
      minWidth: 80,
      padding: 0,
      includeFontPadding: false,
    },
    currency: {
      ...typeStyles.balance,
      fontSize: 26,
      lineHeight: 48,
      includeFontPadding: false,
    },
    label: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 12,
      marginBottom: 6,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "600",
    },
    input: {
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 12,
    },
    dateField: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: colors.background,
      borderRadius: radius.m,
      padding: 14,
    },
    dateText: { ...typeStyles.body, color: colors.textPrimary },
    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 6,
      lineHeight: 16,
    },
    freqRow: {
      flexDirection: "row",
      backgroundColor: colors.background,
      borderRadius: radius.pill,
      padding: 4,
      gap: 4,
    },
    freqBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: radius.pill,
      alignItems: "center",
    },
    freqBtnActive: { backgroundColor: colors.iceDeep },
    freqText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    freqTextActive: { color: colors.onAccent, fontWeight: "700" },
    inlineRow: { flexDirection: "row" },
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
    removeEndBtn: { marginTop: 6 },
    saveBtn: {
      paddingVertical: 16,
      alignItems: "center",
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
    },
    saveText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
    modalHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
      paddingHorizontal: 16,
    },
    anchorGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 6,
      justifyContent: "center",
      marginVertical: 16,
      paddingHorizontal: 16,
    },
    anchorCell: {
      width: 32,
      height: 32,
      borderRadius: 16,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    anchorCellActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    anchorText: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    anchorTextActive: { color: colors.onAccent, fontWeight: "700" },
  });
