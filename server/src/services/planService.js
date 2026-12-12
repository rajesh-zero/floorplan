import { buildCsv } from '../utils/csv.js';
import { AppError, validatePlanPayload } from '../utils/planValidation.js';

function formatPlanRow(row, includeData = false) {
  if (!row) return null;
  const formatted = {
    id: row.id,
    title: row.title,
    designMode: row.design_mode,
    unit: row.unit,
    plotWidth: row.plot_width !== null ? Number(row.plot_width) : null,
    plotDepth: row.plot_depth !== null ? Number(row.plot_depth) : null,
    plotArea: row.plot_area !== null ? Number(row.plot_area) : null,
    builtArea: Number(row.built_area || 0),
    estimatedCost: row.estimated_cost !== null && row.estimated_cost !== undefined ? Number(row.estimated_cost) : null,
    blockCount: Number(row.block_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
  if (includeData) {
    try {
      formatted.planData = typeof row.plan_data === 'string' ? JSON.parse(row.plan_data) : row.plan_data;
    } catch {
      formatted.planData = { blocks: [] };
    }
  }
  return formatted;
}

export function createPlanService({ planRepository }) {
  return {
    async listPlans(userId) {
      const rows = await planRepository.listByUser(userId);
      return rows.map((row) => formatPlanRow(row, false));
    },

    async getPlan(id, userId) {
      const row = await planRepository.findByIdForUser(id, userId);
      if (!row) {
        throw new AppError(404, 'Floor plan not found', 'NOT_FOUND');
      }
      return formatPlanRow(row, true);
    },

    async createPlan(userId, body) {
      const payload = validatePlanPayload(body);
      const row = await planRepository.createForUser(userId, payload);
      return formatPlanRow(row, true);
    },

    async updatePlan(id, userId, body) {
      const payload = validatePlanPayload(body);
      const row = await planRepository.updateForUser(id, userId, payload);
      if (!row) {
        throw new AppError(404, 'Floor plan not found', 'NOT_FOUND');
      }
      return formatPlanRow(row, true);
    },

    async duplicatePlan(id, userId) {
      const row = await planRepository.duplicateForUser(id, userId);
      if (!row) {
        throw new AppError(404, 'Floor plan not found', 'NOT_FOUND');
      }
      return formatPlanRow(row, true);
    },

    async deletePlan(id, userId) {
      const deleted = await planRepository.deleteForUser(id, userId);
      if (!deleted) {
        throw new AppError(404, 'Floor plan not found', 'NOT_FOUND');
      }
    },

    async exportPlanCsv(id, userId) {
      const plan = await this.getPlan(id, userId);
      const blocks = Array.isArray(plan.planData?.blocks) ? plan.planData.blocks : [];
      const unitFactor = plan.unit === 'in' ? 12 : plan.unit === 'm' ? 0.3048 : 1;
      const areaFactor = unitFactor * unitFactor;
      const headers = [
        'Block Name',
        'Room Type',
        'Floor',
        `Width (${plan.unit})`,
        `Depth (${plan.unit})`,
        `Area (sq ${plan.unit})`,
        'Stair Style',
        'Double Height',
        'Notes',
      ];
      const rows = blocks.map((b) => {
        const w = Number(b.widthFt || 0) * unitFactor;
        const d = Number(b.depthFt || 0) * unitFactor;
        const area = Number(b.widthFt || 0) * Number(b.depthFt || 0) * areaFactor;
        return [
          b.label || b.type,
          b.type,
          b.floor ?? 1,
          w.toFixed(2),
          d.toFixed(2),
          area.toFixed(2),
          b.type === 'staircase' ? b.stairVariant || 'single' : '',
          b.type === 'double_height_hall' ? 'Yes' : 'No',
          b.notes || '',
        ];
      });
      return {
        filename: `${plan.title.replace(/[^a-z0-9_-]+/gi, '_').toLowerCase() || 'floor_plan'}.csv`,
        csv: buildCsv(headers, rows),
      };
    },
  };
}
