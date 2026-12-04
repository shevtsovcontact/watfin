import { useEffect, useMemo, useState } from "react";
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

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";
import { getAccounts, type Account } from "../db/accounts";
import { addTransfer } from "../db/transfers";
import { getRates } from "../db/rates";
import { convert, symbolFor } from "../utils/currencies";
import { useToast, humanError } from "./Toast";

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function TransferModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [fromId, setFromId] = useState<number | null>(null);
  const [toId, setToId] = useState<number | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    (async () => {
      const list = await getAccounts();
      setAccounts(list);
      const def = list.find((a) => a.isDefault === 1) ?? list[0] ?? null;
      const other = list.find((a) => a.id !== (def?.id ?? -1)) ?? null;
      setFromId(def?.id ?? null);
      setToId(other?.id ?? null);
      setAmount("");
      setNote("");
      const r = await getRates();
      setRates(r);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const [rates, setRates] =
    useState<Awaited<ReturnType<typeof getRates>>>(null);

  const from = accounts.find((a) => a.id === fromId) ?? null;
  const to = accounts.find((a) => a.id === toId) ?? null;

  const parsed = Number(amount.replace(",", "."));
  const valid =
    !!from &&
    !!to &&
    from.id !== to.id &&
    Number.isFinite(parsed) &&
    parsed > 0;

  // Предпросмотр: сколько придёт на счёт-получатель.
  const preview = useMemo(() => {
    if (!valid || !from || !to) return null;
    if (from.currency === to.currency) return null;
    if (!rates) return null;
    try {
      return convert(parsed, from.currency, to.currency, rates.rates);
    } catch {
      return null;
    }
  }, [valid, from, to, rates, parsed]);

  const pickAccount = (id: number, side: "from" | "to") => {
    const otherId = side === "from" ? toId : fromId;
    if (id === otherId) {
      // Меняются местами, а не блокируются — удобно, если выбрал наоборот.
      if (side === "from") setToId(fromId);
      else setFromId(toId);
    }
    if (side === "from") setFromId(id);
    else setToId(id);
  };

  const save = async () => {
    if (!valid || !from || !to || saving) return;
    setSaving(true);
    try {
      await addTransfer({
        amount: parsed,
        fromAccountId: from.id,
        toAccountId: to.id,
        note: note.trim() || null,
        date: todayStr(),
      });
      toast.show("Перевод выполнен", "success");
      onSaved();
      onClose();
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Не удалось выполнить перевод"), "error");
    } finally {
      setSaving(false);
    }
  };

  const AccountChip = ({ a, active }: { a: Account; active: boolean }) => (
    <TouchableOpacity
      style={[styles.accChip, active && styles.accChipActive]}
      onPress={() => pickAccount(a.id, active ? "from" : "to")}
    >
      <View
        style={[
          styles.chipDot,
          { backgroundColor: a.color ?? colors.surfaceLight },
        ]}
      >
        <Ionicons
          name={(a.icon as keyof typeof Ionicons.glyphMap) ?? "wallet"}
          size={14}
          color={colors.onAccent}
        />
      </View>
      <View>
        <Text style={styles.chipName} numberOfLines={1}>
          {a.name}
        </Text>
        <Text style={styles.chipCur}>
          {symbolFor(a.currency)} {a.currency}
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.card}>
          <ScrollView bounces={false}>
            <Text style={styles.cardTitle}>Перевод между счетами</Text>

            <Text style={styles.label}>Откуда</Text>
            <View style={styles.chipRow}>
              {accounts.map((a) => (
                <AccountChip key={`f${a.id}`} a={a} active={a.id === fromId} />
              ))}
            </View>

            <Text style={styles.label}>Куда</Text>
            <View style={styles.chipRow}>
              {accounts.map((a) => (
                <AccountChip key={`t${a.id}`} a={a} active={a.id === toId} />
              ))}
            </View>

            <Text style={styles.label}>
              Сумма ({from ? symbolFor(from.currency) : ""})
            </Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^\d.,]/g, ""))}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              keyboardType="decimal-pad"
            />
            {preview !== null && (
              <Text style={styles.preview}>
                Зачисление ≈ {preview.toFixed(2)}{" "}
                {symbolFor(to?.currency ?? "")}
              </Text>
            )}
            {valid && from && to && from.currency !== to.currency && !rates && (
              <Text style={styles.previewWarn}>
                Курсы не загружены — обновите их в настройках.
              </Text>
            )}

            <Text style={styles.label}>Заметка</Text>
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder="Необязательно"
              placeholderTextColor={colors.textMuted}
              maxLength={60}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>Отмена</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, { opacity: valid ? 1 : 0.4 }]}
                onPress={save}
                disabled={!valid || saving}
              >
                <Text style={styles.saveText}>Перевести</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "rgba(0,0,0,0.5)",
      padding: 24,
    },
    card: {
      width: "100%",
      maxWidth: 340,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      maxHeight: "85%",
    },
    cardTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
      marginBottom: 8,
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
    chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    accChip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: radius.m,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: "48%",
    },
    accChipActive: { backgroundColor: colors.iceDeep, borderColor: colors.ice },
    chipDot: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: "center",
      justifyContent: "center",
    },
    chipName: {
      ...typeStyles.caption,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    chipCur: { ...typeStyles.caption, color: colors.textMuted, fontSize: 10 },
    preview: {
      ...typeStyles.caption,
      color: colors.gold,
      marginTop: 6,
      fontWeight: "600",
    },
    previewWarn: { ...typeStyles.caption, color: colors.expense, marginTop: 6 },
    modalActions: { flexDirection: "row", gap: 8, marginTop: 20 },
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
