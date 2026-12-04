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
import ConfirmDialog from "./ConfirmDialog";
import { useToast, humanError } from "./Toast";

type Props = { onAdded?: () => void };

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const todayYmd = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function QuickTemplates({ onAdded }: Props) {
  const { colors } = useTheme();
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
  const [categories, setCategories] = useState<Category[]>([]);
  const [saving, setSaving] = useState(false);

  const [toDelete, setToDelete] = useState<Template | null>(null);

  const load = useCallback(async () => {
    const [tpls, expCats, incCats] = await Promise.all([
      getTemplates(),
      getCategories("expense"),
      getCategories("income"),
    ]);
    setTemplates(tpls);
    const m = new Map<number, Category>();
    for (const c of [...expCats, ...incCats]) m.set(c.id, c);
    setCatMap(m);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const loadCategories = useCallback(async (t: "income" | "expense") => {
    setCategories(await getCategories(t));
    setCategoryId(null);
  }, []);

  const openForm = () => {
    setTxType("expense");
    setAmount("");
    setNote("");
    loadCategories("expense");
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
        "success",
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
    [amount],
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
        accountId: null,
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
            hitSlop={8}
            style={styles.addChip}
            activeOpacity={0.7}
          >
            <Ionicons name="add" size={14} color={colors.gold} />
            <Text style={styles.addChipText}>Шаблон</Text>
          </TouchableOpacity>
        </View>

        {templates.length === 0 ? (
          <TouchableOpacity
            style={styles.emptyCard}
            onPress={openForm}
            activeOpacity={0.7}
          >
            <Ionicons name="flash-outline" size={22} color={colors.gold} />
            <View style={{ flex: 1 }}>
              <Text style={styles.emptyTitle}>Создать первый шаблон</Text>
              <Text style={styles.emptyHint}>
                «Кофе 5» — и добавлять в один тап
              </Text>
            </View>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.scroll}
          >
            {templates.map((t) => {
              const cat =
                t.categoryId !== null ? catMap.get(t.categoryId) : null;
              const isIncome = t.type === "income";
              return (
                <TouchableOpacity
                  key={t.id}
                  style={styles.card}
                  onPress={() => applyTemplate(t)}
                  onLongPress={() => setToDelete(t)}
                  delayLongPress={400}
                  activeOpacity={0.8}
                  disabled={adding}
                >
                  <View
                    style={[
                      styles.cardIcon,
                      {
                        backgroundColor: cat?.color ?? colors.surfaceLight,
                      },
                    ]}
                  >
                    <Text style={styles.cardEmoji}>
                      {cat?.emoji || (isIncome ? "💰" : "💸")}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.cardAmount,
                      { color: isIncome ? colors.income : colors.expense },
                    ]}
                    numberOfLines={1}
                  >
                    {isIncome ? "+" : "−"}
                    {fmt(t.amount)}
                  </Text>
                  <Text style={styles.cardNote} numberOfLines={1}>
                    {cat?.name ?? t.note ?? "—"}
                  </Text>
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
        onRequestClose={() => setFormOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFormOpen(false)}
          />
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Новый шаблон</Text>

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

            <Text style={styles.label}>Заметка (опционально)</Text>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder="Например: Кофе"
              placeholderTextColor={colors.textMuted}
            />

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
    section: { marginBottom: 20 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: 10,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary },
    addChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.gold,
    },
    addChipText: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },

    scroll: { gap: 8, paddingRight: 16 },

    card: {
      width: 96,
      paddingVertical: 12,
      paddingHorizontal: 10,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      alignItems: "center",
      gap: 6,
    },
    cardIcon: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
    },
    cardEmoji: { fontSize: 22 },
    cardAmount: {
      ...typeStyles.amount,
      fontVariant: ["tabular-nums"],
      fontWeight: "700",
    },
    cardNote: {
      ...typeStyles.caption,
      fontSize: 11,
      color: colors.textMuted,
      textAlign: "center",
    },

    emptyCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 14,
      paddingHorizontal: 16,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderStyle: "dashed",
    },
    emptyTitle: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    emptyHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 2,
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
      padding: 16,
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
