import * as SQLite from "expo-sqlite";
import { seedDefaultCategories } from "./categories";
import { registerInitializer } from "./connection";

// Регистрируем инициализатор на уровне модуля: любой первый импорт
// index.ts поднимет и его, так что ленивое поведение сохраняется.
registerInitializer(initDb);

export const DB_VERSION = 14;

// Гарантированное добавление колонок — безусловно при каждом запуске,
// идемпотентно (есть колонка → ALTER бросит ошибку, молча пропускаем).
// Страховка от «проглоченных» user_version: не зависит от версии вообще.
async function ensureCurrencyColumns(db: SQLite.SQLiteDatabase) {
  const ensureCol = async (table: string, ddl: string) => {
    try {
      await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${ddl};`);
    } catch {
      // колонка уже существует — нормальный путь
    }
  };
  await ensureCol("accounts", "currency TEXT NOT NULL DEFAULT 'BYN'");
  await ensureCol("transactions", "currency TEXT");
  await ensureCol("transfers", "to_amount REAL");
}

async function initDb() {
  try {
    const db = await SQLite.openDatabaseAsync("finance.db");

    // 1) Схема — первой. На свежей базе создаёт все таблицы,
    //    на живой — no-op (IF NOT EXISTS).
    await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS app_meta (key TEXT PRIMARY KEY, value TEXT);
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      icon TEXT,
      color TEXT,
      emoji TEXT,
      is_default INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT,
      color TEXT,
      initial_balance REAL NOT NULL DEFAULT 0,
      is_default INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'BYN',
      created_at TEXT DEFAULT (datetime('now'))
    );
        CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      category_id INTEGER REFERENCES categories(id),
      account_id INTEGER REFERENCES accounts(id),
      note TEXT,
      date TEXT NOT NULL,
      currency TEXT,
      receipt_uri TEXT,
      import_hash TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS transfers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL CHECK (amount > 0),
      from_account_id INTEGER NOT NULL REFERENCES accounts(id),
      to_account_id INTEGER NOT NULL REFERENCES accounts(id),
      to_amount REAL,
      note TEXT,
      date TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now')),
      CHECK (from_account_id != to_account_id)
    );
    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL REFERENCES categories(id),
      month TEXT NOT NULL,
      limit_amount REAL NOT NULL CHECK (limit_amount > 0),
      UNIQUE (category_id, month)
    );
    CREATE TABLE IF NOT EXISTS recurring_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL CHECK (amount > 0),
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      category_id INTEGER REFERENCES categories(id),
      account_id INTEGER REFERENCES accounts(id),
      note TEXT,
      frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
      interval INTEGER NOT NULL DEFAULT 1 CHECK (interval > 0),
      start_date TEXT NOT NULL,
      next_date TEXT NOT NULL,
      end_date TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      anchor_day INTEGER,
      created_at TEXT DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS templates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL CHECK (amount > 0),
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      category_id INTEGER REFERENCES categories(id),
      account_id INTEGER REFERENCES accounts(id),
      note TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
        CREATE TABLE IF NOT EXISTS goals (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      target_amount REAL NOT NULL CHECK (target_amount > 0),
      saved_amount REAL NOT NULL DEFAULT 0,
      currency TEXT NOT NULL,
      icon TEXT,
      color TEXT,
      deadline TEXT,
      is_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT (datetime('now'))
    );
        CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_import_hash
      ON transactions(import_hash) WHERE import_hash IS NOT NULL;

  `);

    // 2) Колонки v11 — для баз, созданных старой схемой (на свежей уже есть).
    await ensureCurrencyColumns(db);

    // 3) Версионные миграции — теперь таблицы гарантированно существуют.
    const { user_version } = (await db.getFirstAsync<{ user_version: number }>(
      "PRAGMA user_version"
    )) ?? { user_version: 0 };

    if (user_version === 0) {
      // Свежая база: схема уже создана CREATE-блоком выше, миграции не нужны.
      // Фиксируем версию, чтобы migrate больше не запускался с нуля.
      await db.execAsync(`PRAGMA user_version = ${DB_VERSION}`);
    } else if (user_version < DB_VERSION) {
      try {
        await migrate(db, user_version);
      } catch (e) {
        console.error(
          "[db] migrate упал на версии",
          user_version,
          (e as Error)?.stack ?? e
        );
        throw e;
      }
    }

    if (user_version < DB_VERSION) {
      await migrate(db, user_version);
    }

    await db.getFirstAsync("SELECT COUNT(*) AS n FROM transactions");

    await seedDefaultCategories(db);

    // 4) Перенос данных v11 — по маркеру, без изменений.
    const done = await db
      .getFirstAsync<{
        value: string;
      }>("SELECT value FROM app_meta WHERE key = 'currency_migration_v11_done'")
      .catch(() => null);
    if (!done?.value) {
      const meta = await db
        .getFirstAsync<{
          value: string | null;
        }>("SELECT value FROM app_meta WHERE key = 'currency'")
        .catch(() => null);
      const SYMBOL_TO_CODE: Record<string, string> = {
        Б: "BYN",
        "₽": "RUB",
        $: "USD",
        "€": "EUR",
        "₸": "KZT",
        "₴": "UAH",
        "£": "GBP",
        "¥": "JPY",
      };
      const code = (meta?.value && SYMBOL_TO_CODE[meta.value.trim()]) || "BYN";
      await db.runAsync("UPDATE accounts SET currency = ?", [code]);
      await db.runAsync(
        `UPDATE transactions
       SET currency = COALESCE(
         (SELECT currency FROM accounts WHERE accounts.id = transactions.account_id),
         ?)`,
        [code]
      );
      await db.runAsync(
        `INSERT INTO app_meta (key, value) VALUES ('display_currency', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        [code]
      );
      await db.runAsync(
        `INSERT INTO app_meta (key, value) VALUES ('currency_migration_v11_done', '1')
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      );
      console.log(`[db] перенос валют выполнен, база -> ${code}`);
    }

    return db;
  } catch (e) {
    console.error("[db] initDb упал:", e);
    throw e;
  }
}

// Регистрируем инициализатор на уровне модуля: любой первый импорт
// index.ts поднимет и его, так что ленивое поведение сохраняется.
registerInitializer(initDb);

export { getDb } from "./connection";

// Пошаговые миграции: от старой user_version до DB_VERSION.
// Добавляя таблицу/колонку — допиши шаг вида `if (fromVersion < N)` и подними DB_VERSION.
async function migrate(db: SQLite.SQLiteDatabase, fromVersion: number) {
  if (fromVersion < 2) {
    // v1 → v2: старое поведение — пересоздание таблиц
    await db.execAsync(
      "DROP TABLE IF EXISTS transactions; DROP TABLE IF EXISTS categories;"
    );
  }
  if (fromVersion < 3) {
    // v2 → v3: бюджеты по категориям на месяц
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL REFERENCES categories(id),
        month TEXT NOT NULL,
        limit_amount REAL NOT NULL CHECK (limit_amount > 0),
        UNIQUE (category_id, month)
      );
    `);
  }
  if (fromVersion < 4) {
    // v3 → v4: регулярные операции
    await db.execAsync(`
    CREATE TABLE IF NOT EXISTS recurring_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      amount REAL NOT NULL CHECK (amount > 0),
      type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
      category_id INTEGER REFERENCES categories(id),
      note TEXT,
      frequency TEXT NOT NULL CHECK (frequency IN ('daily', 'weekly', 'monthly', 'yearly')),
      interval INTEGER NOT NULL DEFAULT 1 CHECK (interval > 0),
      start_date TEXT NOT NULL,
      next_date TEXT NOT NULL,
      end_date TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);
  }
  if (fromVersion < 5) {
    // v4 → v5: шаблоны быстрых операций
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        amount REAL NOT NULL CHECK (amount > 0),
        type TEXT NOT NULL CHECK (type IN ('income', 'expense')),
        category_id INTEGER REFERENCES categories(id),
        note TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now'))
      );
    `);
  }
  if (fromVersion < 6) {
    // v5 → v6: аккаунты (несколько кошельков)
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS accounts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT,
        color TEXT,
        initial_balance REAL NOT NULL DEFAULT 0,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now'))
      );
    `);

    // Заводим дефолтный счёт, если его нет
    const existing = await db.getFirstAsync<{ id: number }>(
      "SELECT id FROM accounts WHERE is_default = 1 LIMIT 1"
    );
    let defaultId = existing?.id;
    if (!defaultId) {
      const r = await db.runAsync(
        "INSERT INTO accounts (name, icon, color, initial_balance, is_default) VALUES ('Основной', 'wallet', '#D39F3B', 0, 1)"
      );
      defaultId = r.lastInsertRowId;
    }

    const addColumnIfMissing = async (
      table: string,
      column: string,
      ddl: string
    ) => {
      const cols = await db.getAllAsync<{ name: string }>(
        `PRAGMA table_info(${table})`
      );
      if (cols.length === 0) return false; // таблицы нет — создастся в CREATE-блоке
      if (cols.some((c) => c.name === column)) return false;
      await db.execAsync(ddl);
      return true;
    };

    const txAdded = await addColumnIfMissing(
      "transactions",
      "account_id",
      "ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES accounts(id)"
    );
    if (txAdded) {
      await db.runAsync(
        "UPDATE transactions SET account_id = ? WHERE account_id IS NULL",
        [defaultId]
      );
    }

    await addColumnIfMissing(
      "recurring_rules",
      "account_id",
      "ALTER TABLE recurring_rules ADD COLUMN account_id INTEGER REFERENCES accounts(id)"
    );
    await addColumnIfMissing(
      "templates",
      "account_id",
      "ALTER TABLE templates ADD COLUMN account_id INTEGER REFERENCES accounts(id)"
    );
  }
  if (fromVersion < 7) {
    // v6 → v7: переводы между счетами
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        amount REAL NOT NULL CHECK (amount > 0),
        from_account_id INTEGER NOT NULL REFERENCES accounts(id),
        to_account_id INTEGER NOT NULL REFERENCES accounts(id),
        note TEXT,
        date TEXT NOT NULL,
        created_at TEXT DEFAULT (datetime('now')),
        CHECK (from_account_id != to_account_id)
      );
    `);
  }

  if (fromVersion < 9) {
    const cols = await db.getAllAsync<{ name: string }>(
      "PRAGMA table_info(transactions)"
    );
    if (!cols.some((c) => c.name === "receipt_uri")) {
      await db.execAsync(
        "ALTER TABLE transactions ADD COLUMN receipt_uri TEXT"
      );
    }
  }

  if (fromVersion < 10) {
    await db.execAsync("ALTER TABLE transactions ADD COLUMN import_hash TEXT");
    await db.execAsync(
      "CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_import_hash " +
        "ON transactions(import_hash) WHERE import_hash IS NOT NULL"
    );
  }

  if (fromVersion < 12) {
    // v10 → v11: мультивалютность.
    // Хелпер нужен потому, что на свежей установке таблиц ещё нет —
    // колонки прийдут из CREATE TABLE, а на живой базе отработает ALTER.
    const addCol = async (table: string, ddl: string) => {
      try {
        await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${ddl};`);
      } catch (e) {
        // колонка уже существует или таблицы нет — нормальный путь
        console.warn(`[migrate] addCol пропущен: ${table}.${ddl}`, e);
      }
    };

    await addCol("accounts", "currency TEXT NOT NULL DEFAULT 'BYN'");
    await addCol("transactions", "currency TEXT");
    await addCol("transfers", "to_amount REAL");

    // Переносим старую глобальную валюту (хранится символом, "Б"/"₽"/...) в коды ISO.
    const meta = await db.getFirstAsync<{ value: string | null }>(
      "SELECT value FROM app_meta WHERE key = 'currency'"
    );
    const SYMBOL_TO_CODE: Record<string, string> = {
      Б: "BYN",
      "₽": "RUB",
      $: "USD",
      "€": "EUR",
      "₸": "KZT",
      "₴": "UAH",
      "£": "GBP",
      "¥": "JPY",
    };
    const code = (meta?.value && SYMBOL_TO_CODE[meta.value.trim()]) || "BYN";

    await db.runAsync("UPDATE accounts SET currency = ?", [code]);
    await db.runAsync(
      `UPDATE transactions
       SET currency = COALESCE(
         (SELECT currency FROM accounts WHERE accounts.id = transactions.account_id),
         ?)`,
      [code]
    );
    await db.runAsync(
      `INSERT INTO app_meta (key, value) VALUES ('display_currency', ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
      [code]
    );
  }
  if (fromVersion < 13) {
    const cols = await db.getAllAsync<{ name: string }>(
      "PRAGMA table_info(recurring_rules)"
    );
    if (!cols.some((c) => c.name === "anchor_day")) {
      await db.execAsync(
        "ALTER TABLE recurring_rules ADD COLUMN anchor_day INTEGER"
      );
    }
  }

  if (fromVersion < 14) {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        target_amount REAL NOT NULL CHECK (target_amount > 0),
        saved_amount REAL NOT NULL DEFAULT 0,
        currency TEXT NOT NULL,
        icon TEXT,
        color TEXT,
        deadline TEXT,
        is_completed INTEGER NOT NULL DEFAULT 0,
        created_at TEXT DEFAULT (datetime('now'))
      );
    `);
  }

  await db.execAsync(`PRAGMA user_version = ${DB_VERSION}`);
}
