export function createPlanRepository(pool) {
  return {
    async listByUser(userId) {
      const [rows] = await pool.query(
        `SELECT id, title, design_mode, unit, plot_width, plot_depth, plot_area, built_area, estimated_cost, block_count, created_at, updated_at
         FROM floor_plans
         WHERE user_id = ?
         ORDER BY updated_at DESC`,
        [userId]
      );
      return rows;
    },

    async findByIdForUser(id, userId) {
      const [rows] = await pool.query(
        `SELECT id, user_id, title, design_mode, unit, plot_width, plot_depth, plot_area, built_area, estimated_cost, block_count, plan_data, created_at, updated_at
         FROM floor_plans
         WHERE id = ? AND user_id = ?
         LIMIT 1`,
        [id, userId]
      );
      return rows[0] || null;
    },

    async createForUser(userId, plan) {
      const [result] = await pool.query(
        `INSERT INTO floor_plans
          (user_id, title, design_mode, unit, plot_width, plot_depth, plot_area, built_area, estimated_cost, block_count, plan_data)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          userId,
          plan.title,
          plan.designMode,
          plan.unit,
          plan.plotWidth,
          plan.plotDepth,
          plan.plotArea,
          plan.builtArea,
          plan.estimatedCost,
          plan.blockCount,
          plan.planData,
        ]
      );
      return this.findByIdForUser(result.insertId, userId);
    },

    async updateForUser(id, userId, plan) {
      const [result] = await pool.query(
        `UPDATE floor_plans
         SET title = ?, design_mode = ?, unit = ?, plot_width = ?, plot_depth = ?, plot_area = ?, built_area = ?, estimated_cost = ?, block_count = ?, plan_data = ?
         WHERE id = ? AND user_id = ?`,
        [
          plan.title,
          plan.designMode,
          plan.unit,
          plan.plotWidth,
          plan.plotDepth,
          plan.plotArea,
          plan.builtArea,
          plan.estimatedCost,
          plan.blockCount,
          plan.planData,
          id,
          userId,
        ]
      );
      if (result.affectedRows === 0) return null;
      return this.findByIdForUser(id, userId);
    },

    async deleteForUser(id, userId) {
      const [result] = await pool.query('DELETE FROM floor_plans WHERE id = ? AND user_id = ?', [id, userId]);
      return result.affectedRows > 0;
    },

    async duplicateForUser(id, userId) {
      const conn = await pool.getConnection();
      try {
        await conn.beginTransaction();
        const [rows] = await conn.query(
          `SELECT title, design_mode, unit, plot_width, plot_depth, plot_area, built_area, estimated_cost, block_count, plan_data
           FROM floor_plans
           WHERE id = ? AND user_id = ?
           LIMIT 1`,
          [id, userId]
        );
        const source = rows[0];
        if (!source) {
          await conn.rollback();
          return null;
        }
        const copyTitle = `${source.title} (Copy)`.slice(0, 160);
        const [insertRes] = await conn.query(
          `INSERT INTO floor_plans
            (user_id, title, design_mode, unit, plot_width, plot_depth, plot_area, built_area, estimated_cost, block_count, plan_data)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            userId,
            copyTitle,
            source.design_mode,
            source.unit,
            source.plot_width,
            source.plot_depth,
            source.plot_area,
            source.built_area,
            source.estimated_cost,
            source.block_count,
            source.plan_data,
          ]
        );
        await conn.commit();
        return this.findByIdForUser(insertRes.insertId, userId);
      } catch (err) {
        await conn.rollback();
        throw err;
      } finally {
        conn.release();
      }
    },
  };
}
