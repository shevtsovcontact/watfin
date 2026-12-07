# watfin

Трекер личных финансов: учёт доходов и расходов, категории с эмодзи и цветами, история по месяцам с поиском, фильтрами и массовым удалением, статистика по категориям с трендами. Мультивалютные счета с переводами и конвертацией по курсам. Тёмная и светлая тема (с авто-режимом), локальное хранение в SQLite, экспорт/импорт JSON.

> **Для будущих сессий (handoff).** Актуальное состояние — раздел «Текущее состояние»: версия схемы, что сделано по сессиям, что делать дальше. Перед стартом новой сессии прочитай его целиком — большинство «сюрпризов» здесь уже описаны.

## Текущее состояние

**Версия схемы БД:** `DB_VERSION = 14` (`src/db/index.ts`). Миграции: v12→v13 `recurring_rules.anchor_day INTEGER` (дата начала правила = anchor), v13→v14 `goals` (цели накоплений).

### Что уже работает (сводно)

**Основа:** операции (доход/расход), категории с эмодзи, темы (dark/light/system), валюта отображения, локализация дат на локальные YMD. Всё в SQLite, без сети.

**Счета и валюты:** мультисчётность, счёт по умолчанию, перенос операций при удалении, свайп между счетами на главном. Мультивалютность (`accounts.currency`), переводы с конвертацией (`transfers.to_amount`), курсы currency-api с кэшем в `app_meta`, авто-обновление. Сводный баланс в валюте отображения. Индикатор `incomplete` при пустом кэше курсов — `—` в UI, серые бары/сегменты в чартах, `≈ нет курсов` в донате.

**Бюджетный период:** настройка `budget_start_day` (1–28, дефолт 1). `utils/budgetPeriod.ts` (`getBudgetPeriodBounds`), `getBudgetStartDay()`. `getBudgetProgress` и `getBudgetsForMonth` считают `spent` по периоду `[from, to]` — с 25-го по 24-е следующего месяца, если `startDay = 25`. **История, статистика по категориям, график, годовой срез — календарные** (по best practice: сдвигается только бюджетный цикл). UI — «Настройки → Внешний вид → Начало месяца», сетка 1–28 в bottom sheet, под секцией подсказка о периоде.

**История и поиск:** группировка по датам, period-фильтр «Месяц/7 дней/Сегодня», фильтры (тип, счёт, категория, теги, сохранённые) в bottom sheet с бейджем, removable-чипы активных. Свайп-удаление (`ReanimatedSwipeable`, авто-закрытие предыдущего), long-press → массовый выбор. Глобальный поиск (`/search`, `#тег` → поиск по тегу, поиск по сумме `25/>100/<50/25-50`).

**Статистика:** dashboard — карточка баланса с дельтой, сегмент Расходы/Доходы, донат+топ-3+«Все», график 6/12 мес., категории с трендами «в среднем за 3 месяца», бюджеты. Плоский layout без `CollapsibleSection`. Годовой срез (`/yearly`).

**Цели накоплений:** таблица `goals` (v14), `db/goals.ts` (CRUD + `adjustGoal` + `getActiveGoal`). Экран `/settings/goals` (`GoalSettings.tsx`): список с прогресс-барами, модалки создания/редактирования (иконка, цвет, дедлайн), bottom sheet пополнения/снятия. На главном (только страница «Все счёта») — карточка **активной** цели (первая незавершённая): название, дедлайн («сегодня»/«завтра»/«N дн.»/«просрочено»), прогресс, кнопка `+` → модалка пополнения. Достигла 100% — `is_completed = 1`, `getActiveGoal` переходит к следующей. Цели входят в JSON-бэкап и `resetAllData`.

**Регулярные и шаблоны:** `recurring_rules` с `anchor_day`, `processRecurringRules` на старте, «По расписанию» на главном. Форма: сумма по центру, `CategoryPicker`, дата = anchor (`minimumDate = new Date()`). Шаблоны (`templates`), счёт привязан, `QuickAddSheet` с быстрыми суммами (5/10/25/50/100) и тапом по категории.

**Форма операции:** сумма по центру, `CategoryPicker` (bottom sheet с поиском), валюта счёта, чек 46×46 в строке даты (full-screen в списках), быстрая дата «Сегодня/Вчера/Другая», кнопка «Сохранить» над таб-баром. Дублирование операции (иконка в `edit/[id].tsx`).

**Данные и защита:** экспорт/импорт JSON (с `accounts` и `transfers`), CSV-экспорт с переводами, CSV-импорт с дедупом, OFX-импорт. Биометрия (`BiometricGate`), онбординг, «О приложении» + сброс. Баланс на главном **скрыт по умолчанию** (глазик, не персистится).

**Архитектура:** `db/connection.ts` (нет require-циклов), `useFocusEffect` для загрузки, `makeStyles(colors)` в `useMemo`, `tryConvertValue` + `incomplete` во всех агрегатах, `utils/refreshBus` для event-driven обновления статистики.

**UI-полировка:** тосты — свайп вверх для закрытия (`PanResponder`), длительность 2 сек. Карточка баланса на главном — тап на любую точку тогглит скрытие (глазик — просто индикатор, не кнопка). Модалки-шиты снизу — `statusBarTranslucent` + `navigationBarTranslucent` (прижаты к краю экрана на Android).

**Тесты и CI:** Jest + jest-expo (`utils/*`), GitHub Actions (lint + tsc + test).

### Следующие шаги (в порядке приоритета)

1. `[x]` **Утилита «Починить anchor»** — bottom sheet с сеткой 1–31 в `recurring.tsx`, `setAnchorDay` в `db/recurring.ts`, бейдж «anchor ?» у правил без `anchor_day`. Сделано.
2. `[ ]` **`transfers.amount` vs `to_amount` в CSV** — при `to_amount = NULL` (переводы до v11) сейчас `COALESCE(to_amount, amount)`. Проверить на реальных данных.
3. `[ ]` **Свайп между месяцами в `HistoryStats`** — технически возможно (в истории нельзя из-за `ReanimatedSwipeable`), но пока покрыто period-фильтром. Делать, если пользователи попросят.
4. `[ ]` **Инфраструктура перед сторами** — Sentry, E2E Maestro, i18n (ru/en/be), accessibility (`accessibilityLabel` + dynamic type), store-ассеты, deep links `watfin://add?...` после dev build.
5. `[ ]` **Исторические курсы на дату** — сейчас конвертация по текущему курсу. Нужны снимки `rates_cache` по дням, `convert(amount, from, to, ratesOn(date))`. Самое сложное из оставшегося.

### Перед стартом новой сессии

```bash
npm install                      # patch-package для emoji-selector
npx expo start -c                # -c обязателен после правок навигации/миграций
npx tsc --noEmit && npm run lint && npm test
```

## Стек

- **Expo SDK 58** · **React Native 0.88** · **React 19**
- **expo-router** — файловая навигация, кастомный floating tab bar
- **expo-sqlite** — локальная БД (WAL, версионирование через `PRAGMA user_version`)
- **@fawazahmed0/currency-api** — официальные курсы без ключа и лимитов (jsdelivr / pages.dev)
- **TypeScript**, шрифты **Unbounded** + **Manrope**
- **@react-native-community/datetimepicker**, **react-native-emoji-selector** (через `patch-package`)
- **expo-file-system** / **expo-sharing** / **expo-document-picker** — бэкап и восстановление
- **expo-constants** — версия приложения на экране «О приложении»

## Возможности

- ➕ Добавление операций: расход/доход, сумма с копейками, категория, дата, заметка
- 🏠 Главный экран: реальный баланс счёта, доход/расход за месяц, последние операции, «По расписанию», skeleton-загрузка
- 📜 История: группировка по датам, переключение месяца, кнопка «вернуться к текущему», поиск по заметке и категории, фильтры по типу/категории/тегам
- ✏️ Редактирование операций (тап), массовое удаление (long-press → режим выбора → «Удалить N»), свайп-удаление (`ReanimatedSwipeable`)
- 📊 Статистика за месяц: dashboard с графиком 6–12 мес., донат, разбивка по категориям с прогресс-барами, **тренды «в среднем за 3 месяца»** и бюджеты
- 🏷️ Категории: дефолтный набор, добавление/редактирование с эмодзи и цветом, удаление, `CategoryPicker` с поиском
- 💰 Бюджеты на месяц по категориям: лимит, прогресс-бар, «Превышен» при перерасходе
- 🔁 Регулярные операции: автоповтор (день/неделя/месяц/год) с интервалом, датами начала/окончания, правилами по счетам
- ⚡ Шаблоны частых операций — «кофе 5 Б» в один тап с главного
- #️⃣ Теги/хештеги в заметках (`#работа`) + фильтр по тегам + управление тегами (переименование/удаление во всех операциях)
- 🔖 Сохранённые фильтры — «Расходы на еду», «Доходы за год», «Переводы» одним чипом
- 🔍 Глобальный поиск по всей истории (заметка/категория/счёт)
- 🔍 Поиск по сумме: `25`, `>100`, `<50`, `25-50`
- 📅 Годовой срез статистики + группировка операций по дням
- 🎛 Фильтры в bottom sheet с бейджем активных
- 🎯 Цели накоплений: прогресс, дедлайн, пополнение/снятие, карточка активной цели на главном
- 📅 Бюджетный период с дня зарплаты (`budget_start_day` 1–28), не только календарный месяц
- 👆 Тосты закрываются свайпом вверх, длительность 2 сек
- 🖱 Тап на карточку баланса — скрыть/показать, глазик — индикатор
- ⚡ Быстрое добавление с главного (сумма + тап по категории)
- 📋 Дублирование операции (копия на сегодня)
- 📅 Быстрая дата в форме: Сегодня / Вчера / Другое
- 📅 Period-фильтр в истории: Месяц / 7 дней / Сегодня
- 🔍 Тап на `#тег` в заметке → глобальный поиск
- 💱 Индикатор неполной конвертации («≈» / «—») при пустых курсах
- 🎛 Фильтры истории в bottom sheet с бейджем активных
- 🏦 Мультисчётность: несколько кошельков, счёт по умолчанию, перенос операций при удалении, свайп между счетами на главном
- 💱 Мультивалютные счета и переводы с конвертацией, сводный баланс в валюте отображения, курсы currency-api с кэшем и авто-обновлением
- 📥 Импорт CSV (маппинг колонок, дедуп по хешу) и OFX
- 🧾 Чек в списках: бейдж на иконке категории, тап → full-screen
- 🔐 Биометрическая защита при старте и возврате из фона
- 📸 Фото чеков в операциях (превью в форме)
- 💾 Экспорт/импорт JSON — бэкап всех данных одним файлом
- 🌗 Тема: тёмная / светлая / системная
- 🔔 Тосты вместо `Alert` и `console.error`; пустые состояния с CTA
- 🧪 Тесты — Jest + jest-expo (`utils/dates`, `utils/dateRange`, `utils/tags`); CI — GitHub Actions: `lint` + `tsc --noEmit` + `test`
- 💾 Всё локально — без аккаунтов

## Запуск

```bash
npm install          # postinstall применит patch-package для react-native-emoji-selector
npx expo start -c    # -c обязателен после правок навигации/темы
```

Затем:

```bash
npm run ios          # или npm run android / npm run web
```

На телефоне: Expo Go (сканировать QR из терминала) — для быстрой проверки; автономная сборка — `npx expo prebuild -p android` + `npx expo run:android --device` или `eas build -p android --profile preview`.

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
      index.tsx              # Главное — баланс, «По расписанию», последние операции
      history.tsx            # История: операции + статистика, месяц, поиск, фильтры, выбор
      add.tsx                # Добавление операции
      settings.tsx           # Настройки (menu-style)
    edit/[id].tsx            # Редактирование операции (modal)
    recurring.tsx            # Управление регулярными операциями (modal-стек)
    transfer.tsx             # Создание/редактирование перевода (modal)
    settings/
      categories.tsx         # Подэкран «Категории»
      accounts.tsx           # Подэкран «Счета»
      tags.tsx               # Подэкран «Теги»
      goals.tsx              # Подэкран «Цели»
      import-csv.tsx         # Импорт CSV
  components/
    TransactionForm.tsx      # Общая форма add/edit
    TransactionItem.tsx      # Строка операции, чекбокс в режиме выбора
    TransferItem.tsx         # Строка перевода (from → to), свайп-удаление
    TransferModal.tsx        # Перевод из настроек счетов, предпросмотр конвертации
    HistoryStats.tsx         # Статистика: категории, тренды, бюджеты
    MonthlyChart.tsx         # Столбчатый график доход/расход 6–12 мес.
    CategoryDonut.tsx        # Круговая диаграмма (react-native-svg)
    QuickTemplates.tsx       # Шаблоны на главном: тап = добавить, long-press = удалить
    SavedFilters.tsx         # Чипы сохранённых фильтров в истории
    FloatingTabBar.tsx       # Кастомный таб-бар
    ConfirmDialog.tsx        # Модалка подтверждения
    EmptyState.tsx           # Пустое состояние с CTA
    Skeleton.tsx             # Пульсирующий плейсхолдер
    Toast.tsx                # ToastProvider + useToast
    Onboarding.tsx           # 3 слайда при первом запуске
    BiometricGate.tsx        # Блокировка при старте/возврате
    CategoryPicker.tsx       # Bottom sheet выбора категории с поиском
    QuickAddSheet.tsx        # Быстрое добавление с главного (сумма + категории)
    BottomSheet.tsx          # (опционально) переиспользуемый шит — если используешь
    settings/CategorySettings.tsx
    settings/TagSettings.tsx
    settings/AccountSettings.tsx  # Счета, валюта счёта, TransferModal
    settings/GoalSettings.tsx # Цели: список, create/edit, пополнение/снятие
  db/
    connection.ts            # Единственное соединение, ленивый getDb(), registerInitializer
    index.ts                 # Схема, миграции, DB_VERSION, реэкспорт getDb
    transactions.ts          # CRUD операций, агрегаты, getCategoryAverages, getAccountBalance
    categories.ts            # CRUD категорий + сидинг
    settings.ts              # app_meta: key-value настройки
    rates.ts                 # Кэш курсов в app_meta («BYN за единицу»), refresh/getRatesOrRefresh/IfStale
    convert.ts               # convertValue / getRatesOrNull — конвертация сумм по кэшу курсов
    balance.ts               # getBalanceSummary, getMonthTotalsConverted (свод в валюте отображения)
    backup.ts                # exportBackup / importBackup с валидацией
    budgets.ts               # Бюджеты по категориям (month + limit_amount)
    recurring.ts             # Регулярные операции + processRecurringRules + getUpcomingRules
    templates.ts             # Шаблоны быстрых операций
    tags.ts                  # Агрегация тегов, renameTag / deleteTag
    savedFilters.ts          # Сохранённые фильтры в app_meta (JSON)
    accounts.ts              # CRUD счетов, getDefaultAccount, deleteAccount с переносом
    stats.ts                 # getAppStats для экрана «О приложении»
    reset.ts                 # resetAllData с пересозданием дефолтов
    transfers.ts             # Переводы с конвертацией (amount + to_amount)
    goals.ts               # CRUD целей, adjustGoal, getActiveGoal
    importCsv.ts             # Импорт CSV
  utils/
    currencies.ts            # CURRENCIES, CurrencyCode, convert(), formatAmount(), symbolFor(), codeForSymbol()
    dates.ts                 # parseLocalDate / toLocalYmd / todayYmd / advanceDate
    dateRange.ts             # monthKeyOf / buildMonthRange
    tags.ts                  # extractTags / hasTag / renameTagInNote / removeTagFromNote
    csv.ts                   # CSV-парсер: BOM, разделители, кавычки, форматы дат и чисел
    errors.ts                # humanError(e, fallback)
    refreshBus.ts            # emitRefreshStats / onRefreshStats — событие «данные изменились»
    budgetPeriod.ts          # getBudgetPeriodBounds / formatBudgetPeriod / isInBudgetPeriod
  hooks/                     # use-color-scheme (остаток шаблона Expo, для web)
__tests__/utils/             # dates.test.ts, dateRange.test.ts, tags.test.ts
.github/workflows/ci.yml     # lint + tsc + test
```

## Схема данных

```sql
categories       (id, name, type, icon, color, emoji, is_default)
accounts         (id, name, icon, color, initial_balance, currency, is_default, created_at)
transactions     (id, amount, type, category_id → categories.id,
                  account_id → accounts.id, note, date, receipt_uri,
                  currency, import_hash, created_at)
transfers        (id, amount, from_account_id → accounts.id,
                  to_account_id → accounts.id, note, date, to_amount, created_at,
                  CHECK (from_account_id != to_account_id))
app_meta         (key, value)   -- seeded, theme_mode, currency, rates_cache, ...
budgets          (id, category_id → categories.id, month, limit_amount, UNIQUE(category_id, month))
recurring_rules  (id, amount, type, category_id → categories.id, note,
                  account_id → accounts.id, frequency, interval, start_date, next_date,
                  end_date, is_active, created_at)
templates        (id, amount, type, category_id → categories.id,
                  account_id → accounts.id, note, sort_order, created_at)
goals            (id, name, target_amount, saved_amount, currency,
                  icon, color, deadline, is_completed, created_at)
```

- `transactions.category_id` — `NULL`, если категория удалена (`deleteCategory` обнуляет ссылки вручную в транзакции).
- `date` — локальная строка `YYYY-MM-DD`.
- `theme_mode` в `app_meta` — `"dark"` / `"light"` / `"system"` (дефолт — `system`).
- `currency` в `app_meta` — **код** валюты отображения (`"BYN"`, `"USD"`, …). Список — `CURRENCIES` из `utils/currencies.ts`.
- `accounts.currency` — валюта счёта; после первой операции **не меняется**.
- `transactions.currency` — всегда равна валюте счёта; `NULL` только у записей до миграции v11.
- `transfers.to_amount` — сумма зачисления в валюте получателя; `NULL` у переводов до v11 (оба счёта тогда были в BYN).
- `rates_cache` в `app_meta` — JSON `{ rates, date, fetchedAt }`; `rates` — «BYN за единицу валюты» (usd ≈ 3.03), ключи в нижнем регистре.
- `goals.currency` — фиксируется при создании (валюта отображения на тот момент). Не конвертируется при смене `currency` — прогресс в исходной валюте.
- `goals.is_completed` — 1, если `saved_amount >= target_amount`. Сбрасывается в 0 при снятии ниже цели (`adjustGoal` пересчитывает).
- `app_meta: budget_start_day` — «1»–«28», дефолт «1». Влияет только на бюджеты, не на историю/график.
- Изменение схемы → `DB_VERSION++` в `src/db/index.ts`; миграции пошаговые через `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS`.

## Ключевые архитектурные решения

**Тема и стили.** В компонентах:

```tsx
const { colors } = useTheme();
const styles = useMemo(() => makeStyles(colors), [colors]);
```

Стили — в `makeStyles(colors)` ниже компонента. Не импортировать `colors` напрямую (исключение — `_layout.tsx` для `contentStyle`). `ThemeMode = "dark" | "light" | "system"`, в контексте есть `resolvedMode`.

**Обновление данных — `useFocusEffect` из expo-router.** Не использовать `useEffect` для загрузки на фокусируемых экранах и **не использовать `useIsFocused`** из `@react-navigation/native` — крашится с `Couldn't find a navigation object` в SDK 58.

**Форма add/edit — один компонент** `TransactionForm`. Сброс после сохранения — через `key={formKey}`. Категории перечитываются через `focusTrigger`.

**`FloatingTabBar`** получает `emitter` + `navigateToTab` (контракт expo-router SDK 58), а **не** `navigation` из `BottomTabBarProps`.

**Даты** — только локальные хелперы `parseLocalDate` / `toLocalYmd`. **Не использовать `toISOString()`** — даёт UTC-сдвиг около полуночи.

**Линт.** `react-hooks/set-state-in-effect` и `react-hooks/refs` включены глобально. Исключения: `src/hooks/use-color-scheme.web.ts`; `Animated.Value` — через `useState(() => new Animated.Value(...))`, не `useRef(...).current` (см. `Toast.tsx`, `Skeleton.tsx` — не «оптимизировать» обратно). `patch-package` обязателен в `devDependencies` — иначе падает `postinstall`. `expoConfig` в `eslint.config.js` разворачивается через `...expoConfig`.

**Ошибки** — в `console.error` полный текст, в тост через `humanError(e, fallback)`: в `__DEV__` с деталями, в проде — только fallback.

**Импорт JSON** — `DocumentPicker.getDocumentAsync({ copyToCacheDirectory: false })` + ручное копирование `content://` через `FileSystem.copyAsync` в `documentDirectory` (обход ограничения Expo Go на чтение `file://` из кэша пикера).

**Регулярные операции** (`src/db/recurring.ts`). `processRecurringRules()` — только в `_layout.tsx` при старте, не в `useFocusEffect`. Генерирует транзакции от `next_date` до сегодня, сдвигает через `advanceDate(next, freq, interval, anchorDay)`, где `anchorDay = rule.anchorDay ?? parseYmd(startDate).getDate()`. `safety < 365` от бесконечного цикла. `next > end_date` → деактивация.

**`advanceDate(ymd, frequency, interval, anchorDay?)`.** Для `monthly`/`yearly` `anchorDay` сохраняет исходное число месяца из `start_date`; `processRecurringRules` передаёт `parseLocalDate(rule.startDate).getDate()`. Без `anchorDay` 31-е «залипает» на 28/29/30 после первого короткого месяца (реальный баг, пойман тестом). Реэкспортируется из `recurring.ts`.

**Бюджеты** (`src/db/budgets.ts`). `UNIQUE (category_id, month)`. Бюджет задаётся в модалке редактирования категории, привязан к календарному месяцу. `HistoryStats`: «Бюджет: X / Y», красный «Превышен» при превышении, пороги 80%/100% для прогресс-бара.

**Миграции БД** (`src/db/index.ts`). ... Текущая версия — `DB_VERSION = 12` (anchor_day).

**Подключение к БД — `src/db/connection.ts`.** Единственное соединение + ленивый `getDb()`. `index.ts` регистрирует инициализатор и реэкспортирует `getDb`. Остальные модули импортируют из `./connection`. Новых require-циклов не заводить.

**Валюта отображения через `useTheme()`.** Хранится **код** (`"BYN"`, `"USD"`) в `app_meta`, ключ `currency`, читается/пишется в `_layout.tsx` вместе с `theme_mode` (`Promise.all`). Дефолт — `DEFAULT_CURRENCY = "BYN"`. Символ — `symbolFor(code)`; не хранить и не передавать символы как идентификаторы.

**Валюта операции всегда = валюте счёта.** Не параметр формы: `addTransaction`/`updateTransaction` читают `accounts.currency` по итоговому `account_id`. Это же «самопочинивает» старые записи с `NULL` при первом редактировании.

**Курсы — формат «BYN за единицу валюты».** `refreshRates` инвертирует ответ currency-api (usd ≈ 0.329 → в кэш пишется usd ≈ 3.03) **один раз при записи**. `convert(amount, from, to, rates) = amount * rates[from] / rates[to]`, ключи в нижнем регистре. Второй потребитель сырого формата API — инвертировать у него нельзя, хранить два формата тоже нельзя.

**Переводы — две суммы.** `amount` — в валюте отправителя, `to_amount` — в валюте получателя. Читающая сторона берёт свою: `getAccountBalance` — `COALESCE(to_amount, amount)` для входящих; `getTransferDelta` удалён (не использовался, содержал баг смешивания валют). `getAccountBalance` использует `COALESCE(to_amount, amount)`. Перевод между разными валютами при незагруженных курсах **отклоняется** — лучше отказать, чем записать мусорную сумму.

**`transfers` — отдельная таблица**, не `transactions.type = 'transfer'`: не ломает CHECK в `transactions`, не попадает в доходы/расходы/статистику/бюджеты, не ломает recurring/templates. «Все счёта» → дельта от переводов = 0. Валидации `amount > 0` и `from != to` — CHECK в схеме + дублируются в `addTransfer`/`updateTransfer`. `deleteAccount` удаляет переводы, где счёт участвует (переносить некуда — from и to разные).

**Счета через параметры, не контекст.** `accountId` — обычный параметр функций `db/*`. `getDefaultAccount()` лениво создаёт «Основной» — защита для свежих установок и после `resetAllData`. В `addTransaction`/`createRecurringRule`/`processRecurringRules` `accountId == null` → дефолтный. `transactions.account_id` — `NULL` допустим (старые данные), но `addTransaction` всегда резолвит дефолт. `deleteAccount` переносит операции/правила/шаблоны на дефолт; единственный счёт и счёт по умолчанию удалить нельзя.

**Главный экран — pager на `ScrollView`.** `horizontal` + `pagingEnabled` + `contentOffset` + `key={pages.length}`. При 1 счёте pager отключён. `pageIndex` клампится внутри `load()`, **не** в `useEffect` (иначе `react-hooks/set-state-in-effect`). `ref` — `useRef<ComponentRef<typeof ScrollView>>`.

**Переводы в истории.** `transactions` и `transfers` сливаются в `HistoryItem[]` с discriminant `kind: "tx" | "transfer"`, ключи `tx-{id}` / `tr-{id}` для `selectedIds`. Тап — `/transfer?id=X`, свайп — confirm-delete, long-press — массовый выбор. Backup экспортирует `transfers` и импортирует с валидацией ссылок на `accounts` (битые пропускает); при импорте `to_amount` заполнить конвертацией или `NULL`.

**Главный — «balance-first».** `FlatList` с `ListHeaderComponent` (карточка баланса + «По расписанию» + заголовок «Последние операции» с «+»). `QuickTemplates` — внизу, под pager, pills высотой ~44px. Точки-индикаторы — 5×5, активная — 14×5 (`goldBright`). История: фильтры «Все/Расходы/Доходы/Переводы» — 4 равных чипа через `flex: 1`, без `ScrollView`. Вкладки настроек — 2×2 через `flexBasis: "48%"`.

**Свайп-удаление — `ReanimatedSwipeable`**, не `Swipeable` (в gesture-handler v3 корневой `Swipeable` удалён). Требует `GestureHandlerRootView` в корне и `react-native-worklets/plugin` последним в `babel.config.js` (Reanimated 4). После правок Babel — только `npx expo start -c`. `TransactionItem` не оборачивается в `Swipeable` при `selectable` или отсутствии `onDelete`.

**Тесты и CI.** `jest-expo` через `preset`, тесты только для чистых `utils/*` — RN-компоненты не импортируются. `tsconfig.json` требует `"types": ["expo/types", "jest"]`. CI: `npm ci → lint → tsc --noEmit → test --ci --runInBand`.

- **`Date.now()` / `new Date()` в рендере.** `fmtDayHeader` (index.tsx) и `lastBackupLabel` (settings.tsx) — точечные `// eslint-disable-next-line react-hooks/purity`. Значения зависят от «сейчас», но не от пропсов/состояния — это оправданное исключение.

- **Свайп месяцев в истории — намеренно не сделано.** Конфликт с `ReanimatedSwipeable` на строках. Если понадобится — только кнопки-стрелки, не жест.

- **`MonthlyChart` v2 FlashList.** В FlashList v2 нет `estimatedItemSize` — Metro/TS ругается, если оставить. Не «возвращать обратно».

- **Бюджетный период ≠ календарный месяц.** `budget_start_day` из `app_meta` (1–28). `getBudgetPeriodBounds('YYYY-MM', startDay)` возвращает `{ from, to }` — например, `'2026-12'` при `startDay=25` → `25 ноя — 24 дек`. **Применяется только в `getBudgetsForMonth` / `getBudgetProgress`** (расход бюджета). `getTransactionsByMonth`, `getCategoryStats`, `getMonthlyTotalsRange`, `getCategoryAverages`, графики — **всегда календарные**. Это осознанное разделение по best practice (MoneyWiz, Outlay): кастомный цикл — у бюджетов, отчёты — календарные, чтобы графики и «декабрь» в статистике не расходились с бюджетом.

- **Цели накоплений.** Отдельная таблица `goals`, не связана с `transactions`. `saved_amount` меняется вручную через `adjustGoal(id, delta)`. `is_completed` — производное от `saved_amount >= target_amount`, пересчитывается при каждом изменении. Валюта фиксируется при создании (`currency` на момент `addGoal`) и **не** конвертируется при смене валюты отображения — прогресс показывается в исходной валюте через `symbolFor(goal.currency)`. На главном — только активная цель (`getActiveGoal`: первая незавершённая по `created_at`), **только на странице «Все счёта»**, на конкретных счетах карточки нет.

## Roadmap

Приоритеты: 🎯 — ценность при малых усилиях, 💡 — полезные фичи, 🚀 — расширенные сценарии, 🌐 — масштаб, 🏗️ — инфраструктура.

### ✅ v1.1 — Стабильность и полировка (готово)

- [x] Экспорт/импорт JSON
- [x] Авто-тема по системе с ручным override
- [x] Кнопка «вернуться к текущему» месяцу в истории
- [x] Фильтр по категориям в истории
- [x] Тосты вместо `console.error` и `Alert`
- [x] Пустые состояния с CTA
- [x] Skeleton-загрузка
- [x] Массовое удаление операций

### 💡 v1.2 — Полезные функции (готово)

- [x] Бюджеты на месяц по категориям
- [x] Регулярные операции (`recurring_rules`)
- [x] График доход/расход за 6–12 месяцев
- [x] Круговая диаграмма по категориям
- [x] Шаблоны частых операций
- [x] Теги/хештеги + фильтр по тегам
- [x] Сохранённые фильтры
- [x] Быстрое добавление с главного

### 🚀 v1.3 — Расширенные сценарии (готово)

- [x] Несколько кошельков/счетов
- [x] Переводы между счетами (отдельная таблица, объединённая история)
- [x] Мультивалютность + конвертация. Осталось: исторические курсы «на дату» (сейчас — только текущие)
- [x] **Фото чеков** — `expo-image-picker`, `expo-image`, превью в форме, бейдж в списках, full-screen просмотр
- [x] Импорт CSV
- [x] Импорт OFX
- [x] Биометрическая защита

### 🌐 v2.0 — Синхронизация и масштаб

- [ ] Облачный бэкап — Supabase/Firebase, восстановление на новом устройстве
- [ ] Синхронизация между устройствами — last-write-wins или CRDT
- [ ] Семейный бюджет — совместный доступ, роли
- [ ] Веб-версия — RN Web работает, довести до продакшена

### 🏗️ Техническое / инфраструктура (параллельно любой версии)

- [x] Тесты — Jest + jest-expo, `utils/*`; RNTL и `db/*` — следующие
- [x] CI — GitHub Actions: `lint`, `tsc --noEmit`, `test`
- [ ] E2E — Maestro: «добавил операцию → увидел в истории», «переключил тему → сохранилось»
- [ ] Sentry — крэши и ошибки в проде
- [ ] Локализация — `i18n-js` / `expo-localization`, ru/en/be
- [ ] Accessibility — `accessibilityLabel`, поддержка dynamic type
- [x] **Производительность** — `FlashList` в истории; скриншоты старта — TODO
- [ ] Store-ассеты — иконки, скриншоты, описание, privacy policy
- [ ] Deep links — `watfin://add?amount=5&category=coffee` для шорткатов (после первого dev build)

## Известные шероховатости

- **Правило по биндам (реальный баг).** Значения, зашитые в SQL-строку литералом, не дублировать в `params` — Expo SQLite привязывает параметры по порядку плейсхолдеров, лишний бинд сдвигает все остальные. Симптом был: `IN ('expense', '2026-09', '2026-10')` вместо `IN ('2026-09','2026-10','2026-11')` — тренды занижались вдвое-втрое.
- **Старые переводы** (до v11) имеют `to_amount = NULL`; `COALESCE` страхует (оба счёта тогда были в BYN). Импорт бэкапов старых версий восстанавливает `to_amount`/`currency` как `NULL` — корректно только для записей до v11. Старые операции получают валюту при первом редактировании.
- **Ловушка с `DB_VERSION`.** Если версию поднять **после** успешного запуска — блок миграции не выполнится (`user_version` уже равен новой). Лечится повторным `+1` и переименованием `if (fromVersion < N)`. Поэтому сейчас `11`, а не `10`.
- **Переводы между валютами при пустом кэше курсов невозможны** (осознанно) — при первом запуске без сети нужен «Обновить курсы» после появления сети.
- **Переводы не входят в статистику доход/расход** (`getMonthlyTotals`, `getCategoryStats`, `getMonthlyTotalsRange`, `getBudgetsForMonth`) — осознанно: перевод не доход и не расход. Баланс счёта при этом учитывает. «Все счёта» → переводы взаимокомпенсируются.
- **Тренды по категориям — только для расходов.** Осознанно: у доходов семантика роста/снижения обратная (+38% к среднему — хорошо, а не плохо), цвета пришлось бы инвертировать. Расширение — по запросу.
- **Импорт JSON** через `copyAsync` работает в Expo Go; в development build поведение `DocumentPicker` может отличаться — протестировать при переходе на dev build.
- **CSV-импорт** только UTF-8 (Windows-1251 не поддерживается). Парсер (`utils/csv.ts`): BOM, `,`/`;`/`\t`, кавычки, `YYYY-MM-DD` и `DD.MM.YYYY`, `1 234,56`. Дедуп: `hashImport` = djb2 от `date|amount|type|note`, `INSERT OR IGNORE` → `skipped++`. Строки без категории → `category_id = NULL`, разгребать фильтром «Без категории».
- **Anchor day = `start_date`.** Пользователь должен выбрать правильное число в `DateTimePicker` (минимум — сегодня). Существующие правила с `anchor_day = NULL` продолжат залипать на «сглаженном» числе — лечится редактированием правила.
- **`Swipeable` удалён в gesture-handler v3** — остатки `import { Swipeable } from "react-native-gesture-handler"` падают. Правильно — `ReanimatedSwipeable`. На RN Web свайп не работает; там long-press → «Удалить».
- В светлой теме `balance`/`summaryBalance` используют `colors.goldBright` — на белом фоне бледновато. Кандидат на замену на `colors.gold`.
- `src/hooks/use-color-scheme.web.ts` — остаток шаблона Expo (SSR-гидратация); для iOS/Android-only можно удалить.
- Метка `balanceLabel` на главном — «Баланс», а не «Баланс за месяц»: семантика изменилась на «остаток счёта».
- **`tryConvertValue` vs `convertValue`.** `getMonthlyTotals`, `getCategoryStats`, `getMonthlyTotalsRange`, `getCategoryAverages` — на `tryConvertValue`, флаг `incomplete`. `balance.ts` (`getBalanceSummary`, `getMonthTotalsConverted`) уже имел `incomplete` до этого — не трогаем. `convertValue` остался только в старых местах `HistoryStats` (тренды частично) — при следующем касании перевести.
- **Period-фильтр «7 дней / Сегодня»** в истории: `getTransactionsByRange` и `getTransfersByRange` — отдельные запросы, не через `getTransactionsByMonth`. При добавлении новых полей в `transactions` (например, тегов отдельной колонкой) — обновлять оба метода.
- **Бюджеты vs история при `budget_start_day > 1`.** В «Статистике» блок «Бюджеты» показывает `spent` за период (например, 25 ноя – 24 дек), а разбивка «По категориям» и «Динамка» — за календарный декабрь. Числа могут не совпасть (например, крупная трата 20 декабря попадёт в календарный декабрь, но не в бюджет «декабрь 25.11–24.12»). Это осознанно, но требует объяснения в UI — в настройках под «Начало месяца» есть подсказка.
- **`goals` не входят в `getAppStats`.** Счётчик на «О приложении» показывает только `transactions`. Если нужно — добавить поле `goals: number` в `AppStats` (одна строка в `stats.ts` + `stats.transactions`, `stats.categories` и т.д. в UI).

## Лицензия

См. `LICENSE`.
