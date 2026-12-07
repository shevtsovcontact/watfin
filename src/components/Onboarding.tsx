import { useState } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

import { radius, useTheme, type ThemeColors } from "../theme/theme";
import { type as typeStyles } from "../theme/fonts";

type Props = { onDone: () => void };

const SLIDES: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}[] = [
  {
    icon: "wallet",
    title: "Добро пожаловать в Watfin",
    description:
      "Простой трекер личных финансов. Всё хранится на устройстве — без сети и аккаунтов.",
  },
  {
    icon: "pricetags",
    title: "Категории с эмодзи",
    description:
      "Добавляй расходы и доходы в один тап. Настраивай категории, ставь бюджеты на месяц.",
  },
  {
    icon: "stats-chart",
    title: "История, статистика и теги",
    description:
      "Графики за 6–12 месяцев, теги в заметках, регулярные операции и сохранённые фильтры.",
  },
];

export default function Onboarding({ onDone }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const [step, setStep] = useState(0);
  const isLast = step === SLIDES.length - 1;
  const slide = SLIDES[step];

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      navigationBarTranslucent
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <TouchableOpacity style={styles.skip} onPress={onDone} hitSlop={8}>
            <Text style={styles.skipText}>Пропустить</Text>
          </TouchableOpacity>

          <View style={styles.iconCircle}>
            <Ionicons name={slide.icon} size={44} color={colors.onAccent} />
          </View>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.description}>{slide.description}</Text>

          <View style={styles.dots}>
            {SLIDES.map((_, i) => (
              <View
                key={i}
                style={[styles.dot, i === step && styles.dotActive]}
              />
            ))}
          </View>

          <TouchableOpacity
            style={styles.primaryBtn}
            onPress={() => (isLast ? onDone() : setStep((s) => s + 1))}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryText}>
              {isLast ? "Начать" : "Далее"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.6)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    card: {
      width: "100%",
      maxWidth: 360,
      backgroundColor: colors.surface,
      borderRadius: radius.l,
      padding: 24,
      alignItems: "center",
    },
    skip: { position: "absolute", top: 16, right: 16, zIndex: 1 },
    skipText: {
      ...typeStyles.caption,
      color: colors.textMuted,
      fontWeight: "600",
    },
    iconCircle: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: colors.goldBright,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 16,
      marginBottom: 20,
    },
    title: {
      ...typeStyles.h2,
      color: colors.textPrimary,
      textAlign: "center",
      marginBottom: 8,
    },
    description: {
      ...typeStyles.body,
      color: colors.textSecondary,
      textAlign: "center",
      lineHeight: 22,
      marginBottom: 24,
    },
    dots: { flexDirection: "row", gap: 8, marginBottom: 24 },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.border,
    },
    dotActive: { backgroundColor: colors.gold, width: 20 },
    primaryBtn: {
      width: "100%",
      paddingVertical: 14,
      borderRadius: radius.pill,
      backgroundColor: colors.goldBright,
      alignItems: "center",
    },
    primaryText: {
      ...typeStyles.body,
      color: colors.onAccent,
      fontWeight: "700",
    },
  });
