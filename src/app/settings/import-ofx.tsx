import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text,
  TouchableOpacity,
  View,
  StyleSheet,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { parseOfx, type OfxTransaction } from "../../utils/ofx";
import {
  importOfxTransactions,
  type OfxImportResult,
} from "../../db/importOfx";
import { getCategories, type Category } from "../../db/categories";
import { getAccounts, type Account } from "../../db/accounts";
import { useToast, humanError } from "../../components/Toast";

export default function ImportOfxScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [fileName, setFileName] = useState("");
  const [txs, setTxs] = useState<OfxTransaction[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OfxImportResult | null>(null);

  const [expenseCategories, setExpenseCategories] = useState<Category[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [expenseCategoryId, setExpenseCategoryId] = useState<number | null>(
    null
  );
  const [incomeCategoryId, setIncomeCategoryId] = useState<number | null>(null);
  const [accountId, setAccountId] = useState<number | null>(null);

  useEffect(() => {
    getCategories("expense").then(setExpenseCategories);
    getCategories("income").then(setIncomeCategories);
    getAccounts()
      .then(setAccounts)
      .catch(() => setAccounts([]));
  }, []);

  const preview = useMemo(() => (txs ?? []).slice(0, 5), [txs]);

  const pickFile = async () => {
    setResult(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: "*/*",
        copyToCacheDirectory: false,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];

      const dest = `${FileSystem.documentDirectory}ofx-${Date.now()}.ofx`;
      await FileSystem.copyAsync({ from: asset.uri, to: dest });
      const text = await FileSystem.readAsStringAsync(dest, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      await FileSystem.deleteAsync(dest, { idempotent: true });

      const parsed = parseOfx(text);
      if (parsed.length === 0) {
        toast.show(
          "В файле не найдено операций. Уверен(а), что это OFX-выписка?",
          "error"
        );
        return;
      }
      setFileName(asset.name ?? "file.ofx");
      setTxs(parsed);
    } catch (e) {
      console.error("Ошибка чтения OFX:", e);
      toast.show(humanError(e, "Не удалось прочитать файл"), "error");
    }
  };

  const runImport = async () => {
    if (!txs) return;
    setBusy(true);
    try {
      const r = await importOfxTransactions(txs, {
        accountId,
        expenseCategoryId,
        incomeCategoryId,
      });
      setResult(r);
    } catch (e) {
      console.error("Ошибка импорта OFX:", e);
      toast.show(humanError(e, "Ошибка импорта"), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <TouchableOpacity
        style={styles.pickBtn}
        onPress={pickFile}
        activeOpacity={0.85}
      >
        <Ionicons
          name="document-attach-outline"
          size={20}
          color={colors.onAccent}
        />
        <Text style={styles.pickBtnText}>
          {txs ? "Выбрать другой файл" : "Выбрать OFX-файл"}
        </Text>
      </TouchableOpacity>

      {fileName ? <Text style={styles.fileName}>{fileName}</Text> : null}
      <Text style={styles.hint}>
        Выписка банка в формате OFX/QFX (.ofx). Файл должен быть в UTF-8.
      </Text>

      {txs && (
        <>
          <Text style={styles.sectionTitle}>
            Найдено операций: {txs.length}
          </Text>

          <Text style={styles.sectionTitle}>Счёт</Text>
          <ChipRow
            items={[
              { id: null, label: "По умолчанию" },
              ...accounts.map((a) => ({ id: a.id, label: a.name })),
            ]}
            value={accountId}
            onChange={setAccountId}
            styles={styles}
          />

          <CategoryChips
            label="Категория для расходов"
            categories={expenseCategories}
            value={expenseCategoryId}
            onChange={setExpenseCategoryId}
            styles={styles}
          />
          <CategoryChips
            label="Категория для доходов"
            categories={incomeCategories}
            value={incomeCategoryId}
            onChange={setIncomeCategoryId}
            styles={styles}
          />

          <Text style={styles.sectionTitle}>Превью ({txs.length})</Text>
          <View style={styles.preview}>
            {preview.map((t, i) => (
              <Text key={i} style={styles.previewRow} numberOfLines={1}>
                {`${t.date} · ${t.amount >= 0 ? "+" : ""}${t.amount} · ${t.memo || t.name || "—"}`}
              </Text>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.importBtn, busy && styles.importBtnDisabled]}
            onPress={runImport}
            disabled={busy}
            activeOpacity={0.85}
          >
            <Text style={styles.importBtnText}>
              {busy ? "Импортирую…" : "Импортировать"}
            </Text>
          </TouchableOpacity>

          {result && (
            <View style={styles.result}>
              <Text style={styles.resultLine}>Добавлено: {result.added}</Text>
              <Text style={styles.resultLine}>
                Пропущено (дубликаты): {result.skipped}
              </Text>
              <Text style={styles.resultLine}>Ошибок: {result.errors}</Text>
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function ChipRow<T extends number | null>({
  items,
  value,
  onChange,
  styles,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
    >
      {items.map((it) => {
        const active = it.id === value;
        return (
          <TouchableOpacity
            key={String(it.id)}
            style={[styles.chip, active && styles.chipActive]}
            onPress={() => onChange(it.id)}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.chipText, active && styles.chipTextActive]}
              numberOfLines={1}
            >
              {it.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

function CategoryChips({
  label,
  categories,
  value,
  onChange,
  styles,
}: {
  label: string;
  categories: Category[];
  value: number | null;
  onChange: (v: number | null) => void;
  styles: ReturnType<typeof makeStyles>;
}) {
  return (
    <>
      <Text style={styles.sectionTitle}>{label}</Text>
      <ChipRow
        items={[
          { id: null, label: "Без категории" },
          ...categories.map((c) => ({
            id: c.id,
            label: `${c.emoji} ${c.name}`,
          })),
        ]}
        value={value}
        onChange={onChange}
        styles={styles}
      />
    </>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 120, gap: 8 },
    pickBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.goldBright,
      borderRadius: radius.m,
      paddingVertical: 14,
    },
    pickBtnText: {
      color: colors.onAccent,
      fontSize: 15,
      fontWeight: "700",
    },
    fileName: { color: colors.textSecondary, fontSize: 13 },
    hint: { color: colors.textMuted, fontSize: 12, lineHeight: 17 },
    sectionTitle: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "700",
      marginTop: 8,
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.s,
      backgroundColor: colors.surfaceLight,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    chipText: { color: colors.textSecondary, fontSize: 13, fontWeight: "600" },
    chipTextActive: { color: colors.background },
    preview: {
      backgroundColor: colors.surfaceLight,
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10,
      gap: 6,
    },
    previewRow: { color: colors.textSecondary, fontSize: 12 },
    importBtn: {
      alignItems: "center",
      backgroundColor: colors.goldBright,
      borderRadius: radius.m,
      paddingVertical: 14,
      marginTop: 12,
    },
    importBtnDisabled: { opacity: 0.5 },
    importBtnText: { color: colors.onAccent, fontSize: 15, fontWeight: "700" },
    result: {
      backgroundColor: colors.surfaceLight,
      borderRadius: radius.m,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 12,
      gap: 4,
    },
    resultLine: { color: colors.textSecondary, fontSize: 13 },
  });
}
