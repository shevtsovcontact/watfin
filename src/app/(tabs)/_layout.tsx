import { useMemo } from "react";
import { Tabs } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { View } from "react-native";
import FloatingTabBar from "../../components/FloatingTabBar";

import { useTheme, type ThemeColors } from "../../theme/theme";

export default function TabsLayout() {
  const { colors } = useTheme();
  const iconStyles = useMemo(() => makeIconStyles(colors), [colors]);

  const renderIcon = (name: keyof typeof Ionicons.glyphMap) =>
    function TabIcon({ focused }: { focused: boolean }) {
      return (
        <View
          style={[
            iconStyles.circle,
            {
              backgroundColor: focused ? colors.goldBright : colors.surface,
            },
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

const makeIconStyles = (_colors: ThemeColors) => ({
  circle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center" as const,
    alignItems: "center" as const,
  },
});
