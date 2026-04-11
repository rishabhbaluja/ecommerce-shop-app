const mysql = require("mysql2");
const fs = require("fs/promises");
const path = require("path");
const env = require("./env");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const SCHEMA_DIR = path.join(PROJECT_ROOT, "schema");
const MIGRATIONS_DIR = path.join(PROJECT_ROOT, "migrations");

let pool = null;
let db = null;
let initPromise = null;

async function pathExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function getSqlFiles(dirPath) {
  const exists = await pathExists(dirPath);
  if (!exists) return [];

  const entries = await fs.readdir(dirPath, { withFileTypes: true });

  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".sql"))
    .map((entry) => ({
      name: entry.name,
      fullPath: path.join(dirPath, entry.name),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

async function ensureDatabaseExists() {
  const connection = mysql
    .createConnection({
      host: env.DATABASE_HOST,
      user: env.DATABASE_USER,
      password: env.DATABASE_PASSWORD,
      port: env.DATABASE_PORT || 3306,
    })
    .promise();

  await connection.query(
    `CREATE DATABASE IF NOT EXISTS \`${env.DATABASE_NAME}\``,
  );
  await connection.end();
}

function createPool() {
  pool = mysql.createPool({
    host: env.DATABASE_HOST,
    user: env.DATABASE_USER,
    password: env.DATABASE_PASSWORD,
    port: env.DATABASE_PORT || 3306,
    database: env.DATABASE_NAME,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    multipleStatements: true,
  });

  db = pool.promise();
}

async function ensureMigrationsTable() {
  await db.query(`
    CREATE TABLE IF NOT EXISTS _migrations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function runSqlFile(filePath) {
  const sql = await fs.readFile(filePath, "utf8");
  const trimmed = sql.trim();

  if (!trimmed) return;
  await db.query(trimmed);
}

async function runSchemaFiles() {
  const files = await getSqlFiles(SCHEMA_DIR);

  for (const file of files) {
    await runSqlFile(file.fullPath);
    console.log(`[db] schema executed: ${file.name}`);
  }
}

async function runMigrationFiles() {
  const files = await getSqlFiles(MIGRATIONS_DIR);
  if (!files.length) return;

  await ensureMigrationsTable();

  for (const file of files) {
    const [rows] = await db.execute(
      "SELECT id FROM _migrations WHERE filename = ? LIMIT 1",
      [file.name],
    );

    if (rows.length > 0) {
      console.log(`[db] migration skipped: ${file.name}`);
      continue;
    }

    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();
      const sql = await fs.readFile(file.fullPath, "utf8");
      const trimmed = sql.trim();

      if (trimmed) {
        await connection.query(trimmed);
      }

      await connection.execute(
        "INSERT INTO _migrations (filename) VALUES (?)",
        [file.name],
      );

      await connection.commit();
      console.log(`[db] migration executed: ${file.name}`);
    } catch (error) {
      await connection.rollback();
      throw new Error(`Migration failed (${file.name}): ${error.message}`);
    } finally {
      connection.release();
    }
  }
}

async function initDatabase() {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    await ensureDatabaseExists();
    createPool();

    await db.query("SELECT 1");
    await ensureMigrationsTable();
    await runSchemaFiles();
    await runMigrationFiles();

    console.log("[db] database initialized");
    return db;
  })();

  return initPromise;
}

function getDb() {
  if (!db) {
    throw new Error(
      "Database not initialized. Call db.initDatabase() in server.js before using controllers.",
    );
  }

  return db;
}

module.exports = {
  initDatabase,
  query(...args) {
    return getDb().query(...args);
  },
  execute(...args) {
    return getDb().execute(...args);
  },
  getConnection(...args) {
    return getDb().getConnection(...args);
  },
  end(...args) {
    return getDb().end(...args);
  },
};
