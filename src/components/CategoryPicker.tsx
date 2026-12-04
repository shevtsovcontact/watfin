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

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import type { Category } from "../db/categories";

type Props = {
  categories: Category[];
  value: number | null;
  onChange: (id: number) => void;
  placeholder?: string;
};

export default function CategoryPicker({
  categories,
  value,
  onChange,
  placeholder = "Выбрать категорию",
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  const selected = useMemo(
    () => categories.find((c) => c.id === value) ?? null,
    [categories, value],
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
        <Ionicons
          name="chevron-down"
          size={18}
          color={colors.textMuted}
        />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="slide"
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
                <Ionicons
                  name="close"
                  size={22}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            </View>

            <View style={styles.searchRow}>
              <Ionicons
                name="search"
                size={16}
                color={colors.textMuted}
              />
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
                      style={[
                        styles.itemText,
                        active && styles.itemTextActive,
                      ]}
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
                  {query ? "Ничего не найдено" : "Категорий нет"}
                </Text>
              }
            />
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
    valueRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      flex: 1,
    },
    valueEmoji: { fontSize: 22 },
    valueText: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
      flex: 1,
    },
    placeholder: {
      ...typeStyles.body,
      color: colors.textMuted,
      flex: 1,
    },

    overlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      maxHeight: "80%",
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
    title: { ...typeStyles.h2, color: colors.textPrimary },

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
    itemText: {
      ...typeStyles.body,
      color: colors.textPrimary,
      flex: 1,
    },
    itemTextActive: { fontWeight: "700" },
    empty: {
      ...typeStyles.body,
      color: colors.textMuted,
      textAlign: "center",
      paddingVertical: 24,
    },
  });