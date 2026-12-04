import * as SQLite from "expo-sqlite";
import { seedDefaultCategories } from "./categories";

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export const DB_VERSION = 10;

export function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = initDb();
  }
  return dbPromise;
}

async function initDb() {
  const db = await SQLite.openDatabaseAsync("finance.db");

  const { user_version } = (await db.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  )) ?? { user_version: 0 };

  if (user_version < DB_VERSION) {
    await migrate(db, user_version);
  }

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
      created_at TEXT DEFAULT (datetime('now'))
    );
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
  `);
  await seedDefaultCategories(db); // передаём уже открытую базу
  return db;
}

// Пошаговые миграции: от старой user_version до DB_VERSION.
// Добавляя таблицу/колонку — допиши шаг вида `if (fromVersion < N)` и подними DB_VERSION.
async function migrate(db: SQLite.SQLiteDatabase, fromVersion: number) {
  if (fromVersion < 2) {
    // v1 → v2: старое поведение — пересоздание таблиц
    await db.execAsync(
      "DROP TABLE IF EXISTS transactions; DROP TABLE IF EXISTS categories;",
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
      "SELECT id FROM accounts WHERE is_default = 1 LIMIT 1",
    );
    let defaultId = existing?.id;
    if (!defaultId) {
      const r = await db.runAsync(
        "INSERT INTO accounts (name, icon, color, initial_balance, is_default) VALUES ('Основной', 'wallet', '#D39F3B', 0, 1)",
      );
      defaultId = r.lastInsertRowId;
    }

    const addColumnIfMissing = async (
      table: string,
      column: string,
      ddl: string,
    ) => {
      const cols = await db.getAllAsync<{ name: string }>(
        `PRAGMA table_info(${table})`,
      );
      if (cols.length === 0) return false; // таблицы нет — создастся в CREATE-блоке
      if (cols.some((c) => c.name === column)) return false;
      await db.execAsync(ddl);
      return true;
    };

    const txAdded = await addColumnIfMissing(
      "transactions",
      "account_id",
      "ALTER TABLE transactions ADD COLUMN account_id INTEGER REFERENCES accounts(id)",
    );
    if (txAdded) {
      await db.runAsync(
        "UPDATE transactions SET account_id = ? WHERE account_id IS NULL",
        [defaultId],
      );
    }

    await addColumnIfMissing(
      "recurring_rules",
      "account_id",
      "ALTER TABLE recurring_rules ADD COLUMN account_id INTEGER REFERENCES accounts(id)",
    );
    await addColumnIfMissing(
      "templates",
      "account_id",
      "ALTER TABLE templates ADD COLUMN account_id INTEGER REFERENCES accounts(id)",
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
       "PRAGMA table_info(transactions)",
     );
     if (!cols.some((c) => c.name === "receipt_uri")) {
       await db.execAsync("ALTER TABLE transactions ADD COLUMN receipt_uri TEXT");
     }
   }

   if (fromVersion < 10) {
  await db.execAsync("ALTER TABLE transactions ADD COLUMN import_hash TEXT");
  await db.execAsync(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_tx_import_hash " +
    "ON transactions(import_hash) WHERE import_hash IS NOT NULL"
  );
}

  await db.execAsync(`PRAGMA user_version = ${DB_VERSION}`);
}
