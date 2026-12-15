import * as THREE from 'three';
import type { FloorBlock } from '../types/floor';

export function drawFurniture(b: FloorBlock, w: number, d: number, h: number, add: (mesh: THREE.Mesh) => void) {
  const type = b.type;
  const wood = b.color || '#a86a3d';
  const dark = '#202833';
  const steel = '#a5b4c4';
  const fabric = b.color || '#367c76';
  const part = (x: number,y: number,z: number,width: number,height: number,depth: number,color: string,round=false) => {
    const geo = round ? new THREE.CylinderGeometry(0.5,0.5,1,36) : new THREE.BoxGeometry();
    const mesh = new THREE.Mesh(geo,new THREE.MeshLambertMaterial({color}));
    mesh.scale.set(width,height,depth);
    mesh.position.set(x,y,z);
    add(mesh);
  };
  const legs = (width: number,depth: number,height: number, color: string) => {
    for (const i of [-1,1]) for (const j of [-1,1])
      part(i*width*.41,height/2,j*depth*.41,width*.075,height,depth*.085,color);
  };
  if (type.startsWith('decor_fridge')) {
    const count = type === 'decor_fridge_single' ? 1 : 2;
    part(0,h*.5,-d*.055,w,h,d*.88,dark);
    for (let i=0;i<count;i++) {
      const x = (i-(count-1)/2)*w/count;
      part(x,h*.51,d*.43,w/count*.98,h*.96,d*.09,b.color || steel);
      part(count===1 ? -w*.38 : (i-.5)*w*.13,h*.57,d*.49,w*.03,h*.31,d*.035,dark);
    }
    part(-w*.29,h*.81,d*.48,w*.21,h*.05,d*.012,'#163349');
  } else if (type.startsWith('decor_chair')) {
    const office = type === 'decor_chair_office';
    const arm = type === 'decor_chair_arm';
    if (office) {
      part(0,h*.21,0,w*.1,h*.42,d*.1,steel,true);
      for (let i=0;i<5;i++) {
        const a = i*Math.PI*2/5;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(w*.45,h*.04,d*.05),new THREE.MeshLambertMaterial({color:dark}));
        spoke.rotation.y = -a;
        spoke.position.set(Math.cos(a)*w*.21,h*.07,Math.sin(a)*w*.21);
        add(spoke);
        part(Math.cos(a)*w*.4,h*.04,Math.sin(a)*w*.4,w*.09,h*.08,d*.09,dark,true);
      }
    } else legs(w,d,h*.4,wood);
    const seat = office ? dark : arm ? fabric : wood;
    part(0,h*.44,0,w,h*(arm ? 0.24 : 0.11),d,seat);
    part(0,h*.73,-d*.43,w,h*.54,d*.14,seat);
    if (arm || office) for (const i of [-1,1])
      part(i*w*.44,h*.57,0,w*.12,h*.32,d*.78,arm ? fabric : '#394658');
  } else if (type.startsWith('decor_table')) {
    const dining = type === 'decor_table_dining';
    const round = type === 'decor_table_round';
    const tw = dining ? w*.68 : w, td = dining ? d*.56 : d, th = dining ? h*.8 : h;
    part(0,th*.955,0,tw,th*.09,td,wood,round);
    if (round) {
      part(0,h*.46,0,w*.12,h*.92,d*.12,dark,true);
      part(0,h*.035,0,w*.54,h*.07,d*.54,dark,true);
    } else legs(tw,td,th*.91,dark);
    if (type === 'decor_table_study') {
      part(w*.3,h*.46,0,w*.28,h*.92,d*.85,wood);
      for (const y of [.2,.5,.8]) part(w*.3,h*y,d*.43,w*.11,h*.035,d*.04,dark);
    }
    if (type === 'decor_table_coffee') part(0,h*.22,0,w*.81,h*.06,d*.81,wood);
    if (dining) for (const i of [-1,1]) for (const j of [-1,0,1]) {
      const x=j*w*.235, z=i*d*.385;
      part(x,h*.47,z,w*.18,h*.09,d*.21,'#d7b993');
      part(x,h*.74,i*d*.48,w*.18,h*.52,d*.035,wood);
      for (const a of [-1,1]) for (const c of [-1,1])
        part(x+a*w*.072,h*.22,z+c*d*.074,w*.012,h*.44,d*.018,wood);
    }
  } else if (type === 'decor_tv') {
    part(0,h/2,0,w,h,d*.9,'#111827');
    part(0,h/2,d*.46,w*.965,h*.94,d*.08,'#20394d');
    part(0,h*.018,d*.46,w*.034,h*.009,d*.08,'#67e8f9');
  } else return false;
  return true;
}

export function wallTexture(b: FloorBlock, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const slats = b.wallPattern === 'slats';
  const stone = b.wallPattern === 'stone';
  ctx.fillStyle = slats ? '#392a23' : stone ? '#484e56' : '#e3cbb2';
  ctx.fillRect(0,0,256,256);
  const colors = slats ? ['#a96d41','#90552c','#bd8252'] : stone
    ? ['#8f969b','#a9aaa5','#767f86','#bbb6ab'] : ['#ac5035','#99442e','#c26949','#b35838'];
  const rows = slats ? 1 : stone ? 4 : 8;
  const width = slats ? 32 : stone ? 128 : 64;
  for (let row=0;row<rows;row++) for (let col=-1;col<256/width;col++) {
    ctx.fillStyle = colors[(col+5+row*3)%colors.length];
    ctx.fillRect(col*width+(row%2)*width/2,row*256/rows,width-3,256/rows-(slats?0:3));
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(Math.max(b.widthFt,b.depthFt)/3,height/3);
  return map;
}
