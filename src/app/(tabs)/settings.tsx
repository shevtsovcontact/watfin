import { useMemo, useState, useCallback } from "react";
import { useRouter, useFocusEffect } from "expo-router";
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import CategorySettings from "../../components/settings/CategorySettings";
import TagSettings from "../../components/settings/TagSettings";
import AccountSettings from "../../components/settings/AccountSettings";
import {
  radius,
  useTheme,
  CURRENCY_OPTIONS,
  type ThemeColors,
} from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import ConfirmDialog from "../../components/ConfirmDialog";
import {
  exportBackup,
  importBackup,
  type BackupPayload,
} from "../../db/backup";
import { useToast, humanError } from "../../components/Toast";
import Constants from "expo-constants";
import { resetAllData } from "../../db/reset";
import { getAppStats, type AppStats } from "../../db/stats";

type SettingsTab = "categories" | "accounts" | "tags" | "general";

export default function SettingsScreen() {
  const { colors, mode, setMode, currency, setCurrency } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<SettingsTab>("categories");

  const [pendingImport, setPendingImport] = useState<{
    payload: BackupPayload;
    fileName: string;
  } | null>(null);

  const [importing, setImporting] = useState(false);
  const [stats, setStats] = useState<AppStats | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (activeTab !== "general") return;
      getAppStats()
        .then(setStats)
        .catch((e) => {
          console.error("Ошибка статистики:", e);
        });
    }, [activeTab]),
  );

  const handleExport = async () => {
    try {
      const payload = await exportBackup();
      const json = JSON.stringify(payload, null, 2);
      const stamp = new Date().toISOString().slice(0, 10);
      const path = `${FileSystem.cacheDirectory}watfin-backup-${stamp}.json`;
      await FileSystem.writeAsStringAsync(path, json, {
        encoding: FileSystem.EncodingType.UTF8,
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(path, {
          mimeType: "application/json",
          dialogTitle: "Сохранить бэкап watfin",
        });
        toast.show("Бэкап создан", "success");
      } else {
        toast.show(`Файл сохранён: ${path}`, "info");
      }
    } catch (e) {
      console.error("Ошибка экспорта:", e);
      toast.show(humanError(e, `Ошибка экспорта: ${String(e)}`), "error");
    }
  };

  const handleImportPick = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
        copyToCacheDirectory: false, // 👈 ключевое изменение
      });
      if (result.canceled) return;

      const picked = result.assets[0];
      console.log("picked.uri:", picked.uri);

      // Копируем content:// в documentDirectory через legacy copyAsync
      const dest = `${FileSystem.documentDirectory}import-${Date.now()}.json`;
      await FileSystem.copyAsync({ from: picked.uri, to: dest });

      // Теперь читаем уже из file:// в documentDirectory
      const content = await FileSystem.readAsStringAsync(dest, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      await FileSystem.deleteAsync(dest, { idempotent: true });

      const payload = JSON.parse(content) as BackupPayload;
      setPendingImport({ payload, fileName: picked.name });
    } catch (e) {
      console.error("Ошибка чтения файла:", e);
      toast.show(humanError(e, `Ошибка импорта: ${String(e)}`), "error");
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
        "success",
      );
    } catch (e) {
      console.error("Ошибка импорта:", e);
      toast.show(humanError(e, `Ошибка импорта: ${String(e)}`), "error");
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
      const next = await getAppStats();
      setStats(next);
      toast.show("Данные сброшены", "success");
    } catch (e) {
      console.error("Ошибка сброса:", e);
      toast.show(humanError(e, "Не удалось сбросить"), "error");
    } finally {
      setResetting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Настройки</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabsScroll}
        contentContainerStyle={styles.tabsRow}
      >
        <TouchableOpacity
          style={[styles.tab, activeTab === "general" && styles.tabActive]}
          onPress={() => setActiveTab("general")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "general" && styles.tabTextActive,
            ]}
          >
            Общие
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "categories" && styles.tabActive]}
          onPress={() => setActiveTab("categories")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "categories" && styles.tabTextActive,
            ]}
          >
            Категории
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "accounts" && styles.tabActive]}
          onPress={() => setActiveTab("accounts")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "accounts" && styles.tabTextActive,
            ]}
          >
            Счета
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "tags" && styles.tabActive]}
          onPress={() => setActiveTab("tags")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "tags" && styles.tabTextActive,
            ]}
          >
            Теги
          </Text>
        </TouchableOpacity>
      </ScrollView>
      {activeTab === "categories" && <CategorySettings />}
      {activeTab === "accounts" && <AccountSettings />}
      {activeTab === "tags" && <TagSettings />}
      {activeTab === "general" && (
        <ScrollView
          style={styles.generalScroll}
          contentContainerStyle={styles.general}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.sectionLabel}>Тема</Text>

          <View style={styles.themeSegment}>
            <ThemeOption
              label="Светлая"
              icon="sunny"
              active={mode === "light"}
              onPress={() => setMode("light")}
            />
            <ThemeOption
              label="Тёмная"
              icon="moon"
              active={mode === "dark"}
              onPress={() => setMode("dark")}
            />
            <ThemeOption
              label="Системная"
              icon="phone-portrait"
              active={mode === "system"}
              onPress={() => setMode("system")}
            />
          </View>

          <Text style={styles.sectionLabel}>Валюта</Text>
          <View style={styles.currencyRow}>
            {CURRENCY_OPTIONS.map((c) => {
              const active = currency === c;
              return (
                <TouchableOpacity
                  key={c}
                  style={[
                    styles.currencyChip,
                    active && styles.currencyChipActive,
                  ]}
                  onPress={() => setCurrency(c)}
                  activeOpacity={0.7}
                >
                  <Text
                    style={[
                      styles.currencyText,
                      active && styles.currencyTextActive,
                    ]}
                  >
                    {c}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.sectionLabel}>Автоматизация</Text>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons
                name="repeat-outline"
                size={20}
                color={colors.textSecondary}
              />
              <Text style={styles.rowLabel}>Регулярные операции</Text>
            </View>
            <TouchableOpacity onPress={() => router.push("/recurring")}>
              <Text style={styles.actionLink}>Открыть</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.sectionLabel}>Данные</Text>

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons
                name="download-outline"
                size={20}
                color={colors.textSecondary}
              />
              <Text style={styles.rowLabel}>Экспортировать</Text>
            </View>
            <TouchableOpacity onPress={handleExport}>
              <Text style={styles.actionLink}>Сохранить</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons
                name="push-outline"
                size={20}
                color={colors.textSecondary}
              />
              <Text style={styles.rowLabel}>Импортировать</Text>
            </View>
            <TouchableOpacity onPress={handleImportPick} disabled={importing}>
              <Text style={styles.actionLink}>Выбрать файл</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.hint}>
            Экспорт создаёт JSON со всеми категориями и операциями. Импорт
            заменит текущие данные содержимым файла.
          </Text>
          <Text style={styles.sectionLabel}>О приложении</Text>
          <View style={styles.row}>
            <View style={styles.rowLeft}>
              <Ionicons
                name="information-circle-outline"
                size={20}
                color={colors.textSecondary}
              />
              <Text style={styles.rowLabel}>Версия</Text>
            </View>
            <Text style={styles.rowValue}>
              {Constants.expoConfig?.version ?? "—"}
            </Text>
          </View>

          {stats && (
            <View style={styles.row}>
              <View style={styles.rowLeft}>
                <Ionicons
                  name="server-outline"
                  size={20}
                  color={colors.textSecondary}
                />
                <Text style={styles.rowLabel}>Статистика</Text>
              </View>
              <Text style={styles.rowValue} numberOfLines={2}>
                {stats.transactions} операций · {stats.categories} категорий
                {"\n"}
                {(stats.dbBytes / 1024).toFixed(0)} КБ в БД
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.dangerRow}
            onPress={() => setConfirmReset(true)}
            disabled={resetting}
            activeOpacity={0.7}
          >
            <View style={styles.rowLeft}>
              <Ionicons name="trash-outline" size={20} color={colors.expense} />
              <Text style={[styles.rowLabel, { color: colors.expense }]}>
                Сбросить все данные
              </Text>
            </View>
          </TouchableOpacity>
        </ScrollView>
      )}
      <ConfirmDialog
        visible={pendingImport !== null}
        title="Импортировать данные?"
        message={`Все текущие категории и операции будут заменены данными из файла «${pendingImport?.fileName ?? ""}» (${pendingImport?.payload.transactions.length ?? 0} операций).`}
        confirmText="Импортировать"
        destructive
        onConfirm={confirmImport}
        onCancel={() => setPendingImport(null)}
      />
      <ConfirmDialog
        visible={confirmReset}
        title="Сбросить все данные?"
        message="Все операции, бюджеты, регулярные правила, шаблоны и пользовательские категории будут удалены. Тема и валюта сохранятся. Отменить это действие будет нельзя."
        confirmText="Сбросить"
        destructive
        onConfirm={doReset}
        onCancel={() => setConfirmReset(false)}
      />
    </View>
  );
}

function ThemeOption({
  label,
  icon,
  active,
  onPress,
}: {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  return (
    <TouchableOpacity
      style={[styles.themeOption, active && styles.themeOptionActive]}
      onPress={onPress}
      activeOpacity={0.7}
    >
      <Ionicons
        name={icon}
        size={22}
        color={active ? colors.onAccent : colors.textSecondary}
      />
      <Text
        style={[styles.themeOptionText, active && styles.themeOptionTextActive]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    title: {
      ...typeStyles.h1,
      color: colors.textPrimary,
      marginBottom: 16,
      paddingHorizontal: 16,
    },
    tabsRow: {
      flexDirection: "row",
      gap: 8,
      paddingHorizontal: 16,
    },
    tabsScroll: {
      flexGrow: 0,
      marginBottom: 16,
    },
    tab: {
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: radius.m,
      alignItems: "center",
      backgroundColor: colors.surface,
    },
    tabActive: { backgroundColor: colors.goldBright },
    tabText: {
      ...typeStyles.body,
      color: colors.textMuted,
      fontWeight: "600",
    },
    tabTextActive: { color: colors.onAccent },
    generalScroll: { flex: 1 },
    general: { paddingHorizontal: 16, paddingBottom: 96 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      paddingVertical: 14,
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    rowLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    rowLabel: {
      ...typeStyles.body,
      color: colors.textPrimary,
    },
    sectionLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      marginTop: 24,
      marginBottom: 8,
      paddingHorizontal: 4,
    },
    actionLink: {
      ...typeStyles.body,
      color: colors.gold,
      fontWeight: "600",
    },
    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 8,
      paddingHorizontal: 4,
      lineHeight: 18,
    },
    themeSegment: {
      flexDirection: "row",
      gap: 8,
      marginBottom: 8,
    },
    themeOption: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 14,
      borderRadius: radius.l,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    themeOptionActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    themeOptionText: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    themeOptionTextActive: {
      color: colors.onAccent,
    },
    currencyRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      marginBottom: 8,
    },
    currencyChip: {
      minWidth: 48,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: radius.m,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
    },
    currencyChipActive: {
      backgroundColor: colors.goldBright,
      borderColor: colors.goldBright,
    },
    currencyText: {
      ...typeStyles.body,
      color: colors.textSecondary,
      fontWeight: "600",
    },
    currencyTextActive: { color: colors.onAccent, fontWeight: "700" },
    rowValue: {
      ...typeStyles.caption,
      color: colors.textMuted,
      textAlign: "right",
      flexShrink: 1,
      marginLeft: 12,
      fontVariant: ["tabular-nums"],
    },
    dangerRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      paddingVertical: 14,
      paddingHorizontal: 16,
      marginBottom: 8,
      marginTop: 8,
      borderWidth: 1,
      borderColor: colors.expense,
    },
  });
