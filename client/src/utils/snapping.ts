import { isFixture, containsFixture } from './fixtures';
import type { BlockPart, FloorBlock, PlotConfig, RoomBlockType, SnapGuide } from '../types/floor';
import { isDecorBlock, isPersonBlock, isVehicleBlock } from './blocks';
import { getBlockWorldParts } from './mergeGeometry';

const EPS = 0.001;
const PARKABLE_SURFACES = new Set<RoomBlockType>(['porch', 'garden', 'open_to_sky', 'entry_veranda']);

export function blocksShouldAvoidOverlap(typeA: RoomBlockType, typeB: RoomBlockType): boolean {
  if (isFixture(typeA) || isFixture(typeB)) return isFixture(typeA) && isFixture(typeB);
  if (typeA === 'railing' || typeB === 'railing') return false;
  if (isPersonBlock(typeA) || isPersonBlock(typeB)) return false;
  if (isDecorBlock(typeA) || isDecorBlock(typeB)) return false;
  if (isVehicleBlock(typeA) && PARKABLE_SURFACES.has(typeB)) return false;
  if (isVehicleBlock(typeB) && PARKABLE_SURFACES.has(typeA)) return false;
  return true;
}

export interface SnapMoveResult {
  xFt: number;
  yFt: number;
  guides: SnapGuide[];
  overlaps: boolean;
  outOfPlot: boolean;
}

export function rectsOverlap(
  a: { xFt: number; yFt: number; widthFt: number; depthFt: number },
  b: { xFt: number; yFt: number; widthFt: number; depthFt: number }
): boolean {
  return (
    a.xFt < b.xFt + b.widthFt - EPS &&
    a.xFt + a.widthFt > b.xFt + EPS &&
    a.yFt < b.yFt + b.depthFt - EPS &&
    a.yFt + a.depthFt > b.yFt + EPS
  );
}

export function rectOverlapsBlock(
  rect: { xFt: number; yFt: number; widthFt: number; depthFt: number },
  block: FloorBlock
): boolean {
  return getBlockWorldParts(block).some((p) => rectsOverlap(rect, p));
}

export function blocksOverlap(a: FloorBlock, b: FloorBlock): boolean {
  const partsA = getBlockWorldParts(a);
  const partsB = getBlockWorldParts(b);
  for (const pa of partsA) {
    for (const pb of partsB) {
      if (rectsOverlap(pa, pb)) return true;
    }
  }
  return false;
}

export function isBlockInsidePlot(block: FloorBlock, plot: PlotConfig | null): boolean {
  if (!plot) return true;
  return getBlockWorldParts(block).every((p) => isInsidePlot(p, plot));
}

export function isInsidePlot(
  rect: { xFt: number; yFt: number; widthFt: number; depthFt: number },
  plot: PlotConfig | null
): boolean {
  if (!plot) return true;
  return (
    rect.xFt >= -EPS &&
    rect.yFt >= -EPS &&
    rect.xFt + rect.widthFt <= plot.widthFt + EPS &&
    rect.yFt + rect.depthFt <= plot.depthFt + EPS
  );
}

export function snapValueToStep(val: number, step: number): number {
  if (step <= 0) return val;
  return Math.round(val / step) * step;
}

/**
 * Computes magnetic edge-to-edge / alignment snapping against neighbor blocks,
 * plot boundaries, and the grid, plus optional collision-free side-by-side docking.
 */
export function snapBlockPosition(params: {
  candidateX: number;
  candidateY: number;
  widthFt: number;
  depthFt: number;
  movingId: string;
  movingType?: RoomBlockType;
  movingParts?: BlockPart[];
  peers: FloorBlock[];
  referencePeers?: FloorBlock[];
  plot: PlotConfig | null;
  snapToBlocks: boolean;
  snapToGrid: boolean;
  preventOverlap: boolean;
  gridStepFt: number;
  snapThresholdFt: number;
}): SnapMoveResult {
  const {
    candidateX,
    candidateY,
    widthFt,
    depthFt,
    movingId,
    movingType,
    movingParts,
    peers,
    referencePeers = [],
    plot,
    snapToBlocks,
    snapToGrid,
    preventOverlap,
    gridStepFt,
    snapThresholdFt,
  } = params;

  const others = peers.filter((b) => b.id !== movingId);

  let bestDx = Infinity;
  let bestDy = Infinity;
  let snappedX = candidateX;
  let snappedY = candidateY;
  let bestXGuide: SnapGuide | null = null;
  let bestYGuide: SnapGuide | null = null;

  const testX = (targetX: number, guidePos: number, startFt: number, endFt: number, kind: SnapGuide['kind']) => {
    const dist = Math.abs(targetX - candidateX);
    if (dist <= snapThresholdFt && dist < bestDx) {
      bestDx = dist;
      snappedX = targetX;
      bestXGuide = { axis: 'x', posFt: guidePos, startFt, endFt, kind };
    }
  };

  const testY = (targetY: number, guidePos: number, startFt: number, endFt: number, kind: SnapGuide['kind']) => {
    const dist = Math.abs(targetY - candidateY);
    if (dist <= snapThresholdFt && dist < bestDy) {
      bestDy = dist;
      snappedY = targetY;
      bestYGuide = { axis: 'y', posFt: guidePos, startFt, endFt, kind };
    }
  };

  if (snapToBlocks) {
    const snapTargets = referencePeers.length > 0 ? [...others, ...referencePeers] : others;
    const moving = peers.find(p => p.id === movingId);
    for (const p of snapTargets) {
      if (moving && containsFixture(moving, p)) continue;
      const pRight = p.xFt + p.widthFt;
      const pBottom = p.yFt + p.depthFt;
      const minY = Math.min(candidateY, p.yFt);
      const maxY = Math.max(candidateY + depthFt, pBottom);
      const minX = Math.min(candidateX, p.xFt);
      const maxX = Math.max(candidateX + widthFt, pRight);

      // Side-by-side edge docking (flush touch)
      testX(pRight, pRight, minY, maxY, 'block');
      testX(p.xFt - widthFt, p.xFt, minY, maxY, 'block');
      testY(pBottom, pBottom, minX, maxX, 'block');
      testY(p.yFt - depthFt, p.yFt, minX, maxX, 'block');

      // Edge-to-edge alignment
      testX(p.xFt, p.xFt, minY, maxY, 'block');
      testX(pRight - widthFt, pRight, minY, maxY, 'block');
      testY(p.yFt, p.yFt, minX, maxX, 'block');
      testY(pBottom - depthFt, pBottom, minX, maxX, 'block');
    }
  }

  if (plot) {
    const minY = Math.min(candidateY, 0);
    const maxY = Math.max(candidateY + depthFt, plot.depthFt);
    const minX = Math.min(candidateX, 0);
    const maxX = Math.max(candidateX + widthFt, plot.widthFt);

    // Outer plot walls
    testX(0, 0, minY, maxY, 'plot');
    testX(plot.widthFt - widthFt, plot.widthFt, minY, maxY, 'plot');
    testY(0, 0, minX, maxX, 'plot');
    testY(plot.depthFt - depthFt, plot.depthFt, minX, maxX, 'plot');

    // Setback lines if configured
    if (plot.setbackLeftFt > 0) testX(plot.setbackLeftFt, plot.setbackLeftFt, 0, plot.depthFt, 'setback');
    if (plot.setbackRightFt > 0) {
      const rx = plot.widthFt - plot.setbackRightFt;
      testX(rx - widthFt, rx, 0, plot.depthFt, 'setback');
    }
    if (plot.setbackBackFt > 0) testY(plot.setbackBackFt, plot.setbackBackFt, 0, plot.widthFt, 'setback');
    if (plot.setbackFrontFt > 0) {
      const fy = plot.depthFt - plot.setbackFrontFt;
      testY(fy - depthFt, fy, 0, plot.widthFt, 'setback');
    }
  }

  if (snapToGrid) {
    if (bestDx === Infinity) {
      snappedX = snapValueToStep(candidateX, gridStepFt);
    }
    if (bestDy === Infinity) {
      snappedY = snapValueToStep(candidateY, gridStepFt);
    }
  }

  // Round floating noise cleanly
  snappedX = Math.round(snappedX * 1000) / 1000;
  snappedY = Math.round(snappedY * 1000) / 1000;

  // Collision-aware push-out / docking if preventOverlap is enabled
  const solidOthers = movingType
    ? others.filter((p) => blocksShouldAvoidOverlap(movingType, p.type))
    : others;

  if (preventOverlap) {
    const resolved = resolveSideBySideCollision(
      snappedX,
      snappedY,
      widthFt,
      depthFt,
      solidOthers,
      candidateX,
      candidateY,
      movingParts
    );
    snappedX = resolved.xFt;
    snappedY = resolved.yFt;
  }

  const candidateWorldParts =
    movingParts && movingParts.length > 1
      ? movingParts.map((p) => ({
          xFt: snappedX + p.dxFt,
          yFt: snappedY + p.dyFt,
          widthFt: p.widthFt,
          depthFt: p.depthFt,
        }))
      : [{ xFt: snappedX, yFt: snappedY, widthFt, depthFt }];
  const overlaps =
    preventOverlap &&
    solidOthers.some((other) => candidateWorldParts.some((cp) => rectOverlapsBlock(cp, other)));
  const outOfPlot = candidateWorldParts.some((cp) => !isInsidePlot(cp, plot));

  const guides: SnapGuide[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);

  return {
    xFt: snappedX,
    yFt: snappedY,
    guides,
    overlaps,
    outOfPlot,
  };
}

function resolveSideBySideCollision(
  xFt: number,
  yFt: number,
  widthFt: number,
  depthFt: number,
  others: FloorBlock[],
  origX: number,
  origY: number,
  movingParts?: BlockPart[]
): { xFt: number; yFt: number } {
  let curX = xFt;
  let curY = yFt;

  const findHit = (tx: number, ty: number) => {
    const parts =
      movingParts && movingParts.length > 1
        ? movingParts.map((p) => ({
            xFt: tx + p.dxFt,
            yFt: ty + p.dyFt,
            widthFt: p.widthFt,
            depthFt: p.depthFt,
          }))
        : [{ xFt: tx, yFt: ty, widthFt, depthFt }];
    return others.find((p) => parts.some((mp) => rectOverlapsBlock(mp, p)));
  };

  for (let pass = 0; pass < 4; pass++) {
    const hit = findHit(curX, curY);
    if (!hit) break;

    const candidates = [
      { x: hit.xFt - widthFt, y: curY }, // dock left of hit
      { x: hit.xFt + hit.widthFt, y: curY }, // dock right of hit
      { x: curX, y: hit.yFt - depthFt }, // dock above hit
      { x: curX, y: hit.yFt + hit.depthFt }, // dock below hit
    ].filter((c) => !findHit(c.x, c.y));

    if (candidates.length === 0) break;

    candidates.sort((a, b) => {
      const da = Math.hypot(a.x - origX, a.y - origY);
      const db = Math.hypot(b.x - origX, b.y - origY);
      return da - db;
    });

    curX = Math.round(candidates[0].x * 1000) / 1000;
    curY = Math.round(candidates[0].y * 1000) / 1000;
  }

  return { xFt: curX, yFt: curY };
}

/**
 * Finds a clean non-overlapping starting position when adding a new block via click.
 */
export function findNextBlockPosition(params: {
  widthFt: number;
  depthFt: number;
  peers: FloorBlock[];
  plot: PlotConfig | null;
  gridStepFt: number;
}): { xFt: number; yFt: number } {
  const { widthFt, depthFt, peers, plot, gridStepFt } = params;
  const startX = plot ? Math.max(0, plot.setbackLeftFt) : 0;
  const startY = plot ? Math.max(0, plot.setbackBackFt) : 0;

  if (peers.length === 0) {
    return { xFt: startX, yFt: startY };
  }

  // Try docking flush to the right or bottom of existing blocks first
  const candidates: Array<{ xFt: number; yFt: number }> = [];
  for (const b of peers) {
    candidates.push({ xFt: b.xFt + b.widthFt, yFt: b.yFt });
    candidates.push({ xFt: b.xFt, yFt: b.yFt + b.depthFt });
  }

  for (const c of candidates) {
    const rect = { xFt: c.xFt, yFt: c.yFt, widthFt, depthFt };
    const overlaps = peers.some((p) => rectOverlapsBlock(rect, p));
    if (!overlaps && (!plot || isInsidePlot(rect, plot))) {
      return c;
    }
  }

  // Fallback: place below bounding box
  const maxBottom = Math.max(...peers.map((b) => b.yFt + b.depthFt));
  return {
    xFt: startX,
    yFt: snapValueToStep(maxBottom, gridStepFt),
  };
}
