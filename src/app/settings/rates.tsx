import { useCallback, useMemo, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { getRates, refreshRates, type RatesInfo } from "../../db/rates";
import { CURRENCIES } from "../../utils/currencies";
import { useToast, humanError } from "../../components/Toast";

const fmtRate = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 4 });
const fmtInverse = (n: number) =>
  n.toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const fmtDate = (ymd: string) => {
  const [y, m, d] = ymd.slice(0, 10).split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const fmtDateTime = (iso: string | undefined) => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("ru-RU", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
};

export default function RatesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  const [info, setInfo] = useState<RatesInfo>(null);
  const [loading, setLoading] = useState(false);
  const [bootstrapped, setBootstrapped] = useState(false);

  const load = useCallback(async () => {
    const cached = await getRates();
    setInfo(cached);
    setBootstrapped(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const doRefresh = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const fresh = await refreshRates();
      if (!fresh) {
        toast.show("Не удалось получить курсы. Проверьте интернет.", "error");
      } else {
        setInfo(fresh);
        toast.show("Курсы обновлены", "success");
      }
    } catch (e) {
      console.error(e);
      toast.show(humanError(e, "Ошибка обновления курсов"), "error");
    } finally {
      setLoading(false);
    }
  };

  const others = CURRENCIES.filter((c) => c.code !== "BYN");
  const rates = info?.rates ?? {};

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.title}>Курсы валют</Text>
        <View style={{ width: 26 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.metaCard}>
          {info?.date ? (
            <Text style={styles.metaDate}>Курсы на {fmtDate(info.date)}</Text>
          ) : (
            <Text style={styles.metaDate}>
              {bootstrapped ? "Курсы не загружены" : "Загрузка…"}
            </Text>
          )}
          <Text style={styles.metaFetched}>
            Обновлено: {fmtDateTime(info?.fetchedAt)}
          </Text>
          <TouchableOpacity
            style={[styles.refreshBtn, loading && { opacity: 0.6 }]}
            onPress={doRefresh}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color={colors.onAccent} size="small" />
            ) : (
              <Ionicons name="refresh" size={18} color={colors.onAccent} />
            )}
            <Text style={styles.refreshText}>
              {loading ? "Обновляю…" : "Обновить"}
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>
          Курсы к белорусскому рублю (BYN)
        </Text>

        <View style={styles.card}>
          {others.map((c, i) => {
            const rate = rates[c.code.toLowerCase()];
            const isLast = i === others.length - 1;
            return (
              <View
                key={c.code}
                style={[styles.row, !isLast && styles.rowBorder]}
              >
                <View style={styles.symbolWrap}>
                  <Text style={styles.symbol}>{c.symbol}</Text>
                </View>
                <View style={styles.textBlock}>
                  <Text style={styles.code}>{c.code}</Text>
                  <Text style={styles.label}>{c.label}</Text>
                </View>
                <View style={styles.rateBlock}>
                  {rate && Number.isFinite(rate) && rate > 0 ? (
                    <>
                      <Text style={styles.rate}>{fmtRate(rate)} Б</Text>
                      <Text style={styles.inverse}>
                        1 Б = {fmtInverse(1 / rate)} {c.symbol}
                      </Text>
                    </>
                  ) : (
                    <Text style={styles.noRate}>—</Text>
                  )}
                </View>
              </View>
            );
          })}
        </View>

        <Text style={styles.hint}>
          Источник: currency-api (обновление раз в сутки). Приложение использует
          эти курсы для конвертации на сводной странице и в статистике. Если
          курса нет — счёт отображается с пометкой «нет курса».
        </Text>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: { ...typeStyles.h1, color: colors.textPrimary },
    content: { paddingHorizontal: 16, paddingBottom: 96 },

    metaCard: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 16,
      marginBottom: 16,
      alignItems: "center",
      gap: 4,
    },
    metaDate: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
    },
    metaFetched: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginBottom: 12,
    },
    refreshBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
      minWidth: 180,
    },
    refreshText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },

    sectionLabel: {
      ...typeStyles.caption,
      color: colors.textSecondary,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      fontWeight: "700",
      marginBottom: 8,
      paddingHorizontal: 4,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      overflow: "hidden",
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 14,
      paddingVertical: 12,
      gap: 12,
    },
    rowBorder: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.border,
    },
    symbolWrap: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.background,
      alignItems: "center",
      justifyContent: "center",
    },
    symbol: { ...typeStyles.h2, color: colors.textPrimary },
    textBlock: { flex: 1, gap: 2 },
    code: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "700",
    },
    label: { ...typeStyles.caption, color: colors.textMuted },
    rateBlock: { alignItems: "flex-end", gap: 2 },
    rate: {
      ...typeStyles.body,
      color: colors.textPrimary,
      fontWeight: "700",
      fontVariant: ["tabular-nums"],
    },
    inverse: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontSize: 11,
      fontVariant: ["tabular-nums"],
    },
    noRate: { ...typeStyles.body, color: colors.textMuted },

    hint: {
      ...typeStyles.caption,
      color: colors.textMuted,
      marginTop: 16,
      paddingHorizontal: 4,
      lineHeight: 18,
    },
  });
