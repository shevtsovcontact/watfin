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
  addAccount,
  deleteAccount,
  getAccounts,
  setDefaultAccount,
  updateAccount,
  type Account,
  getAccountById,
  accountHasOperations,
} from "../../db/accounts";
import { getAccountBalance } from "../../db/transactions";
import { CURRENCIES, symbolFor } from "../../utils/currencies";
import ConfirmDialog from "../ConfirmDialog";
import EmptyState from "../EmptyState";
import { useToast, humanError } from "../Toast";
import TransferModal from "../TransferModal";

const ACCOUNT_ICONS: (keyof typeof Ionicons.glyphMap)[] = [
  "wallet",
  "card",
  "cash",
  "trending-up",
  "briefcase",
  "home",
  "save",
  "business",
];

const ACCOUNT_COLORS = [
  "#D39F3B",
  "#3B82F6",
  "#8B5CF6",
  "#EF4444",
  "#10B981",
  "#EC4899",
  "#22C55E",
  "#64748B",
];

type Editor = {
  id: number | null;
  name: string;
  icon: string;
  color: string;
  initialBalance: string;
  currency: string;
  currencyLocked: boolean;
} | null;

export default function AccountSettings() {
  const { colors, currencyCode } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transferOpen, setTransferOpen] = useState(false);
  const [editor, setEditor] = useState<Editor>(null);
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<Account | null>(null);

  const load = useCallback(async () => {
    setAccounts(await getAccounts());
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
      icon: "wallet",
      color: ACCOUNT_COLORS[1],
      initialBalance: "0",
      currency: currencyCode,
      currencyLocked: false,
    });
  };

  const openEdit = async (a: Account) => {
    const bal = await getAccountBalance(a.id);
    const locked = await accountHasOperations(a.id);
    setEditor({
      id: a.id,
      name: a.name,
      icon: a.icon ?? "wallet",
      color: a.color ?? ACCOUNT_COLORS[1],
      initialBalance: String(bal),
      currency: a.currency,
      currencyLocked: locked,
    });
  };

  const save = async () => {
    if (!editor || saving) return;
    const name = editor.name.trim();
    if (!name) return;
    setSaving(true);
    const parsed = Number(editor.initialBalance.replace(",", "."));
    const target = Number.isFinite(parsed) ? parsed : 0;
    try {
      if (editor.id === null) {
        await addAccount({
          name,
          icon: editor.icon,
          color: editor.color,
          initialBalance: target,
          currency: editor.currency,
        });

        toast.show("Счёт создан", "success");
      } else {
        const [acc, bal] = await Promise.all([
          getAccountById(editor.id),
          getAccountBalance(editor.id),
        ]);
        const newInitial = (acc?.initialBalance ?? 0) + (target - bal);
        await updateAccount(editor.id, {
          name,
          icon: editor.icon,
          color: editor.color,
          initialBalance: newInitial,
          ...(editor.currencyLocked ? {} : { currency: editor.currency }),
        });

        toast.show("Счёт обновлён", "success");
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

  const makeDefault = async (a: Account) => {
    try {
      await setDefaultAccount(a.id);
      await load();
      toast.show(`Счёт «${a.name}» по умолчанию`, "success");
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось"), "error");
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteAccount(toDelete.id);
      setToDelete(null);
      await load();
      toast.show("Счёт удалён, операции перенесены", "success");
    } catch (e) {
      console.error(e);
      setToDelete(null);
      toast.show(humanError(e, "Не удалось удалить"), "error");
    }
  };

  if (accounts.length === 0) {
    return (
      <EmptyState
        icon="wallet-outline"
        title="Счетов нет"
        description="Создай первый счёт — наличные, карта, вклад."
        actionLabel="Создать счёт"
        onAction={openCreate}
      />
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity
          style={styles.actionButton}
          onPress={openCreate}
          activeOpacity={0.7}
        >
          <Ionicons name="add" size={20} color={colors.gold} />
          <Text style={styles.actionText}>Добавить счёт</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionButton}
          onPress={() => setTransferOpen(true)}
          activeOpacity={0.7}
        >
          <Ionicons name="swap-horizontal" size={20} color={colors.gold} />
          <Text style={styles.actionText}>Перевод между счетами</Text>
        </TouchableOpacity>

        {accounts.map((a) => (
          <View key={a.id} style={styles.row}>
            <View
              style={[
                styles.iconCircle,
                { backgroundColor: a.color ?? colors.surfaceLight },
              ]}
            >
              <Ionicons
                name={(a.icon as keyof typeof Ionicons.glyphMap) ?? "wallet"}
                size={20}
                color={colors.onAccent}
              />
            </View>
            <View style={styles.textBlock}>
              <Text style={styles.name} numberOfLines={1}>
                {a.name}
              </Text>
              <View style={styles.badgeRow}>
                {a.isDefault === 1 && (
                  <Text style={styles.badge}>По умолчанию</Text>
                )}
                <Text style={styles.badge}>
                  {symbolFor(a.currency)} {a.currency}
                </Text>
              </View>
            </View>

            <View style={styles.actions}>
              {a.isDefault !== 1 && (
                <TouchableOpacity
                  onPress={() => makeDefault(a)}
                  hitSlop={8}
                  style={styles.iconBtn}
                >
                  <Ionicons
                    name="star-outline"
                    size={20}
                    color={colors.textMuted}
                  />
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => openEdit(a)}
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
                onPress={() => setToDelete(a)}
                hitSlop={8}
                style={styles.iconBtn}
                disabled={accounts.length <= 1 || a.isDefault === 1}
              >
                <Ionicons
                  name="trash-outline"
                  size={20}
                  color={
                    accounts.length <= 1 || a.isDefault === 1
                      ? colors.textMuted
                      : colors.expense
                  }
                />
              </TouchableOpacity>
            </View>
          </View>
        ))}

        <Text style={styles.hint}>
          Счёт по умолчанию используется для новых операций, шаблонов и
          регулярных правил. При удалении счёта его операции переходят на счёт
          по умолчанию.
        </Text>
      </ScrollView>

      <Modal
        visible={editor !== null}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setEditor(null)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setEditor(null)}
          />
          <View style={styles.card}>
            <View style={styles.handle} />
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>
                {editor?.id === null ? "Новый счёт" : "Изменить счёт"}
              </Text>
              <TouchableOpacity onPress={() => setEditor(null)} hitSlop={8}>
                <Ionicons name="close" size={22} color={colors.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.cardBody}
            >
              <Text style={styles.label}>Название</Text>
              <TextInput
                style={styles.input}
                value={editor?.name ?? ""}
                onChangeText={(t) =>
                  setEditor((prev) => (prev ? { ...prev, name: t } : prev))
                }
                placeholder="Например: Карта"
                placeholderTextColor={colors.textMuted}
                autoFocus
                maxLength={30}
              />

              <Text style={styles.label}>Текущий баланс</Text>
              <TextInput
                style={styles.input}
                value={editor?.initialBalance ?? ""}
                onChangeText={(t) =>
                  setEditor((prev) =>
                    prev
                      ? {
                          ...prev,
                          initialBalance: t.replace(/[^\d.,\-]/g, ""),
                        }
                      : prev
                  )
                }
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                keyboardType="decimal-pad"
              />
              <Text style={styles.hintInline}>
                Реальный остаток на счёте. Приложение пересчитает начальный
                остаток так, чтобы баланс совпал.
              </Text>

              <Text style={styles.label}>Иконка</Text>
              <View style={styles.iconGrid}>
                {ACCOUNT_ICONS.map((icon) => (
                  <TouchableOpacity
                    key={icon}
                    style={[
                      styles.iconOption,
                      editor?.icon === icon && styles.iconOptionActive,
                    ]}
                    onPress={() =>
                      setEditor((prev) => (prev ? { ...prev, icon } : prev))
                    }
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
              <View style={styles.palette}>
                {ACCOUNT_COLORS.map((c) => (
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
                  />
                ))}
              </View>

              <Text style={styles.label}>Валюта</Text>
              {editor?.currencyLocked ? (
                <Text style={styles.hint}>
                  Валюта «{editor.currency}» зафиксирована — на счёте уже есть
                  операции. Смена валюты сделает суммы некорректными.
                </Text>
              ) : (
                <View style={styles.currencyGrid}>
                  {CURRENCIES.map((c) => (
                    <TouchableOpacity
                      key={c.code}
                      style={[
                        styles.currencyChip,
                        editor?.currency === c.code &&
                          styles.currencyChipActive,
                      ]}
                      onPress={() =>
                        setEditor((prev) =>
                          prev ? { ...prev, currency: c.code } : prev
                        )
                      }
                    >
                      <Text style={styles.currencySymbol}>{c.symbol}</Text>
                      <Text style={styles.currencyCode}>{c.code}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </ScrollView>

            <View style={styles.cardFooter}>
              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={() => setEditor(null)}
              >
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.saveBtn,
                  { opacity: editor?.name.trim() ? 1 : 0.4 },
                ]}
                onPress={save}
                disabled={!editor?.name.trim() || saving}
              >
                <Text style={styles.saveText}>Сохранить</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        visible={toDelete !== null}
        title="Удалить счёт?"
        message={
          toDelete
            ? `Все операции счёта «${toDelete.name}» перейдут на счёт по умолчанию. Отменить это будет нельзя.`
            : undefined
        }
        destructive
        onConfirm={confirmDelete}
        onCancel={() => setToDelete(null)}
      />
      <TransferModal
        visible={transferOpen}
        onClose={() => setTransferOpen(false)}
        onSaved={load}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1 },
    content: { paddingHorizontal: 16, paddingBottom: 96, gap: 8 },
    actionButton: {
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
    actionText: {
      ...typeStyles.body,
      color: colors.gold,
      fontWeight: "600",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      paddingVertical: 12,
      paddingHorizontal: 14,
      gap: 12,
    },
    iconCircle: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    textBlock: { flex: 1, gap: 2 },
    name: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    badge: {
      ...typeStyles.caption,
      color: colors.gold,
      fontWeight: "700",
    },
    actions: { flexDirection: "row", gap: 2 },
    iconBtn: { padding: 6 },

    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 8,
      lineHeight: 18,
    },
    hintInline: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 6,
      lineHeight: 16,
    },

    /* --- Bottom sheet --- */
    overlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    card: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
      maxHeight: "92%",
      paddingBottom: 20,
    },
    handle: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.border,
      alignSelf: "center",
      marginTop: 8,
    },
    cardHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    cardTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      flex: 1,
    },
    cardBody: {
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    cardFooter: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
      paddingTop: 8,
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
    iconGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    iconOption: {
      width: 42,
      height: 42,
      borderRadius: radius.m,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      justifyContent: "center",
    },
    iconOptionActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    palette: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    colorSwatch: {
      width: 32,
      height: 32,
      borderRadius: 16,
      borderWidth: 2,
      borderColor: "transparent",
    },
    colorSwatchActive: {
      borderColor: colors.textPrimary,
    },
    cancelBtn: {
      flex: 1,
      paddingVertical: 14,
      alignItems: "center",
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.textMuted,
    },
    cancelText: { ...typeStyles.body, color: colors.textMuted },
    saveBtn: {
      flex: 1,
      paddingVertical: 14,
      alignItems: "center",
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
    },
    saveText: { ...typeStyles.body, color: colors.onAccent, fontWeight: "700" },
    badgeRow: { flexDirection: "row", gap: 8 },
    currencyGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    currencyChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.m,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      gap: 2,
    },
    currencyChipActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    currencySymbol: { ...typeStyles.body, color: colors.textPrimary },
    currencyCode: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 10,
    },
  });
