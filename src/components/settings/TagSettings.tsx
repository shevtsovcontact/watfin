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

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  deleteTag,
  getAllTagsWithCount,
  renameTag,
  type TagWithCount,
} from "../../db/tags";
import ConfirmDialog from "../ConfirmDialog";
import EmptyState from "../EmptyState";
import { useToast, humanError } from "../Toast";

type Editing = { tag: string; count: number } | null;

export default function TagSettings() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [tags, setTags] = useState<TagWithCount[]>([]);
  const [editing, setEditing] = useState<Editing>(null);
  const [editInput, setEditInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<TagWithCount | null>(null);

  const load = useCallback(async () => {
    setTags(await getAllTagsWithCount());
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const openEdit = (t: TagWithCount) => {
    setEditing({ tag: t.tag, count: t.count });
    setEditInput(t.tag);
  };

  const save = async () => {
    if (!editing || saving) return;
    const next = editInput.replace(/^#/, "").trim();
    if (!next) return;
    setSaving(true);
    try {
      const count = await renameTag(editing.tag, next);
      setEditing(null);
      await load();
      toast.show(
        count === 1
          ? "Тег переименован в 1 операции"
          : `Тег переименован в ${count} операциях`,
        "success"
      );
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось переименовать"), "error");
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      const count = await deleteTag(toDelete.tag);
      setToDelete(null);
      await load();
      toast.show(
        count === 1
          ? "Тег удалён из 1 операции"
          : `Тег удалён из ${count} операций`,
        "success"
      );
    } catch (e) {
      console.error(e);
      setToDelete(null);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  if (tags.length === 0) {
    return (
      <EmptyState
        icon="pricetag-outline"
        title="Тегов нет"
        description="Добавь #тег в заметку любой операции — здесь появятся все теги."
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.hint}>
          Тап по карандашу — переименовать во всех операциях. Тап по корзине —
          удалить из всех заметок.
        </Text>
        {tags.map((t) => (
          <View key={t.tag} style={styles.row}>
            <View style={styles.rowLeft}>
              <Text style={styles.tagText} numberOfLines={1}>
                #{t.tag}
              </Text>
              <Text style={styles.count}>
                {t.count}{" "}
                {t.count === 1
                  ? "операция"
                  : t.count < 5
                    ? "операции"
                    : "операций"}
              </Text>
            </View>
            <View style={styles.actions}>
              <TouchableOpacity
                onPress={() => openEdit(t)}
                hitSlop={8}
                style={styles.iconBtn}
              >
                <Ionicons
                  name="pencil-outline"
                  size={20}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => setToDelete(t)}
                hitSlop={8}
                style={styles.iconBtn}
              >
                <Ionicons
                  name="trash-outline"
                  size={20}
                  color={colors.expense}
                />
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>

      <Modal
        visible={editing !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setEditing(null)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditing(null)}
          />
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Переименовать тег</Text>
            <Text style={styles.cardHint}>
              {editing
                ? `#${editing.tag} — в ${editing.count} ${editing.count === 1 ? "операции" : "операциях"}`
                : ""}
            </Text>
            <View style={styles.inputRow}>
              <Text style={styles.hash}>#</Text>
              <TextInput
                style={styles.input}
                value={editInput.replace(/^#/, "")}
                onChangeText={(t) => setEditInput(t.replace(/^#/, ""))}
                placeholder="новое имя"
                placeholderTextColor={colors.textMuted}
                autoFocus
                maxLength={30}
                onSubmitEditing={save}
              />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditing(null)}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveBtn,
                  { opacity: editInput.replace(/^#/, "").trim() ? 1 : 0.4 },
                ]}
                onPress={save}
                disabled={!editInput.replace(/^#/, "").trim() || saving}
              >
                <Text style={styles.saveText}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить тег?"
        message={
          toDelete
            ? `#${toDelete.tag} будет удалён из ${toDelete.count} ${toDelete.count === 1 ? "операции" : "операций"}. Сами операции останутся.`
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
    container: { flex: 1 },
    content: { paddingHorizontal: 16, paddingBottom: 96, gap: 8 },
    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginBottom: 8,
      lineHeight: 18,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 12,
    },
    rowLeft: { flex: 1, gap: 2 },
    tagText: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    count: { ...typeStyles.caption, color: colors.textMuted },
    actions: { flexDirection: "row", gap: 4 },
    iconBtn: { padding: 6 },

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
      textAlign: "center",
    },
    cardHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "center",
      marginTop: 4,
      marginBottom: 16,
    },
    inputRow: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.background,
      borderRadius: radius.m,
      paddingHorizontal: 14,
      marginBottom: 16,
    },
    hash: {
      ...typeStyles.body,
      color: colors.textMuted,
      marginRight: 4,
      fontWeight: "700",
    },
    input: {
      flex: 1,
      ...typeStyles.body,
      color: colors.textPrimary,
      paddingVertical: 12,
    },
    modalActions: { flexDirection: "row", gap: 8 },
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
    saveText: { ...typeStyles.body, color: colors.onAccent, fontWeight: "700" },
  });
