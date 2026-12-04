# watfin

Трекер личных финансов: учёт доходов и расходов, категории с эмодзи и цветами, история по месяцам с поиском, фильтрами и массовым удалением, статистика по категориям. Тёмная и светлая тема (с авто-режимом), локальное хранение в SQLite, экспорт/импорт JSON.

## 🚦 Текущее состояние (handoff)

**Версия схемы БД:** `DB_VERSION = 10` (`src/db/index.ts`).

**Готово (сессия 2026-12-04):**

- 🧠 Биометрия — `src/components/BiometricGate.tsx`, обёртка в `_layout.tsx`, `expo-local-authentication`. Блокирует при холодном старте и возврате из фона. Онбординг поверх.
- 📸 Фото чеков — `transactions.receipt_uri` (миграция v8→v9, `ALTER TABLE`), `expo-image-picker` + `expo-image`, кнопка «Прикрепить фото» в `TransactionForm`. В списках **не отображается** (задел).
- ⚙️ Настройки переделаны в **menu-style**: единый скролл, секции «Внешний вид / Управление / Данные / О приложении / Сброс». Подэкраны `src/app/settings/{categories,accounts,tags}.tsx`. Валюта — bottom sheet со списком (`CURRENCY_NAMES`).
- 📊 Статистика — dashboard: карточка баланса с дельтой к прошлому месяцу, график с «призрачными» барами и суммами в легенде, сегмент Расходы/Доходы с суммами внутри, донат, «По категориям», «Бюджеты».
- 🏠 Главная — balance-first: крупный счёт, «+» у «Последних операций», шаблоны компактными pills внизу.
- ➕ Форма операции — сумма по центру, `CategoryPicker` (bottom sheet с поиском) вместо сетки, дата с иконкой, заметка многострочная.
- 💱 Валюта — `useTheme().currency`, не из `theme.ts` (там только `DEFAULT_CURRENCY` и `CURRENCY_OPTIONS`).
- 📥 CSV-импорт — `src/app/settings/import-csv.tsx`, `db/importCsv.ts`, `utils/csv.ts`; маппинг колонок, дедуп по хешу, категории для расходов/доходов. Миграция v9→v10: `transactions.import_hash` + partial UNIQUE INDEX.
- 🏠 Главный баланс = `initial_balance + Σ операций + Σ переводов` (реальный остаток, не netflow месяца). Доходы/расходы под ним — за текущий месяц, подпись «доходы · месяц».
- ⚙️ В редакторе счёта поле «Текущий баланс» — при сохранении пересчитывается `initial_balance` через дельту.
- 🔖 `SavedFilters` поддерживает тип «Переводы».
- 📜 В истории — фильтр «Без категории» (сентинел `-1`).

**Известные шероховатости:**

- Metro предупреждает `Require cycle: db/index.ts ↔ db/categories.ts` — безопасно, не фикс.
- Если `DB_VERSION` поднят **после** успешного запуска — блок миграции не выполнится (`user_version` уже равен новой). Лечится повторным `+1` и переименованием `if (fromVersion < N)`. Сейчас поэтому `9`, а не `8`.

**Следующее (roadmap v1.3):**

- `[ ]` CSV/OFX импорт (маппинг колонок, дедуп по хешу)
- `[ ]` Показ чека в `TransactionItem` (иконка-индикатор + тап → full-screen)
- `[ ]` Мультивалютность с курсами (требует решения: ручной ввод или API)
- `[ ]` E2E Maestro, Sentry, i18n — инфраструктура.

**Перед стартом новой сессии:**

- `npm install` (patch-package для emoji-selector)
- `npx expo start -c` (после правок навигации/миграций)
- `npx tsc --noEmit && npm run lint && npm test`

## Стек

- **Expo SDK 58** · **React Native 0.88** · **React 19**
- **expo-router** — файловая навигация, кастомный floating tab bar
- **expo-sqlite** — локальная БД (WAL, версионирование через `PRAGMA user_version`)
- **TypeScript**, шрифты **Unbounded** + **Manrope**
- **@react-native-community/datetimepicker**, **react-native-emoji-selector** (через `patch-package`)
- **expo-file-system** / **expo-sharing** / **expo-document-picker** — бэкап и восстановление
- **expo-constants** — версия приложения на экране «О приложении»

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
- 💰 Бюджеты на месяц по категориям: лимит, прогресс-бар, «Превышен» при перерасходе
- 🔁 Регулярные операции: автоповтор (день/неделя/месяц/год) с интервалом, датами начала и окончания
- 📊 График доход/расход за 6–12 месяцев + круговая диаграмма по категориям
- ⚡ Шаблоны частых операций — «кофе 5 Б» в один тап с главного
- #️⃣ Теги/хештеги в заметках (`#работа`) + фильтр по тегам в истории
- 🔖 Сохранённые фильтры — «Расходы на еду», «Доходы за год» одним чипом
- 🏷️ Управление тегами в настройках — переименовать/удалить во всех операциях сразу
- 🧪 Тесты — Jest + jest-expo, покрыты `utils/dates`, `utils/dateRange`, `utils/tags`
- ⚙️ CI — GitHub Actions: `lint` + `tsc --noEmit` + `test` на push/PR
- 💱 Настраиваемая валюта (Б ₽ $ € ₸ ₴ £ ¥), хардкод «Б» вычищен
- 👆 Свайп-удаление операций в истории (`ReanimatedSwipeable`)
- 🏦 Мультисчётность: несколько кошельков (наличные, карта, вклад), счёт по умолчанию, перенос операций при удалении
- 🎠 Главный экран: свайп между счетами с точками-индикаторами, фильтр по счёту в истории и статистике
- ⇄ Переводы между счетами: экран `/transfer`, учёт в балансе счёта, объединённая история с операциями, свайп-удаление и редактирование
- 🎨 Визуал: главный «баланс-первый» (крупный счёт, шаблоны — компактные pills внизу), сетка категорий в форме, единые фильтры в истории, вкладки настроек 2×2
- 🔐 Биометрическая защита при старте и возврате из фона
- 📸 Фото чеков в операциях (превью в форме)
- 📥 Импорт CSV: маппинг колонок, дедуп по хешу, дефолтные категории
- 💰 Реальный баланс счёта (initial + операции + переводы), редактирование текущего баланса в настройках счёта
- 🧾 Чек в списках: бейдж на иконке категории, тап → full-screen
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
| `npm test`                        | Jest (unit-тесты)   |
| `npm run test:watch`              | Jest в watch-режиме |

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
    recurring.tsx            # управление регулярными операциями (modal-стек)
    transfer.tsx             # создание/редактирование перевода (modal)
    settings/
      categories.tsx         # подэкран «Категории»
      accounts.tsx           # подэкран «Счета»
      tags.tsx               # подэкран «Теги»
  components/
    TransactionForm.tsx      # общая форма add/edit
    TransactionItem.tsx      # строка операции, с чекбоксом в режиме выбора
    TransferItem.tsx         # строка перевода (from → to), свайп-удаление
    HistoryStats.tsx         # статистика по категориям
    MonthlyChart.tsx         # столбчатый график доход/расход 6–12 мес.
    CategoryDonut.tsx        # круговая диаграмма (react-native-svg)
    QuickTemplates.tsx       # шаблоны на главном: тап = добавить, long-press = удалить
    SavedFilters.tsx         # чипы сохранённых фильтров в истории
    FloatingTabBar.tsx       # кастомный таб-бар
    ConfirmDialog.tsx        # модалка подтверждения
    EmptyState.tsx           # пустое состояние с иконкой, текстом и CTA
    Skeleton.tsx             # пульсирующий плейсхолдер
    Toast.tsx                # ToastProvider + useToast
    EmptyState.tsx           # пустое состояние с иконкой, текстом и CTA
    Skeleton.tsx             # пульсирующий плейсхолдер загрузки
    Toast.tsx                # ToastProvider + useToast
    Onboarding.tsx           # 3 слайда при первом запуске
    BiometricGate.tsx        # блокировка при старте/возврате
    CategoryPicker.tsx       # bottom sheet выбора категории с поиском
    settings/CategorySettings.tsx
    settings/TagSettings.tsx # список/переименование/удаление тегов
    settings/AccountSettings.tsx # список/создание/редактирование/дефолт/удаление счетов
  db/
    index.ts                 # открытие БД, схема, миграции, DB_VERSION
    transactions.ts          # CRUD операций, агрегаты, массовое удаление
    categories.ts            # CRUD категорий + сидинг
    settings.ts              # app_meta: key-value настройки
    backup.ts                # exportBackup / importBackup с валидацией
    budgets.ts               # бюджеты по категориям (month + limit_amount)
    recurring.ts             # регулярные операции + processRecurringRules
    templates.ts             # шаблоны быстрых операций
    tags.ts                  # агрегация тегов, renameTag / deleteTag
    savedFilters.ts          # сохранённые фильтры в app_meta (JSON)
    accounts.ts              # CRUD счетов, getDefaultAccount, deleteAccount с переносом
    stats.ts                 # getAppStats для экрана «О приложении»
    reset.ts                 # resetAllData с пересозданием дефолтного счёта и категорий
    transfers.ts             # переводы: add/get/update/delete, getTransferDelta, getTransfersByMonth
  theme/
    theme.ts                 # палитры (dark/light), spacing, radius, ThemeContext, useTheme
    fonts.ts                 # шрифты и типографика
  utils/
    dates.ts                 # parseLocalDate / toLocalYmd / todayYmd / advanceDate
    dateRange.ts             # monthKeyOf / buildMonthRange
    tags.ts                  # extractTags / hasTag / renameTagInNote / removeTagFromNote
  hooks/                     # use-color-scheme (остаток шаблона Expo, для web)
__tests__/
  utils/
    dates.test.ts
    dateRange.test.ts
    tags.test.ts

.github/workflows/ci.yml     # lint + tsc + test
```

## Схема данных

```sql
categories    (id, name, type, icon, color, emoji, is_default)
accounts      (id, name, icon, color, initial_balance, is_default, created_at)
transactions  (id, amount, type, category_id → categories.id,
               account_id → accounts.id, note, date, created_at)
               transfers     (id, amount, from_account_id → accounts.id,
               to_account_id → accounts.id, note, date, created_at,
               CHECK (from_account_id != to_account_id))
app_meta      (key, value)   -- служебные: seeded, theme_mode
budgets         (id, category_id → categories.id, month, limit_amount, UNIQUE(category_id, month))
recurring_rules (id, amount, type, category_id → categories.id, note,
                 account_id → accounts.id, frequency, interval, start_date, next_date,
                 end_date, is_active, created_at)
templates       (id, amount, type, category_id → categories.id,
                 account_id → accounts.id, note, sort_order, created_at)
```

- `transactions.category_id` — `NULL`, если категория удалена (`deleteCategory` обнуляет ссылки вручную в транзакции).
- `date` — локальная строка `YYYY-MM-DD`.
- `theme_mode` в `app_meta` — `"dark"` / `"light"` / `"system"` (дефолт для новых установок — `system`).
- При изменении схемы поднимается `DB_VERSION` в `src/db/index.ts` — **база пересоздаётся** (DROP + CREATE). Пока это допустимо для MVP, в roadmap — переход на `ALTER`-миграции, чтобы не терять данные.
- `currency` в `app_meta` — код валюты (`"Б"`, `"₽"`, `"$"`, …). Дефолт — `DEFAULT_CURRENCY` из `theme.ts`. `CURRENCY_OPTIONS` — список для UI в настройках.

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
- **Регулярные операции** (`src/db/recurring.ts`). Таблица `recurring_rules` с полями `frequency` (daily/weekly/monthly/yearly), `interval`, `start_date`, `next_date`, `end_date`, `is_active`. `processRecurringRules()` вызывается в `_layout.tsx` после загрузки настроек: для каждого активного правила генерирует транзакции от `next_date` до сегодня и сдвигает `next_date` через `advanceDate()`. `advanceDate` корректно обрабатывает короткие месяцы (31-е → 28/29 февраля). Защита от бесконечного цикла — `safety < 365`. Если `next_date > end_date` — правило деактивируется (`is_active = 0`). **Не запускать `processRecurringRules` в `useFocusEffect`** — только при старте приложения, иначе дубли.
- **Бюджеты** (`src/db/budgets.ts`). Таблица `budgets` с `UNIQUE (category_id, month)`, поле `limit_amount`. Бюджет задаётся в модалке редактирования категории и привязан к текущему календарному месяцу. `HistoryStats` показывает строку «Бюджет: X / Y» и красный «Превышен» при `s.total > limit`. Пороги 80%/100% для прогресс-бара.
- **Миграции БД** (`src/db/index.ts`). Пошаговые, через `migrate(db, fromVersion)` с `if (fromVersion < N)`. **Не использовать DROP при `DB_VERSION++`** — только `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS` в шагах миграции. - Текущая версия — `DB_VERSION = 9`.
- `transfers` — **отдельная таблица**, не `transactions.type = 'transfer'`. Причины: не ломает CHECK в `transactions`, не попадает в доходы/расходы/статистику/бюджеты, не ломает recurring/templates. «Все счёта» → дельта от переводов = 0.
- `transfers.amount > 0`, `from_account_id != to_account_id` — CHECK в схеме. Валидация дублируется в `addTransfer`/`updateTransfer`.
- `deleteAccount(id)` удаляет переводы, где счёт участвует (`DELETE WHERE from_account_id = id OR to_account_id = id`) — переносить некуда, from и to разные.
- `transactions.account_id` — `NULL` допустим (старые данные), но `addTransaction` всегда резолвит `getDefaultAccount()`. `deleteAccount` переносит операции/правила/шаблоны на счёт по умолчанию — единственный счёт удалить нельзя, счёт по умолчанию удалить нельзя без смены дефолта.
- `accounts.initial_balance` — в БД есть, в UI и расчётах **пока не используется** (задел на будущее).
- **`advanceDate(ymd, frequency, interval, anchorDay?)`** (`src/utils/dates.ts`). Для `monthly`/`yearly` `anchorDay` сохраняет исходное число месяца из `start_date`. `processRecurringRules` передаёт `parseLocalDate(rule.startDate).getDate()`. Без `anchorDay` 31-е «залипает» на 28/29/30 после первого короткого месяца — реальный баг, поймали тестом (`__tests__/utils/dates.test.ts`). `advanceDate` реэкспортируется из `recurring.ts` для совместимости.
- **Тесты и CI.** `jest-expo` через `preset: "jest-expo"` в `package.json`, тесты только для чистых `utils/*` — RN-компоненты не импортируются (иначе нужны `transformIgnorePatterns`). `tsconfig.json` требует `"types": ["expo/types", "jest"]` — иначе `describe`/`expect` не типизируются (наследие `expo/tsconfig.base`). CI: `npm ci → lint → tsc --noEmit → test --ci --runInBand`.
- **Валюта через `useTheme()`.** `const { colors, currency } = useTheme()`. Значение хранится в `app_meta`, ключ `currency`, читается/пишется в `_layout.tsx` вместе с `theme_mode` (`Promise.all`). Дефолт — `DEFAULT_CURRENCY = "Б"`. Константа `currency` больше **не** экспортируется из `theme.ts` — не импортировать её напрямую. `CURRENCY_OPTIONS` — единый список для пикера в настройках.
- **Свайп-удаление — `ReanimatedSwipeable`, а не `Swipeable`.** В `react-native-gesture-handler` v3 корневой `Swipeable` удалён; используем `import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable"`. Требует `GestureHandlerRootView` в корне (`_layout.tsx`) и `react-native-worklets/plugin` последним в `babel.config.js` (Reanimated 4). После правок Babel — только `npx expo start -c`. `TransactionItem` не оборачивается в `Swipeable`, если `selectable` включён (режим массового выбора) или `onDelete` не передан (главный экран).
- **Счета через `useTheme()`.** `const { currency } = useTheme()` для форматирования, а `accountId` — обычный параметр функций `db/*` (не контекст). `getDefaultAccount()` лениво создаёт «Основной», если его нет — это защита для свежих установок и после `resetAllData`. В `addTransaction`/`createRecurringRule`/`processRecurringRules` `accountId == null` → резолвится в дефолтный.
- **Главный экран — pager на `ScrollView`.** `horizontal` + `pagingEnabled` + `contentOffset` + `key={pages.length}`. При 1 счёте pager отключён (`scrollEnabled: false`), точек нет. `pageIndex` клампится внутри `load()`, **не** в `useEffect` — иначе `react-hooks/set-state-in-effect` (React Compiler). `ref` на `ScrollView` — `useRef<ComponentRef<typeof ScrollView>>` (RN 0.88: `ScrollView` — функция, класс-тип не подходит).
- **Переводы — отдельная таблица.** `src/db/transfers.ts` — CRUD + `getTransferDelta(month, accountId)` (возвращает +/− дельту для счёта, 0 для «все счёта»). На главном баланс страницы = `getMonthlyTotals().balance + getTransferDelta()`. В истории `transactions` и `transfers` сливаются в `HistoryItem[]` с discriminant `kind: "tx" | "transfer"`, ключи `tx-{id}` / `tr-{id}` для `selectedIds`. Перевод тапом открывает `/transfer?id=X` (edit), свайп — confirm-delete, long-press — режим массового выбора. Backup v7 экспортирует `transfers` и импортирует с валидацией ссылок на `accounts` (пропускает битые).
- **Главный — «balance-first».** `FlatList` с `ListHeaderComponent` (карточка баланса + заголовок «Последние операции» с «+»). `QuickTemplates` — **внизу**, под `ScrollView`-pager, компактными pills (`pillEmoji` + сумма + категория), высота ~44px. `getRecentTransactions` теперь делает `LEFT JOIN categories` → строки показывают эмодзи, название категории и заметку. Точки-индикаторы — 5×5, активная — 14×5 (`goldBright`). Форма добавления: сумма по центру, категории — сетка `31.5%` × 3 колонки. История: фильтры «Все/Расходы/Доходы/Переводы» — 4 равных чипа через `flex: 1`, **без** `ScrollView` (иначе схлопывались/перекрывались). Вкладки настроек — 2×2 через `flexBasis: "48%"`.
- `receipt_uri` — file:// URI фото чека. Миграция v8→v9 через `ALTER TABLE ... ADD COLUMN`. Пока только в форме, не в списках.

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

- [x] **Бюджеты на месяц по категориям** — лимит, прогресс-бар, алерт при превышении
- [x] **Регулярные операции** — автоповтор (зарплата, подписки), таблица `recurring_rules`
- [x] **График доход/расход за 6–12 месяцев** — линейный или столбчатый на экране «Статистика»
- [x] **Круговая диаграмма по категориям** рядом с текущими прогресс-барами
- [x] **Шаблоны частых операций** — «кофе 5 Б» в один тап с главного
- [x] **Теги/хештеги в заметках** — `#работа` в поле заметки, фильтр по тегам
- [x] **Сохранённые фильтры** — «Расходы на еду за месяц», «Доходы за год»
- [x] **Быстрое добавление с главного** — плавающая кнопка «+»

### 🚀 v1.3 — Расширенные сценарии

- [x] **Несколько кошельков/счетов** — наличные, карта, вклад; `accounts`, `transactions.account_id`
- [x] **Переводы между счетами** — отдельная таблица `transfers`, экран `/transfer`, объединённая история
- [ ] **Мультивалютность** — `currencies`, курс на дату, конвертация в базовую для статистики
- [x] **Фото чеков** — `expo-image-picker`, `expo-image`, превью в форме (в списках — TODO)
- [x] **Импорт CSV** — маппинг колонок, дедуп по хешу, категории
- [ ] **Импорт OFX** — отдельный парсер
- [x] **Биометрическая защита** — `expo-local-authentication`, блокировка при старте и резюме

### 🌐 v2.0 — Синхронизация и масштаб

- [ ] **Облачный бэкап** — Supabase/Firebase, восстановление на новом устройстве
- [ ] **Синхронизация между устройствами** — last-write-wins или CRDT
- [ ] **Семейный бюджет** — совместный доступ, роли
- [ ] **Веб-версия** — RN Web работает, довести до продакшена

### 🏗️ Техническое / инфраструктура (параллельно любой версии)

- [x] **Тесты** — Jest + jest-expo, покрыты `utils/dates` / `utils/dateRange` / `utils/tags`; RNTL и `db/*` — следующие
- [ ] **E2E** — Maestro: «добавил операцию → увидел в истории», «переключил тему → сохранилось»
- [x] **CI** — GitHub Actions: `lint`, `tsc --noEmit`, `test` на каждый push/PR
- [ ] **Sentry** — крэши и ошибки в проде
- [ ] **Миграции схемы** — `ALTER TABLE` вместо DROP при `DB_VERSION++`, чтобы не терять данные
- [ ] **Локализация** — `i18n-js` / `expo-localization`, ru/en/be
- [ ] **Accessibility** — `accessibilityLabel`, поддержка dynamic type
- [ ] **Производительность** — `FlashList` для длинной истории, скриншоты старта
- [ ] **Store-ассеты** — иконки, скриншоты, описание, privacy policy для App Store / Google Play
- [ ] **Deep links** — `watfin://add?amount=5&category=coffee` для шорткатов

## Известные шероховатости

- В светлой теме `balance` и `summaryBalance` используют `colors.goldBright` — на белом фоне может быть бледновато. Кандидат на замену на `colors.gold`.
- `src/hooks/use-color-scheme.web.ts` — остаток шаблона Expo, для SSR-гидратации. Если проект только iOS/Android — можно удалить.
- При `DB_VERSION++` база полностью пересоздаётся. Перед релизом нужно перейти на `ALTER`-миграции.
- Импорт JSON через `copyAsync` работает в Expo Go, но в development build с собственным bundle identifier поведение `DocumentPicker` может отличаться — протестировать при переходе на dev build.
- **`src/components/Toast.tsx` и `src/components/Skeleton.tsx`** — `Animated.Value` создаётся через `useState(() => new Animated.Value(...))`, а не `useRef(...).current`. Это требование правила `react-hooks/refs`. Не «оптимизировать» обратно на `useRef`.
- **`ThemeContext` + `useTheme()`** — стили только через `makeStyles(colors)` в `useMemo`. Не импортировать `colors` напрямую в компонентах (исключение — `_layout.tsx` для `contentStyle`).
- **`humanError(e, fallback)`** (`src/utils/errors.ts`) — в `console.error` полный текст, в тост — fallback. В `__DEV__` показывает детали, в проде — только fallback. Использовать везде в `catch`.
- **`useFocusEffect` из `expo-router`** — единственный способ обновления данных на фокусируемых экранах. **Не использовать `useIsFocused`** из `@react-navigation/native` (крашится с `Couldn't find a navigation object` в SDK 58). **Не использовать `useEffect` для загрузки данных** на экранах с фокусом — только `useFocusEffect`.
- **Anchor day из `start_date`, а не из UI.** Если создать правило «31-го» в феврале, `start_date` будет `2026-02-28` → anchor = 28, и правило «застрянет» на 28-м. В форме создания (`src/app/recurring.tsx`) нет отдельного поля «число месяца» — `start_date` выбирается как календарная дата. Фикс: добавить в форму поле «день месяца» и передавать `startDate` + `anchorDay` раздельно. Не баг `advanceDate`.
- **`Swipeable` удалён в gesture-handler v3.** Если в проекте где-то остался `import { Swipeable } from "react-native-gesture-handler"` — падает с `has no exported member 'Swipeable'`. Правильно — `ReanimatedSwipeable` (см. выше). На RN Web свайп не работает; там остаётся long-press → «Удалить».
- **`accounts.initial_balance` не участвует в балансе.** Поле есть, но `getMonthlyTotals` его не учитывает. Баланс = доходы − расходы за месяц, без стартового остатка. Кандидат на v1.3 (баланс счёта = initial + Σ операций).
- **Переводы не входят в статистику доход/расход.** `getMonthlyTotals`, `getCategoryStats`, `getMonthlyTotalsRange`, `getBudgetsForMonth` не учитывают `transfers` — осознанно: перевод не доход и не расход. Баланс счёта при этом учитывает (`getTransferDelta`). «Все счёта» → переводы взаимокомпенсируются, дельта 0.
- **`SavedFilters` не умеет сохранять фильтр «Переводы».** `SavedFilterType = "all" | "expense" | "income"`. На вкладке «Переводы» блок сохранённых фильтров скрыт. Если понадобится — расширить тип + миграция JSON в `app_meta`, но пока это редкий сценарий.
- **Баланс на главном** = `getAccountBalance(accountId)` из `db/transactions.ts`: `initial_balance + Σ(tx: income − expense) + Σ(transfers: in − out)`. «Все счёта» → сумма initial всех + Σ всех tx (переводы взаимокомпенсируются). `getMonthlyTotals` остаётся для доходов/расходов месяца.
- **CSV-импорт** — `utils/csv.ts` (свой парсер: BOM, `,`/`;`/`\t`, кавычки, `YYYY-MM-DD` и `DD.MM.YYYY`, `1 234,56`); `hashImport` = djb2 от `date|amount|type|note`; `INSERT OR IGNORE` на дубль → `changes === 0` → `skipped++`. Только UTF-8.
- CSV-импорт только UTF-8 (Windows-1251 не поддерживается). Строки без выбранной категории → `category_id = NULL`, разгребать через фильтр «Без категории».
- Метка `balanceLabel` на главном = «Баланс», а не «Баланс за месяц» — семантика изменилась на «остаток счёта».

## Лицензия

См. `LICENSE`.
