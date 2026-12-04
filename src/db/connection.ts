import * as SQLite from "expo-sqlite";

// Хранилище единственного соединения. Инициализация ленивая: первый
// вызов getDb() запускает зарегистрированный initDb (см. index.ts).
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

let initializer: (() => Promise<SQLite.SQLiteDatabase>) | null = null;

/** Регистрирует фабрику соединения. Вызывается один раз из index.ts. */
export function registerInitializer(fn: () => Promise<SQLite.SQLiteDatabase>) {
  initializer = fn;
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    if (!initializer) {
      throw new Error("База не инициализирована: initDb не зарегистрирован");
    }
    dbPromise = initializer();
  }
  return dbPromise;
}
