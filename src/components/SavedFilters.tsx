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
import { useFocusEffect } from "expo-router";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import {
  addSavedFilter,
  deleteSavedFilter,
  getSavedFilters,
  type SavedFilter,
  type SavedFilterType,
} from "../db/savedFilters";
import ConfirmDialog from "./ConfirmDialog";
import { useToast, humanError } from "./Toast";

type Current = {
  type: SavedFilterType;
  categoryId: number | null;
  tag: string | null;
};

type Props = {
  current: Current;
  categoryName: string | null;
  onApply: (f: SavedFilter) => void;
};

const typeLabel = (t: SavedFilterType) =>
  t === "expense"
    ? "Расходы"
    : t === "income"
      ? "Доходы"
      : t === "transfer"
        ? "Переводы"
        : "Все";

export default function SavedFilters({
  current,
  categoryName,
  onApply,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [list, setList] = useState<SavedFilter[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<SavedFilter | null>(null);

  const load = useCallback(async () => {
    setList(await getSavedFilters());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const hasActive =
    current.type !== "all" ||
    current.categoryId !== null ||
    current.tag !== null;

  const suggestedName = useMemo(() => {
    const parts: string[] = [typeLabel(current.type)];
    if (categoryName) parts.push(categoryName);
    if (current.tag) parts.push(`#${current.tag}`);
    return parts.join(" · ");
  }, [current, categoryName]);

  const openForm = () => {
    setName(suggestedName);
    setFormOpen(true);
  };

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const next = await addSavedFilter({
        name: trimmed,
        type: current.type,
        categoryId: current.categoryId,
        tag: current.tag,
      });
      setList(next);
      setFormOpen(false);
      toast.show("Фильтр сохранён", "success");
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
      const next = await deleteSavedFilter(toDelete.id);
      setList(next);
      setToDelete(null);
      toast.show("Фильтр удалён", "success");
    } catch (e) {
      console.error(e);
      setToDelete(null);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  if (list.length === 0 && !hasActive) return null;

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0, flexShrink: 0 }}
        contentContainerStyle={styles.row}
        keyboardShouldPersistTaps="handled"
      >
        {list.map((f) => {
          const active =
            f.type === current.type &&
            f.categoryId === current.categoryId &&
            f.tag === current.tag;
          return (
            <TouchableOpacity
              key={f.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onApply(f)}
              onLongPress={() => setToDelete(f)}
              delayLongPress={400}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
              >
                {f.name}
              </Text>
            </TouchableOpacity>
          );
        })}
        {hasActive && (
          <TouchableOpacity
            style={styles.addChip}
            onPress={openForm}
            activeOpacity={0.7}
          >
            <Text style={styles.addChipText}>+ Сохранить фильтр</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <Modal
        visible={formOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setFormOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFormOpen(false)}
          />
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Сохранить фильтр</Text>
            <TextInput
              style={styles.input}
              value={name}
              onChangeText={setName}
              placeholder="Название"
              placeholderTextColor={colors.textMuted}
              autoFocus
              maxLength={40}
              onSubmitEditing={save}
            />
            <View style={styles.actions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setFormOpen(false)}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { opacity: name.trim() ? 1 : 0.4 }]}
                onPress={save}
                disabled={!name.trim() || saving}
              >
                <Text style={styles.saveText}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить фильтр?"
        message={toDelete?.name}
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
    </>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    row: {
      gap: 6,
      paddingHorizontal: 16,
      paddingRight: 24,
      marginBottom: 8,
      alignItems: "center",
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: 220,
      alignSelf: "center",
    },
    chipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    chipText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    chipTextActive: { color: colors.onAccent, fontWeight: "700" },
    addChip: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.gold,
      alignSelf: "center",
    },
    addChipText: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },

    overlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
      padding: 24,
    },
    card: {
      width: "100%",
      maxWidth: 320,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
    },
    cardTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      marginBottom: 12,
      textAlign: "center",
    },
    input: {
      ...typeStyles.body,
      color: colors.textPrimary,
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      paddingVertical: 12,
      marginBottom: 16,
    },
    actions: { flexDirection: "row", gap: 8 },
    cancelBtn: {
      flex: 1,
      paddingVertical: 12,
      alignItems: "center",
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.textMuted,
    },
    cancelText: { ...typeStyles.body, color: colors.textMuted },
    saveBtn: {
      flex: 1,
      paddingVertical: 12,
      alignItems: "center",
      borderRadius: radius.m,
      backgroundColor: colors.goldBright,
    },
    saveText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
  });
