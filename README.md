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

### В планах

- ☀️ Светлая тема
- 🔍 Фильтры и поиск в истории
- 📤 Экспорт данных
- 🎨 Редактирование цвета категории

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
