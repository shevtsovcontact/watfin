/**
 * Экран «Настройки».
 *
 * Разделы:
 *   - внешний вид: тема (светлая/тёмная/системная) и валюта отображения
 *     (bottom sheet с выбором из CURRENCIES);
 *   - курсы валют: ручное обновление курсов конвертации;
 *   - управление: категории, счета, теги, регулярные операции;
 *   - данные: экспорт (полный JSON-бэкап через системный шаринг,
 *     CSV-таблица) и импорт (JSON-бэкап с заменой всех данных,
 *     CSV/OFX — заглушки без обработчиков);
 *   - о приложении: версия и счётчик операций в базе;
 *   - опасная зона: полный сброс данных с подтверждением.
 */

import { useCallback, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";

import { CURRENCIES } from "../../utils/currencies";
import { getRates, refreshRates, type RatesInfo } from "../../db/rates";
import { getSetting, setSetting, getBudgetStartDay } from "../../db/settings";
import {
  radius,
  useTheme,
  type ThemeColors,
  type ThemeMode,
} from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import {
  exportBackup,
  importBackup,
  type BackupPayload,
} from "../../db/backup";
import { getAppStats, type AppStats } from "../../db/stats";
import { resetAllData } from "../../db/reset";
import { getAllTransactionsForExport } from "../../db/transactions";
import { toCsv } from "../../utils/csvExport";
import { getAllTransfersForExport } from "../../db/transfers";
import ConfirmDialog from "../../components/ConfirmDialog";
import { useToast, humanError } from "../../components/Toast";
import {
  markTempBackground,
  clearTempBackground,
} from "../../utils/tempBackground";

/** Варианты темы для сегментного переключателя. */
const THEME_OPTIONS: {
  value: ThemeMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { value: "light", label: "Светлая", icon: "sunny" },
  { value: "dark", label: "Тёмная", icon: "moon" },
  { value: "system", label: "Системная", icon: "phone-portrait" },
];

export default function SettingsScreen() {
  const { colors, mode, setMode, currency, currencyCode, setCurrencyCode } =
    useTheme();
  // Стили пересобираются только при смене темы.
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const router = useRouter();

  // --- Модалки ---
  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [monthStartOpen, setMonthStartOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  /** Файл, выбранный для импорта, — до подтверждения в диалоге. */
  const [pendingImport, setPendingImport] = useState<{
    payload: BackupPayload;
    fileName: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  // --- Статистика, сброс ---
  const [stats, setStats] = useState<AppStats | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  // --- Экспорт и бэкапы ---
  /** Идёт системный диалог шаринга (защита от двойного вызова). */
  const [isSharing, setIsSharing] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  const [monthStartDay, setMonthStartDay] = useState(1);

  // --- Курсы валют ---
  const [rates, setRates] = useState<RatesInfo>(null);
  const [refreshingRates, setRefreshingRates] = useState(false);

  // Загрузка статистики, курсов и даты последнего бэкапа при каждом фокусе.
  useFocusEffect(
    useCallback(() => {
      getAppStats()
        .then(setStats)
        .catch((e) => console.error("Ошибка статистики:", e));
      getRates()
        .then(setRates)
        .catch(() => {});
      getSetting("last_backup_at")
        .then(setLastBackup)
        .catch(() => {});
      getBudgetStartDay()
        .then(setMonthStartDay)
        .catch(() => {});
    }, [])
  );

  /** Ручное обновление курсов конвертации валют. */
  const handleRefreshRates = async () => {
    setRefreshingRates(true);
    try {
      const r = await refreshRates();
      if (r) {
        setRates(r);
        toast.show(`Курсы обновлены: ${r.date}`, "success");
      } else {
        toast.show(
          humanError(
            new Error("offline"),
            "Не удалось получить курсы. Проверь сеть"
          ),
          "error"
        );
      }
    } finally {
      setRefreshingRates(false);
    }
  };

  /** Подпись «когда был последний бэкап» — с русскими склонениями. */
  const lastBackupLabel = useMemo(() => {
    if (!lastBackup) return "никогда";
    const ts = Date.parse(lastBackup);
    if (Number.isNaN(ts)) return "никогда";
    // eslint-disable-next-line react-hooks/purity
    const days = Math.floor((Date.now() - ts) / 86_400_000);
    if (days <= 0) return "сегодня";
    // 1 день / 2–4 дня (кроме 12–14) / 5+ дней.
    const d10 = days % 10;
    const d100 = days % 100;
    if (d10 === 1 && d100 !== 11) return `${days} день назад`;
    if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14))
      return `${days} дня назад`;
    return `${days} дней назад`;
  }, [lastBackup]);

  /**
   * Экспорт полного бэкапа (JSON) через системный диалог шаринга.
   *
   * Нюанс: API шаринга не различает успех и отмену пользователем.
   * Поэтому бэкап считается сделанным, если файл дошёл до системного
   * диалога, — дата обновляется после завершения Promise.race.
   * На Android shareAsync иногда «зависает», поэтому добавлен
   * 30-секундный таймаут-предохранитель.
   */
  const handleExport = async () => {
    // Защита от повторного вызова, пока предыдущий шаринг не завершился.
    if (isSharing) return;

    try {
      const payload = await exportBackup();
      const json = JSON.stringify(payload, null, 2);
      const stamp = new Date().toISOString().slice(0, 10);
      const path = `${FileSystem.cacheDirectory}watfin-backup-${stamp}.json`;
      await FileSystem.writeAsStringAsync(path, json, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      if (await Sharing.isAvailableAsync()) {
        setIsSharing(true);
        // Таймаут на случай зависшего системного диалога (баг Android).
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error("Share timeout")), 30000)
        );

        try {
          await Promise.race([
            Sharing.shareAsync(path, {
              mimeType: "application/json",
              dialogTitle: "Сохранить бэкап watfin",
            }),
            timeoutPromise,
          ]);
          // Файл дошёл до системного диалога — фиксируем дату бэкапа.
          await setSetting("last_backup_at", new Date().toISOString());
          setLastBackup(new Date().toISOString());
          toast.show("Диалог экспорта закрыт", "info");
        } catch (shareError) {
          // Сработал таймаут или ошибка шаринга.
          console.warn("Sharing finished with error/timeout:", shareError);
          toast.show(
            "Не удалось завершить экспорт. Попробуйте ещё раз.",
            "error"
          );
        } finally {
          setIsSharing(false);
        }
      } else {
        // Шаринг недоступен — считаем бэкап сделанным (файл в кэше).
        await setSetting("last_backup_at", new Date().toISOString());
        setLastBackup(new Date().toISOString());
        toast.show(`Файл сохранён: ${path}`, "info");
      }
    } catch (e) {
      console.error("Ошибка экспорта:", e);
      toast.show(humanError(e, "Ошибка экспорта"), "error");
      // isSharing остаётся false: ошибка произошла до вызова shareAsync.
    }
  };

  /** Экспорт всех операций и переводов в CSV (с BOM для Excel). */
  const handleExportCsv = async () => {
    try {
      const [txs, transfers] = await Promise.all([
        getAllTransactionsForExport(),
        getAllTransfersForExport(),
      ]);
      if (txs.length === 0 && transfers.length === 0) {
        toast.show("Нечего экспортировать", "info");
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      const path = `${FileSystem.cacheDirectory}watfin-${stamp}.csv`;
      // BOM (\uFEFF) — чтобы Excel корректно открыл кириллицу.
      await FileSystem.writeAsStringAsync(
        path,
        "\uFEFF" + toCsv(txs, transfers),
        {
          encoding: FileSystem.EncodingType.UTF8,
        }
      );
      if (await Sharing.isAvailableAsync()) {
        markTempBackground();
        try {
          await Sharing.shareAsync(path, {
            mimeType: "text/csv",
            dialogTitle: "Сохранить CSV watfin",
          });
        } finally {
          clearTempBackground();
        }
      } else {
        toast.show(`Файл сохранён: ${path}`, "info");
      }
    } catch (e) {
      console.error("Ошибка экспорта CSV:", e);
      toast.show(humanError(e, "Ошибка экспорта CSV"), "error");
    }
  };

  /**
   * Выбор JSON-файла бэкапа и чтение его содержимого.
   * Файл копируется в документ-директорию, читается и удаляется;
   * до подтверждения диалогом ничего не импортируется.
   */
  const handleImportPick = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: false,
      });
      if (result.canceled) return;

      const picked = result.assets[0];
      const dest = `${FileSystem.documentDirectory}import-${Date.now()}.json`;
      await FileSystem.copyAsync({ from: picked.uri, to: dest });
      const content = await FileSystem.readAsStringAsync(dest, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      await FileSystem.deleteAsync(dest, { idempotent: true });

      const payload = JSON.parse(content) as BackupPayload;
      setPendingImport({ payload, fileName: picked.name });
    } catch (e) {
      console.error("Ошибка чтения файла:", e);
      toast.show(humanError(e, "Ошибка импорта"), "error");
    }
  };

  /** Полный импорт бэкапа: заменяет все текущие данные. */
  const confirmImport = async () => {
    if (!pendingImport) return;
    setImporting(true);
    try {
      const result = await importBackup(pendingImport.payload);
      setPendingImport(null);
      toast.show(
        `Импортировано: ${result.transactions} операций, ${result.categories} категорий`,
        "success"
      );
    } catch (e) {
      console.error("Ошибка импорта:", e);
      toast.show(humanError(e, "Ошибка импорта"), "error");
    } finally {
      setImporting(false);
    }
  };

  /** Полный сброс данных приложения. */
  const doReset = async () => {
    if (resetting) return;
    setResetting(true);
    try {
      await resetAllData();
      setConfirmReset(false);
      setStats(await getAppStats());
      toast.show("Данные сброшены", "success");
    } catch (e) {
      console.error("Ошибка сброса:", e);
      toast.show(humanError(e, "Не удалось сбросить"), "error");
    } finally {
      setResetting(false);
    }
  };

  /** Строки раздела «Управление». */
  const managementRows = [
    {
      icon: "pricetags-outline" as const,
      label: "Категории",
      onPress: () => router.push("/settings/categories"),
    },
    {
      icon: "wallet-outline" as const,
      label: "Счета",
      onPress: () => router.push("/settings/accounts"),
    },
    {
      icon: "pricetag-outline" as const,
      label: "Теги",
      onPress: () => router.push("/settings/tags"),
    },
    {
      icon: "flag-outline" as const,
      label: "Цели",
      onPress: () => router.push("/settings/goals"),
    },
    {
      icon: "repeat-outline" as const,
      label: "Регулярные операции",
      onPress: () => router.push("/recurring"),
    },
  ];

  /** Строки раздела «Данные». */
  const dataRows = [
    {
      icon: "download-outline" as const,
      label: "Экспорт",
      onPress: () => setExportOpen(true),
    },
    {
      icon: "push-outline" as const,
      label: "Импорт",
      onPress: () => setImportOpen(true),
    },
  ];

  const formatBytes = (b: number): string => {
    if (b < 1024) return `${b} Б`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} КБ`;
    return `${(b / 1024 / 1024).toFixed(1)} МБ`;
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.screenTitle}>Настройки</Text>

      {/* --- Внешний вид --- */}
      <Text style={styles.sectionLabel}>Внешний вид</Text>

      {/* Переключатель темы. */}
      <View style={styles.card}>
        <Text style={styles.cardRowLabel}>Тема</Text>
        <View style={styles.themeSegment}>
          {THEME_OPTIONS.map((t) => {
            const active = mode === t.value;
            return (
              <TouchableOpacity
                key={t.value}
                style={[styles.themeBtn, active && styles.themeBtnActive]}
                onPress={() => setMode(t.value)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name={t.icon}
                  size={18}
                  color={active ? colors.onAccent : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.themeBtnText,
                    active && styles.themeBtnTextActive,
                  ]}
                >
                  {t.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Валюта отображения. */}
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => setCurrencyPickerOpen(true)}
          activeOpacity={0.6}
        >
          <Ionicons
            name="cash-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.rowLabel}>Валюта</Text>
          <Text style={styles.rowValue} numberOfLines={1}>
            {(() => {
              const curMeta = CURRENCIES.find((c) => c.code === currencyCode);
              return `${curMeta?.symbol ?? currency} · ${curMeta?.label ?? "—"}`;
            })()}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Начало бюджетного периода. */}
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={() => setMonthStartOpen(true)}
          activeOpacity={0.6}
        >
          <Ionicons
            name="calendar-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.rowLabel}>Начало месяца</Text>
          <Text style={styles.rowValue}>
            {monthStartDay === 1 ? "1-е число" : `${monthStartDay}-е число`}
          </Text>
          <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
        </TouchableOpacity>
      </View>

      {/* Ручное обновление курсов конвертации. */}
      <View style={styles.card}>
        <TouchableOpacity
          style={styles.row}
          onPress={handleRefreshRates}
          disabled={refreshingRates}
          activeOpacity={0.6}
        >
          <Ionicons
            name="trending-up-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.rowLabel}>
            {refreshingRates ? "Обновляю…" : "Обновить курсы"}
          </Text>
          <Text style={styles.rowValue} numberOfLines={1}>
            {rates ? `от ${rates.date}` : "не загружались"}
          </Text>
          <Ionicons
            name="refresh-outline"
            size={18}
            color={refreshingRates ? colors.textMuted : colors.gold}
          />
        </TouchableOpacity>
      </View>

      {/* --- Управление --- */}
      <Text style={styles.sectionLabel}>Управление</Text>
      <View style={styles.card}>
        {managementRows.map((item, i) => (
          <TouchableOpacity
            key={item.label}
            style={[
              styles.row,
              i < managementRows.length - 1 && styles.rowBorder,
            ]}
            onPress={item.onPress}
            activeOpacity={0.6}
          >
            <Ionicons name={item.icon} size={20} color={colors.textSecondary} />
            <Text style={styles.rowLabel}>{item.label}</Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ))}
      </View>

      {/* --- Данные: бэкапы, экспорт, импорт --- */}
      <Text style={styles.sectionLabel}>Данные</Text>
      <View style={styles.card}>
        {/* Дата последнего бэкапа — не интерактивная строка. */}
        <View style={[styles.row, styles.rowBorder]}>
          <Ionicons
            name="shield-checkmark-outline"
            size={20}
            color={colors.income}
          />
          <Text style={styles.rowLabel}>Последний бэкап</Text>
          <Text style={styles.rowValue}>{lastBackupLabel}</Text>
        </View>
        {dataRows.map((item, i) => (
          <TouchableOpacity
            key={item.label}
            style={[styles.row, i < dataRows.length - 1 && styles.rowBorder]}
            onPress={item.onPress}
            activeOpacity={0.6}
            disabled={importing && item.label === "Импорт"}
          >
            <Ionicons name={item.icon} size={20} color={colors.textSecondary} />
            <Text style={styles.rowLabel}>{item.label}</Text>
            <Ionicons
              name="chevron-forward"
              size={18}
              color={colors.textMuted}
            />
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.hint}>
        JSON — для переноса на другое устройство, CSV — для таблиц.
      </Text>

      {/* --- О приложении --- */}
      <Text style={styles.sectionLabel}>О приложении</Text>
      <View style={styles.card}>
        <View style={[styles.row, styles.rowBorder]}>
          <Ionicons
            name="information-circle-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.rowLabel}>Версия</Text>
          <Text style={styles.rowValue}>
            {Constants.expoConfig?.version ?? "—"}
          </Text>
        </View>
        <View style={styles.row}>
          <Ionicons
            name="server-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.rowLabel}>Операций в базе</Text>
          <Text style={styles.rowValue}>
            {stats ? String(stats.transactions) : "—"}
          </Text>
        </View>
        <View style={styles.row}>
          <Ionicons
            name="save-outline"
            size={20}
            color={colors.textSecondary}
          />
          <Text style={styles.rowLabel}>Размер БД</Text>
          <Text style={styles.rowValue}>
            {stats ? formatBytes(stats.dbBytes) : "—"}
          </Text>
        </View>
      </View>

      {/* --- Опасная зона --- */}
      <TouchableOpacity
        style={styles.dangerRow}
        onPress={() => setConfirmReset(true)}
        disabled={resetting}
        activeOpacity={0.7}
      >
        <Ionicons name="trash-outline" size={20} color={colors.expense} />
        <Text style={styles.dangerText}>Сбросить все данные</Text>
      </TouchableOpacity>

      {/* Шторка выбора валюты. */}
      <Modal
        visible={currencyPickerOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setCurrencyPickerOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setCurrencyPickerOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Валюта</Text>
            {CURRENCIES.map((c) => {
              const active = currencyCode === c.code;
              return (
                <TouchableOpacity
                  key={c.code}
                  style={[
                    styles.currencyItem,
                    active && styles.currencyItemActive,
                  ]}
                  onPress={() => {
                    setCurrencyCode(c.code);
                    setCurrencyPickerOpen(false);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.currencySymbol}>{c.symbol}</Text>
                  <Text
                    style={[
                      styles.currencyName,
                      active && styles.currencyNameActive,
                    ]}
                  >
                    {c.label}
                  </Text>
                  {active && (
                    <Ionicons name="checkmark" size={20} color={colors.gold} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Шторка выбора начала месяца. */}
      <Modal
        visible={monthStartOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setMonthStartOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setMonthStartOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Начало месяца</Text>
            <Text style={styles.monthStartHint}>
              С какого числа начинать бюджетный период. Например, если зарплата
              25-го — выбери 25.
            </Text>
            <ScrollView contentContainerStyle={styles.monthStartGrid}>
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => {
                const active = monthStartDay === d;
                return (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.monthStartCell,
                      active && styles.monthStartCellActive,
                    ]}
                    onPress={async () => {
                      await setSetting("budget_start_day", String(d));
                      setMonthStartDay(d);
                      setMonthStartOpen(false);
                    }}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.monthStartText,
                        active && styles.monthStartTextActive,
                      ]}
                    >
                      {d}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Шторка экспорта. */}
      <Modal
        visible={exportOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setExportOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setExportOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Экспорт</Text>
            {/* Полный бэкап — JSON через системный шаринг. */}
            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setExportOpen(false);
                handleExport();
              }}
              activeOpacity={0.7}
            >
              <Ionicons
                name="download-outline"
                size={20}
                color={colors.textSecondary}
              />
              <View style={styles.sheetItemBody}>
                <Text style={styles.sheetItemLabel}>Полный бэкап</Text>
                <Text style={styles.sheetItemHint}>
                  JSON — все данные для восстановления
                </Text>
              </View>
            </TouchableOpacity>
            {/* Таблица — CSV. */}
            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setExportOpen(false);
                handleExportCsv();
              }}
              activeOpacity={0.7}
            >
              <Ionicons
                name="document-text-outline"
                size={20}
                color={colors.textSecondary}
              />
              <View style={styles.sheetItemBody}>
                <Text style={styles.sheetItemLabel}>Таблица</Text>
                <Text style={styles.sheetItemHint}>
                  CSV — для Excel и Google Sheets
                </Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Шторка импорта. */}
      <Modal
        visible={importOpen}
        transparent
        animationType="slide"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setImportOpen(false)}
      >
        <View style={styles.overlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setImportOpen(false)}
          />
          <View style={styles.sheet}>
            <View style={styles.handle} />
            <Text style={styles.sheetTitle}>Импорт</Text>
            {/* JSON-бэкап — полный импорт с заменой данных. */}
            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                setImportOpen(false);
                handleImportPick();
              }}
              activeOpacity={0.7}
            >
              <Ionicons
                name="push-outline"
                size={20}
                color={colors.textSecondary}
              />
              <View style={styles.sheetItemBody}>
                <Text style={styles.sheetItemLabel}>Из бэкапа</Text>
                <Text style={styles.sheetItemHint}>
                  JSON — заменит все текущие данные
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                router.push("/settings/import-csv");
              }}
              activeOpacity={0.7}
            >
              <Ionicons
                name="cloud-upload-outline"
                size={20}
                color={colors.textSecondary}
              />
              <View style={styles.sheetItemBody}>
                <Text style={styles.sheetItemLabel}>Из выписки</Text>
                <Text style={styles.sheetItemHint}>CSV — добавит операции</Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.sheetItem}
              onPress={() => {
                router.push("/settings/import-ofx");
              }}
              activeOpacity={0.7}
            >
              <Ionicons
                name="cloud-upload-outline"
                size={20}
                color={colors.textSecondary}
              />
              <View style={styles.sheetItemBody}>
                <Text style={styles.sheetItemLabel}>Из банка</Text>
                <Text style={styles.sheetItemHint}>OFX — добавит операции</Text>
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Подтверждение импорта с предупреждением о замене данных. */}
      <ConfirmDialog
        visible={pendingImport !== null}
        title="Импортировать данные?"
        message={`Все текущие данные будут заменены данными из файла «${pendingImport?.fileName ?? ""}» (${pendingImport?.payload.transactions.length ?? 0} операций).`}
        confirmText="Импортировать"
        destructive
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />

      {/* Подтверждение полного сброса. */}
      <ConfirmDialog
        visible={confirmReset}
        title="Сбросить все данные?"
        message="Все операции, бюджеты, правила, шаблоны, переводы и пользовательские категории будут удалены. Тема и валюта сохранятся."
        confirmText="Сбросить"
        destructive
        onConfirm={doReset}
        onCancel={() => setConfirmReset(false)}
      />
    </ScrollView>
  );
}

/**
 * Стили экрана. Зависят только от палитры темы,
 * поэтому собираются один раз на тему, а не на каждый рендер.
 */
const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    /* --- Основа --- */
    screen: { flex: 1, backgroundColor: colors.background },
    content: { paddingHorizontal: 16, paddingBottom: 96 },
    screenTitle: {
      ...typeStyles.h1,
      color: colors.textPrimary,
      marginBottom: 16,
    },
    sectionLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "700",
      marginTop: 16,
      marginBottom: 8,
      paddingHorizontal: 4,
    },

    /* --- Карточки-секции --- */
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      overflow: "hidden",
      marginBottom: 8,
    },
    cardRowLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      paddingHorizontal: 16,
      paddingTop: 12,
    },

    /* --- Переключатель темы --- */
    themeSegment: {
      flexDirection: "row",
      padding: 8,
      gap: 6,
    },
    themeBtn: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 10,
      borderRadius: radius.m,
      backgroundColor: colors.background,
    },
    themeBtnActive: { backgroundColor: colors.goldBright },
    themeBtnText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    themeBtnTextActive: { color: colors.onAccent, fontWeight: "700" },

    /* --- Универсальная строка карточки --- */
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 16,
      paddingVertical: 14,
    },
    rowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    rowLabel: {
      ...typeStyles.body,
      color: colors.textPrimary,
      flex: 1,
    },
    rowValue: {
      ...typeStyles.caption,
      color: colors.textMuted,
      maxWidth: "55%",
      textAlign: "right",
    },

    /* --- Подсказка под разделом «Данные» --- */
    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 8,
      paddingHorizontal: 4,
      lineHeight: 18,
    },

    /* --- Опасная зона --- */
    dangerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginTop: 24,
      paddingVertical: 14,
      borderRadius: radius.l,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.expense,
    },
    dangerText: {
      ...typeStyles.body,
      color: colors.expense,
      fontWeight: "700",
    },

    /* --- Общие элементы bottom sheet --- */
    overlay: {
      flex: 1,
      justifyContent: "flex-end",
      backgroundColor: "rgba(0,0,0,0.5)",
    },
    sheet: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radius.l,
      borderTopRightRadius: radius.l,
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
    sheetTitle: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
      paddingVertical: 12,
    },

    /* --- Пункт выбора валюты --- */
    currencyItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    currencyItemActive: { backgroundColor: colors.background },
    currencySymbol: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      width: 32,
      textAlign: "center",
    },
    currencyName: {
      ...typeStyles.body,
      color: colors.textPrimary,
      flex: 1,
    },
    currencyNameActive: { fontWeight: "700" },

    monthStartHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      paddingHorizontal: 20,
      paddingBottom: 12,
      lineHeight: 18,
    },
    monthStartGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      justifyContent: "center",
      paddingHorizontal: 16,
      paddingBottom: 16,
    },
    monthStartCell: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.border,
    },
    monthStartCellActive: {
      backgroundColor: colors.iceDeep,
      borderColor: colors.ice,
    },
    monthStartText: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    monthStartTextActive: { color: colors.onAccent, fontWeight: "700" },

    /* --- Пункт шторок экспорта/импорта --- */
    sheetItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      paddingHorizontal: 20,
      paddingVertical: 14,
    },
    sheetItemBody: { flex: 1, gap: 2 },
    sheetItemLabel: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "600",
    },
    sheetItemHint: {
      ...typeStyles.caption,
      color: colors.textMuted,
    },
  });
