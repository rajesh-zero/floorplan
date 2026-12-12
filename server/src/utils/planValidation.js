export class AppError extends Error {
  constructor(status, message, code = 'ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const VALID_UNITS = new Set(['ft', 'in', 'm']);
export const VALID_MODES = new Set(['plot', 'floorplan']);

export function validatePlanPayload(body) {
  if (!body || typeof body !== 'object') {
    throw new AppError(400, 'Invalid request body', 'INVALID_BODY');
  }

  const title = String(body.title || '').trim();
  if (!title || title.length > 160) {
    throw new AppError(400, 'Title is required and must be 160 characters or fewer', 'INVALID_TITLE');
  }

  const designMode = body.designMode || 'plot';
  if (!VALID_MODES.has(designMode)) {
    throw new AppError(400, 'designMode must be "plot" or "floorplan"', 'INVALID_MODE');
  }

  const unit = body.unit || 'ft';
  if (!VALID_UNITS.has(unit)) {
    throw new AppError(400, 'unit must be "ft", "in", or "m"', 'INVALID_UNIT');
  }

  const plotWidth = body.plotWidth !== null && body.plotWidth !== undefined ? Number(body.plotWidth) : null;
  const plotDepth = body.plotDepth !== null && body.plotDepth !== undefined ? Number(body.plotDepth) : null;

  if (designMode === 'plot') {
    if (!Number.isFinite(plotWidth) || plotWidth <= 0 || !Number.isFinite(plotDepth) || plotDepth <= 0) {
      throw new AppError(400, 'Plot width and depth must be positive numbers when designing with a plot', 'INVALID_PLOT');
    }
  }

  const plotArea =
    designMode === 'plot' && plotWidth && plotDepth ? Number((plotWidth * plotDepth).toFixed(2)) : null;

  const builtArea = Number(body.builtArea || 0);
  if (!Number.isFinite(builtArea) || builtArea < 0) {
    throw new AppError(400, 'builtArea must be a non-negative number', 'INVALID_AREA');
  }

  const estimatedCost =
    body.estimatedCost !== null && body.estimatedCost !== undefined && body.estimatedCost !== ''
      ? Number(body.estimatedCost)
      : null;
  if (estimatedCost !== null && (!Number.isFinite(estimatedCost) || estimatedCost < 0)) {
    throw new AppError(400, 'estimatedCost must be a non-negative number', 'INVALID_COST');
  }

  const planDataObj = body.planData;
  if (!planDataObj || typeof planDataObj !== 'object' || !Array.isArray(planDataObj.blocks)) {
    throw new AppError(400, 'planData must include a blocks array', 'INVALID_PLAN_DATA');
  }

  const blockCount = planDataObj.blocks.length;
  const planData = JSON.stringify(planDataObj);
  if (planData.length > 2_000_000) {
    throw new AppError(413, 'Floor plan data exceeds maximum allowed size', 'PAYLOAD_TOO_LARGE');
  }

  return {
    title,
    designMode,
    unit,
    plotWidth: designMode === 'plot' ? Number(plotWidth.toFixed(2)) : null,
    plotDepth: designMode === 'plot' ? Number(plotDepth.toFixed(2)) : null,
    plotArea,
    builtArea: Number(builtArea.toFixed(2)),
    estimatedCost: estimatedCost !== null ? Number(estimatedCost.toFixed(2)) : null,
    blockCount,
    planData,
  };
}
