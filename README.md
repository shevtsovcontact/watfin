# watfin

Трекер личных финансов: учёт доходов и расходов, категории с эмодзи и цветами, история по месяцам с поиском, фильтрами и массовым удалением, статистика по категориям с трендами. Мультивалютные счета с переводами и конвертацией по курсам. Тёмная и светлая тема (с авто-режимом), локальное хранение в SQLite, экспорт/импорт JSON.

> **Для будущих сессий (handoff).** Актуальное состояние — раздел «Текущее состояние»: версия схемы, что сделано по сессиям, что делать дальше. Перед стартом новой сессии прочитай его целиком — большинство «сюрпризов» здесь уже описаны.

## Текущее состояние

**Версия схемы БД:** `DB_VERSION = 12` (`src/db/index.ts`). Миграция v11→v12: `recurring_rules.anchor_day INTEGER`. В UI поле не показывается — дата начала правила **и есть** anchor (`processRecurringRules` берёт `rule.anchorDay ?? parseYmd(rule.startDate).getDate()`).

### Сессия 2026-12-06 (часть 6 — точность, быстрый ввод, UX)

- 🎛 **Фильтры истории в bottom sheet.** Кнопка ⚙️ с бейджем активных рядом с типами. Активные фильтры — removable-чипы под типами. `SavedFilters`, категории, теги, счета — всё внутри шита. Свайп: при открытии нового закрывается предыдущий (`onSwipeOpen` + `openSwipeRef`). Красный фон удаления убран (`swipeWrap` с `overflow: hidden`, без `borderColor: transparent`).
- ⚡ **FlashList** в истории (v2, без `estimatedItemSize`).
- 🔍 **Глобальный поиск** — `searchTransactions`, `/search`, лупа в шапке истории. Дебаунс 200мс, `loading` производный. Поиск по сумме: `parseAmountQuery` + `searchTransactionsByAmount` — `25`, `>100`, `<50`, `25-50`.
- 📅 **Годовой срез** — `/yearly`, иконка календаря в шапке карточки баланса `HistoryStats`.
- 📆 **Группировка последних по дням** на главном — `groupByDate` + `fmtDayHeader`, «Сегодня/Вчера/дата».
- 🗂 **Статистика — плоский layout.** `CollapsibleSection` удалён. Порядок: Баланс → Сегмент → Структура (донат 130 + топ-3 + «Все →») → График → По категориям → Бюджеты. `CategoryDonut` принимает `compact` и `hideTitle`. Дельта к прошлому месяцу в карточке баланса.
- 💱 **`tryConvertValue`** в `db/convert.ts` возвращает `null` при пустых курсах. `getMonthlyTotals` → `incomplete: boolean`, `CategoryStat.incomplete`, `MonthlyTotal.incomplete`, `CategoryAvg.incomplete`. В `HistoryStats`: `—` вместо баланса/доход/расход при `totalsIncomplete`, бейдж «≈ нет курсов» в донате, «≈» в заголовке графика, «Средние неполные» в трендах, `≈` перед суммой категории.
- 🎨 **UX формы операции:** сумма по центру, `CategoryPicker` (bottom sheet с поиском), чек — компактная иконка 46×46 в строке даты, кнопка «Сохранить» прижата над таб-баром (`saveBottomOffset`), footer с непрозрачным фоном. Быстрая дата: чипы «Сегодня / Вчера / Другая» (третья открывает `DateTimePicker`).
- ⚡ **`QuickAddSheet`** — тап «+» рядом с «Последними операциями» → bottom sheet: сумма + горизонтальный ряд категорий. Тап по категории = сохранение в 1 тап. «Полная форма» → `/add`. Счёт из `pages[safeIndex].accountId`.
- 📋 **Дублирование операции** — иконка копирования в шапке `edit/[id].tsx`, копия с `date = todayYmd()`, `receipt_uri = null`.
- 🔁 **Anchor day = start_date.** Поле «День списания» убрано из формы recurring. `minimumDate = new Date()` в `DateTimePicker`. Чтобы правило «31-го», надо выбрать 31-е.
- 🎨 **Редизайн формы recurring** — сумма по центру с валютой счёта, `CategoryPicker`, частоты 4 равными кнопками, даты с иконками, одна кнопка «Создать».
- 🎨 **Таб-бар** — `borderWidth: hairline` + `borderColor` вместо `shadow*`/`elevation`.
- 📤 **CSV-экспорт** — `getAllTransfersForExport`, `toCsv(txs, transfers)`, колонки `To Account / To Amount / To Currency`, `\uFEFF` BOM. В настройках «Экспорт» / «Импорт» — 2 строки + bottom sheets (JSON/CSV, бэкап/CSV/OFX).
- 🔄 **`utils/refreshBus`** — `emitRefreshStats()` при сохранении операции/перевода/шаблона → `HistoryStats` перечитывает данные без смены вкладки.
- 🔍 **Тап на `#тег` в заметке** — открывает `/search?q=тег`. `splitNoteByTags` в `utils/tags.ts`. Работает в `TransactionItem` и `TransferItem`, `e.stopPropagation()`.
- 📅 **Period-фильтр в истории** — «Месяц / 7 дней / Сегодня». `getTransactionsByRange` + `getTransfersByRange`. В period≠month шапка месяца скрыта, `changeMonth` игнорируется.

### Сессия 2026-12-05 (часть 5 — быстрый ввод и точность)

- ⚡ **Быстрое добавление с главного** — `src/components/QuickAddSheet.tsx`. Тап на «+» рядом с «Последними операциями» → bottom sheet: сумма + горизонтальный ряд категорий. Тап по категории = сохранение в один тап. «Полная форма» перекидывает на `/add`. Счёт берётся с текущей страницы pager (`pages[safeIndex].accountId`).
- 📅 **Быстрая дата в форме** — чипы «Сегодня / Вчера / Другая» вместо одного поля календаря. «Другая» открывает `DateTimePicker`, чип показывает выбранную дату (`5 дек.`).
- 📋 **Дублирование операции** — иконка копирования в шапке `edit/[id].tsx`. Создаёт копию с `date = todayYmd()`, `receipt_uri = null`, `id` новый. Тост → back.
- 🔍 **Поиск по сумме** — `parseAmountQuery` + `searchTransactionsByAmount`. Формат: `25` (точно), `>100`, `<50`, `25-50` (диапазон). Запятая как точка. Не парсится — идёт через текстовый `searchTransactions`.
- 💱 **Мультивалюта без курсов** — `tryConvertValue` в `db/convert.ts` возвращает `null` при `rates === null` и разных валютах. `getMonthlyTotals` возвращает `incomplete: boolean`. В `HistoryStats` при `totalsIncomplete` баланс и «Доход/Расход» показываются как `—`, дельта скрыта. `convertValue` (silent) остался для `getCategoryStats`, `getMonthlyTotalsRange`, `getCategoryAverages` — следующий шаг.
- 🔁 **Anchor day для recurring** — `startDate` = anchor day. Поле «День списания» убрано из формы, `minimumDate = new Date()` в `DateTimePicker` (нельзя создать правило в прошлом). Правило «зарплата 31-го»: выбираешь 31-е → повторяется 31-е каждый месяц, не залипает на 28-м.

### Сессия 2026-12-05 (часть 4 — UX-полировка и поиск)

- 🔍 **Глобальный поиск** — `searchTransactions` + `src/app/search.tsx` (modal), лупа в шапке истории. Дебаунс 200мс, `loading` производный (`query !== resultsQuery`), не state.
- 📅 **Годовой срез** — `src/app/yearly.tsx`, иконка календаря в шапке карточки баланса. `getCategoryStats(yearStr, …)` + `MonthlyChart` + `CategoryDonut` за год.
- 📆 **Группировка последних по дням** — `groupByDate` + `fmtDayHeader` в `index.tsx`, «Сегодня»/«Вчера»/дата. `// eslint-disable-next-line react-hooks/purity` на `Date.now`.
- 🗂 **Статистика — плоский layout.** Убран `CollapsibleSection`. Порядок: Баланс → Сегмент → Структура (донат 130px + топ-3 + «Все →») → График → По категориям → Бюджеты. `CategoryDonut` принимает `compact` (без центра, без карточки) и `hideTitle`.
- 🎛 **Фильтры истории в bottom sheet** — ⚙️ с бейджем активных рядом с типами. Активные фильтры — removable-чипы под типами. `SavedFilters` переехал внутрь шита.
- 📤 **CSV-экспорт с переводами** — `getAllTransfersForExport`, `toCsv(txs, transfers)`, колонки `To Account / To Amount / To Currency`, `\uFEFF` BOM.
- ⚙️ **Настройки → Данные** — 2 строки «Экспорт» / «Импорт» + bottom sheets (JSON/CSV, бэкап/CSV/OFX).
- ⚡ **FlashList** в истории (v2, без `estimatedItemSize`).
- 🔄 **`utils/refreshBus`** — `emitRefreshStats` при сохранении операции/перевода → `HistoryStats` перечитывает данные без смены вкладки.
- 🐛 **Фиксы:** `swipeWrap` с `overflow: hidden` (красный фон удаления), закрытие предыдущего swipeable при открытии нового (`onSwipeOpen`), `FlatList.ListEmptyComponent` — `undefined`, `lastBackupLabel` через `useMemo`, форма суммы следует валюте выбранного счёта (`symbolFor(selectedAcc.currency)`).
- 🎨 **Форма операции** — сумма по центру, `CategoryPicker` (bottom sheet с поиском), чек компактной иконкой в строке даты, кнопка «Сохранить» прижата над таб-баром (`saveBottomOffset`), footer с непрозрачным фоном.
- 🎨 **Таб-бар** — `borderWidth: hairline` + `borderColor`, без `shadow*`/`elevation` (на тёмной теме выглядели как дублирование).

### Сессия 2026-12-05 (часть 3 — поиск и UX)

- 🔍 **Глобальный поиск** — `searchTransactions(query, limit=200)` в `db/transactions.ts` (LIKE по заметке/категории/счёту, ESCAPE). Экран `src/app/search.tsx` (modal), лупа в шапке `history.tsx`. Дебаунс 200мс, `loading` производный (`query !== resultsQuery`), не state — иначе `react-hooks/set-state-in-effect`.
- 📅 **Годовой срез** — `src/app/yearly.tsx` (modal): `getCategoryStats(yearStr, type, null, target)` + `getMonthlyTotals` + `getMonthlyTotalsRange(12, '${year}-12')`. Стрелки ← →, вперёд заблокировано на текущем. Кнопка «Срез за год» в `HistoryStats` под баннером курсов.
- 📆 **Группировка последних по дням** — `groupByDate` + `fmtDayHeader` в `index.tsx`, плоский массив `{kind: 'header'|'tx'}` для FlatList, «Сегодня»/«Вчера»/дата.
- 🗂 **Сворачиваемые секции статистики** — `CollapsibleSection` (`src/components/CollapsibleSection.tsx`). Обёрнуты «Динамика», «Структура», «По категориям», «Бюджеты» (свёрнуты по умолчанию). `MonthlyChart`/`CategoryDonut` принимают `hideTitle` — заголовок только в шапке коллапса.
- 📤 **CSV-экспорт с переводами** — `getAllTransactionsForExport` + `getAllTransfersForExport`, `toCsv(txs, transfers)` в `utils/csvExport.ts`. Колонки: Date/Type/Amount/Currency/Category/Account/To Account/To Amount/To Currency/Note. `\uFEFF` BOM для Excel. Переводы — `Type=transfer`, `To Amount=COALESCE(to_amount, amount)`.
- ⚙️ **Настройки → Данные** — свёрнуты в 2 строки «Экспорт» / «Импорт» + bottom sheets с опциями (JSON/CSV, бэкап/CSV/OFX) вместо 5 строк.
- 🐛 **Фиксы:** `lastBackupLabel` через `useMemo` + `// eslint-disable-next-line react-hooks/purity` на `Date.now`; `FlatList.ListEmptyComponent` — `undefined` вместо `null`; `Search` — без setState в effect.

### Сессия 2026-12-05 (часть 2 — тренды и расписание)

- 📈 **Тренды по категориям** — `getCategoryAverages(month, accountId?, convertTo?)` в `db/transactions.ts`: средние расходы за 3 полных месяца до `month` (без текущего). Месяцы до первой операции в базе в среднее **не входят** (`monthsCounted` отражает реальное число месяцев), месяцы с нулём трат — входят как 0. В `HistoryStats` — строка «В среднем N/мес за M месяцев — +X% к среднему», только для расходов: рост — `colors.expense`, снижение — `colors.income`; у категории без накопленной истории строки нет.
- 🐛 **Фикс биндов**: лишний `'expense'` в `params` съедал первый плейсхолдер `IN (?,?,?)` — в выборку попадал только первый месяц, средние занижались. Правило: если условие в SQL зашито литералом (`t.type = 'expense'`), его **не пушить** в `params` — только месяцы (+ accountId). Подробности — в «Известных шероховатостях».
- 📅 **«По расписанию» на главном** — `getUpcomingRules(days = 7)` в `db/recurring.ts`: активные правила с `next_date` в окне [сегодня, сегодня+7] (сегодня включён — до прохождения `processRecurringRules` списание ещё впереди). Секция под карточкой баланса: эмодзи, заметка/название, сумма с символом валюты счёта, относительная дата («сегодня», «завтра», «через N дней»), тап → `/recurring`. Правила с `account_id = NULL` показываются на всех страницах (исполняются на счёте по умолчанию); на сводной — с именем счёта через точку.

### Сессия 2026-12-05 (часть 1 — мультивалютность и переводы)

- 💱 **Мультивалютность счетов** — `accounts.currency` (BYN, RUB, USD, EUR, KZT, UAH, GBP, JPY). Выбор валюты в редакторе счёта — чипы. Валюта **фиксируется после первой операции** (`accountHasOperations`), до этого сменяема. Валюта операции = валюте счёта: `addTransaction`/`updateTransaction` берут её из `accounts`, не от пользователя.
- 💱 **Курсы** — `src/db/rates.ts`: currency-api (без ключа, база BYN), два источника с фолбэком (jsdelivr → pages.dev), кэш в `app_meta` (`rates_cache`), `refreshRatesIfStale(12)`, ручное обновление в настройках. В кэше хранится **инвертированный** формат «BYN за единицу валюты» (usd ≈ 3.03) — инверсия делается один раз при записи, API отдаёт «units per BYN» (usd ≈ 0.329). Не хранить сырые значения API в кэше!
- 💱 **Сводный баланс и итоги месяца** — все счета пересчитываются в валюту отображения через `convert` (`utils/currencies.ts`). Смена валюты отображения применяется мгновенно.
- ⇄ **Переводы с конвертацией** — `transfers.to_amount` (сумма зачисления в валюте получателя). `computeToAmount` конвертирует через кэш курсов; при незагруженных курсах перевод между валютами **отклоняется** (не создаётся мусорных записей). `getTransferDelta` считает построчно в JS. `getAccountBalance` для входящих берёт `COALESCE(to_amount, amount)`.
- ⇄ **`TransferModal`** (`src/components/TransferModal.tsx`, кнопка в `AccountSettings`) — выбор счетов чипами (смена мест, а не блокировка), предпросмотр зачисления, валидации, тосты.
- 🔧 **Require cycle `db/index.ts ↔ db/categories.ts` исправлен** — вынесено `src/db/connection.ts` (единственное соединение, ленивый `getDb()`, `registerInitializer`); `index.ts` реэкспортирует `getDb`, `categories.ts` импортирует из `connection`.
- 🐛 Попутно починено: порядок инициализации на свежей базе, пропущенные колонки в CREATE-схеме, инверсия курсов (симптом: множитель 0.3293 = 1/3.036 вместо курса).
- Конвертация в статистике и бюджетах (`convertTo`, `db/convert.ts`, деградация при пустом кэше курсов), валюта операции в списках вместо валюты отображения, имя счёта в строках истории и «Последних операций», обе суммы переводов в `TransferItem`, импорт OFX.

### Сессия 2026-12-04

- 🧠 **Биометрия** — `src/components/BiometricGate.tsx`, обёртка в `_layout.tsx`, `expo-local-authentication`. Блокирует при холодном старте и возврате из фона. Онбординг поверх.
- 📸 **Фото чеков** — `transactions.receipt_uri` (миграция v8→v9, `ALTER TABLE`), `expo-image-picker` + `expo-image`, кнопка «Прикрепить фото» в `TransactionForm`, бейдж на иконке категории в списках, тап → full-screen просмотр.
- ⚙️ **Настройки — menu-style**: единый скролл, секции «Внешний вид / Управление / Данные / О приложении / Сброс». Подэкраны `src/app/settings/{categories,accounts,tags}.tsx`. Валюта отображения — bottom sheet со списком.
- 📊 **Статистика — dashboard**: карточка баланса с дельтой к прошлому месяцу, график с «призрачными» барами и суммами в легенде, сегмент Расходы/Доходы с суммами внутри, донат, «По категориям», «Бюджеты».
- 🏠 **Главная — balance-first**: крупный счёт, «+» у «Последних операций», шаблоны компактными pills внизу.
- ➕ **Форма операции** — сумма по центру, `CategoryPicker` (bottom sheet с поиском) вместо сетки, дата с иконкой, заметка многострочная.
- 💱 **Валюта отображения** — `useTheme().currencyCode` (код `"BYN"`/`"USD"`/…, не символ; из `theme.ts` берётся только `DEFAULT_CURRENCY`). Символы — через `symbolFor()` из `utils/currencies.ts`; старая настройка-символ мигрирована через `codeForSymbol`.
- 📥 **CSV-импорт** — `src/app/settings/import-csv.tsx`, `db/importCsv.ts`, `utils/csv.ts`; маппинг колонок, дедуп по хешу, категории для расходов/доходов. Миграция v9→v10: `transactions.import_hash` + partial UNIQUE INDEX.
- 🏠 **Главный баланс** = `initial_balance + Σ операций + Σ переводов` (реальный остаток, не netflow месяца). Доходы/расходы под ним — за текущий месяц, подпись «доходы · месяц».
- ⚙️ В редакторе счёта поле «Текущий баланс» — при сохранении пересчитывается `initial_balance` через дельту.
- 📜 В истории — фильтр «Без категории» (сентинел `-1`).
- 🔖 `SavedFilters` поддерживает тип «Переводы».

### Следующие шаги (в порядке приоритета)

**Ежедневная польза:**

1. `[ ]` **Индикатор неполноты в `MonthlyChart` и `CategoryDonut`** — сейчас бейдж «≈» показывается, но сами бары/сегменты рендерятся с неполными суммами. Опция: серый цвет баров/сегментов при `incomplete`.
2. `[ ]` **`getTransferDelta` при пустых курсах** — считает неприведённые суммы как есть, дельта на балансе счёта неточная. После `tryConvertValue` — `null`, «—» на балансе.
3. `[ ]` **Свайп-навигация между месяцами в `HistoryStats`** — сейчас только через period-фильтр в «Операциях», в «Статистике» переключение месяца через историю.
4. `[ ]` **Быстрые суммы для `QuickAddSheet`** — кнопки `5 / 10 / 25 / 50` над клавиатурой для мгновенного ввода.
5. `[ ]` **Скрыть/показать баланс** — глазик в шапке главного, состояние в `app_meta`.

**Точность:** 6. `[ ]` **`transfers.amount` vs `to_amount` в CSV** — при `to_amount = NULL` (переводы до v11) сейчас `COALESCE(to_amount, amount)`. Проверить на реальных данных. 7. `[ ]` **Anchor day для существующих правил** — если правило уже «залипло» на 28-м (создано в феврале), миграция `anchor_day = NULL` сохранит залипание. Пользователю надо отредактировать и выбрать 31-е. Опция: утилита «починить anchor» в настройках.

**Инфраструктура (перед сторами):** 8. `[ ]` Sentry, E2E Maestro, i18n, accessibility, store-ассеты.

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
    settings/CategorySettings.tsx
    settings/TagSettings.tsx
    settings/AccountSettings.tsx  # Счета, валюта счёта, TransferModal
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
    transfers.ts             # Переводы с конвертацией (amount + to_amount), getTransferDelta
    importCsv.ts             # Импорт CSV
  utils/
    currencies.ts            # CURRENCIES, CurrencyCode, convert(), formatAmount(), symbolFor(), codeForSymbol()
    dates.ts                 # parseLocalDate / toLocalYmd / todayYmd / advanceDate
    dateRange.ts             # monthKeyOf / buildMonthRange
    tags.ts                  # extractTags / hasTag / renameTagInNote / removeTagFromNote
    csv.ts                   # CSV-парсер: BOM, разделители, кавычки, форматы дат и чисел
    errors.ts                # humanError(e, fallback)
    refreshBus.ts            # emitRefreshStats / onRefreshStats — событие «данные изменились»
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
```

- `transactions.category_id` — `NULL`, если категория удалена (`deleteCategory` обнуляет ссылки вручную в транзакции).
- `date` — локальная строка `YYYY-MM-DD`.
- `theme_mode` в `app_meta` — `"dark"` / `"light"` / `"system"` (дефолт — `system`).
- `currency` в `app_meta` — **код** валюты отображения (`"BYN"`, `"USD"`, …). Список — `CURRENCIES` из `utils/currencies.ts`.
- `accounts.currency` — валюта счёта; после первой операции **не меняется**.
- `transactions.currency` — всегда равна валюте счёта; `NULL` только у записей до миграции v11.
- `transfers.to_amount` — сумма зачисления в валюте получателя; `NULL` у переводов до v11 (оба счёта тогда были в BYN).
- `rates_cache` в `app_meta` — JSON `{ rates, date, fetchedAt }`; `rates` — «BYN за единицу валюты» (usd ≈ 3.03), ключи в нижнем регистре.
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

**Регулярные операции** (`src/db/recurring.ts`). `processRecurringRules()` вызывается в `_layout.tsx` **только при старте приложения** — не в `useFocusEffect`, иначе дубли. Генерирует транзакции от `next_date` до сегодня, сдвигает `next_date` через `advanceDate()`. Защита от бесконечного цикла — `safety < 365`. Если `next_date > end_date` — правило деактивируется.

**`advanceDate(ymd, frequency, interval, anchorDay?)`.** Для `monthly`/`yearly` `anchorDay` сохраняет исходное число месяца из `start_date`; `processRecurringRules` передаёт `parseLocalDate(rule.startDate).getDate()`. Без `anchorDay` 31-е «залипает» на 28/29/30 после первого короткого месяца (реальный баг, пойман тестом). Реэкспортируется из `recurring.ts`.

**Бюджеты** (`src/db/budgets.ts`). `UNIQUE (category_id, month)`. Бюджет задаётся в модалке редактирования категории, привязан к календарному месяцу. `HistoryStats`: «Бюджет: X / Y», красный «Превышен» при превышении, пороги 80%/100% для прогресс-бара.

**Миграции БД** (`src/db/index.ts`). Пошаговые через `migrate(db, fromVersion)` с `if (fromVersion < N)`. **Не использовать DROP при `DB_VERSION++`** — только `ALTER TABLE` / `CREATE TABLE IF NOT EXISTS`. Текущая версия — `DB_VERSION = 11`.

**Подключение к БД — `src/db/connection.ts`.** Единственное соединение + ленивый `getDb()`. `index.ts` регистрирует инициализатор и реэкспортирует `getDb`. Остальные модули импортируют из `./connection`. Новых require-циклов не заводить.

**Валюта отображения через `useTheme()`.** Хранится **код** (`"BYN"`, `"USD"`) в `app_meta`, ключ `currency`, читается/пишется в `_layout.tsx` вместе с `theme_mode` (`Promise.all`). Дефолт — `DEFAULT_CURRENCY = "BYN"`. Символ — `symbolFor(code)`; не хранить и не передавать символы как идентификаторы.

**Валюта операции всегда = валюте счёта.** Не параметр формы: `addTransaction`/`updateTransaction` читают `accounts.currency` по итоговому `account_id`. Это же «самопочинивает» старые записи с `NULL` при первом редактировании.

**Курсы — формат «BYN за единицу валюты».** `refreshRates` инвертирует ответ currency-api (usd ≈ 0.329 → в кэш пишется usd ≈ 3.03) **один раз при записи**. `convert(amount, from, to, rates) = amount * rates[from] / rates[to]`, ключи в нижнем регистре. Второй потребитель сырого формата API — инвертировать у него нельзя, хранить два формата тоже нельзя.

**Переводы — две суммы.** `amount` — в валюте отправителя, `to_amount` — в валюте получателя. Читающая сторона берёт свою: `getAccountBalance` — `COALESCE(to_amount, amount)` для входящих; `getTransferDelta` — построчный разбор в JS (SQL не суммирует смешанные валюты). Перевод между разными валютами при незагруженных курсах **отклоняется** — лучше отказать, чем записать мусорную сумму.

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
- **`getTransferDelta` при недоступных курсах** считает неприведённые суммы как есть — дельта может быть неточной на смешанной валюте (единственный сценарий: кэш курсов пуст/устарел).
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
- **Свайп месяцев в истории — намеренно не сделано**: конфликт с `ReanimatedSwipeable` на строках (свайп строки = листание месяца). Если понадобится — только через отдельные кнопки-стрелки, не жест.
- **`Date.now()` / `new Date()` в рендере — правило `react-hooks/purity`.** В `fmtDayHeader` (index.tsx) и `lastBackupLabel` (settings.tsx) — точечные `// eslint-disable-next-line` оправданы: значения зависят от «сейчас», но не от пропсов/состояния.
- **`convertValue` (silent) vs `tryConvertValue` (явный null).** `getMonthlyTotals` уже на `tryConvertValue` — возвращает `incomplete: true`, карточка баланса показывает `—`. Остальные (`getCategoryStats`, `getMonthlyTotalsRange`, `getCategoryAverages`) пока на `convertValue`: при пустых курсах молча дают 0, статистика занижается. Следующий шаг — перевести.
- **`tryConvertValue` vs `convertValue`.** `getMonthlyTotals`, `getCategoryStats`, `getMonthlyTotalsRange`, `getCategoryAverages` — на `tryConvertValue`, флаг `incomplete`. `balance.ts` (`getBalanceSummary`, `getMonthTotalsConverted`) уже имел `incomplete` до этого — не трогаем. `convertValue` остался только в старых местах `HistoryStats` (тренды частично) — при следующем касании перевести.
- **Period-фильтр «7 дней / Сегодня»** в истории: `getTransactionsByRange` и `getTransfersByRange` — отдельные запросы, не через `getTransactionsByMonth`. При добавлении новых полей в `transactions` (например, тегов отдельной колонкой) — обновлять оба метода.

## Лицензия

См. `LICENSE`.
