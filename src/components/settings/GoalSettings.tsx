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
import DateTimePicker from "@react-native-community/datetimepicker";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  addGoal,
  adjustGoal,
  deleteGoal,
  getGoals,
  updateGoal,
  type Goal,
} from "../../db/goals";
import { symbolFor } from "../../utils/currencies";
import { parseLocalDate, toLocalYmd } from "../../utils/dates";
import ConfirmDialog from "../ConfirmDialog";
import EmptyState from "../EmptyState";
import { useToast, humanError } from "../Toast";

const GOAL_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  "airplane-outline",
  "home-outline",
  "car-outline",
  "phone-portrait-outline",
  "gift-outline",
  "school-outline",
  "heart-outline",
  "star-outline",
  "cash-outline",
  "bag-handle-outline",
];

const GOAL_COLORS = [
  "#3B82F6",
  "#8B5CF6",
  "#EC4899",
  "#10B981",
  "#F59E0B",
  "#EF4444",
  "#22C55E",
  "#64748B",
];

const fmt = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

type EditorState = {
  id: number | null;
  name: string;
  target: string;
  icon: string;
  color: string;
  deadline: string | null;
} | null;

export default function GoalSettings() {
  const { colors, currencyCode } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [goals, setGoals] = useState<Goal[]>([]);
  const [editor, setEditor] = useState<EditorState>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Goal | null>(null);
  const [adjustGoalTarget, setAdjustGoalTarget] = useState<Goal | null>(null);
  const [adjustInput, setAdjustInput] = useState("");
  const [adjustMode, setAdjustMode] = useState<"add" | "subtract">("add");
  const [showPicker, setShowPicker] = useState(false);

  const load = useCallback(async () => {
    setGoals(await getGoals());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openCreate = () => {
    setEditor({
      id: null,
      name: "",
      target: "",
      icon: "airplane-outline",
      color: GOAL_COLORS[0],
      deadline: null,
    });
  };

  const openEdit = (g: Goal) => {
    setEditor({
      id: g.id,
      name: g.name,
      target: String(g.targetAmount),
      icon: g.icon ?? "airplane-outline",
      color: g.color ?? GOAL_COLORS[0],
      deadline: g.deadline,
    });
  };

  const parsedTarget = useMemo(
    () => Number((editor?.target ?? "").replace(",", ".")),
    [editor]
  );
  const canSave =
    !!editor?.name.trim() &&
    !Number.isNaN(parsedTarget) &&
    parsedTarget > 0 &&
    !saving;

  const save = async () => {
    if (!editor || !canSave) return;
    setSaving(true);
    try {
      if (editor.id === null) {
        await addGoal({
          name: editor.name,
          targetAmount: parsedTarget,
          currency: currencyCode,
          icon: editor.icon,
          color: editor.color,
          deadline: editor.deadline,
        });
        toast.show("Цель создана", "success");
      } else {
        await updateGoal(editor.id, {
          name: editor.name,
          targetAmount: parsedTarget,
          icon: editor.icon,
          color: editor.color,
          deadline: editor.deadline,
        });
        toast.show("Цель обновлена", "success");
      }
      setEditor(null);
      await load();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось сохранить"), "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteGoal(toDelete.id);
      setToDelete(null);
      await load();
      toast.show("Цель удалена", "success");
    } catch (e) {
      console.error(e);
      setToDelete(null);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  const openAdjust = (g: Goal, mode: "add" | "subtract") => {
    setAdjustGoalTarget(g);
    setAdjustMode(mode);
    setAdjustInput("");
  };

  const applyAdjust = async () => {
    if (!adjustGoalTarget) return;
    const amt = Number(adjustInput.replace(",", "."));
    if (Number.isNaN(amt) || amt <= 0) return;
    try {
      await adjustGoal(adjustGoalTarget.id, adjustMode === "add" ? amt : -amt);
      setAdjustGoalTarget(null);
      await load();
      toast.show(adjustMode === "add" ? "Пополнено" : "Снято", "success");
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось"), "error");
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          style={styles.addButton}
          onPress={openCreate}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={18} color={colors.gold} />
          <Text style={styles.addText}>Новая цель</Text>
        </TouchableOpacity>

        {goals.length === 0 ? (
          <EmptyState
            icon="flag-outline"
            title="Целей нет"
            description="Отпуск, ноутбук, подушка — создай цель и откладывай понемногу."
            actionLabel="Создать цель"
            onAction={openCreate}
          />
        ) : (
          goals.map((g) => {
            const pct =
              g.targetAmount > 0
                ? Math.min(100, (g.savedAmount / g.targetAmount) * 100)
                : 0;
            const done = g.isCompleted === 1 || g.savedAmount >= g.targetAmount;
            const sym = symbolFor(g.currency);
            return (
              <View key={g.id} style={styles.goalCard}>
                <View style={styles.goalHeader}>
                  <View
                    style={[
                      styles.goalIcon,
                      { backgroundColor: g.color ?? colors.surfaceLight },
                    ]}
                  >
                    <Ionicons
                      name={
                        (g.icon as keyof typeof Ionicons.glyphMap) ??
                        "flag-outline"
                      }
                      size={20}
                      color={colors.onAccent}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.goalName} numberOfLines={1}>
                      {g.name}
                    </Text>
                    {g.deadline && (
                      <Text style={styles.goalDeadline}>
                        до{" "}
                        {parseLocalDate(g.deadline).toLocaleDateString(
                          "ru-RU",
                          {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          }
                        )}
                      </Text>
                    )}
                  </View>
                  {done && (
                    <View style={styles.doneBadge}>
                      <Ionicons
                        name="checkmark"
                        size={12}
                        color={colors.onAccent}
                      />
                      <Text style={styles.doneText}>Достигнута</Text>
                    </View>
                  )}
                </View>

                <View style={styles.goalAmounts}>
                  <Text style={styles.goalSaved}>
                    {fmt(g.savedAmount)} {sym}
                  </Text>
                  <Text style={styles.goalTarget}>
                    из {fmt(g.targetAmount)} {sym}
                  </Text>
                  <View style={{ flex: 1 }} />
                  <Text style={styles.pct}>{pct.toFixed(0)}%</Text>
                </View>

                <View style={styles.barBg}>
                  <View
                    style={[
                      styles.barFill,
                      {
                        width: `${pct}%`,
                        backgroundColor: done
                          ? colors.income
                          : (g.color ?? colors.ice),
                      },
                    ]}
                  />
                </View>

                <View style={styles.goalActions}>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => openAdjust(g, "add")}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={16}
                      color={colors.income}
                    />
                    <Text style={[styles.actionText, { color: colors.income }]}>
                      Пополнить
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => openAdjust(g, "subtract")}
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name="remove-circle-outline"
                      size={16}
                      color={colors.textSecondary}
                    />
                    <Text style={styles.actionText}>Снять</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionIcon}
                    onPress={() => openEdit(g)}
                    hitSlop={6}
                  >
                    <Ionicons
                      name="pencil-outline"
                      size={18}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.actionIcon}
                    onPress={() => setToDelete(g)}
                    hitSlop={6}
                  >
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color={colors.expense}
                    />
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}

        <Text style={styles.hint}>
          Цель в валюте, в которой создана. Итоги не пересчитываются при смене
          валюты отображения.
        </Text>
      </ScrollView>

      {/* Create / Edit modal */}
      <Modal
        visible={editor !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setEditor(null)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditor(null)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {editor?.id === null ? "Новая цель" : "Изменить цель"}
              </Text>
              <TouchableOpacity onPress={() => setEditor(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.sheetBody}
            >
              <Text style={styles.label}>Название</Text>
              <TextInput
                style={styles.input}
                value={editor?.name ?? ""}
                onChangeText={(t) =>
                  setEditor((prev) => (prev ? { ...prev, name: t } : prev))
                }
                placeholder="Например: Отпуск"
                placeholderTextColor={colors.textMuted}
                maxLength={40}
              />

              <Text style={styles.label}>Целевая сумма</Text>
              <View style={styles.amountRow}>
                <TextInput
                  style={styles.amountInput}
                  value={editor?.target ?? ""}
                  onChangeText={(t) =>
                    setEditor((prev) =>
                      prev
                        ? { ...prev, target: t.replace(/[^\d.,]/g, "") }
                        : prev
                    )
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                />
                <Text style={styles.currencyText}>
                  {symbolFor(currencyCode)}
                </Text>
              </View>

              <Text style={styles.label}>Дедлайн (опционально)</Text>
              <TouchableOpacity
                style={styles.dateField}
                onPress={() => setShowPicker(true)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="calendar-outline"
                  size={18}
                  color={colors.textSecondary}
                />
                <Text style={styles.dateText}>
                  {editor?.deadline
                    ? parseLocalDate(editor.deadline).toLocaleDateString(
                        "ru-RU",
                        { day: "numeric", month: "long", year: "numeric" }
                      )
                    : "Без дедлайна"}
                </Text>
              </TouchableOpacity>
              {editor?.deadline && (
                <TouchableOpacity
                  onPress={() =>
                    setEditor((prev) =>
                      prev ? { ...prev, deadline: null } : prev
                    )
                  }
                  style={{ marginTop: 6 }}
                >
                  <Text style={styles.link}>Убрать дедлайн</Text>
                </TouchableOpacity>
              )}

              <Text style={styles.label}>Иконка</Text>
              <View style={styles.iconGrid}>
                {GOAL_ICONS.map((icon) => (
                  <TouchableOpacity
                    key={icon}
                    style={[
                      styles.iconCell,
                      editor?.icon === icon && styles.iconCellActive,
                    ]}
                    onPress={() =>
                      setEditor((prev) => (prev ? { ...prev, icon } : prev))
                    }
                    activeOpacity={0.7}
                  >
                    <Ionicons
                      name={icon}
                      size={20}
                      color={
                        editor?.icon === icon
                          ? colors.onAccent
                          : colors.textSecondary
                      }
                    />
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Цвет</Text>
              <View style={styles.colorGrid}>
                {GOAL_COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: c },
                      editor?.color === c && styles.colorSwatchActive,
                    ]}
                    onPress={() =>
                      setEditor((prev) => (prev ? { ...prev, color: c } : prev))
                    }
                    activeOpacity={0.7}
                  />
                ))}
              </View>
            </ScrollView>

            <View style={styles.sheetFooter}>
              <TouchableOpacity
                style={[styles.saveBtn, { opacity: canSave ? 1 : 0.4 }]}
                onPress={save}
                disabled={!canSave}
                activeOpacity={0.85}
              >
                <Text style={styles.saveText}>
                  {editor?.id === null ? "Создать" : "Сохранить"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Adjust modal */}
      <Modal
        visible={adjustGoalTarget !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setAdjustGoalTarget(null)}
      >
        <View style={styles.sheetOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setAdjustGoalTarget(null)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {adjustMode === "add" ? "Пополнить" : "Снять"}
              </Text>
              <TouchableOpacity
                onPress={() => setAdjustGoalTarget(null)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.sheetBody}>
              <Text style={styles.label}>
                {adjustGoalTarget?.name ?? ""} ·{" "}
                {fmt(adjustGoalTarget?.savedAmount ?? 0)}{" "}
                {symbolFor(adjustGoalTarget?.currency ?? currencyCode)}
              </Text>
              <View style={styles.amountRow}>
                <TextInput
                  style={styles.amountInput}
                  value={adjustInput}
                  onChangeText={(t) =>
                    setAdjustInput(t.replace(/[^\d.,]/g, ""))
                  }
                  placeholder="0"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="decimal-pad"
                  autoFocus
                />
                <Text style={styles.currencyText}>
                  {symbolFor(adjustGoalTarget?.currency ?? currencyCode)}
                </Text>
              </View>
            </View>

            <View style={styles.sheetFooter}>
              <TouchableOpacity
                style={[
                  styles.saveBtn,
                  {
                    opacity:
                      Number(adjustInput.replace(",", ".")) > 0 ? 1 : 0.4,
                  },
                ]}
                onPress={applyAdjust}
                disabled={!(Number(adjustInput.replace(",", ".")) > 0)}
                activeOpacity={0.85}
              >
                <Text style={styles.saveText}>
                  {adjustMode === "add" ? "Пополнить" : "Снять"}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {showPicker && editor && (
        <DateTimePicker
          value={editor.deadline ? parseLocalDate(editor.deadline) : new Date()}
          mode="date"
          minimumDate={new Date()}
          onValueChange={(_, d) => {
            setShowPicker(false);
            if (d) {
              setEditor((prev) =>
                prev ? { ...prev, deadline: toLocalYmd(d) } : prev
              );
            }
          }}
        />
      )}

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить цель?"
        message={toDelete?.name}
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: { paddingHorizontal: 16, paddingBottom: 96, gap: 8 },

    addButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 12,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.border,
      marginBottom: 4,
    },
    addText: {
      ...typeStyles.body,
      color: colors.gold,
      fontWeight: "600",
    },

    goalCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      gap: 6,
    },
    goalHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    goalIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
    },
    goalName: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    goalDeadline: {
      ...typeStyles.caption,
      color: colors.textMuted,
    },
    doneBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.pill,
      backgroundColor: colors.income,
    },
    doneText: {
      ...typeStyles.caption,
      fontSize: 10,
      color: colors.onAccent,
      fontWeight: "700",
    },

    goalAmounts: {
      flexDirection: "row",
      alignItems: "baseline",
      gap: 6,
      marginTop: 2,
    },
    goalSaved: {
      ...typeStyles.h2,
      fontSize: 18,
      color: colors.textPrimary,
    },
    goalTarget: {
      ...typeStyles.caption,
      color: colors.textMuted,
    },

    barBg: {
      height: 6,
      borderRadius: 3,
      marginTop: 6,
      backgroundColor: colors.surfaceLight,
      overflow: "hidden",
    },
    barFill: { height: "100%", borderRadius: 3 },
    pctLabel: { ...typeStyles.caption, color: colors.textMuted, fontSize: 11 },
    pct: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },

    goalActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      marginTop: 2,
    },
    actionBtn: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.background,
    },
    actionText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    actionIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background,
      marginLeft: "auto",
    },

    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 12,
      lineHeight: 18,
    },

    sheetOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      paddingBottom: 24,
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
    sheetHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    sheetTitle: { ...typeStyles.h2, color: colors.textPrimary },
    sheetBody: { paddingHorizontal: 16, paddingBottom: 8 },
    sheetFooter: { paddingHorizontal: 16, paddingTop: 8 },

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
    amountRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
    },
    amountInput: {
      flex: 1,
      ...typeStyles.balance,
      color: colors.textPrimary,
      paddingVertical: 12,
      textAlign: "right",
    },
    currencyText: {
      ...typeStyles.h2,
      color: colors.textMuted,
      marginLeft: 8,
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
    link: { ...typeStyles.caption, color: colors.gold, fontWeight: "600" },

    iconGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    iconCell: {
      width: 42,
      height: 42,
      borderRadius: radius.m,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    iconCellActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    colorGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    colorSwatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: "transparent",
    },
    colorSwatchActive: { borderColor: colors.textPrimary },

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
  });
