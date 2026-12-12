export function createUserRepository(pool) {
  return {
    async findByEmail(email) {
      const [rows] = await pool.query(
        'SELECT id, email, name, password_hash, role, created_at, updated_at FROM users WHERE email = ? LIMIT 1',
        [email]
      );
      return rows[0] || null;
    },

    async findById(id) {
      const [rows] = await pool.query(
        'SELECT id, email, name, role, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
        [id]
      );
      return rows[0] || null;
    },

    async findWithPasswordById(id) {
      const [rows] = await pool.query(
        'SELECT id, email, name, password_hash, role, created_at, updated_at FROM users WHERE id = ? LIMIT 1',
        [id]
      );
      return rows[0] || null;
    },

    async createUser({ email, name, passwordHash, role = 'user' }) {
      const [result] = await pool.query(
        'INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)',
        [email, name, passwordHash, role]
      );
      return this.findById(result.insertId);
    },

    async updatePasswordHash(userId, passwordHash) {
      await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [passwordHash, userId]);
    },

    async createApiToken({ userId, name, tokenHash }) {
      const [result] = await pool.query(
        'INSERT INTO api_tokens (user_id, name, token_hash) VALUES (?, ?, ?)',
        [userId, name, tokenHash]
      );
      const [rows] = await pool.query(
        'SELECT id, name, last_used_at, created_at FROM api_tokens WHERE id = ? AND user_id = ? LIMIT 1',
        [result.insertId, userId]
      );
      return rows[0] || null;
    },

    async listApiTokensByUser(userId) {
      const [rows] = await pool.query(
        'SELECT id, name, last_used_at, revoked_at, created_at FROM api_tokens WHERE user_id = ? AND revoked_at IS NULL ORDER BY created_at DESC',
        [userId]
      );
      return rows;
    },

    async revokeApiToken(tokenId, userId) {
      const [result] = await pool.query(
        'UPDATE api_tokens SET revoked_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND revoked_at IS NULL',
        [tokenId, userId]
      );
      return result.affectedRows > 0;
    },

    async findUserByTokenHash(tokenHash) {
      const [rows] = await pool.query(
        `SELECT u.id, u.email, u.name, u.role, t.id AS token_id
         FROM api_tokens t
         INNER JOIN users u ON u.id = t.user_id
         WHERE t.token_hash = ? AND t.revoked_at IS NULL
         LIMIT 1`,
        [tokenHash]
      );
      return rows[0] || null;
    },

    async touchApiToken(tokenId) {
      await pool.query('UPDATE api_tokens SET last_used_at = CURRENT_TIMESTAMP WHERE id = ?', [tokenId]);
    },
  };
}
