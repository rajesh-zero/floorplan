import type { FloorBlock } from '../types/floor';
import { supportsDoor, getBlockDoors, getBlockWindows } from './blocks';

export function mountTV(tv: FloorBlock, blocks: FloorBlock[], preferred?: string): FloorBlock {
  const cx = tv.xFt+tv.widthFt/2, cy = tv.yFt+tv.depthFt/2;
  const vertical = tv.rotation === 90 || tv.rotation === 270;
  const span = vertical ? tv.depthFt : tv.widthFt;
  const thickness = vertical ? tv.widthFt : tv.depthFt;
  let result = { ...tv, mountWallId: undefined } as FloorBlock;
  let best = preferred ? Infinity : 1.6;
  for (const b of blocks) {
    if (b.floor !== tv.floor || (preferred && preferred !== b.id) || (b.parts?.length ?? 0)>1) continue;
    const boundary = b.type === 'boundary_wall';
    if (!boundary && !supportsDoor(b.type)) continue;
    for (const side of ['top','right','bottom','left'] as const) {
      const horizontal = side === 'top' || side === 'bottom';
      const len = horizontal ? b.widthFt : b.depthFt;
      if (len < span) continue;
      const start = horizontal ? b.xFt : b.yFt;
      const pos = preferred ? start+(len-span)/2 :
        Math.max(start,Math.min(start+len-span,(horizontal?cx:cy)-span/2));
      const line = side === 'top' ? b.yFt : side === 'bottom' ? b.yFt+b.depthFt :
        side === 'left' ? b.xFt : b.xFt+b.widthFt;
      const dist = preferred ? 0 : Math.hypot((horizontal?cy:cx)-line,(horizontal?cx:cy)-pos-span/2);
      if (dist >= best) continue;
      if ([...getBlockDoors(b), ...getBlockWindows(b)].some(o => {
        const left = start+(len-o.widthFt)*o.offsetRatio;
        return o.enabled && o.wall === side && left < pos+span && left+o.widthFt > pos;
      })) continue;
      const inward = ({top:0,right:90,bottom:180,left:270} as const)[side];
      const rotation = (boundary ? (inward+180)%360 : inward) as FloorBlock['rotation'];
      const cross = line - (rotation === 90 || rotation === 180 ? thickness : 0);
      result = { ...tv, mountWallId:b.id, rotation, widthFt:horizontal?span:thickness,
        depthFt:horizontal?thickness:span, xFt:horizontal?pos:cross, yFt:horizontal?cross:pos };
      best = dist;
    }
  }
  return result;
}
