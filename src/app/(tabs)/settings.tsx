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
import { getSetting, setSetting } from "../../db/settings";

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
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const router = useRouter();

  const [currencyPickerOpen, setCurrencyPickerOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [pendingImport, setPendingImport] = useState<{
    payload: BackupPayload;
    fileName: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);
  const [stats, setStats] = useState<AppStats | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [rates, setRates] = useState<RatesInfo>(null);
  const [refreshingRates, setRefreshingRates] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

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
    }, [])
  );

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

  const lastBackupLabel = useMemo(() => {
    if (!lastBackup) return "никогда";
    const ts = Date.parse(lastBackup);
    if (Number.isNaN(ts)) return "никогда";
    // eslint-disable-next-line react-hooks/purity
    const days = Math.floor((Date.now() - ts) / 86_400_000);
    if (days <= 0) return "сегодня";
    const d10 = days % 10;
    const d100 = days % 100;
    if (d10 === 1 && d100 !== 11) return `${days} день назад`;
    if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14))
      return `${days} дня назад`;
    return `${days} дней назад`;
  }, [lastBackup]);

  const handleExport = async () => {
    // 1. Защита от повторного вызова, если предыдущий шаринг ещё "висит"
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
        setIsSharing(true); // Блокируем повторные вызовы

        // 2. Устанавливаем таймаут-предохранитель на случай, если промис "зависнет" (баг Android)
        const timeoutPromise = new Promise(
          (_, reject) =>
            setTimeout(() => reject(new Error("Share timeout")), 30000) // 30 секунд
        );

        try {
          await Promise.race([
            Sharing.shareAsync(path, {
              mimeType: "application/json",
              dialogTitle: "Сохранить бэкап watfin",
            }),
            timeoutPromise,
          ]);
          // Сюда попадаем, если шаринг завершился (успех или отмена) в течение 30 сек.
          // API не различает успех и отмену, но файл дошёл до системного диалога —
          // считаем бэкап сделанным и обновляем дату.
          await setSetting("last_backup_at", new Date().toISOString());
          setLastBackup(new Date().toISOString());
          toast.show("Диалог экспорта закрыт", "info");
        } catch (shareError) {
          // Сюда попадаем, если сработал таймаут или произошла другая ошибка шаринга
          console.warn("Sharing finished with error/timeout:", shareError);
          toast.show(
            "Не удалось завершить экспорт. Попробуйте ещё раз.",
            "error"
          );
        } finally {
          setIsSharing(false); // В любом случае снимаем блокировку
        }
      } else {
        await setSetting("last_backup_at", new Date().toISOString());
        setLastBackup(new Date().toISOString());
        toast.show(`Файл сохранён: ${path}`, "info");
      }
    } catch (e) {
      console.error("Ошибка экспорта:", e);
      toast.show(humanError(e, "Ошибка экспорта"), "error");
      // Если ошибка произошла до вызова shareAsync, isSharing остаётся false
    }
  };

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
      await FileSystem.writeAsStringAsync(
        path,
        "\uFEFF" + toCsv(txs, transfers),
        {
          encoding: FileSystem.EncodingType.UTF8,
        }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, {
          mimeType: "text/csv",
          dialogTitle: "Сохранить CSV watfin",
        });
      } else {
        toast.show(`Файл сохранён: ${path}`, "info");
      }
    } catch (e) {
      console.error("Ошибка экспорта CSV:", e);
      toast.show(humanError(e, "Ошибка экспорта CSV"), "error");
    }
  };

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
      icon: "repeat-outline" as const,
      label: "Регулярные операции",
      onPress: () => router.push("/recurring"),
    },
  ];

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

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.screenTitle}>Настройки</Text>

      <Text style={styles.sectionLabel}>Внешний вид</Text>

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

      <Text style={styles.sectionLabel}>Данные</Text>
      <View style={styles.card}>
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
            disabled={importing && item.label === "Импорт JSON"}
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
      </View>

      <TouchableOpacity
        style={styles.dangerRow}
        onPress={() => setConfirmReset(true)}
        disabled={resetting}
        activeOpacity={0.7}
      >
        <Ionicons name="trash-outline" size={20} color={colors.expense} />
        <Text style={styles.dangerText}>Сбросить все данные</Text>
      </TouchableOpacity>

      <Modal
        visible={currencyPickerOpen}
        transparent
        animationType="slide"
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

      <Modal
        visible={exportOpen}
        transparent
        animationType="slide"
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

      <Modal
        visible={importOpen}
        transparent
        animationType="slide"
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
                setImportOpen(false); /* твой onPress CSV */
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
                setImportOpen(false); /* твой onPress OFX */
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

      <ConfirmDialog
        visible={pendingImport !== null}
        title="Импортировать данные?"
        message={`Все текущие данные будут заменены данными из файла «${pendingImport?.fileName ?? ""}» (${pendingImport?.payload.transactions.length ?? 0} операций).`}
        confirmText="Импортировать"
        destructive
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />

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

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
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

    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 8,
      paddingHorizontal: 4,
      lineHeight: 18,
    },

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
