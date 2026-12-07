import { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import EmojiSelector, { Categories } from "react-native-emoji-selector";
import {
  DEFAULT_CATEGORIES,
  addCategory,
  deleteCategory,
  getCategories,
  updateCategory,
  type Category,
  type CategoryType,
} from "../../db/categories";
import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import ConfirmDialog from "../ConfirmDialog";
import { useToast, humanError } from "../Toast";
import EmptyState from "../EmptyState";

const CATEGORY_COLORS = [
  "#F59E0B",
  "#3B82F6",
  "#8B5CF6",
  "#EF4444",
  "#10B981",
  "#EC4899",
  "#22C55E",
  "#64748B",
];

const DEFAULT_COLOR = "#64748B";

const defaultEmoji =
  DEFAULT_CATEGORIES.find((c) => c.type === "income" && c.name === "Прочее")
    ?.emoji ?? "😀";

type PickerTarget = "add" | "edit" | null;

export default function CategorySettings() {
  const { colors } = useTheme();
  const toast = useToast();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [expenseCats, setExpenseCats] = useState<Category[]>([]);
  const [incomeCats, setIncomeCats] = useState<Category[]>([]);

  const [formOpen, setFormOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newCatType, setNewCatType] = useState<CategoryType>("expense");
  const [newEmoji, setNewEmoji] = useState(defaultEmoji);
  const [newColor, setNewColor] = useState<string>(DEFAULT_COLOR);
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState<Category | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmoji, setEditEmoji] = useState(defaultEmoji);
  const [editColor, setEditColor] = useState<string>(DEFAULT_COLOR);
  const [editSaving, setEditSaving] = useState(false);

  const [pickerTarget, setPickerTarget] = useState<PickerTarget>(null);
  const [pickerWidth, setPickerWidth] = useState(0);

  const [toDelete, setToDelete] = useState<Category | null>(null);

  const loadCategories = async () => {
    setExpenseCats(await getCategories("expense"));
    setIncomeCats(await getCategories("income"));
  };

  useEffect(() => {
    let alive = true;
    Promise.all([getCategories("expense"), getCategories("income")]).then(
      ([exp, inc]) => {
        if (!alive) return;
        setExpenseCats(exp);
        setIncomeCats(inc);
      }
    );
    return () => {
      alive = false;
    };
  }, []);

  const openForm = (catType: CategoryType) => {
    setEditing(null);
    setNewCatType(catType);
    setFormOpen(true);
  };

  const handleAdd = async () => {
    const name = newName.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      await addCategory(name, newCatType, newEmoji, newColor);
      setNewName("");
      setNewEmoji(defaultEmoji);
      setNewColor(DEFAULT_COLOR);
      setFormOpen(false);
      await loadCategories();
      toast.show("Категория добавлена", "success");
    } catch (e) {
      toast.show(humanError(e, `Не удалось добавить: ${String(e)}`), "error");
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (category: Category) => {
    setFormOpen(false);
    setEditing(category);
    setEditName(category.name);
    setEditEmoji(category.emoji || defaultEmoji);
    setEditColor(category.color ?? DEFAULT_COLOR);
  };

  const handleUpdate = async () => {
    if (!editing || editSaving) return;
    const name = editName.trim();
    if (!name) return;
    setEditSaving(true);
    try {
      await updateCategory(editing.id, {
        name,
        emoji: editEmoji,
        color: editColor,
      });
      setEditing(null);
      await loadCategories();
      toast.show("Категория обновлена", "success");
    } catch (e) {
      toast.show(humanError(e, `Не удалось сохранить: ${String(e)}`), "error");
    } finally {
      setEditSaving(false);
    }
  };

  const handleDelete = (category: Category) => setToDelete(category);

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteCategory(toDelete.id);
      setToDelete(null);
      await loadCategories();
      toast.show("Категория удалена", "success");
    } catch (e) {
      setToDelete(null);
      toast.show(humanError(e, `Не удалось удалить: ${String(e)}`), "error");
    }
  };

  const handleEmojiSelected = (emoji: string) => {
    if (pickerTarget === "add") setNewEmoji(emoji);
    else if (pickerTarget === "edit") setEditEmoji(emoji);
    setPickerTarget(null);
  };

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {!formOpen ? (
          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => openForm("expense")}
            >
              <Text style={[styles.actionText, { color: colors.expense }]}>
                + Расход
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.actionButton}
              onPress={() => openForm("income")}
            >
              <Text style={[styles.actionText, { color: colors.income }]}>
                + Доход
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.form}>
            <View style={styles.typeRow}>
              <TouchableOpacity
                style={[
                  styles.typeButton,
                  {
                    backgroundColor:
                      newCatType === "expense"
                        ? colors.expense
                        : colors.background,
                  },
                ]}
                onPress={() => setNewCatType("expense")}
              >
                <Text
                  style={[
                    styles.typeText,
                    newCatType === "expense" && styles.typeTextActive,
                  ]}
                >
                  Расход
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.typeButton,
                  {
                    backgroundColor:
                      newCatType === "income"
                        ? colors.income
                        : colors.background,
                  },
                ]}
                onPress={() => setNewCatType("income")}
              >
                <Text
                  style={[
                    styles.typeText,
                    newCatType === "income" && styles.typeTextActive,
                  ]}
                >
                  Доход
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.emojiNameRow}>
              <TouchableOpacity
                style={[styles.emojiButton, { backgroundColor: newColor }]}
                onPress={() => setPickerTarget("add")}
              >
                <Text style={styles.emojiButtonText}>{newEmoji}</Text>
              </TouchableOpacity>
              <TextInput
                style={styles.input}
                value={newName}
                onChangeText={setNewName}
                placeholder="Название категории"
                placeholderTextColor={colors.textMuted}
                maxLength={20}
                onSubmitEditing={handleAdd}
              />
            </View>

            <Text style={styles.paletteLabel}>Цвет</Text>
            <View style={styles.palette}>
              {CATEGORY_COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.colorSwatch,
                    { backgroundColor: c },
                    newColor === c && styles.colorSwatchActive,
                  ]}
                  onPress={() => setNewColor(c)}
                />
              ))}
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setFormOpen(false)}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveButton,
                  { opacity: newName.trim() ? 1 : 0.4 },
                ]}
                onPress={handleAdd}
                disabled={!newName.trim() || saving}
              >
                <Text style={styles.saveText}>Добавить</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {expenseCats.length === 0 && incomeCats.length === 0 ? (
          <EmptyState
            icon="pricetags-outline"
            title="Категорий нет"
            description="Создай первую категорию, чтобы начать добавлять операции."
            actionLabel="Создать категорию"
            onAction={() => openForm("expense")}
          />
        ) : (
          <>
            <Text style={styles.sectionTitle}>Расходы</Text>
            <View style={[styles.card, styles.expenseCard]}>
              {expenseCats.map((c) => (
                <CategoryRow
                  key={c.id}
                  category={c}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              ))}
            </View>

            <Text style={styles.sectionTitle}>Доходы</Text>
            <View style={styles.card}>
              {incomeCats.map((c) => (
                <CategoryRow
                  key={c.id}
                  category={c}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <Modal
        visible={editing !== null && pickerTarget !== "edit"}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setEditing(null)}
      >
        <KeyboardAvoidingView
          style={styles.editOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditing(null)}
          />
          <Pressable style={styles.editCard}>
            <Text style={styles.editTitle}>Изменить категорию</Text>

            <View style={styles.emojiNameRow}>
              <TouchableOpacity
                style={[styles.emojiButton, { backgroundColor: editColor }]}
                onPress={() => setPickerTarget("edit")}
              >
                <Text style={styles.emojiButtonText}>{editEmoji}</Text>
              </TouchableOpacity>
              <TextInput
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                placeholder="Название категории"
                placeholderTextColor={colors.textMuted}
                maxLength={20}
                onSubmitEditing={handleUpdate}
              />
            </View>

            <Text style={styles.paletteLabel}>Цвет</Text>
            <View style={styles.palette}>
              {CATEGORY_COLORS.map((c) => (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.colorSwatch,
                    { backgroundColor: c },
                    editColor === c && styles.colorSwatchActive,
                  ]}
                  onPress={() => setEditColor(c)}
                />
              ))}
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setEditing(null)}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveButton,
                  { opacity: editName.trim() ? 1 : 0.4 },
                ]}
                onPress={handleUpdate}
                disabled={!editName.trim() || editSaving}
              >
                <Text style={styles.saveText}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={pickerTarget !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setPickerTarget(null)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setPickerTarget(null)}
          />
          <Pressable style={styles.pickerSheetWrapper}>
            <View
              style={styles.pickerSheet}
              onLayout={(e) => setPickerWidth(e.nativeEvent.layout.width)}
            >
              {pickerWidth > 0 && (
                <EmojiSelector
                  category={Categories.history}
                  onEmojiSelected={handleEmojiSelected}
                  theme="#D4A843"
                  showTabs
                  showSearchBar={false}
                  showSectionTitles={false}
                />
              )}
            </View>
          </Pressable>
        </View>
      </Modal>

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить категорию?"
        message={toDelete?.name}
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </View>
  );
}

function CategoryRow({
  category,
  onEdit,
  onDelete,
}: {
  category: Category;
  onEdit: (category: Category) => void;
  onDelete: (category: Category) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={styles.categoryRow}
      activeOpacity={0.6}
      onPress={() => onEdit(category)}
      onLongPress={() => onDelete(category)}
      delayLongPress={350}
    >
      <View
        style={[
          styles.categoryIcon,
          { backgroundColor: category.color ?? "#64748B" },
        ]}
      >
        <Text style={styles.categoryEmoji}>{category.emoji || "•"}</Text>
      </View>
      <Text style={styles.categoryName}>{category.name}</Text>
      <Ionicons name="pencil" size={16} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 96 },

    actionsRow: { flexDirection: "row", gap: 12, marginBottom: 24 },
    actionButton: {
      flex: 1,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      paddingVertical: 14,
      alignItems: "center",
    },
    actionText: { ...typeStyles.body, fontWeight: "600" },

    form: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      marginBottom: 24,
    },
    typeRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
    typeButton: {
      flex: 1,
      paddingVertical: 10,
      alignItems: "center",
      borderRadius: radius.m,
      backgroundColor: colors.background,
    },
    typeText: {
      ...typeStyles.body,
      color: colors.textMuted,
      fontWeight: "600",
    },
    typeTextActive: { color: colors.onAccent },

    input: {
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flex: 1,
      height: 56,
    },
    emojiNameRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginBottom: 16,
    },
    emojiButton: {
      width: 56,
      height: 56,
      borderRadius: radius.m,
      justifyContent: "center",
      alignItems: "center",
    },
    emojiButtonText: { fontSize: 28 },
    formActions: { flexDirection: "row", gap: 12 },
    cancelButton: {
      flex: 1,
      paddingVertical: 14,
      alignItems: "center",
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.textMuted,
    },
    cancelText: { ...typeStyles.body, color: colors.textMuted },
    saveButton: {
      flex: 1,
      paddingVertical: 14,
      alignItems: "center",
      borderRadius: radius.m,
      backgroundColor: colors.goldBright,
    },
    saveText: {
      ...typeStyles.body,
      fontWeight: "600",
      color: colors.onAccent,
    },

    paletteLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginBottom: 8,
    },
    palette: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 16,
    },
    colorSwatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: "transparent",
    },
    colorSwatchActive: { borderColor: colors.textPrimary },

    sectionTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      marginBottom: 12,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 8,
    },
    expenseCard: { marginBottom: 24 },

    categoryRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 10,
      paddingHorizontal: 8,
      gap: 12,
    },
    categoryIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.m,
      justifyContent: "center",
      alignItems: "center",
    },
    categoryEmoji: { fontSize: 18 },
    categoryName: {
      ...typeStyles.body,
      color: colors.textPrimary,
      flex: 1,
    },

    modalOverlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    pickerSheetWrapper: {},
    pickerSheet: {
      height: 420,
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      paddingTop: 8,
    },

    editOverlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
      padding: 24,
    },
    editCard: {
      width: "100%",
      maxWidth: 320,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 20,
    },
    editTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      marginBottom: 16,
      textAlign: "center",
    },
  });
