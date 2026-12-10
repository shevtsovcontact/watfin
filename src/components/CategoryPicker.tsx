import { useMemo, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import EmojiSelector, { Categories } from "react-native-emoji-selector";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import {
  addCategory,
  type Category,
  type CategoryType,
} from "../db/categories";
import { useToast, humanError } from "./Toast";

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

const DEFAULT_EMOJI = "🏷️";
const DEFAULT_COLOR = "#64748B";

type Props = {
  categories: Category[];
  value: number | null;
  onChange: (id: number) => void;
  /** Вызывается после создания новой категории. Если не задан — вызывается onChange. */
  onCategoryCreated?: (id: number) => void;
  /** Тип создаваемой категории: expense или income. */
  categoryType: CategoryType;
  placeholder?: string;
};

export default function CategoryPicker({
  categories,
  value,
  onChange,
  onCategoryCreated,
  categoryType,
  placeholder = "Выбрать категорию",
}: Props) {
  const { colors } = useTheme();
  const toast = useToast();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmoji, setNewEmoji] = useState(DEFAULT_EMOJI);
  const [newColor, setNewColor] = useState(DEFAULT_COLOR);
  const [saving, setSaving] = useState(false);

  const [emojiPickerOpen, setEmojiPickerOpen] = useState(false);
  const [pickerWidth, setPickerWidth] = useState(0);

  const selected = useMemo(
    () => categories.find((c) => c.id === value) ?? null,
    [categories, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return categories;
    return categories.filter((c) => c.name.toLowerCase().includes(q));
  }, [categories, query]);

  const pick = (id: number) => {
    onChange(id);
    setOpen(false);
    setQuery("");
  };

  const openCreate = () => {
    setOpen(false);
    setNewName("");
    setNewEmoji(DEFAULT_EMOJI);
    setNewColor(DEFAULT_COLOR);
    setCreateOpen(true);
  };

  const handleCreate = async () => {
    const name = newName.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      const id = await addCategory(name, categoryType, newEmoji, newColor);
      setCreateOpen(false);
      toast.show("Категория создана", "success");
      if (onCategoryCreated) onCategoryCreated(id);
      else onChange(id);
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось создать категорию"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <TouchableOpacity
        style={styles.field}
        onPress={() => setOpen(true)}
        activeOpacity={0.7}
      >
        {selected ? (
          <View style={styles.valueRow}>
            <Text style={styles.valueEmoji}>{selected.emoji || "•"}</Text>
            <Text style={styles.valueText} numberOfLines={1}>
              {selected.name}
            </Text>
          </View>
        ) : (
          <Text style={styles.placeholder}>{placeholder}</Text>
        )}
        <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
      </TouchableOpacity>

      {/* --- Sheet выбора категории --- */}
      <Modal
        visible={open}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title}>Категория</Text>
              <TouchableOpacity onPress={() => setOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              style={styles.createRow}
              onPress={openCreate}
              activeOpacity={0.7}
            >
              <Ionicons
                name="add-circle-outline"
                size={20}
                color={colors.gold}
              />
              <Text style={styles.createText}>Создать категорию</Text>
            </TouchableOpacity>

            <View style={styles.searchRow}>
              <Ionicons name="search" size={16} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                value={query}
                onChangeText={setQuery}
                placeholder="Поиск категории"
                placeholderTextColor={colors.textMuted}
                autoCorrect={false}
              />
              {query.length > 0 && (
                <TouchableOpacity onPress={() => setQuery("")} hitSlop={8}>
                  <Ionicons
                    name="close-circle"
                    size={16}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              )}
            </View>

            <FlatList
              data={filtered}
              keyExtractor={(item) => String(item.id)}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              renderItem={({ item }) => {
                const active = item.id === value;
                return (
                  <TouchableOpacity
                    style={[styles.item, active && styles.itemActive]}
                    onPress={() => pick(item.id)}
                    activeOpacity={0.7}
                  >
                    <View
                      style={[
                        styles.itemIcon,
                        { backgroundColor: item.color ?? colors.surfaceLight },
                      ]}
                    >
                      <Text style={styles.itemEmoji}>{item.emoji || "•"}</Text>
                    </View>
                    <Text
                      style={[styles.itemText, active && styles.itemTextActive]}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    {active && (
                      <Ionicons
                        name="checkmark"
                        size={20}
                        color={colors.gold}
                      />
                    )}
                  </TouchableOpacity>
                );
              }}
              ListEmptyComponent={
                <Text style={styles.empty}>
                  {query
                    ? "Ничего не найдено"
                    : "Категорий нет. Создай первую кнопкой выше."}
                </Text>
              }
            />
          </View>
        </View>
      </Modal>

      {/* --- Модалка создания категории --- */}
      <Modal
        visible={createOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setCreateOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCreateOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <View style={styles.header}>
              <Text style={styles.title}>
                Новая категория ·{" "}
                {categoryType === "expense" ? "расход" : "доход"}
              </Text>
              <TouchableOpacity
                onPress={() => setCreateOpen(false)}
                hitSlop={8}
              >
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.createBody}>
              <View style={styles.emojiNameRow}>
                <TouchableOpacity
                  style={[styles.emojiButton, { backgroundColor: newColor }]}
                  onPress={() => setEmojiPickerOpen(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.emojiButtonText}>{newEmoji}</Text>
                </TouchableOpacity>
                <TextInput
                  style={styles.nameInput}
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="Название категории"
                  placeholderTextColor={colors.textMuted}
                  maxLength={20}
                  autoFocus
                  onSubmitEditing={handleCreate}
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
                    activeOpacity={0.7}
                  />
                ))}
              </View>

              <TouchableOpacity
                style={[styles.saveBtn, { opacity: newName.trim() ? 1 : 0.4 }]}
                onPress={handleCreate}
                disabled={!newName.trim() || saving}
                activeOpacity={0.85}
              >
                <Text style={styles.saveText}>Создать</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- Emoji picker --- */}
      <Modal
        visible={emojiPickerOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setEmojiPickerOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEmojiPickerOpen(false)}
          />
          <View
            style={styles.pickerSheet}
            onLayout={(e) => setPickerWidth(e.nativeEvent.layout.width)}
          >
            {pickerWidth > 0 && (
              <EmojiSelector
                category={Categories.history}
                onEmojiSelected={(emoji) => {
                  setNewEmoji(emoji);
                  setEmojiPickerOpen(false);
                }}
                theme="#D4A843"
                showTabs
                showSearchBar={false}
                showSectionTitles={false}
              />
            )}
          </View>
        </View>
      </Modal>
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    field: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 8,
    },
    valueRow: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
    valueEmoji: { fontSize: 22 },
    valueText: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
      flex: 1,
    },
    placeholder: { ...typeStyles.body, color: colors.textMuted, flex: 1 },

    overlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      maxHeight: "85%",
      paddingBottom: 24,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginTop: 8,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: { ...typeStyles.h2, color: colors.textPrimary, flex: 1 },

    createRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginBottom: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      borderRadius: radius.m,
      borderWidth: 1,
      borderStyle: "dashed",
      borderColor: colors.gold,
    },
    createText: { ...typeStyles.body, color: colors.gold, fontWeight: "600" },

    searchRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginBottom: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.m,
      backgroundColor: colors.background,
    },
    searchInput: {
      flex: 1,
      ...typeStyles.body,
      color: colors.textPrimary,
      padding: 0,
    },

    listContent: { paddingHorizontal: 16, paddingBottom: 8 },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingVertical: 10,
      paddingHorizontal: 10,
      borderRadius: radius.m,
    },
    itemActive: { backgroundColor: colors.background },
    itemIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.m,
      alignItems: "center",
      justifyContent: "center",
    },
    itemEmoji: { fontSize: 18 },
    itemText: { ...typeStyles.body, color: colors.textPrimary, flex: 1 },
    itemTextActive: { fontWeight: "700" },
    empty: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      paddingVertical: 24,
    },

    /* Модалка создания */
    createBody: { paddingHorizontal: 16, paddingTop: 4 },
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
    nameInput: {
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 12,
      flex: 1,
      height: 56,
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
      marginBottom: 20,
    },
    colorSwatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: "transparent",
    },
    colorSwatchActive: { borderColor: colors.textPrimary },
    saveBtn: {
      paddingVertical: 14,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
      alignItems: "center",
    },
    saveText: { ...typeStyles.body, color: colors.onAccent, fontWeight: "700" },

    /* Emoji picker */
    pickerSheet: {
      height: 420,
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      paddingTop: 8,
    },
  });
