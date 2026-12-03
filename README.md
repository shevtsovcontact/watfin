# watfin

Трекер личных финансов: учёт доходов и расходов, категории с эмодзи и цветами, история по месяцам с поиском, фильтрами и массовым удалением, статистика по категориям. Тёмная и светлая тема (с авто-режимом), локальное хранение в SQLite, экспорт/импорт JSON.

## Стек

- **Expo SDK 58** · **React Native 0.88** · **React 19**
- **expo-router** — файловая навигация, кастомный floating tab bar
- **expo-sqlite** — локальная БД (WAL, версионирование через `PRAGMA user_version`)
- **TypeScript**, шрифты **Unbounded** + **Manrope**
- **@react-native-community/datetimepicker**, **react-native-emoji-selector** (через `patch-package`)
- **expo-file-system** / **expo-sharing** / **expo-document-picker** — бэкап и восстановление

## Возможности

### Уже есть

- ➕ Добавление операций: расход/доход, сумма с копейками, категория, дата, заметка
- 🏠 Главный экран: баланс за текущий месяц, доход/расход, последние 10 операций, skeleton-загрузка
- 📜 История: группировка по датам, переключение месяца, кнопка «вернуться к текущему», поиск по заметке и категории, фильтр по типу и категории
- ✏️ Редактирование операций (тап), массовое удаление (long-press → режим выбора → «Удалить N»)
- 📊 Статистика за месяц: разбивка по категориям с прогресс-барами и процентами, переключение расход/доход
- 🏷️ Категории: дефолтный набор, добавление с эмодзи и цветом, редактирование (имя + эмодзи + цвет), удаление
- 🌗 Тема: тёмная / светлая / системная (следует за системой)
- 💾 Экспорт/импорт JSON: бэкап всех данных одним файлом, восстановление с подтверждением
- 🔔 Тосты — успех и ошибки действий вместо `Alert` и `console.error`
- 🎯 Пустые состояния с CTA: «Пока пусто → Добавить операцию», «Категорий нет → Создать категорию»
- 💾 Всё локально — без сети, без аккаунтов

## Запуск

```bash
npm install          # postinstall применит patch-package для react-native-emoji-selector
npx expo start -c    # -c обязателен после правок навигации/темы
```

Затем:

```bash
npm run ios          # или npm run android / npm run web
```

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
    _layout.tsx              # корневой Stack, шрифты, splash, ThemeProvider, ToastProvider
    (tabs)/
      _layout.tsx            # Tabs с кастомным FloatingTabBar
      index.tsx              # Главное — баланс + последние операции + skeleton
      history.tsx            # История: операции + статистика, месяц, поиск, фильтры, выбор
      add.tsx                # Добавление операции
      settings.tsx           # Настройки: тема, данные (экспорт/импорт), категории
    edit/[id].tsx            # Редактирование операции (modal)
  components/
    TransactionForm.tsx      # общая форма add/edit
    TransactionItem.tsx      # строка операции, с чекбоксом в режиме выбора
    HistoryStats.tsx         # статистика по категориям
    FloatingTabBar.tsx       # кастомный таб-бар
    ConfirmDialog.tsx        # модалка подтверждения
    EmptyState.tsx           # пустое состояние с иконкой, текстом и CTA
    Skeleton.tsx             # пульсирующий плейсхолдер
    Toast.tsx                # ToastProvider + useToast
    settings/CategorySettings.tsx
  db/
    index.ts                 # открытие БД, схема, миграции, DB_VERSION
    transactions.ts          # CRUD операций, агрегаты, массовое удаление
    categories.ts            # CRUD категорий + сидинг
    settings.ts              # app_meta: key-value настройки
    backup.ts                # exportBackup / importBackup с валидацией
  theme/
    theme.ts                 # палитры (dark/light), spacing, radius, ThemeContext, useTheme
    fonts.ts                 # шрифты и типографика
  utils/
    errors.ts                # humanError() — чистый текст ошибки для тоста
  hooks/                     # use-color-scheme (остаток шаблона Expo, для web)
```

## Схема данных

```sql
categories    (id, name, type, icon, color, emoji, is_default)
transactions  (id, amount, type, category_id → categories.id, note, date, created_at)
app_meta      (key, value)   -- служебные: seeded, theme_mode
```

- `transactions.category_id` — `NULL`, если категория удалена (`deleteCategory` обнуляет ссылки вручную в транзакции).
- `date` — локальная строка `YYYY-MM-DD`.
- `theme_mode` в `app_meta` — `"dark"` / `"light"` / `"system"` (дефолт для новых установок — `system`).
- При изменении схемы поднимается `DB_VERSION` в `src/db/index.ts` — **база пересоздаётся** (DROP + CREATE). Пока это допустимо для MVP, в roadmap — переход на `ALTER`-миграции, чтобы не терять данные.

## Ключевые архитектурные решения

- **Тема через `useTheme()`.** В компонентах:
  ```tsx
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  ```
  Стили — в функции `makeStyles(colors)` ниже компонента. Выбор темы хранится в `app_meta` через `src/db/settings.ts`. `ThemeMode` = `"dark" | "light" | "system"`, в контексте есть `resolvedMode` (фактическая тема после разрешения `system` через `useColorScheme()`).
- **Обновление данных — через `useFocusEffect` из expo-router.** Не использовать `useEffect` для загрузки на фокусируемых экранах и **не использовать `useIsFocused`** из `@react-navigation/native` — он тянет `useNavigation` и падает с `Couldn't find a navigation object` в SDK 58.
- **Форма add/edit — один компонент** `TransactionForm`. Сброс после сохранения — через `key={formKey}`, а не сброс стейта. Категории перечитываются через `focusTrigger` (инкремент в `useFocusEffect` на `add.tsx`).
- **`FloatingTabBar`** получает `emitter` + `navigateToTab` (контракт expo-router SDK 58), а **не** `navigation` из `BottomTabBarProps`. Тип пропсов описан локально.
- **Даты** — только локальные хелперы `parseLocalDate` / `toLocalYmd`. **Не использовать `toISOString()`** — даёт UTC-сдвиг около полуночи.
- **`react-hooks/set-state-in-effect`** и **`react-hooks/refs`** включены глобально. Точечные исключения:
  - `src/hooks/use-color-scheme.web.ts` — стандартный Expo SSR-паттерн;
  - `Animated.Value` создаётся через `useState(() => new Animated.Value(...))`, а не `useRef(...).current`, чтобы не нарушать `react-hooks/refs`.
- **`patch-package`** обязателен в `devDependencies` — иначе `npm install` падает на `postinstall`.
- **`expoConfig`** в `eslint.config.js` разворачивается через `...expoConfig`, иначе `TypeError: Unexpected array`.
- **Ошибки** — в `console.error` полный текст, в тост через `humanError(e, fallback)`: в `__DEV__` с деталями, в проде — только fallback.
- **Импорт JSON** — `DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false })` + ручное копирование `content://` через `FileSystem.copyAsync` в `documentDirectory`. Это обходит ограничение Expo Go на чтение `file://` из кэша пикера.

## Roadmap

Приоритеты: 🎯 — ценность при малых усилиях, 💡 — полезные фичи, 🚀 — расширенные сценарии, 🌐 — масштаб, 🏗️ — инфраструктура (параллельно).

### ✅ v1.1 — Стабильность и полировка (готово)

- [x] Экспорт/импорт JSON — бэкап всех данных одним файлом
- [x] Авто-тема по системе с ручным override (`dark` / `light` / `system`)
- [x] Кнопка «вернуться к текущему» месяцу в истории
- [x] Фильтр по категориям в истории (выпадающий список)
- [x] Тосты вместо `console.error` и `Alert`
- [x] Пустые состояния с CTA на главном, в истории и категориях
- [x] Skeleton-загрузка на главном и в истории
- [x] Массовое удаление операций (long-press → режим выбора)

### 💡 v1.2 — Полезные функции

- [ ] **Бюджеты на месяц по категориям** — лимит, прогресс-бар в статистике, алерт при превышении
- [ ] **Регулярные операции** — автоповтор (зарплата, подписки), таблица `recurring_rules`
- [ ] **График доход/расход за 6–12 месяцев** — линейный или столбчатый на экране «Статистика»
- [ ] **Круговая диаграмма по категориям** рядом с текущими прогресс-барами
- [ ] **Шаблоны частых операций** — «кофе 5 Б» в один тап с главного
- [ ] **Теги/хештеги в заметках** — `#работа` в поле заметки, фильтр по тегам
- [ ] **Сохранённые фильтры** — «Расходы на еду за месяц», «Доходы за год»
- [ ] **Быстрое добавление с главного** — плавающая кнопка «+»

### 🚀 v1.3 — Расширенные сценарии

- [ ] **Несколько кошельков/счетов** — наличные, карта, вклад; `accounts`, `transactions.account_id`
- [ ] **Переводы между счетами** — тип операции `transfer`
- [ ] **Мультивалютность** — `currencies`, курс на дату, конвертация в базовую для статистики
- [ ] **Фото чеков** — `expo-image-picker`, `FileSystem`, превью в операции
- [ ] **Импорт CSV/OFX** — маппинг колонок, дедупликация по хешу
- [ ] **Биометрическая защита** — `expo-local-authentication` на старте
- [ ] **Геолокация в операции** (опционально) — `expo-location`

### 🌐 v2.0 — Синхронизация и масштаб

- [ ] **Облачный бэкап** — Supabase/Firebase, восстановление на новом устройстве
- [ ] **Синхронизация между устройствами** — last-write-wins или CRDT
- [ ] **Семейный бюджет** — совместный доступ, роли
- [ ] **Веб-версия** — RN Web работает, довести до продакшена

### 🏗️ Техническое / инфраструктура (параллельно любой версии)

- [ ] **Тесты** — Jest + React Native Testing Library, покрыть `db/` и хелперы дат
- [ ] **E2E** — Maestro: «добавил операцию → увидел в истории», «переключил тему → сохранилось»
- [ ] **CI** — GitHub Actions: `lint`, `tsc --noEmit`, тесты на каждый PR
- [ ] **Sentry** — крэши и ошибки в проде
- [ ] **Миграции схемы** — `ALTER TABLE` вместо DROP при `DB_VERSION++`, чтобы не терять данные
- [ ] **Локализация** — `i18n-js` / `expo-localization`, ru/en/be
- [ ] **Accessibility** — `accessibilityLabel`, поддержка dynamic type
- [ ] **Производительность** — `FlashList` для длинной истории, скриншоты старта
- [ ] **Store-ассеты** — иконки, скриншоты, описание, privacy policy для App Store / Google Play
- [ ] **Deep links** — `watfin://add?amount=5&category=coffee` для шорткатов

## Известные шероховатости

- В светлой теме `balance` и `summaryBalance` используют `colors.goldBright` — на белом фоне может быть бледновато. Кандидат на замену на `colors.gold`.
- `chipTextActive` в `TransactionForm` использует `colors.background` вместо `colors.onAccent` — на светлой теме активный чип категории читается хуже, чем мог бы.
- `src/hooks/use-color-scheme.web.ts` — остаток шаблона Expo, для SSR-гидратации. Если проект только iOS/Android — можно удалить.
- При `DB_VERSION++` база полностью пересоздаётся. Перед релизом нужно перейти на `ALTER`-миграции.
- Импорт JSON через `copyAsync` работает в Expo Go, но в development build с собственным bundle identifier поведение `DocumentPicker` может отличаться — протестировать при переходе на dev build.

## Лицензия

См. `LICENSE`.
