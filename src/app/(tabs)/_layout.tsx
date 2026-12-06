/**
 * Layout таб-навигации приложения.
 *
 * Определяет четыре основных экрана (Главное, История, Добавить, Настройки)
 * и подключает кастомный плавающий таб-бар вместо стандартного.
 * Иконки вкладок отображаются в круглой «пилюле», которая подсвечивается
 * акцентным цветом на активном экране.
 */

import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { View, type StyleProp, type ViewStyle } from "react-native";

import FloatingTabBar from "../../components/FloatingTabBar";
import { useTheme } from "../../theme/theme";

/**
 * Стили иконки вкладки.
 *
 * Не зависят от темы (цвета подкладываются инлайн при рендере),
 * поэтому вынесены на уровень модуля — создаются один раз.
 */
const iconCircle: StyleProp<ViewStyle> = {
  width: 40,
  height: 40,
  borderRadius: 20,
  justifyContent: "center",
  alignItems: "center",
};

export default function TabsLayout() {
  const { colors } = useTheme();

  /**
   * Фабрика иконок вкладок.
   *
   * Возвращает компонент иконки для конкретного имени из Ionicons:
   * фон круга и цвет иконки зависят от того, активна вкладка или нет.
   */
  const renderIcon = (name: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ focused }: { focused: boolean }) {
      return (
        <View
          style={[
            iconCircle,
            { backgroundColor: focused ? colors.goldBright : colors.surface },
          ]}
        >
          <Ionicons
            name={name}
            size={24}
            color={focused ? colors.onAccent : colors.textMuted}
          />
        </View>
      );
    };

  return (
    // Стандартный заголовок отключён — каждый экран рисует свой.
    // Внешний вид панели табов полностью делегирован FloatingTabBar.
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <FloatingTabBar {...props} />}
    >
      <Tabs.Screen
        name="index"
        options={{ title: "Главное", tabBarIcon: renderIcon("wallet") }}
      />
      <Tabs.Screen
        name="history"
        options={{ title: "История", tabBarIcon: renderIcon("list") }}
      />
      <Tabs.Screen
        name="add"
        options={{ title: "Добавить", tabBarIcon: renderIcon("cash") }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: "Настройки", tabBarIcon: renderIcon("settings") }}
      />
    </Tabs>
  );
}
