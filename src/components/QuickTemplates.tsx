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
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "expo-router";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import { getCategories, type Category } from "../db/categories";
import {
  createTemplate,
  deleteTemplate,
  getTemplates,
  type Template,
} from "../db/templates";
import { addTransaction } from "../db/transactions";
import { getAccounts, getDefaultAccount, type Account } from "../db/accounts";
import { symbolFor } from "../utils/currencies";
import CategoryPicker from "./CategoryPicker";
import ConfirmDialog from "./ConfirmDialog";
import { useToast, humanError } from "./Toast";

type Props = { onAdded?: () => void; accountId?: number | null };

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function QuickTemplates({ onAdded, accountId }: Props) {
  const { colors, currency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [templates, setTemplates] = useState<Template[]>([]);
  const [catMap, setCatMap] = useState<Map<number, Category>>(new Map());
  const [adding, setAdding] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [txType, setTxType] = useState<"income" | "expense">("expense");
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [formAccountId, setFormAccountId] = useState<number | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);

  const [toDelete, setToDelete] = useState<Template | null>(null);

  const load = useCallback(async () => {
    const [tpls, expCats, incCats, accs] = await Promise.all([
      getTemplates(),
      getCategories("expense"),
      getCategories("income"),
      getAccounts(),
    ]);
    setTemplates(tpls);
    setAccounts(accs);
    const m = new Map<number, Category>();
    for (const c of [...expCats, ...incCats]) m.set(c.id, c);
    setCatMap(m);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const visibleTemplates = useMemo(
    () =>
      accountId == null
        ? templates
        : templates.filter(
            (t) => t.accountId === accountId || t.accountId == null
          ),
    [templates, accountId]
  );

  const loadCategories = useCallback(async (t: "income" | "expense") => {
    setCategories(await getCategories(t));
    setCategoryId(null);
  }, []);

  const openForm = async () => {
    setTxType("expense");
    setAmount("");
    setNote("");
    loadCategories("expense");
    let id = accountId;
    if (id == null) {
      id = (await getDefaultAccount()).id;
    }
    setFormAccountId(id);
    setFormOpen(true);
  };

  const changeType = (t: "income" | "expense") => {
    setTxType(t);
    loadCategories(t);
  };

  const applyTemplate = async (t: Template) => {
    if (adding) return;
    setAdding(true);
    try {
      await addTransaction({
        amount: t.amount,
        type: t.type,
        categoryId: t.categoryId,
        note: t.note,
        date: todayYmd(),
      });
      toast.show(
        `${t.note || (t.type === "income" ? "Доход" : "Расход")} · ${fmt(t.amount)}`,
        "success"
      );
      onAdded?.();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось добавить"), "error");
    } finally {
      setAdding(false);
    }
  };

  const parsedAmount = useMemo(
    () => Number(amount.replace(",", ".")),
    [amount]
  );
  const canSave =
    !Number.isNaN(parsedAmount) && parsedAmount > 0 && categoryId !== null;

  const save = async () => {
    if (!canSave || saving || categoryId === null) return;
    setSaving(true);
    try {
      await createTemplate({
        amount: parsedAmount,
        type: txType,
        categoryId,
        accountId: formAccountId,
        note: note.trim() || null,
      });
      setFormOpen(false);
      await load();
      toast.show("Шаблон создан", "success");
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось создать шаблон"), "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteTemplate(toDelete.id);
      setToDelete(null);
      await load();
      toast.show("Шаблон удалён", "success");
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  return (
    <>
      <View style={styles.section}>
        <View style={styles.header}>
          <Text style={styles.title}>Быстрое добавление</Text>
          <TouchableOpacity
            onPress={openForm}
            hitSlop={10}
            style={styles.addBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Новый шаблон"
          >
            <Ionicons name="add" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {visibleTemplates.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyPill}
            onPress={openForm}
            activeOpacity={0.7}
          >
            <Ionicons name="flash-outline" size={16} color={colors.textMuted} />
            <Text style={styles.emptyPillText}>Создать первый шаблон</Text>
            <Ionicons
              name="chevron-forward"
              size={14}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ flexGrow: 0 }}
            contentContainerStyle={styles.scroll}
          >
            {visibleTemplates.map((t) => {
              const cat =
                t.categoryId !== null ? catMap.get(t.categoryId) : null;
              const isIncome = t.type === "income";
              return (
                <TouchableOpacity
                  key={t.id}
                  style={styles.pill}
                  onPress={() => applyTemplate(t)}
                  onLongPress={() => setToDelete(t)}
                  delayLongPress={400}
                  activeOpacity={0.8}
                  disabled={adding}
                >
                  <Text style={styles.pillEmoji}>
                    {cat?.emoji || (isIncome ? "💰" : "💸")}
                  </Text>
                  <View style={styles.pillTextBlock}>
                    <Text
                      style={[
                        styles.pillAmount,
                        {
                          color: isIncome ? colors.income : colors.expense,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {isIncome ? "+" : "−"}
                      {fmt(t.amount)}
                    </Text>
                    <Text style={styles.pillNote} numberOfLines={1}>
                      {cat?.name ?? t.note ?? "—"}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </View>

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
            <Text style={styles.modalTitle}>Новый шаблон</Text>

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
                    txType === "expense" && styles.segmentTextActive,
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
                autoFocus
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
                {symbolFor(
                  accounts.find((a) => a.id === formAccountId)?.currency ??
                    currency
                )}
              </Text>
            </View>

            {accounts.length > 1 && (
              <>
                <Text style={styles.label}>Счёт</Text>
                <View style={styles.accountRow}>
                  {accounts.map((a) => {
                    const active = formAccountId === a.id;
                    return (
                      <TouchableOpacity
                        key={a.id}
                        style={[
                          styles.accountChip,
                          active && styles.accountChipActive,
                        ]}
                        onPress={() => setFormAccountId(a.id)}
                        activeOpacity={0.7}
                      >
                        <Text
                          style={[
                            styles.accountChipText,
                            active && styles.accountChipTextActive,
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
            />

            <Text style={styles.label}>Название шаблона</Text>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder="Например: Кофе"
              placeholderTextColor={colors.textMuted}
            />

            <TouchableOpacity
              style={[styles.saveBtn, { opacity: canSave ? 1 : 0.4 }]}
              onPress={save}
              disabled={!canSave || saving}
              activeOpacity={0.85}
            >
              <Text style={styles.saveText}>Создать шаблон</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить шаблон?"
        message={
          toDelete
            ? `${toDelete.note || (toDelete.type === "income" ? "Доход" : "Расход")} · ${fmt(toDelete.amount)}`
            : undefined
        }
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    section: { marginBottom: 0 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },
    addBtn: {
      width: 28,
      height: 28,
      borderRadius: 14,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },

    scroll: { gap: 8, paddingRight: 16 },

    pill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      minWidth: 110,
    },
    pillEmoji: { fontSize: 18 },
    pillTextBlock: { gap: 1 },
    pillAmount: {
      ...typeStyles.amount,
      fontSize: 14,
      lineHeight: 18,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    pillNote: {
      ...typeStyles.caption,
      fontSize: 11,
      lineHeight: 14,
      color: colors.textMuted,
    },

    emptyPill: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingVertical: 10,
      paddingHorizontal: 14,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: "dashed",
    },
    emptyPillText: {
      ...typeStyles.caption,
      color: colors.textMuted,
      flex: 1,
      fontWeight: "600",
    },
    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    modalCard: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      paddingHorizontal: 20,
      paddingBottom: 28,
      paddingTop: 8,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginBottom: 12,
    },
    modalTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
      marginBottom: 16,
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
    segmentTextActive: {
      color: colors.onAccent,
      fontWeight: "700",
    },
    amountRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 20,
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
      marginTop: 12,
      marginBottom: 8,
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
    saveBtn: {
      backgroundColor: colors.goldBright,
      borderRadius: radius.pill,
      paddingVertical: 16,
      alignItems: "center",
      marginTop: 24,
    },
    saveText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
    accountRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
    accountChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    accountChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    accountChipText: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    accountChipTextActive: { color: colors.onAccent, fontWeight: "700" },
  });
