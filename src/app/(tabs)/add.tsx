/**
 * Экран «Добавить» — создание новой финансовой операции.
 *
 * Состоит из заголовка с кнопкой перехода к переводам между счетами
 * и формы транзакции (TransactionForm). После сохранения:
 *   1. записывает операцию в базу,
 *   2. рассылает сигнал обновления статистики,
 *   3. при превышении бюджета по категории показывает тост с ошибкой,
 *   4. возвращает пользователя на главный экран (замена истории —
 *      чтобы кнопка «назад» не возвращала на пустую форму).
 *
 * Поддерживает вход с параметром `type` (income/expense) — например,
 * из другого экрана можно открыть форму сразу в нужном режиме.
 */

import { useCallback, useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { useTheme, type ThemeColors } from "../../theme/theme";
import { type as typeStyles } from "../../theme/fonts";
import { addTransaction } from "../../db/transactions";
import { getBudgetProgress } from "../../db/budgets";
import TransactionForm from "../../components/TransactionForm";
import { useToast } from "../../components/Toast";
import { emitRefreshStats } from "../../utils/refreshBus";
import { humanError } from "../../components/Toast";

export default function AddScreen() {
  const { colors, currency } = useTheme();
  // Стили пересобираются только при смене темы.
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const toast = useToast();

  // Начальный тип операции берётся из query-параметра (income/expense),
  // при отсутствии или неверном значении — по умолчанию расход.
  const params = useLocalSearchParams<{ type?: string }>();
  const initialType: "expense" | "income" =
    params.type === "income" || params.type === "expense"
      ? params.type
      : "expense";

  /**
   * formKey — ключ для полного сброса формы:
   * увеличивается при каждом входе на экран и после успешного сохранения,
   * чтобы React перемонтировал TransactionForm с чистым состоянием.
   */
  const [formKey, setFormKey] = useState(0);
  /** focusTrigger — «пинок» для автофокуса первого поля при возврате на экран. */
  const [focusTrigger, setFocusTrigger] = useState(0);

  // При каждом фокусе на экране заново триггерим фокус формы.
  useFocusEffect(
    useCallback(() => {
      setFocusTrigger((k) => k + 1);
    }, [])
  );

  return (
    <View style={styles.container}>
      {/* Шапка экрана: заголовок + кнопка перевода между счетами. */}
      <View style={styles.header}>
        <Text style={styles.title}>Новая операция</Text>
        <TouchableOpacity
          style={styles.transferBtn}
          onPress={() => router.push("/transfer")}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Перевод между счетами"
        >
          <Ionicons name="swap-horizontal" size={20} color={colors.gold} />
        </TouchableOpacity>
      </View>

      {/*
        TransactionForm — контролируемая форма операции.
        Ключ включает formKey и initialType: смена любого из них
        гарантированно пересоздаёт форму с нуля.
      */}
      <TransactionForm
        key={`${formKey}-${initialType}`}
        initialValues={{ type: initialType }}
        focusTrigger={focusTrigger}
        submitLabel="Сохранить"
        saveBottomOffset={88}
        onSave={async (values) => {
          try {
            await addTransaction(values);
            emitRefreshStats();
            toast.show("Операция сохранена", "success");
            setFormKey((k) => k + 1);
          } catch (e) {
            console.error("Не удалось сохранить:", e);
            toast.show(humanError(e, "Не удалось сохранить"), "error");
            return; // Не уходим с экрана — данные не сохранились.
          }

          // Для расходов проверяем месячный бюджет по выбранной категории:
          // если лимит превышен — показываем предупреждение перед уходом на главный.
          if (values.type === "expense") {
            const month = values.date.slice(0, 7); // "YYYY-MM"
            try {
              const progress = await getBudgetProgress(
                values.categoryId,
                month
              );
              if (progress && progress.spent > progress.limitAmount) {
                toast.show(
                  `Лимит ${progress.limitAmount} ${currency} превышен — потрачено ${progress.spent} ${currency}`,
                  "error"
                );
              }
            } catch (e) {
              // Проверка бюджета не должна блокировать сохранение операции.
              console.error("Не удалось проверить бюджет:", e);
            }
          }

          router.replace("/");
        }}
      />
    </View>
  );
}

/**
 * Стили экрана. Зависят только от палитры темы,
 * поэтому собираются один раз на тему, а не на каждый рендер.
 */
const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Корневой контейнер на весь экран с фоном темы.
    container: { flex: 1, backgroundColor: colors.background },
    // Шапка: заголовок слева, кнопка перевода справа.
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: 16,
      paddingVertical: 12,
    },
    title: {
      ...typeStyles.h1,
      color: colors.textPrimary,
    },
    // Круглая кнопка перехода к экрану переводов.
    transferBtn: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
  });
