import { useMemo, useState, useEffect } from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { fonts, type as typeStyles } from "../../theme/fonts";
import {
  parseCsv,
  parseCsvAmount,
  parseCsvDate,
  parseCsvType,
  detectColumns,
} from "../../utils/csv";
import {
  markTempBackground,
  clearTempBackground,
} from "../../utils/tempBackground";
import {
  importCsvRows,
  type ImportMapping,
  type ImportResult,
} from "../../db/importCsv";
import { getCategories, type Category } from "../../db/categories";

export default function ImportCsvScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [fileName, setFileName] = useState<string>("");
  const [rows, setRows] = useState<string[][] | null>(null);
  const [hasHeader, setHasHeader] = useState(true);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [expenseCategories, setExpenseCategories] = useState<Category[]>([]);
  const [incomeCategories, setIncomeCategories] = useState<Category[]>([]);
  const [mapping, setMapping] = useState<ImportMapping>({
    dateCol: 0,
    amountCol: 1,
    noteCols: [],
    typeCol: null,
    typeMode: "column",
    expenseCategoryId: null,
    incomeCategoryId: null,
  });

  useEffect(() => {
    getCategories("expense").then(setExpenseCategories);
    getCategories("income").then(setIncomeCategories);
  }, []);

  const header = useMemo(() => {
    if (!rows || rows.length === 0) return [];
    return hasHeader ? rows[0] : rows[0].map((_, i) => `Колонка ${i + 1}`);
  }, [rows, hasHeader]);

  const dataRows = useMemo(
    () => (rows && hasHeader ? rows.slice(1) : (rows ?? [])),
    [rows, hasHeader]
  );
  const preview = useMemo(() => dataRows.slice(0, 5), [dataRows]);

  const previewParsed = useMemo(
    () =>
      dataRows.slice(0, 3).map((row) => ({
        date: parseCsvDate(row[mapping.dateCol] ?? ""),
        amount: parseCsvAmount(row[mapping.amountCol] ?? ""),
        type:
          mapping.typeMode === "column"
            ? parseCsvType(row[mapping.typeCol ?? -1] ?? "")
            : null,
        note: mapping.noteCols
          .map((i) => row[i] ?? "")
          .filter(Boolean)
          .join(" · "),
      })),
    [dataRows, mapping]
  );

  const pickFile = async () => {
    setResult(null);
    markTempBackground();
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          "text/csv",
          "text/comma-separated-values",
          "application/vnd.ms-excel",
          "*/*",
        ],
        copyToCacheDirectory: true,
        multiple: false,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      const text = await FileSystem.readAsStringAsync(asset.uri);
      const parsed = parseCsv(text);
      setFileName(asset.name ?? "file.csv");
      setRows(parsed);
      if (parsed.length > 0) {
        const detected = detectColumns(parsed[0]);
        setMapping((m) => ({
          ...m,
          dateCol: detected.dateCol ?? 0,
          amountCol:
            detected.amountCol ?? Math.min(1, (parsed[0]?.length ?? 1) - 1),
          typeCol: detected.typeCol ?? null,
          noteCols: detected.noteCols ?? [],
          typeMode: detected.typeCol != null ? "column" : "sign",
        }));
      }
    } finally {
      clearTempBackground();
    }
  };

  const runImport = async () => {
    if (!rows) return;
    setBusy(true);
    try {
      const r = await importCsvRows(dataRows, mapping);
      setResult(r);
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
          {rows ? "Выбрать другой файл" : "Выбрать CSV-файл"}
        </Text>
      </TouchableOpacity>

      {fileName ? <Text style={styles.fileName}>{fileName}</Text> : null}
      <Text style={styles.hint}>
        Файл должен быть в UTF-8. Если видишь кракозябры — пересохрани выписку в
        UTF-8.
      </Text>

      {rows && (
        <>
          <Row>
            <Text style={styles.sectionTitle}>Первая строка — заголовки</Text>
            <Toggle value={hasHeader} onChange={setHasHeader} />
          </Row>

          <Text style={styles.sectionTitle}>Колонки</Text>
          <ColumnPicker
            label="Дата"
            header={header}
            value={mapping.dateCol}
            onChange={(v) => setMapping({ ...mapping, dateCol: v })}
          />
          <ColumnPicker
            label="Сумма"
            header={header}
            value={mapping.amountCol}
            onChange={(v) => setMapping({ ...mapping, amountCol: v })}
          />
          <NoteColumnsPicker
            header={header}
            value={mapping.noteCols}
            onChange={(v) => setMapping({ ...mapping, noteCols: v })}
          />

          <Text style={styles.sectionTitle}>Тип операции</Text>
          <Segmented
            options={[
              { key: "sign", label: "По знаку" },
              { key: "all_expense", label: "Расход" },
              { key: "all_income", label: "Доход" },
              { key: "column", label: "Из колонки" },
            ]}
            value={mapping.typeMode}
            onChange={(v) =>
              setMapping({
                ...mapping,
                typeMode: v as ImportMapping["typeMode"],
              })
            }
          />
          {mapping.typeMode === "column" && (
            <ColumnPicker
              label="Колонка типа"
              header={["— не задано —", ...header]}
              value={mapping.typeCol == null ? 0 : mapping.typeCol + 1}
              onChange={(v) =>
                setMapping({ ...mapping, typeCol: v === 0 ? null : v - 1 })
              }
            />
          )}

          {mapping.typeMode !== "all_income" && (
            <CategoryChips
              label="Категория для расходов"
              categories={expenseCategories}
              value={mapping.expenseCategoryId}
              onChange={(v) => setMapping({ ...mapping, expenseCategoryId: v })}
            />
          )}

          {mapping.typeMode !== "all_expense" && (
            <CategoryChips
              label="Категория для доходов"
              categories={incomeCategories}
              value={mapping.incomeCategoryId}
              onChange={(v) => setMapping({ ...mapping, incomeCategoryId: v })}
            />
          )}

          <Text style={styles.sectionTitle}>
            Превью ({dataRows.length} строк)
          </Text>
          <Text style={styles.sectionTitle}>Проверка первых строк</Text>
          <View style={styles.preview}>
            {previewParsed.map((p, i) => {
              const ok = p.date && p.amount != null;
              return (
                <Text
                  key={i}
                  style={[
                    styles.previewRow,
                    { color: ok ? colors.textPrimary : colors.expense },
                  ]}
                  numberOfLines={1}
                >
                  {ok ? "✓" : "✗"} {p.date ?? "—"} · {p.amount ?? "—"} ·{" "}
                  {p.type ?? "—"} · {p.note || "(без заметки)"}
                </Text>
              );
            })}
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
              {result.sampleErrors.length > 0 && (
                <>
                  <Text
                    style={[
                      styles.resultLine,
                      { marginTop: 8, fontWeight: "700" },
                    ]}
                  >
                    Примеры ошибок:
                  </Text>
                  {result.sampleErrors.map((e, i) => (
                    <Text
                      key={i}
                      style={[
                        styles.resultLine,
                        { color: colors.expense, fontSize: 12 },
                      ]}
                    >
                      {e}
                    </Text>
                  ))}
                </>
              )}
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      {children}
    </View>
  );
}

function Toggle({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={() => onChange(!value)}
      style={{
        width: 46,
        height: 28,
        borderRadius: 14,
        padding: 2,
        backgroundColor: value ? colors.goldBright : colors.border,
        alignItems: value ? "flex-end" : "flex-start",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          backgroundColor: "#fff",
        }}
      />
    </TouchableOpacity>
  );
}

function ColumnPicker({
  label,
  header,
  value,
  onChange,
}: {
  label: string;
  header: string[];
  value: number;
  onChange: (v: number) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <>
      <Text style={styles.sectionTitle}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
      >
        {header.map((h, i) => {
          const active = i === value;
          return (
            <TouchableOpacity
              key={i}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChange(i)}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
              >
                {h || `Колонка ${i + 1}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </>
  );
}

function NoteColumnsPicker({
  header,
  value,
  onChange,
}: {
  header: string[];
  value: number[];
  onChange: (v: number[]) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toggle = (i: number) => {
    onChange(value.includes(i) ? value.filter((x) => x !== i) : [...value, i]);
  };
  return (
    <>
      <Text style={styles.sectionTitle}>Заметка (можно несколько)</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
      >
        {header.map((h, i) => {
          const active = value.includes(i);
          return (
            <TouchableOpacity
              key={i}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => toggle(i)}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
              >
                {h || `Колонка ${i + 1}`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
      {value.length > 0 && (
        <TouchableOpacity
          onPress={() => onChange([])}
          style={{ paddingVertical: 6 }}
        >
          <Text style={[styles.chipText, { color: colors.textMuted }]}>
            Очистить
          </Text>
        </TouchableOpacity>
      )}
    </>
  );
}

function CategoryChips({
  label,
  categories,
  value,
  onChange,
}: {
  label: string;
  categories: Category[];
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <>
      <Text style={styles.sectionTitle}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6, paddingBottom: 4 }}
      >
        <TouchableOpacity
          style={[styles.chip, value === null && styles.chipActive]}
          onPress={() => onChange(null)}
          activeOpacity={0.7}
        >
          <Text
            style={[styles.chipText, value === null && styles.chipTextActive]}
          >
            Без категории
          </Text>
        </TouchableOpacity>
        {categories.map((c) => {
          const active = c.id === value;
          return (
            <TouchableOpacity
              key={c.id}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChange(c.id)}
              activeOpacity={0.7}
            >
              <Text
                style={[styles.chipText, active && styles.chipTextActive]}
                numberOfLines={1}
              >
                {c.emoji} {c.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </>
  );
}

function Segmented({
  options,
  value,
  onChange,
}: {
  options: { key: string; label: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <View style={styles.segment}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <TouchableOpacity
            key={o.key}
            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
            onPress={() => onChange(o.key)}
            activeOpacity={0.7}
          >
            <Text
              style={[styles.segmentText, active && styles.segmentTextActive]}
            >
              {o.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    content: { padding: 16, paddingBottom: 96 },
    pickBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.goldBright,
      borderRadius: radius.pill,
      paddingVertical: 14,
    },
    pickBtnText: {
      ...typeStyles.body,
      fontFamily: fonts.bold,
      color: colors.onAccent,
    },
    fileName: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textAlign: "center",
      marginTop: 8,
    },
    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 8,
      lineHeight: 16,
    },
    sectionTitle: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 16,
      marginBottom: 8,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "600",
    },
    chip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      maxWidth: 180,
    },
    chipActive: { backgroundColor: colors.iceDeep, borderColor: colors.ice },
    chipText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    chipTextActive: { color: colors.onAccent, fontWeight: "700" },
    segment: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: radius.pill,
      padding: 4,
    },
    segmentBtn: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: radius.pill,
      alignItems: "center",
    },
    segmentBtnActive: { backgroundColor: colors.iceDeep },
    segmentText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    segmentTextActive: { color: colors.onAccent, fontWeight: "700" },
    preview: {
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 12,
      gap: 6,
    },
    previewRow: { ...typeStyles.caption, color: colors.textMuted },
    importBtn: {
      backgroundColor: colors.goldBright,
      borderRadius: radius.pill,
      paddingVertical: 14,
      alignItems: "center",
      marginTop: 24,
    },
    importBtnDisabled: { opacity: 0.5 },
    importBtnText: {
      ...typeStyles.body,
      fontFamily: fonts.bold,
      color: colors.onAccent,
    },
    result: {
      marginTop: 16,
      backgroundColor: colors.surface,
      borderRadius: radius.m,
      padding: 14,
      gap: 6,
    },
    resultLine: { ...typeStyles.body, color: colors.textPrimary },
  });
