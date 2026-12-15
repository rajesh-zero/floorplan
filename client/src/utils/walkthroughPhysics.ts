import { fixtureGeometry, isFixture } from './fixtures';
import type { BlockDoorConfig, DoorWall, FloorBlock } from '../types/floor';
import { getBlockDoors, getBlockWindows, isGateBlock, isNonAreaOverlayBlock } from './blocks';
import { getBlockWorldParts, getUnionBoundaryLoops } from './mergeGeometry';

export interface WallSegment2D {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  yMin: number;
  yMax: number;
}

export function railingCenterline({ xFt, yFt, widthFt, depthFt }: FloorBlock) {
  const horizontal = widthFt >= depthFt;
  const x1 = horizontal ? xFt : xFt + widthFt / 2;
  const z1 = horizontal ? yFt + depthFt / 2 : yFt;
  return { x1, z1, x2: horizontal ? xFt + widthFt : x1, z2: horizontal ? z1 : yFt + depthFt };
}

export interface FloorPad {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  yTop: number;
}

export interface StairRamp {
  block: FloorBlock;
  baseY: number;
  heightFt: number;
}

export interface StairRailingSegment {
  x1: number;
  y1: number;
  z1: number;
  x2: number;
  y2: number;
  z2: number;
  colYMin: number;
  colYMax: number;
  isInterior?: boolean;
}

export interface CutoutInterval {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

const WALL_EPS = 0.25;

function mergeRanges(ranges: Array<[number, number]>): Array<[number, number]> {
  if (ranges.length === 0) return [];
  const sorted = [...ranges].sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const [s, e] = sorted[i];
    const last = merged[merged.length - 1];
    if (s <= last[1] + 0.05) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }
  return merged;
}

function projectPartsAlongEdge(params: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  peers: FloorBlock[];
}): Array<[number, number]> {
  const { x1, y1, x2, y2, peers } = params;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const edgeLen = Math.hypot(dx, dy);
  if (edgeLen < 0.25) return [];

  const isHoriz = Math.abs(dy) < 1e-3;
  const edgeCoord = isHoriz ? y1 : x1;
  const raw: Array<[number, number]> = [];

  for (const peer of peers) {
    for (const part of getBlockWorldParts(peer)) {
      if (isHoriz) {
        if (part.yFt - WALL_EPS > edgeCoord || part.yFt + part.depthFt + WALL_EPS < edgeCoord) {
          continue;
        }
        const posA = dx >= 0 ? part.xFt - x1 : x1 - part.xFt;
        const posB = dx >= 0 ? part.xFt + part.widthFt - x1 : x1 - (part.xFt + part.widthFt);
        const u0 = Math.max(0.03, Math.min(posA, posB));
        const u1 = Math.min(edgeLen - 0.03, Math.max(posA, posB));
        if (u1 - u0 >= 0.35) raw.push([u0, u1]);
      } else {
        if (part.xFt - WALL_EPS > edgeCoord || part.xFt + part.widthFt + WALL_EPS < edgeCoord) {
          continue;
        }
        const posA = dy >= 0 ? part.yFt - y1 : y1 - part.yFt;
        const posB = dy >= 0 ? part.yFt + part.depthFt - y1 : y1 - (part.yFt + part.depthFt);
        const u0 = Math.max(0.03, Math.min(posA, posB));
        const u1 = Math.min(edgeLen - 0.03, Math.max(posA, posB));
        if (u1 - u0 >= 0.35) raw.push([u0, u1]);
      }
    }
  }

  return mergeRanges(raw);
}

/**
 * Computes edge spans where an upper-floor corridor or balcony overlooks a
 * double-height hall or open-to-sky void below.
 */
export function getVoidIntervalsForEdge(params: {
  block: FloorBlock;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  allBlocks: FloorBlock[];
  floors: number[];
}): Array<{ u0: number; u1: number; x1: number; z1: number; x2: number; z2: number }> {
  const { block, x1, y1, x2, y2, allBlocks, floors } = params;
  if (block.type !== 'corridor' && block.type !== 'balcony') return [];

  const sortedFloors = [...floors].sort((a, b) => a - b);
  const curIdx = sortedFloors.indexOf(block.floor);
  if (curIdx <= 0) return [];
  const prevFl = sortedFloors[curIdx - 1];

  const voidPeers = allBlocks.filter(
    (peer) =>
      peer.floor < block.floor &&
      (peer.type === 'open_to_sky' || (peer.type === 'double_height_hall' && peer.floor === prevFl))
  );
  if (voidPeers.length === 0) return [];

  const dx = x2 - x1;
  const dy = y2 - y1;
  const edgeLen = Math.hypot(dx, dy);
  if (edgeLen < 0.25) return [];
  const ux = dx / edgeLen;
  const uy = dy / edgeLen;

  return projectPartsAlongEdge({ x1, y1, x2, y2, peers: voidPeers }).map(([u0, u1]) => ({
    u0,
    u1,
    x1: x1 + ux * u0,
    z1: y1 + uy * u0,
    x2: x1 + ux * u1,
    z2: y1 + uy * u1,
  }));
}

function appendContextVoidCutouts(params: {
  block: FloorBlock;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  wallHeightFt: number;
  allBlocks?: FloorBlock[];
  floors?: number[];
  floorHeightsFt?: Record<number, number>;
  includeVoidOpenings?: boolean;
  cutouts: CutoutInterval[];
}) {
  const {
    block,
    x1,
    y1,
    x2,
    y2,
    wallHeightFt,
    allBlocks,
    floors,
    floorHeightsFt,
    includeVoidOpenings,
    cutouts,
  } = params;
  if (!allBlocks || !floors) return;

  // Open upper-story walls of a double_height_hall wherever upper-floor rooms/passages border it
  if (block.type === 'double_height_hall' && floorHeightsFt) {
    const sortedFloors = [...floors].sort((a, b) => a - b);
    const idx = sortedFloors.indexOf(block.floor);
    const nextFl = idx >= 0 && idx + 1 < sortedFloors.length ? sortedFloors[idx + 1] : null;
    if (nextFl !== null) {
      const lowerH = floorHeightsFt[block.floor] || 10;
      const upperH = floorHeightsFt[nextFl] || 10;
      if (wallHeightFt > lowerH + 0.5) {
        const v0 = lowerH + 0.05;
        const v1 = Math.min(wallHeightFt - 0.04, lowerH + upperH);
        if (v1 - v0 >= 0.3) {
          const upperPeers = allBlocks.filter(
            (peer) =>
              peer.floor === nextFl &&
              !isNonAreaOverlayBlock(peer.type) &&
              !isGateBlock(peer.type) &&
              peer.type !== 'boundary_wall' &&
              peer.type !== 'grill_wall'
          );
          for (const [u0, u1] of projectPartsAlongEdge({ x1, y1, x2, y2, peers: upperPeers })) {
            cutouts.push({ u0, u1, v0, v1 });
          }
        }
      }
    }
  }

  // Open upper-floor corridor/balcony walls overlooking double-height hall or open-to-sky voids
  if (includeVoidOpenings && (block.type === 'corridor' || block.type === 'balcony')) {
    const v0 = 0.02;
    const v1 = wallHeightFt - 0.04;
    if (v1 - v0 >= 0.3) {
      for (const span of getVoidIntervalsForEdge({ block, x1, y1, x2, y2, allBlocks, floors })) {
        cutouts.push({ u0: span.u0, u1: span.u1, v0, v1 });
      }
    }
  }
}

function hasSolidWallAlongStairRailing(
  r: StairRailingSegment,
  stairBlock: FloorBlock,
  allBlocks: FloorBlock[]
): boolean {
  const dx = r.x2 - r.x1;
  const dz = r.z2 - r.z1;
  const segLen = Math.hypot(dx, dz);
  if (segLen < 0.25) return false;

  const isHoriz = Math.abs(dz) < 1e-3;
  const isVert = Math.abs(dx) < 1e-3;
  if (!isHoriz && !isVert) return false;

  const segCoord = isHoriz ? r.z1 : r.x1;
  const sMin = isHoriz ? Math.min(r.x1, r.x2) : Math.min(r.z1, r.z2);
  const sMax = isHoriz ? Math.max(r.x1, r.x2) : Math.max(r.z1, r.z2);
  const sameFloorBlocks = allBlocks.filter((b) => b.floor === stairBlock.floor);

  const solidPeers = allBlocks.filter((peer) => {
    if (
      !(
        peer.floor === stairBlock.floor ||
        (peer.type === 'double_height_hall' && peer.floor === stairBlock.floor - 1)
      )
    ) {
      return false;
    }
    if (peer.id === stairBlock.id) {
      // Staircase renders its own enclosing walls whenever it has doors or windows
      return (
        getBlockDoors(peer).some((d) => d.enabled) ||
        getBlockWindows(peer).some((w) => w.enabled)
      );
    }
    return (
      !isNonAreaOverlayBlock(peer.type) &&
      !isGateBlock(peer.type) &&
      peer.type !== 'staircase' &&
      peer.type !== 'garden' &&
      peer.type !== 'porch' &&
      peer.type !== 'entry_veranda' &&
      peer.type !== 'open_to_sky' &&
      peer.type !== 'grill_wall'
    );
  });

  for (const peer of solidPeers) {
    const parts = getBlockWorldParts(peer);
    if (peer.type === 'boundary_wall') {
      for (const p of parts) {
        if (isHoriz) {
          if (p.yFt - 0.55 > segCoord || p.yFt + p.depthFt + 0.55 < segCoord) continue;
          const overlap = Math.min(sMax, p.xFt + p.widthFt) - Math.max(sMin, p.xFt);
          if (overlap >= segLen * 0.5) return true;
        } else {
          if (p.xFt - 0.55 > segCoord || p.xFt + p.widthFt + 0.55 < segCoord) continue;
          const overlap = Math.min(sMax, p.yFt + p.depthFt) - Math.max(sMin, p.yFt);
          if (overlap >= segLen * 0.5) return true;
        }
      }
      continue;
    }

    const edges: Array<[number, number, number, number]> =
      parts.length > 1
        ? getUnionBoundaryLoops(parts).flatMap((loop) =>
            loop.map((a, i) => {
              const bPt = loop[(i + 1) % loop.length];
              return [a.xFt, a.yFt, bPt.xFt, bPt.yFt] as [number, number, number, number];
            })
          )
        : [
            [peer.xFt, peer.yFt, peer.xFt + peer.widthFt, peer.yFt],
            [peer.xFt, peer.yFt + peer.depthFt, peer.xFt + peer.widthFt, peer.yFt + peer.depthFt],
            [peer.xFt, peer.yFt, peer.xFt, peer.yFt + peer.depthFt],
            [peer.xFt + peer.widthFt, peer.yFt, peer.xFt + peer.widthFt, peer.yFt + peer.depthFt],
          ];

    for (const [ex1, ey1, ex2, ey2] of edges) {
      const edgeHoriz = Math.abs(ey2 - ey1) < 1e-3;
      if (edgeHoriz !== isHoriz) continue;
      const edgeCoord = edgeHoriz ? ey1 : ex1;
      if (Math.abs(edgeCoord - segCoord) > 0.45) continue;

      const eMin = edgeHoriz ? Math.min(ex1, ex2) : Math.min(ey1, ey2);
      const eMax = edgeHoriz ? Math.max(ex1, ex2) : Math.max(ey1, ey2);
      const ovStart = Math.max(sMin, eMin);
      const ovEnd = Math.min(sMax, eMax);
      const overlap = ovEnd - ovStart;
      if (overlap < segLen * 0.5) continue;

      // Check if the peer wall has an open walk-through cutout (e.g. doorless opening) removing the wall here
      const edgeLen = Math.hypot(ex2 - ex1, ey2 - ey1);
      const edgeCutouts = getCutoutsForEdgeSegment({
        block: peer,
        x1: ex1,
        y1: ey1,
        x2: ex2,
        y2: ey2,
        wallHeightFt: 10,
        sameFloorBlocks,
        includeAllDoors: true,
      }).filter((c) => c.v0 <= 0.15);

      const dir = edgeHoriz ? ex2 - ex1 : ey2 - ey1;
      const edgeOrigin = edgeHoriz ? ex1 : ey1;
      const uOv0 = Math.min(dir >= 0 ? ovStart - edgeOrigin : edgeOrigin - ovStart, dir >= 0 ? ovEnd - edgeOrigin : edgeOrigin - ovEnd);
      const uOv1 = Math.max(dir >= 0 ? ovStart - edgeOrigin : edgeOrigin - ovStart, dir >= 0 ? ovEnd - edgeOrigin : edgeOrigin - ovEnd);
      const openCutLen = edgeCutouts.reduce((acc, c) => {
        const cu0 = Math.max(0, Math.min(edgeLen, c.u0));
        const cu1 = Math.max(0, Math.min(edgeLen, c.u1));
        return acc + Math.max(0, Math.min(uOv1, cu1) - Math.max(uOv0, cu0));
      }, 0);

      if (openCutLen < overlap * 0.65) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Computes 3D metal guardrail segments (used by both 3D rendering and walkthrough collision)
 * along all open sides and inner drops of a staircase block, automatically omitting outer
 * railings where a solid room/boundary wall already sits flush against that side.
 */
export function getStaircaseRailings(
  block: FloorBlock,
  baseY: number,
  heightFt: number,
  forPhysics = false,
  allBlocks: FloorBlock[] = []
): StairRailingSegment[] {
  if (block.type !== 'staircase' || heightFt <= 0.2) return [];

  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localD = isOddRot ? block.widthFt : block.depthFt;
  const cx = block.xFt + block.widthFt / 2;
  const cz = block.yFt + block.depthFt / 2;
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dirSign = (block.stairDirection || 'cw') === 'ccw' ? -1 : 1;
  const railH = 3.0;

  const segments: StairRailingSegment[] = [];
  const pushLocal = (
    lx1: number,
    ly1: number,
    lz1: number,
    lx2: number,
    ly2: number,
    lz2: number,
    opts?: { customColYMin?: number; isInterior?: boolean }
  ) => {
    const sx1 = lx1 * dirSign;
    const sx2 = lx2 * dirSign;
    const x1 = cx + sx1 * cos - lz1 * sin;
    const z1 = cz + sx1 * sin + lz1 * cos;
    const x2 = cx + sx2 * cos - lz2 * sin;
    const z2 = cz + sx2 * sin + lz2 * cos;
    const y1 = baseY + ly1;
    const y2 = baseY + ly2;
    segments.push({
      x1,
      y1,
      z1,
      x2,
      y2,
      z2,
      colYMin: opts?.customColYMin !== undefined ? baseY + opts.customColYMin : Math.min(y1, y2),
      colYMax: Math.max(y1, y2) + railH,
      isInterior: opts?.isInterior,
    });
  };

  const variant = block.stairVariant || 'single';
  if (variant === 'single') {
    const inset = Math.min(0.14, localW * 0.1);
    pushLocal(-localW / 2 + inset, 0, localD / 2, -localW / 2 + inset, heightFt, -localD / 2);
    pushLocal(localW / 2 - inset, 0, localD / 2, localW / 2 - inset, heightFt, -localD / 2);
  } else if (variant === 'split_2') {
    const inset = Math.min(0.14, localW * 0.08);
    const landingD = localD * 0.28;
    const zLand = -localD / 2 + landingD;
    const runD = localD - landingD;
    const stepsPerFlight = Math.max(5, Math.min(10, Math.round(runD / 0.9)));
    const totalRisers = stepsPerFlight * 2 + 1;
    const rise = heightFt / totalRisers;
    const yFlight1End = stepsPerFlight * rise;
    const yLandingTop = (stepsPerFlight + 1) * rise;

    // Outer U-shaped perimeter railings
    pushLocal(-localW / 2 + inset, 0, localD / 2, -localW / 2 + inset, yFlight1End, zLand);
    pushLocal(-localW / 2 + inset, yLandingTop, zLand, -localW / 2 + inset, yLandingTop, -localD / 2 + inset);
    pushLocal(-localW / 2 + inset, yLandingTop, -localD / 2 + inset, localW / 2 - inset, yLandingTop, -localD / 2 + inset);
    pushLocal(localW / 2 - inset, yLandingTop, -localD / 2 + inset, localW / 2 - inset, yLandingTop, zLand);
    pushLocal(localW / 2 - inset, yLandingTop, zLand, localW / 2 - inset, heightFt, localD / 2);

    // Center divider railing between Flight 1 and Flight 2 (skip physics divider only if stair is ultra-narrow)
    if (!forPhysics || localW >= 3.8) {
      pushLocal(0, yLandingTop, zLand, 0, heightFt, localD / 2, {
        customColYMin: 0,
        isInterior: true,
      });
    }
  } else {
    const armW = Math.min(localW, localD) * 0.34;
    const inset = Math.min(0.14, armW * 0.12);
    const innerL = -localW / 2 + armW;
    const innerR = localW / 2 - armW;
    const innerT = -localD / 2 + armW;
    const rise = heightFt / 14;
    const y1End = 4 * rise;
    const y1Land = 5 * rise;
    const y2End = 9 * rise;
    const y2Land = 10 * rise;

    // Outer perimeter railings along 3 flights and 2 corner landings
    pushLocal(-localW / 2 + inset, 0, localD / 2, -localW / 2 + inset, y1End, innerT);
    pushLocal(-localW / 2 + inset, y1Land, innerT, -localW / 2 + inset, y1Land, -localD / 2 + inset);
    pushLocal(-localW / 2 + inset, y1Land, -localD / 2 + inset, innerL, y1Land, -localD / 2 + inset);
    pushLocal(innerL, y1Land, -localD / 2 + inset, innerR, y2End, -localD / 2 + inset);
    pushLocal(innerR, y2End, -localD / 2 + inset, localW / 2 - inset, y2Land, -localD / 2 + inset);
    pushLocal(localW / 2 - inset, y2Land, -localD / 2 + inset, localW / 2 - inset, y2Land, innerT);
    pushLocal(localW / 2 - inset, y2Land, innerT, localW / 2 - inset, heightFt, localD / 2);

    // Inner central-shaft guardrails (skip physics inner guard only if arm is ultra-narrow)
    if (!forPhysics || armW >= 1.8) {
      pushLocal(innerL, 0, localD / 2, innerL, y1End, innerT, { isInterior: true });
      pushLocal(innerL, y1Land, innerT, innerR, y2End, innerT, { isInterior: true });
      pushLocal(innerR, y2Land, innerT, innerR, heightFt, localD / 2, { isInterior: true });
    }
  }

  if (allBlocks.length === 0) return segments;

  return segments.filter(
    (seg) => seg.isInterior || !hasSolidWallAlongStairRailing(seg, block, allBlocks)
  );
}

/**
 * Computes opening cutouts along a given wall of `block`, including both
 * `block`'s own doors/open-windows AND any collinear doors on adjacent touching blocks.
 */
export function getWallCutouts(params: {
  block: FloorBlock;
  wall: DoorWall;
  wallHeightFt: number;
  sameFloorBlocks: FloorBlock[];
  renderSlidingGlass?: boolean;
  includeAllDoors: boolean;
  allBlocks?: FloorBlock[];
  floors?: number[];
  floorHeightsFt?: Record<number, number>;
  includeVoidOpenings?: boolean;
}): CutoutInterval[] {
  const {
    block,
    wall,
    wallHeightFt,
    sameFloorBlocks,
    includeAllDoors,
    allBlocks,
    floors,
    floorHeightsFt,
    includeVoidOpenings,
  } = params;
  const isHoriz = wall === 'top' || wall === 'bottom';
  const wallLen = isHoriz ? block.widthFt : block.depthFt;
  const wallStart = isHoriz ? block.xFt : block.yFt;
  const wallCoord =
    wall === 'top'
      ? block.yFt
      : wall === 'bottom'
        ? block.yFt + block.depthFt
        : wall === 'left'
          ? block.xFt
          : block.xFt + block.widthFt;

  const cutouts: CutoutInterval[] = [];

  const addDoorRange = (door: BlockDoorConfig, hostLen: number, hostStart: number) => {
    const maxDoorW = door.type === 'opening' ? hostLen : hostLen - 0.1;
    const doorW = Math.max(0.8, Math.min(door.widthFt, maxDoorW));
    const doorH = Math.max(0.8, Math.min(door.heightFt, Math.max(1, wallHeightFt)));
    const absStart = hostStart + Math.max(0, hostLen - doorW) * door.offsetRatio;
    const absEnd = absStart + doorW;
    const u0 = Math.max(0.03, absStart - wallStart);
    const u1 = Math.min(wallLen - 0.03, absEnd - wallStart);
    const v0 = 0.02;
    const v1 = Math.min(wallHeightFt - 0.04, doorH);
    if (u1 - u0 >= 0.25 && v1 - v0 >= 0.3) {
      cutouts.push({ u0, u1, v0, v1 });
    }
  };

  const isDoorCutoutActive = (door: BlockDoorConfig) =>
    door.enabled && (door.isOpen || door.type === 'opening' || includeAllDoors);

  // Own doors
  for (const door of getBlockDoors(block)) {
    if (door.wall !== wall || !isDoorCutoutActive(door)) continue;
    addDoorRange(door, wallLen, wallStart);
  }

  // Adjacent touching rooms' doors along the same shared wall line
  for (const peer of sameFloorBlocks) {
    if (peer.id === block.id) continue;
    for (const peerDoor of getBlockDoors(peer)) {
      if (!isDoorCutoutActive(peerDoor)) continue;

      const peerIsHoriz = peerDoor.wall === 'top' || peerDoor.wall === 'bottom';
      if (peerIsHoriz !== isHoriz) continue;

      const peerCoord =
        peerDoor.wall === 'top'
          ? peer.yFt
          : peerDoor.wall === 'bottom'
            ? peer.yFt + peer.depthFt
            : peerDoor.wall === 'left'
              ? peer.xFt
              : peer.xFt + peer.widthFt;
      if (Math.abs(peerCoord - wallCoord) > WALL_EPS) continue;

      const peerLen = peerIsHoriz ? peer.widthFt : peer.depthFt;
      const peerStart = peerIsHoriz ? peer.xFt : peer.yFt;
      addDoorRange(peerDoor, peerLen, peerStart);
    }
  }

  // Sliding panes need a clear wall opening even when the glass is closed.
  for (const w of getBlockWindows(block)) {
    if (!w.enabled || w.wall !== wall) continue;
    if (w.type === 'sliding' ? !params.renderSlidingGlass : !w.isOpen) continue;
    const winW = Math.max(0.8, Math.min(w.widthFt, wallLen - 0.1));
    const sillY = Math.min(Math.max(0, w.sillHeightFt), Math.max(0, wallHeightFt - 0.8));
    const winH = Math.max(0.6, Math.min(w.heightFt, Math.max(0.6, wallHeightFt - sillY)));
    const u0 = Math.max(0.04, Math.max(0, wallLen - winW) * w.offsetRatio);
    const u1 = Math.min(wallLen - 0.04, u0 + winW);
    const v0 = Math.max(0.04, sillY);
    const v1 = Math.min(wallHeightFt - 0.04, sillY + winH);
    if (u1 - u0 >= 0.2 && v1 - v0 >= 0.2) {
      cutouts.push({ u0, u1, v0, v1 });
    }
  }

  const ex1 = isHoriz ? block.xFt : wallCoord;
  const ey1 = isHoriz ? wallCoord : block.yFt;
  const ex2 = isHoriz ? block.xFt + block.widthFt : wallCoord;
  const ey2 = isHoriz ? wallCoord : block.yFt + block.depthFt;
  appendContextVoidCutouts({
    block,
    x1: ex1,
    y1: ey1,
    x2: ex2,
    y2: ey2,
    wallHeightFt,
    allBlocks,
    floors,
    floorHeightsFt,
    includeVoidOpenings,
    cutouts,
  });

  return cutouts;
}

/**
 * Projects door & open-window cutouts onto an arbitrary horizontal or vertical
 * polygon boundary edge `(x1, y1) -> (x2, y2)` (e.g. an outer edge of a merged block).
 */
export function getCutoutsForEdgeSegment(params: {
  block: FloorBlock;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  wallHeightFt: number;
  sameFloorBlocks: FloorBlock[];
  includeAllDoors: boolean;
  allBlocks?: FloorBlock[];
  floors?: number[];
  floorHeightsFt?: Record<number, number>;
  includeVoidOpenings?: boolean;
}): CutoutInterval[] {
  const {
    block,
    x1,
    y1,
    x2,
    y2,
    wallHeightFt,
    sameFloorBlocks,
    includeAllDoors,
    allBlocks,
    floors,
    floorHeightsFt,
    includeVoidOpenings,
  } = params;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const edgeLen = Math.hypot(dx, dy);
  if (edgeLen < 0.25) return [];

  const isHoriz = Math.abs(dy) < 1e-3;
  const edgeCoord = isHoriz ? y1 : x1;
  const cutouts: CutoutInterval[] = [];

  const projectInterval = (absA: number, absB: number, v0: number, v1: number) => {
    const posA = isHoriz ? (dx >= 0 ? absA - x1 : x1 - absA) : dy >= 0 ? absA - y1 : y1 - absA;
    const posB = isHoriz ? (dx >= 0 ? absB - x1 : x1 - absB) : dy >= 0 ? absB - y1 : y1 - absB;
    const u0 = Math.max(0.03, Math.min(posA, posB));
    const u1 = Math.min(edgeLen - 0.03, Math.max(posA, posB));
    if (u1 - u0 >= 0.2 && v1 - v0 >= 0.2) {
      cutouts.push({ u0, u1, v0, v1 });
    }
  };

  const checkDoor = (host: FloorBlock, door: BlockDoorConfig) => {
    if (!door.enabled || (!door.isOpen && door.type !== 'opening' && !includeAllDoors)) return;
    const doorHoriz = door.wall === 'top' || door.wall === 'bottom';
    if (doorHoriz !== isHoriz) return;
    const doorCoord =
      door.wall === 'top'
        ? host.yFt
        : door.wall === 'bottom'
          ? host.yFt + host.depthFt
          : door.wall === 'left'
            ? host.xFt
            : host.xFt + host.widthFt;
    if (Math.abs(doorCoord - edgeCoord) > WALL_EPS) return;

    const hostLen = doorHoriz ? host.widthFt : host.depthFt;
    const hostStart = doorHoriz ? host.xFt : host.yFt;
    const maxDoorW = door.type === 'opening' ? hostLen : hostLen - 0.1;
    const doorW = Math.max(0.8, Math.min(door.widthFt, maxDoorW));
    const doorH = Math.max(0.8, Math.min(door.heightFt, Math.max(1, wallHeightFt)));
    const absStart = hostStart + Math.max(0, hostLen - doorW) * door.offsetRatio;
    projectInterval(absStart, absStart + doorW, 0.02, Math.min(wallHeightFt - 0.04, doorH));
  };

  for (const door of getBlockDoors(block)) {
    checkDoor(block, door);
  }
  for (const peer of sameFloorBlocks) {
    if (peer.id === block.id) continue;
    for (const peerDoor of getBlockDoors(peer)) {
      checkDoor(peer, peerDoor);
    }
  }

  for (const w of getBlockWindows(block)) {
    if (!w.enabled || !w.isOpen) continue;
    const winHoriz = w.wall === 'top' || w.wall === 'bottom';
    if (winHoriz !== isHoriz) continue;
    const winCoord =
      w.wall === 'top'
        ? block.yFt
        : w.wall === 'bottom'
          ? block.yFt + block.depthFt
          : w.wall === 'left'
            ? block.xFt
            : block.xFt + block.widthFt;
    if (Math.abs(winCoord - edgeCoord) > WALL_EPS) continue;

    const hostLen = winHoriz ? block.widthFt : block.depthFt;
    const hostStart = winHoriz ? block.xFt : block.yFt;
    const winW = Math.max(0.8, Math.min(w.widthFt, hostLen - 0.1));
    const sillY = Math.min(Math.max(0, w.sillHeightFt), Math.max(0, wallHeightFt - 0.8));
    const winH = Math.max(0.6, Math.min(w.heightFt, Math.max(0.6, wallHeightFt - sillY)));
    const absStart = hostStart + Math.max(0, hostLen - winW) * w.offsetRatio;
    projectInterval(
      absStart,
      absStart + winW,
      Math.max(0.04, sillY),
      Math.min(wallHeightFt - 0.04, sillY + winH)
    );
  }

  appendContextVoidCutouts({
    block,
    x1,
    y1,
    x2,
    y2,
    wallHeightFt,
    allBlocks,
    floors,
    floorHeightsFt,
    includeVoidOpenings,
    cutouts,
  });

  return cutouts;
}

export function buildWalkableWorld(params: {
  blocks: FloorBlock[];
  floors: number[];
  floorBaseY: Record<number, number>;
  floorHeightsFt: Record<number, number>;
  getBlockHeight: (b: FloorBlock, fl: number) => number;
  includeAllDoors?: boolean;
}): {
  walls: WallSegment2D[];
  pads: FloorPad[];
  ramps: StairRamp[];
} {
  const { blocks, floors, floorBaseY, getBlockHeight, includeAllDoors = true } = params;
  const sortedFloors = [...floors].sort((a, b) => a - b);
  const firstFloor = sortedFloors[0];

  const walls: WallSegment2D[] = [];
  const pads: FloorPad[] = [];
  const ramps: StairRamp[] = [];

  for (const fl of sortedFloors) {
    const fBlocks = blocks.filter((b) => b.floor === fl);
    const baseY = floorBaseY[fl] || 0;

    for (const block of fBlocks) {
      if (isFixture(block.type)) {
        for (const wall of fixtureGeometry(block).walls) {
          walls.push({ ...wall, yMin: baseY, yMax: baseY + getBlockHeight(block, fl) });
        }
        continue;
      }
      if (block.type === 'railing') {
        walls.push({ ...railingCenterline(block), yMin: baseY, yMax: baseY + getBlockHeight(block, fl) });
        continue;
      }
      if (isNonAreaOverlayBlock(block.type)) continue;
      const h = Math.max(0.06, getBlockHeight(block, fl));
      const worldParts = getBlockWorldParts(block);

      // Walkable floor slabs / plinths
      if (
        block.type === 'porch' ||
        block.type === 'garden' ||
        block.type === 'open_to_sky' ||
        block.type === 'entry_veranda'
      ) {
        if (h > 0) {
          for (const p of worldParts) {
            pads.push({ x1: p.xFt, z1: p.yFt, x2: p.xFt + p.widthFt, z2: p.yFt + p.depthFt, yTop: baseY + h });
          }
        }
        continue;
      }

      if (block.type === 'staircase') {
        ramps.push({ block, baseY, heightFt: h });
        for (const r of getStaircaseRailings(block, baseY, h, true, blocks)) {
          walls.push({
            x1: r.x1,
            z1: r.z1,
            x2: r.x2,
            z2: r.z2,
            yMin: r.colYMin,
            yMax: r.colYMax,
          });
        }
        const hasOwnDoor = getBlockDoors(block).some((d) => d.enabled);
        if (!hasOwnDoor) {
          continue;
        }
      }

      // An exposed ceiling is a terrace even without a room on the floor above.
      // Keep the stairwell open so the player can descend the ramp again.
      if (
        h >= (params.floorHeightsFt[fl] || 10) - 0.01 &&
        block.type !== 'staircase' && block.type !== 'stair_closure' &&
        block.type !== 'boundary_wall' && block.type !== 'grill_wall' &&
        !isGateBlock(block.type)
      ) {
        for (const p of worldParts) {
          pads.push({ x1: p.xFt, z1: p.yFt, x2: p.xFt + p.widthFt, z2: p.yFt + p.depthFt, yTop: baseY + h });
        }
      }

      if (fl !== firstFloor && block.type !== 'stair_closure' && block.type !== 'double_height_hall') {
        for (const p of worldParts) {
          pads.push({ x1: p.xFt, z1: p.yFt, x2: p.xFt + p.widthFt, z2: p.yFt + p.depthFt, yTop: baseY });
        }
      }

      // Walk straight through Main Gates in Play mode
      if (isGateBlock(block.type)) {
        continue;
      }

      // Wall segments (excluding low plinths/gardens/staircases)
      if (block.type === 'boundary_wall' || block.type === 'grill_wall') {
        for (const p of worldParts) {
          if (p.widthFt >= p.depthFt) {
            const zMid = p.yFt + p.depthFt / 2;
            walls.push({ x1: p.xFt, z1: zMid, x2: p.xFt + p.widthFt, z2: zMid, yMin: baseY, yMax: baseY + h });
          } else {
            const xMid = p.xFt + p.widthFt / 2;
            walls.push({ x1: xMid, z1: p.yFt, x2: xMid, z2: p.yFt + p.depthFt, yMin: baseY, yMax: baseY + h });
          }
        }
        continue;
      }

      if (worldParts.length > 1) {
        const loops = getUnionBoundaryLoops(worldParts);
        for (const loop of loops) {
          for (let i = 0; i < loop.length; i++) {
            const a = loop[i];
            const bPt = loop[(i + 1) % loop.length];
            const edx = bPt.xFt - a.xFt;
            const edz = bPt.yFt - a.yFt;
            const eLen = Math.hypot(edx, edz);
            if (eLen < 0.2) continue;
            const ux = edx / eLen;
            const uz = edz / eLen;
            const gaps = getCutoutsForEdgeSegment({
              block,
              x1: a.xFt,
              y1: a.yFt,
              x2: bPt.xFt,
              y2: bPt.yFt,
              wallHeightFt: h,
              sameFloorBlocks: fBlocks,
              includeAllDoors,
              allBlocks: blocks,
              floors: sortedFloors,
              floorHeightsFt: params.floorHeightsFt,
              includeVoidOpenings: false,
            })
              .filter((g) => g.v0 <= 0.15)
              .map((g) => [g.u0, g.u1] as [number, number])
              .sort((c1, c2) => c1[0] - c2[0]);

            let cursor = 0;
            for (const [g0, g1] of gaps) {
              if (g0 > cursor + 0.15) {
                walls.push({
                  x1: a.xFt + ux * cursor,
                  z1: a.yFt + uz * cursor,
                  x2: a.xFt + ux * g0,
                  z2: a.yFt + uz * g0,
                  yMin: baseY,
                  yMax: baseY + h,
                });
              }
              cursor = Math.max(cursor, g1);
            }
            if (eLen > cursor + 0.15) {
              walls.push({
                x1: a.xFt + ux * cursor,
                z1: a.yFt + uz * cursor,
                x2: bPt.xFt,
                z2: bPt.yFt,
                yMin: baseY,
                yMax: baseY + h,
              });
            }
          }
        }
        continue;
      }

      // Single rectangular room wall with walk-through doorway gaps carved out
      const pushWallWithDoorGaps = (
        wall: DoorWall,
        xStart: number,
        zStart: number,
        dxUnit: number,
        dzUnit: number,
        wallLen: number
      ) => {
        // Leave Indian Shop shutter wall open in Play mode
        if (block.type === 'indian_shop') {
          const rot = block.rotation || 0;
          const shutterWall: DoorWall =
            rot === 90 ? 'left' : rot === 180 ? 'top' : rot === 270 ? 'right' : 'bottom';
          if (wall === shutterWall) return;
        }

        const gaps = getWallCutouts({
          block,
          wall,
          wallHeightFt: h,
          sameFloorBlocks: fBlocks,
          includeAllDoors,
          allBlocks: blocks,
          floors: sortedFloors,
          floorHeightsFt: params.floorHeightsFt,
          includeVoidOpenings: false,
        })
          .filter((g) => g.v0 <= 0.15) // only full-height doorways (not waist-high windows) allow walking through
          .map((g) => [g.u0, g.u1] as [number, number])
          .sort((a, b) => a[0] - b[0]);

        let cursor = 0;
        for (const [g0, g1] of gaps) {
          if (g0 > cursor + 0.15) {
            walls.push({
              x1: xStart + dxUnit * cursor,
              z1: zStart + dzUnit * cursor,
              x2: xStart + dxUnit * g0,
              z2: zStart + dzUnit * g0,
              yMin: baseY,
              yMax: baseY + h,
            });
          }
          cursor = Math.max(cursor, g1);
        }
        if (wallLen > cursor + 0.15) {
          walls.push({
            x1: xStart + dxUnit * cursor,
            z1: zStart + dzUnit * cursor,
            x2: xStart + dxUnit * wallLen,
            z2: zStart + dzUnit * wallLen,
            yMin: baseY,
            yMax: baseY + h,
          });
        }
      };

      pushWallWithDoorGaps('top', block.xFt, block.yFt, 1, 0, block.widthFt);
      pushWallWithDoorGaps('bottom', block.xFt, block.yFt + block.depthFt, 1, 0, block.widthFt);
      pushWallWithDoorGaps('left', block.xFt, block.yFt, 0, 1, block.depthFt);
      pushWallWithDoorGaps('right', block.xFt + block.widthFt, block.yFt, 0, 1, block.depthFt);
    }
  }

  return { walls, pads, ramps };
}

export function getStairRampElevation(
  ramp: StairRamp,
  worldX: number,
  worldZ: number
): number | null {
  const { block, baseY, heightFt } = ramp;
  if (
    worldX < block.xFt - 0.1 ||
    worldX > block.xFt + block.widthFt + 0.1 ||
    worldZ < block.yFt - 0.1 ||
    worldZ > block.yFt + block.depthFt + 0.1
  ) {
    return null;
  }

  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localD = isOddRot ? block.widthFt : block.depthFt;
  const dx = worldX - (block.xFt + block.widthFt / 2);
  const dz = worldZ - (block.yFt + block.depthFt / 2);

  // Transform world delta into local staircase frame (inverse of rotation.y = -(rot * PI) / 180)
  const rad = (rot * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let lx = dx * cos + dz * sin;
  const lz = -dx * sin + dz * cos;
  if (block.stairDirection === 'ccw') {
    lx = -lx;
  }

  const variant = block.stairVariant || 'single';
  let progress = 0;

  if (variant === 'single') {
    progress = (localD / 2 - lz) / Math.max(0.5, localD);
  } else if (variant === 'split_2') {
    const landingD = localD * 0.28;
    const runD = Math.max(0.5, localD - landingD);
    if (lz <= -localD / 2 + landingD) {
      progress = 0.5;
    } else if (lx < 0) {
      progress = 0.48 * ((localD / 2 - lz) / runD);
    } else {
      progress = 0.52 + 0.48 * ((lz - (-localD / 2 + landingD)) / runD);
    }
  } else {
    // 3-direction squarish spiral
    const armW = Math.min(localW, localD) * 0.34;
    const innerL = -localW / 2 + armW;
    const innerR = localW / 2 - armW;
    const innerT = -localD / 2 + armW;

    if (lx <= innerL && lz > innerT) {
      progress = 0.32 * ((localD / 2 - lz) / Math.max(0.5, localD - armW));
    } else if (lx <= innerL && lz <= innerT) {
      progress = 0.34;
    } else if (lz <= innerT && lx > innerL && lx < innerR) {
      progress = 0.35 + 0.3 * ((lx - innerL) / Math.max(0.5, innerR - innerL));
    } else if (lx >= innerR && lz <= innerT) {
      progress = 0.67;
    } else if (lx >= innerR && lz > innerT) {
      progress = 0.68 + 0.32 * ((lz - innerT) / Math.max(0.5, localD - armW));
    } else {
      progress = 0.5;
    }
  }

  const clamped = Math.max(0, Math.min(1, progress));
  return baseY + clamped * heightFt;
}

export function getGroundElevationAt(
  world: { pads: FloorPad[]; ramps: StairRamp[] },
  x: number,
  z: number,
  curFootY: number
): number {
  let bestY = 0; // base ground is always walkable
  const maxStepUp = curFootY + 2.8;

  for (const pad of world.pads) {
    if (x >= pad.x1 - 0.1 && x <= pad.x2 + 0.1 && z >= pad.z1 - 0.1 && z <= pad.z2 + 0.1) {
      if (pad.yTop <= maxStepUp && pad.yTop > bestY) {
        bestY = pad.yTop;
      }
    }
  }

  for (const ramp of world.ramps) {
    const sy = getStairRampElevation(ramp, x, z);
    if (sy !== null && sy <= maxStepUp && sy > bestY) {
      bestY = sy;
    }
  }

  return bestY;
}

export function resolveCircleWallCollisions(
  x: number,
  z: number,
  footY: number,
  radius: number,
  walls: WallSegment2D[]
): { x: number; z: number } {
  let px = x;
  let pz = z;

  for (let pass = 0; pass < 3; pass++) {
    for (const w of walls) {
      // Only collide with walls intersecting player's vertical body span (step-over <= 1.2ft, headroom ~5.8ft)
      if (w.yMax <= footY + 1.2 || w.yMin >= footY + 5.8) continue;

      const vx = w.x2 - w.x1;
      const vz = w.z2 - w.z1;
      const lenSq = vx * vx + vz * vz;
      if (lenSq < 1e-6) continue;

      const t = Math.max(0, Math.min(1, ((px - w.x1) * vx + (pz - w.z1) * vz) / lenSq));
      const cx = w.x1 + vx * t;
      const cz = w.z1 + vz * t;
      const dx = px - cx;
      const dz = pz - cz;
      const dist = Math.hypot(dx, dz);

      if (dist < radius) {
        if (dist > 1e-5) {
          const push = radius - dist;
          px += (dx / dist) * push;
          pz += (dz / dist) * push;
        } else {
          // Push perpendicular if exactly on line
          const len = Math.sqrt(lenSq);
          px += (-vz / len) * radius;
          pz += (vx / len) * radius;
        }
      }
    }
  }

  return { x: px, z: pz };
}
