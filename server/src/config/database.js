import mysql from 'mysql2/promise';

export function createPool(dbConfig) {
  return mysql.createPool({
    host: dbConfig.host || '127.0.0.1',
    port: Number(dbConfig.port || 3306),
    user: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.name,
    connectionLimit: 5,
    waitForConnections: true,
    decimalNumbers: true,
    dateStrings: true,
    timezone: 'Z',
  });
}

async function ensureColumn(pool, dbName, tableName, columnName, alterSql) {
  const [rows] = await pool.query(
    `SELECT COUNT(*) AS cnt
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, tableName, columnName]
  );
  const exists = Number(rows?.[0]?.cnt || 0) > 0;
  if (!exists) {
    await pool.query(alterSql);
  }
}

export async function initializeSchema(pool, dbName) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      email VARCHAR(255) NOT NULL,
      name VARCHAR(120) NOT NULL,
      password_hash VARCHAR(255) NOT NULL,
      role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_users_email (email)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS api_tokens (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NOT NULL,
      name VARCHAR(100) NOT NULL,
      token_hash CHAR(64) NOT NULL,
      last_used_at TIMESTAMP NULL DEFAULT NULL,
      revoked_at TIMESTAMP NULL DEFAULT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_api_tokens_hash (token_hash),
      KEY idx_api_tokens_user_id (user_id),
      CONSTRAINT fk_api_tokens_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS floor_plans (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      user_id BIGINT UNSIGNED NOT NULL,
      title VARCHAR(160) NOT NULL,
      design_mode ENUM('plot', 'floorplan') NOT NULL DEFAULT 'plot',
      unit ENUM('ft', 'in', 'm') NOT NULL DEFAULT 'ft',
      plot_width DECIMAL(14,2) NULL DEFAULT NULL,
      plot_depth DECIMAL(14,2) NULL DEFAULT NULL,
      plot_area DECIMAL(14,2) NULL DEFAULT NULL,
      built_area DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      estimated_cost DECIMAL(14,2) NULL DEFAULT NULL,
      block_count INT UNSIGNED NOT NULL DEFAULT 0,
      plan_data LONGTEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_floor_plans_user_updated (user_id, updated_at),
      CONSTRAINT fk_floor_plans_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await ensureColumn(
    pool,
    dbName,
    'floor_plans',
    'estimated_cost',
    'ALTER TABLE floor_plans ADD COLUMN estimated_cost DECIMAL(14,2) NULL DEFAULT NULL AFTER built_area'
  );
  await ensureColumn(
    pool,
    dbName,
    'floor_plans',
    'block_count',
    'ALTER TABLE floor_plans ADD COLUMN block_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER estimated_cost'
  );
}
