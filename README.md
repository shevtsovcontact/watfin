# watfin

Трекер личных финансов: доходы и расходы, категории, история по месяцам и статистика.
Тёмная тема с золотыми и ледяными акцентами.

## Стек

- **Expo SDK 58** + **React Native 0.88** + **React 19**
- **expo-router** — файловая навигация, кастомный floating tab bar
- **expo-sqlite** — локальное хранение (WAL, версионирование схемы через `PRAGMA user_version`)
- **TypeScript**, шрифты **Unbounded** + **Manrope** (`@expo-google-fonts/*`)
- **@react-native-community/datetimepicker**, **react-native-emoji-selector** (через `patch-package`)

## Возможности

### Готово

- ➕ Добавление операций: расход/доход, сумма с копейками, категория, дата, заметка
- 🏠 Главный экран: баланс за текущий месяц, доход/расход, последние 10 операций
- 📜 История: группировка по датам, переключение месяца, тап → редактирование, long-press → удаление
- 📊 Статистика за месяц: разбивка по категориям с прогресс-барами и процентами, переключение расход/доход
- 🏷️ Категории: дефолтный набор, добавление с эмодзи и цветом, редактирование (имя + эмодзи), удаление
- 🌙 Тёмная тема
- ☀️ Светлая тема
- 🔍 Фильтры и поиск в истории
- 🎨 Редактирование цвета категории

### В планах

- 📤 Экспорт данных

## Запуск

```bash
npm install
npm run ios      # или npm run android / npm run web
```

> `postinstall` прогоняет `patch-package` — патч для `react-native-emoji-selector` применяется автоматически.

## Скрипты

| Команда                           | Что делает          |
| --------------------------------- | ------------------- |
| `npm start`                       | Expo dev server     |
| `npm run ios` / `android` / `web` | запуск на платформе |
| `npm run lint`                    | ESLint (expo lint)  |

## Структура

```
src/
  app/
    _layout.tsx           # корневой Stack, шрифты, splash
    tabs/                 # табы: index, history, add, settings
    edit/[id].tsx         # экран редактирования операции (modal)
  components/
    TransactionForm.tsx   # общая форма add/edit
    TransactionItem.tsx   # строка операции
    HistoryStats.tsx      # статистика за месяц
    FloatingTabBar.tsx    # кастомный таб-бар
    ConfirmDialog.tsx
    settings/CategorySettings.tsx
  db/
    index.ts              # открытие БД, схема, миграции
    transactions.ts       # CRUD операций + агрегаты
    categories.ts         # CRUD категорий + сидинг
  theme/                  # палитра, шрифты, типографика
  hooks/                  # use-theme, use-color-scheme
```

## Схема данных

```sql
categories (id, name, type, icon, color, emoji, is_default)
transactions (id, amount, type, category_id → categories.id, note, date, created_at)
app_meta (key, value)   -- служебные флаги (например, сидинг категорий)
```

- `transactions.category_id` — `NULL`, если категория удалена (ON DELETE не каскадный, `deleteCategory` обнуляет ссылки вручную).
- При изменении схемы поднимается `DB_VERSION` в `src/db/index.ts` — база пересоздаётся.

## Лицензия

См. `LICENSE`.

## Контекст для продолжения работы

Раздел для того, чтобы при возврате к проекту (человеку или AI-ассистенту) не восстанавливать контекст с нуля.

### Ключевые архитектурные решения

- **Никакого глобального стора.** Данные читаются напрямую из `db/transactions` / `db/categories`. Обновление экранов — через `useFocusEffect` из **expo-router** (не из `@react-navigation/native`). `src/store/useTransactions.ts` удалён как ненужный.
- **Форма add/edit — один компонент** `TransactionForm`. Экран `edit/[id].tsx` передаёт `initialValues`, `add.tsx` — нет. Сброс формы после сохранения — через `key={formKey}` на `<TransactionForm>`, а не через сброс стейта.
- **Обновление категорий в форме** после редактирования в настройках: `add.tsx` держит `focusTrigger` (инкремент в `useFocusEffect`), `TransactionForm` слушает его в `useEffect([txType, focusTrigger])`. **Не использовать `useIsFocused`** — он тянет `useNavigation` из `@react-navigation/native`, который не видит контекст expo-router в SDK 58 → краш `Couldn't find a navigation object`.
- **`FloatingTabBar`** получает `emitter` + `navigateToTab` (контракт expo-router SDK 58), а **не** `navigation` как в `BottomTabBarProps` из `@react-navigation/bottom-tabs`. Тип пропсов описан локально, не импортируется из библиотеки.
- **Даты** хранятся как локальные `YYYY-MM-DD` строки. **Не использовать `toISOString()`** — даёт UTC-сдвиг около полуночи. Хелперы `parseLocalDate` / `toLocalYmd` в `TransactionForm`.
- **Тема** — константы `colors` из `src/theme/theme.ts`, импортируются напрямую. `lightColors` и хуки `use-theme` / `use-color-scheme` — задел на светлую тему, пока не подключены.
- **ESLint**: правило `react-hooks/set-state-in-effect` **отключено** в `eslint.config.js`. Оно ругается на загрузку данных в `useEffect`, что для этого проекта — нормальный паттерн. `expoConfig` в flat-конфиге **разворачивается через спред** (`...expoConfig`), иначе `TypeError: Unexpected array`.
- **`patch-package`** обязателен в `devDependencies` — `postinstall` применяет патч для `react-native-emoji-selector`. Без него `npm install` падает с `sh: patch-package: not found`.
- **Тема через `useTheme()`**. В компонентах: `const { colors } = useTheme();` и `const styles = useMemo(() => makeStyles(colors), [colors]);`. Стили — в функции `makeStyles(colors)` ниже компонента, не в `StyleSheet.create` на уровне модуля. Выбор темы хранится в `app_meta` через `src/db/settings.ts`. Прямой `import { colors } from ".../theme/theme"` — только в `_layout.tsx` и `FloatingTabBar` (последний всё же через `useTheme`).

### Известные шероховатости (не баги, можно улучшить)

- В `index.tsx` / `history.tsx` дублируется загрузка: и `useEffect`, и `useFocusEffect`. Работает, но `useEffect` избыточен — можно оставить только `useFocusEffect`.
- В `edit/[id].tsx` проверка `Number.isFinite(txId)` стоит внутри `useEffect` и делает `setState` синхронно — при включённом правиле `set-state-in-effect` это была бы ошибка. Сейчас правило выключено.
- `src/theme/styles.ts` и `src/global.css` — не используются, кандидаты на удаление.

### Как воспроизвести окружение

```bash
npm install              # patch-package применит патч
npx expo start -c        # -c обязательно после правок навигации / темы
```

Expo SDK 58 + RN 0.88 + React 19 — свежие версии, API местами отличается от того, что в интернете по старым SDK. При сомнениях — смотреть типы в `node_modules`, а не документацию.
