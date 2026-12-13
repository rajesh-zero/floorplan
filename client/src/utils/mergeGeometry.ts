import type { BlockPart, FloorBlock } from '../types/floor';
import { isNonAreaOverlayBlock } from './blocks';

export interface WorldRect {
  xFt: number;
  yFt: number;
  widthFt: number;
  depthFt: number;
}

const ATTACH_TOL_FT = 0.08;
const GRID_EPS = 0.001;

export function getBlockWorldParts(block: FloorBlock): WorldRect[] {
  if (Array.isArray(block.parts) && block.parts.length > 1) {
    return block.parts.map((p) => ({
      xFt: block.xFt + p.dxFt,
      yFt: block.yFt + p.dyFt,
      widthFt: p.widthFt,
      depthFt: p.depthFt,
    }));
  }
  return [
    {
      xFt: block.xFt,
      yFt: block.yFt,
      widthFt: block.widthFt,
      depthFt: block.depthFt,
    },
  ];
}

function buildCompressionGrid(rects: WorldRect[]) {
  const rawXs: number[] = [];
  const rawYs: number[] = [];
  for (const r of rects) {
    if (r.widthFt <= GRID_EPS || r.depthFt <= GRID_EPS) continue;
    rawXs.push(r.xFt, r.xFt + r.widthFt);
    rawYs.push(r.yFt, r.yFt + r.depthFt);
  }
  const dedupe = (arr: number[]) => {
    const sorted = [...arr].sort((a, b) => a - b);
    const out: number[] = [];
    for (const v of sorted) {
      if (out.length === 0 || v - out[out.length - 1] > GRID_EPS) {
        out.push(v);
      }
    }
    return out;
  };
  const xs = dedupe(rawXs);
  const ys = dedupe(rawYs);
  const nx = Math.max(0, xs.length - 1);
  const ny = Math.max(0, ys.length - 1);
  const grid: boolean[][] = Array.from({ length: nx }, () => Array(ny).fill(false));

  for (let ix = 0; ix < nx; ix++) {
    const cx = (xs[ix] + xs[ix + 1]) / 2;
    for (let iy = 0; iy < ny; iy++) {
      const cy = (ys[iy] + ys[iy + 1]) / 2;
      for (const r of rects) {
        if (
          cx >= r.xFt - 1e-6 &&
          cx <= r.xFt + r.widthFt + 1e-6 &&
          cy >= r.yFt - 1e-6 &&
          cy <= r.yFt + r.depthFt + 1e-6
        ) {
          grid[ix][iy] = true;
          break;
        }
      }
    }
  }
  return { xs, ys, nx, ny, grid };
}

export function getRectsUnionAreaSqFt(rects: WorldRect[]): number {
  const { xs, ys, nx, ny, grid } = buildCompressionGrid(rects);
  let area = 0;
  for (let ix = 0; ix < nx; ix++) {
    const w = xs[ix + 1] - xs[ix];
    for (let iy = 0; iy < ny; iy++) {
      if (grid[ix][iy]) {
        area += w * (ys[iy + 1] - ys[iy]);
      }
    }
  }
  return area;
}

export function getBlockAreaSqFt(block: FloorBlock): number {
  if (!block.parts || block.parts.length <= 1) {
    return block.widthFt * block.depthFt;
  }
  return getRectsUnionAreaSqFt(getBlockWorldParts(block));
}

export interface Point2D {
  xFt: number;
  yFt: number;
}

/**
 * Extracts closed clockwise orthogonal boundary loops from a union of rectangles.
 */
export function getUnionBoundaryLoops(rects: WorldRect[]): Point2D[][] {
  const { xs, ys, nx, ny, grid } = buildCompressionGrid(rects);
  if (nx === 0 || ny === 0) return [];

  interface DirectedEdge {
    sx: number;
    sy: number;
    ex: number;
    ey: number;
    used: boolean;
  }
  const edges: DirectedEdge[] = [];
  const key = (ix: number, iy: number) => `${ix},${iy}`;
  const outByStart = new Map<string, number[]>();
  const addEdge = (sx: number, sy: number, ex: number, ey: number) => {
    const idx = edges.length;
    edges.push({ sx, sy, ex, ey, used: false });
    const k = key(sx, sy);
    const list = outByStart.get(k);
    if (list) list.push(idx);
    else outByStart.set(k, [idx]);
  };

  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      if (!grid[ix][iy]) continue;
      if (iy === 0 || !grid[ix][iy - 1]) addEdge(ix, iy, ix + 1, iy); // Top -> right
      if (ix === nx - 1 || !grid[ix + 1][iy]) addEdge(ix + 1, iy, ix + 1, iy + 1); // Right -> down
      if (iy === ny - 1 || !grid[ix][iy + 1]) addEdge(ix + 1, iy + 1, ix, iy + 1); // Bottom -> left
      if (ix === 0 || !grid[ix - 1][iy]) addEdge(ix, iy + 1, ix, iy); // Left -> up
    }
  }

  const loops: Point2D[][] = [];
  for (let i = 0; i < edges.length; i++) {
    if (edges[i].used) continue;
    const rawPts: Point2D[] = [];
    let curIdx: number | undefined = i;
    const startSx = edges[i].sx;
    const startSy = edges[i].sy;

    while (curIdx !== undefined) {
      const e: DirectedEdge = edges[curIdx];
      if (e.used) break;
      e.used = true;
      rawPts.push({ xFt: xs[e.sx], yFt: ys[e.sy] });
      if (e.ex === startSx && e.ey === startSy) break;

      const candidates: number[] = (outByStart.get(key(e.ex, e.ey)) || []).filter(
        (idx) => !edges[idx].used
      );
      if (candidates.length === 0) break;
      if (candidates.length === 1) {
        curIdx = candidates[0];
      } else {
        // Prefer turning right at pinching corners to keep loops simple
        const dirX = Math.sign(e.ex - e.sx);
        const dirY = Math.sign(e.ey - e.sy);
        candidates.sort((aIdx, bIdx) => {
          const ea = edges[aIdx];
          const eb = edges[bIdx];
          const score = (ed: DirectedEdge) => {
            const nxDir = Math.sign(ed.ex - ed.sx);
            const nyDir = Math.sign(ed.ey - ed.sy);
            const cross = dirX * nyDir - dirY * nxDir; // >0 = right turn in screen coords
            const dot = dirX * nxDir + dirY * nyDir;
            return cross > 0 ? 0 : dot > 0 ? 1 : 2;
          };
          return score(ea) - score(eb);
        });
        curIdx = candidates[0];
      }
    }

    // Simplify collinear vertices
    if (rawPts.length >= 3) {
      const clean: Point2D[] = [];
      for (let p = 0; p < rawPts.length; p++) {
        const prev = rawPts[(p - 1 + rawPts.length) % rawPts.length];
        const curr = rawPts[p];
        const next = rawPts[(p + 1) % rawPts.length];
        const colX = Math.abs(prev.xFt - curr.xFt) < 1e-4 && Math.abs(curr.xFt - next.xFt) < 1e-4;
        const colY = Math.abs(prev.yFt - curr.yFt) < 1e-4 && Math.abs(curr.yFt - next.yFt) < 1e-4;
        if (!colX && !colY) {
          clean.push(curr);
        }
      }
      if (clean.length >= 3) loops.push(clean);
    }
  }
  return loops;
}

export function getBlockUnionSvgPath(block: FloorBlock, pxPerFt: number): string {
  const loops = getUnionBoundaryLoops(getBlockWorldParts(block));
  return loops
    .map((loop) =>
      loop
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${(pt.xFt * pxPerFt).toFixed(2)} ${(pt.yFt * pxPerFt).toFixed(2)}`)
        .join(' ') + ' Z'
    )
    .join(' ');
}

export function getBlockPrimaryLabelRect(block: FloorBlock): WorldRect {
  const parts = getBlockWorldParts(block);
  if (parts.length <= 1) return parts[0];
  let best = parts[0];
  let bestArea = best.widthFt * best.depthFt;
  for (let i = 1; i < parts.length; i++) {
    const area = parts[i].widthFt * parts[i].depthFt;
    if (area > bestArea) {
      best = parts[i];
      bestArea = area;
    }
  }
  return best;
}

function rectsAttachedOrOverlapping(a: WorldRect, b: WorldRect): boolean {
  const ax2 = a.xFt + a.widthFt;
  const ay2 = a.yFt + a.depthFt;
  const bx2 = b.xFt + b.widthFt;
  const by2 = b.yFt + b.depthFt;

  const overlapX = Math.min(ax2, bx2) - Math.max(a.xFt, b.xFt);
  const overlapY = Math.min(ay2, by2) - Math.max(a.yFt, b.yFt);

  const touchingV =
    (Math.abs(ax2 - b.xFt) <= ATTACH_TOL_FT || Math.abs(bx2 - a.xFt) <= ATTACH_TOL_FT) &&
    overlapY > ATTACH_TOL_FT;
  const touchingH =
    (Math.abs(ay2 - b.yFt) <= ATTACH_TOL_FT || Math.abs(by2 - a.yFt) <= ATTACH_TOL_FT) &&
    overlapX > ATTACH_TOL_FT;
  const overlapping = overlapX > ATTACH_TOL_FT && overlapY > ATTACH_TOL_FT;

  return touchingV || touchingH || overlapping;
}

export function isMergeableBlockType(block: FloorBlock): boolean {
  return !isNonAreaOverlayBlock(block.type) && block.type !== 'staircase';
}

export function blocksAreAttached(a: FloorBlock, b: FloorBlock): boolean {
  if (a.id === b.id || a.floor !== b.floor || a.type !== b.type) return false;
  if (!isMergeableBlockType(a) || !isMergeableBlockType(b)) return false;
  const partsA = getBlockWorldParts(a);
  const partsB = getBlockWorldParts(b);
  for (const pa of partsA) {
    for (const pb of partsB) {
      if (rectsAttachedOrOverlapping(pa, pb)) return true;
    }
  }
  return false;
}

/**
 * Finds direct attached neighbors of the same type + full connected component on the same floor.
 */
export function findMergeCandidates(target: FloorBlock, allFloorBlocks: FloorBlock[]): {
  directNeighbors: FloorBlock[];
  connectedGroup: FloorBlock[];
} {
  if (!isMergeableBlockType(target)) {
    return { directNeighbors: [], connectedGroup: [] };
  }
  const sameType = allFloorBlocks.filter((b) => b.id !== target.id && b.floor === target.floor && b.type === target.type);
  const directNeighbors = sameType.filter((b) => blocksAreAttached(target, b));

  const visited = new Set<string>([target.id]);
  const queue: FloorBlock[] = [target];
  const connectedGroup: FloorBlock[] = [];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const cand of sameType) {
      if (!visited.has(cand.id) && blocksAreAttached(cur, cand)) {
        visited.add(cand.id);
        queue.push(cand);
        connectedGroup.push(cand);
      }
    }
  }

  return { directNeighbors, connectedGroup };
}

export function mergeBlocksIntoOne(primary: FloorBlock, others: FloorBlock[]): FloorBlock {
  const all = [primary, ...others];
  const rawRects = all.flatMap(getBlockWorldParts);
  const round3 = (n: number) => Math.round(n * 1000) / 1000;

  const minX = round3(Math.min(...rawRects.map((r) => r.xFt)));
  const minY = round3(Math.min(...rawRects.map((r) => r.yFt)));
  const maxX = round3(Math.max(...rawRects.map((r) => r.xFt + r.widthFt)));
  const maxY = round3(Math.max(...rawRects.map((r) => r.yFt + r.depthFt)));
  const bboxW = round3(maxX - minX);
  const bboxD = round3(maxY - minY);

  const unionArea = getRectsUnionAreaSqFt(rawRects);
  const isSingleRect = Math.abs(unionArea - bboxW * bboxD) < 0.05;

  const normalizedParts: BlockPart[] | undefined = isSingleRect
    ? undefined
    : rawRects.map((r) => ({
        dxFt: round3(r.xFt - minX),
        dyFt: round3(r.yFt - minY),
        widthFt: round3(r.widthFt),
        depthFt: round3(r.depthFt),
      }));

  return {
    ...primary,
    xFt: minX,
    yFt: minY,
    widthFt: bboxW,
    depthFt: bboxD,
    parts: normalizedParts,
    locked: false,
  };
}

export function rotateBlockWithParts(block: FloorBlock): Partial<FloorBlock> {
  const nextRot = (((block.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270;
  const nextW = block.depthFt;
  const nextD = block.widthFt;
  if (!block.parts || block.parts.length <= 1) {
    return {
      rotation: nextRot,
      widthFt: nextW,
      depthFt: nextD,
    };
  }
  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  const nextParts: BlockPart[] = block.parts.map((p) => ({
    dxFt: round3(block.depthFt - (p.dyFt + p.depthFt)),
    dyFt: round3(p.dxFt),
    widthFt: round3(p.depthFt),
    depthFt: round3(p.widthFt),
  }));
  return {
    rotation: nextRot,
    widthFt: nextW,
    depthFt: nextD,
    parts: nextParts,
  };
}

export function scalePartsForResize(
  parts: BlockPart[] | undefined,
  oldW: number,
  oldD: number,
  nextW: number,
  nextD: number
): BlockPart[] | undefined {
  if (!parts || parts.length <= 1 || oldW <= 0 || oldD <= 0) return undefined;
  const sx = nextW / oldW;
  const sy = nextD / oldD;
  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  return parts.map((p) => ({
    dxFt: round3(p.dxFt * sx),
    dyFt: round3(p.dyFt * sy),
    widthFt: Math.max(0.2, round3(p.widthFt * sx)),
    depthFt: Math.max(0.2, round3(p.depthFt * sy)),
  }));
}

export function splitMergedBlock(
  block: FloorBlock,
  makeId: () => string
): FloorBlock[] {
  if (!block.parts || block.parts.length <= 1) return [block];
  return block.parts.map((p, idx) => ({
    ...block,
    id: idx === 0 ? block.id : makeId(),
    label: idx === 0 ? block.label : `${block.label} ${idx + 1}`,
    xFt: Math.round((block.xFt + p.dxFt) * 1000) / 1000,
    yFt: Math.round((block.yFt + p.dyFt) * 1000) / 1000,
    widthFt: p.widthFt,
    depthFt: p.depthFt,
    parts: undefined,
  }));
}
