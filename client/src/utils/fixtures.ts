import { mountTV } from './tvMount';
import type { FloorBlock, FloorPlanData, RoomBlockType } from '../types/floor';
import { createBlockFromTemplate } from './blocks';

export const isFixture = (type: RoomBlockType) => type === 'wardrobe' || type === 'attached_bathroom';
export const isBedroom = (b: FloorBlock) =>
  (b.type === 'master_bedroom' || b.type === 'bedroom') && (b.parts?.length ?? 0) <= 1;

export function containsFixture(room: FloorBlock, f: FloorBlock) {
  return isBedroom(room) && isFixture(f.type) && room.floor === f.floor &&
    f.xFt >= room.xFt - 0.001 && f.yFt >= room.yFt - 0.001 &&
    f.xFt + f.widthFt <= room.xFt + room.widthFt + 0.001 &&
    f.yFt + f.depthFt <= room.yFt + room.depthFt + 0.001;
}

export function fixtureGeometry(b: FloorBlock) {
  const { xFt: x, yFt: z, widthFt: w, depthFt: d, rotation = 0 } = b;
  const bath = b.type === 'attached_bathroom';
  const horizontal = rotation === 0 || rotation === 180;
  const span = horizontal ? w : d;
  const front = rotation === 0 ? z+d : rotation === 90 ? x : rotation === 180 ? z : x+w;
  const back = horizontal ? (rotation === 0 ? z : z+d) : (rotation === 90 ? x+w : x);
  const edge = (a: number, end: number, line = front) => horizontal
    ? { x1: x+a, x2: x+end, z1: line, z2: line }
    : { x1: line, x2: line, z1: z+a, z2: z+end };
  const wing = bath ? Math.max(0.2, (span-3)/2) : span/2;
  const walls = [
    ...[0,span].map(t => horizontal ? { x1: x+t, x2: x+t, z1: z, z2: z+d }
      : { x1: x, x2: x+w, z1: z+t, z2: z+t }),
    edge(0,span,back), edge(0,wing), edge(span-wing,span),
  ];
  return { x,z,w,d,bath,span,edge,walls };
}

export function migrateFixtures(plan: FloorPlanData): FloorPlanData {
  return { ...plan, blocks: plan.blocks.flatMap(room => {
    if (room.type !== 'master_bedroom' || (!room.attachedWardrobe && !room.attachedWashroom)) return [room];
    const { attachedWardrobe, attachedWashroom, ...plain } = room;
    const result: FloorBlock[] = [plain];
    for (const c of [attachedWardrobe, attachedWashroom]) {
      if (!c?.enabled) continue;
      const type = c === attachedWardrobe ? 'wardrobe' : 'attached_bathroom';
      const horizontal = c.side === 'top' || c.side === 'bottom';
      const length = horizontal ? room.widthFt : room.depthFt;
      const across = horizontal ? room.depthFt : room.widthFt;
      const span = Math.min(length, c.spanFt);
      const depth = Math.min(across-1, c.depthFt);
      const free = length-span;
      const offset = Math.min(free,c.offsetFt ?? (c.align === 'end' ? free : c.align === 'center' ? free/2 : 0));
      const gap = Math.min(across-depth,c.insetFt ?? 0);
      const inset = c.side === 'bottom' || c.side === 'right' ? across-depth-gap : gap;
      const f = createBlockFromTemplate(type, result, room.floor, room.xFt+(horizontal ? offset : inset),
        room.yFt+(horizontal ? inset : offset));
      result.push({ ...f, id: room.id+'_'+type, rotation: ({top:0,right:90,bottom:180,left:270} as const)[c.side],
        widthFt: horizontal ? span : depth, depthFt: horizontal ? depth : span,
        heightFt: c.heightFt ?? f.heightFt, locked: room.locked });
    }
    return result;
  }) };
}

function hits(a: FloorBlock, b: FloorBlock) {
  return a.xFt < b.xFt+b.widthFt-0.001 && b.xFt < a.xFt+a.widthFt-0.001 &&
    a.yFt < b.yFt+b.depthFt-0.001 && b.yFt < a.yFt+a.depthFt-0.001;
}

// Dock at the closest free pair of edges, including the bedroom perimeter.
export function placeFixture(f: FloorBlock, blocks: FloorBlock[], room?: FloorBlock) {
  const peers = blocks.filter(p => p.floor === f.floor && p.id !== f.id && isFixture(p.type));
  const xs = [f.xFt], ys = [f.yFt];
  if (room) {
    xs.push(room.xFt, room.xFt+room.widthFt-f.widthFt);
    ys.push(room.yFt, room.yFt+room.depthFt-f.depthFt);
  }
  for (const p of peers) {
    xs.push(p.xFt-f.widthFt,p.xFt+p.widthFt);
    ys.push(p.yFt-f.depthFt,p.yFt+p.depthFt);
  }
  let best: FloorBlock | undefined;
  let cost = Infinity;
  for (const xFt of xs) for (const yFt of ys) {
    const distance = (xFt-f.xFt)**2+(yFt-f.yFt)**2;
    if (distance >= cost) continue;
    const candidate = { ...f, xFt, yFt };
    if ((room && !containsFixture(room,candidate)) || peers.some(p => hits(candidate,p))) continue;
    best = candidate;
    cost = distance;
  }
  return best;
}

export function updateWithFixtures(blocks: FloorBlock[], id: string, patch: Partial<FloorBlock>) {
  const before = blocks.find(b => b.id === id);
  if (!before) return blocks;
  const next = { ...before, ...patch };
  if (next.type === 'decor_tv') {
    const moved = patch.xFt !== undefined || patch.yFt !== undefined;
    const tv = moved ? mountTV(next, blocks) : next.rotation !== before.rotation
      ? { ...next, mountWallId: undefined } : next;
    return blocks.map(b => b.id === id ? tv : b);
  }
  if (isFixture(next.type)) {
    const room = blocks.find(r => containsFixture(r,before));
    const resizing = next.widthFt !== before.widthFt || next.depthFt !== before.depthFt;
    const rotating = next.rotation !== before.rotation;
    const host = resizing || rotating ? room : blocks.find(r => isBedroom(r) && r.floor === next.floor &&
      next.xFt+next.widthFt/2 >= r.xFt && next.xFt+next.widthFt/2 <= r.xFt+r.widthFt &&
      next.yFt+next.depthFt/2 >= r.yFt && next.yFt+next.depthFt/2 <= r.yFt+r.depthFt);
    const placed = placeFixture(next, blocks, host);
    if (!placed || (resizing && !rotating && (placed.xFt !== next.xFt || placed.yFt !== next.yFt))) return blocks;
    // Face the opening into the room when docking against the opposite wall.
    if (host && !rotating && !resizing) {
      const bottom = host.yFt + host.depthFt - placed.yFt - placed.depthFt;
      const right = host.xFt + host.widthFt - placed.xFt - placed.widthFt;
      if (placed.rotation === 0 && bottom < 0.01) placed.rotation = 180;
      else if (placed.rotation === 180 && placed.yFt-host.yFt < 0.01) placed.rotation = 0;
      else if (placed.rotation === 90 && placed.xFt-host.xFt < 0.01) placed.rotation = 270;
      else if (placed.rotation === 270 && right < 0.01) placed.rotation = 90;
    }
    return blocks.map(b => b.id === id ? placed : b);
  }
  const rotating = next.rotation !== before.rotation;
  const updated = blocks.map(b => {
    if (b.id === id) return next;
    if (b.mountWallId !== id && !containsFixture(before,b)) return b;
    const x = b.xFt-before.xFt, y = b.yFt-before.yFt;
    return rotating ? { ...b, xFt: next.xFt+before.depthFt-y-b.depthFt, yFt: next.yFt+x,
      widthFt: b.depthFt, depthFt: b.widthFt, rotation: ((b.rotation+90)%360) as FloorBlock['rotation'] }
      : { ...b, xFt: next.xFt+x, yFt: next.yFt+y };
  });
  return updated.some((b,i) => containsFixture(before,blocks[i]) && !containsFixture(next,b)) ? blocks : updated;
}
