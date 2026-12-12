import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, RotateCcw } from 'lucide-react';
import * as THREE from 'three';
import type { BlockWindowConfig, DesignMode, FloorBlock, MeasurementUnit, PlotConfig } from '../types/floor';
import {
  TEMPLATE_BY_TYPE,
  getBlockWindows,
  isCarBlock,
  isDecorBlock,
  isNonAreaOverlayBlock,
  isPersonBlock,
  isTwoWheelerBlock,
} from '../utils/blocks';
import { fromFeet, roundForUnit, toFeet } from '../utils/units';

interface Floor3DViewProps {
  designMode: DesignMode;
  unit: MeasurementUnit;
  plot: PlotConfig | null;
  floors: number[];
  activeFloor: number;
  floorHeightsFt: Record<number, number>;
  blocks: FloorBlock[];
  selectedId: string | null;
  isDark: boolean;
  onSelectBlock: (id: string | null) => void;
  onUpdateFloorHeight: (floor: number, heightFt: number) => void;
}

const DEFAULT_FLOOR_HEIGHT_FT = 10;

function getBlockElevationHeightFt(
  block: FloorBlock,
  floor: number,
  floors: number[],
  floorHeightsFt: Record<number, number>
): number {
  if (typeof block.heightFt === 'number' && block.heightFt >= 0) {
    return block.heightFt;
  }

  const curH = floorHeightsFt[floor] || DEFAULT_FLOOR_HEIGHT_FT;

  if (block.type === 'garden' || block.type === 'open_to_sky') return 0.4;
  if (block.type === 'porch') return 0.8;
  if (block.type === 'entry_veranda') return 0;
  if (block.type === 'car_hatchback') return 5.0;
  if (block.type === 'car_sedan') return 4.9;
  if (block.type === 'car_suv') return 6.1;
  if (block.type === 'scooter') return 3.7;
  if (block.type === 'motorbike') return 3.8;
  if (block.type === 'people_family' || block.type === 'person_male') return 5.7;
  if (block.type === 'person_female') return 5.3;
  if (block.type === 'person_child') return 3.8;
  if (block.type === 'decor_bed') return 2.2;
  if (block.type === 'decor_sofa') return 2.8;
  if (block.type === 'decor_kitchen_single') return 2.8;
  if (block.type === 'decor_kitchen_l') return 2.8;
  if (block.type === 'decor_commode') return 2.6;
  if (block.type === 'decor_buckets') return 1.4;
  if (block.type === 'decor_tree') return 11.0;
  if (block.type === 'decor_grass') return 0.9;
  if (block.type === 'decor_plant') return 3.2;
  if (block.type === 'decor_flowers') return 1.5;
  if (block.type === 'double_height_hall') {
    const idx = floors.indexOf(floor);
    const nextFloor = idx >= 0 && idx + 1 < floors.length ? floors[idx + 1] : null;
    const nextH = nextFloor !== null ? floorHeightsFt[nextFloor] || DEFAULT_FLOOR_HEIGHT_FT : curH;
    return curH + nextH;
  }

  return curH;
}

function createLabelTexture(text: string, subText: string, isDark: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 38px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = isDark ? 'rgba(248, 250, 252, 0.96)' : 'rgba(15, 23, 42, 0.94)';
    ctx.fillText(text.slice(0, 24), canvas.width / 2, 74);

    if (subText) {
      ctx.font = '600 26px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.9)' : 'rgba(51, 65, 85, 0.85)';
      ctx.fillText(subText, canvas.width / 2, 128);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function addStaircaseSteps3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  stepColor: THREE.Color;
  edgeColor: THREE.Color;
  isOpaque: boolean;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, stepColor, edgeColor, isOpaque } = params;
  if (heightFt <= 0.2) return;

  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localD = isOddRot ? block.widthFt : block.depthFt;
  const variant = block.stairVariant || 'single';
  const dir = block.stairDirection || 'cw';

  const group = new THREE.Group();
  group.position.set(block.xFt + block.widthFt / 2, baseY, block.yFt + block.depthFt / 2);
  group.rotation.y = -(rot * Math.PI) / 180;
  if (dir === 'ccw') {
    group.scale.x = -1;
  }

  const stepMat = new THREE.MeshLambertMaterial({
    color: stepColor,
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.92,
  });
  const lineMat = new THREE.LineBasicMaterial({ color: edgeColor });

  const addTread = (cx: number, cyTop: number, cz: number, w: number, h: number, d: number) => {
    const treadH = Math.max(0.18, h);
    const geo = new THREE.BoxGeometry(Math.max(0.2, w), treadH, Math.max(0.2, d));
    const mesh = new THREE.Mesh(geo, stepMat);
    mesh.position.set(cx, Math.max(treadH / 2, cyTop - treadH / 2), cz);
    mesh.userData = { blockId: block.id };
    group.add(mesh);
    pickables.push(mesh);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat);
    edges.position.copy(mesh.position);
    group.add(edges);
  };

  const addFlight = (
    axis: 'x' | 'z',
    xStart: number,
    xEnd: number,
    zStart: number,
    zEnd: number,
    yStart: number,
    yEnd: number,
    count: number
  ) => {
    const fw = Math.abs(xEnd - xStart);
    const fd = Math.abs(zEnd - zStart);
    const cx = (xStart + xEnd) / 2;
    const cz = (zStart + zEnd) / 2;
    const rise = (yEnd - yStart) / count;

    for (let i = 0; i < count; i++) {
      const topY = yStart + (i + 1) * rise;
      if (axis === 'z') {
        const stepD = (zEnd - zStart) / count;
        const stepZ = zStart + (i + 0.5) * stepD;
        addTread(cx, topY, stepZ, fw, rise, Math.abs(stepD));
      } else {
        const stepW = (xEnd - xStart) / count;
        const stepX = xStart + (i + 0.5) * stepW;
        addTread(stepX, topY, cz, Math.abs(stepW), rise, fd);
      }
    }
  };

  if (variant === 'single') {
    const steps = Math.max(8, Math.min(18, Math.round(localD / 0.85)));
    addFlight('z', -localW / 2 + 0.12, localW / 2 - 0.12, localD / 2, -localD / 2, 0, heightFt, steps);
  } else if (variant === 'split_2') {
    const landingD = localD * 0.28;
    const runD = localD - landingD;
    const stepsPerFlight = Math.max(5, Math.min(10, Math.round(runD / 0.9)));
    const totalRisers = stepsPerFlight * 2 + 1;
    const rise = heightFt / totalRisers;
    const yFlight1End = stepsPerFlight * rise;
    const yLandingTop = (stepsPerFlight + 1) * rise;
    const halfW = localW / 2;

    // Flight 1 (Left half, front -> back)
    addFlight('z', -halfW + 0.12, -0.1, localD / 2, -localD / 2 + landingD, 0, yFlight1End, stepsPerFlight);
    // Mid-landing (1 riser above Flight 1)
    addTread(0, yLandingTop, -localD / 2 + landingD / 2, localW - 0.24, rise, landingD);
    // Flight 2 (Right half, back -> front)
    addFlight('z', 0.1, halfW - 0.12, -localD / 2 + landingD, localD / 2, yLandingTop, heightFt, stepsPerFlight);
  } else {
    // 3-Direction Squarish Spiral wrapping a central square core
    const armW = Math.min(localW, localD) * 0.34;
    const innerL = -localW / 2 + armW;
    const innerR = localW / 2 - armW;
    const innerT = -localD / 2 + armW;

    const n1 = 4;
    const n2 = 4;
    const n3 = 4;
    const totalRisers = n1 + 1 + n2 + 1 + n3;
    const rise = heightFt / totalRisers;

    const y1FlightEnd = n1 * rise;
    const y1LandingTop = (n1 + 1) * rise;
    const y2FlightEnd = (n1 + 1 + n2) * rise;
    const y2LandingTop = (n1 + 1 + n2 + 1) * rise;

    // Flight 1 (Left arm, front -> top-left landing, along Z)
    addFlight('z', -localW / 2 + 0.1, innerL, localD / 2, innerT, 0, y1FlightEnd, n1);
    // Landing 1 (Top-Left corner)
    addTread(-localW / 2 + armW / 2, y1LandingTop, -localD / 2 + armW / 2, armW - 0.1, rise, armW - 0.1);

    // Flight 2 (Top arm, left -> right between landings, strictly along X)
    addFlight('x', innerL, innerR, -localD / 2 + 0.1, innerT, y1LandingTop, y2FlightEnd, n2);
    // Landing 2 (Top-Right corner)
    addTread(localW / 2 - armW / 2, y2LandingTop, -localD / 2 + armW / 2, armW - 0.1, rise, armW - 0.1);

    // Flight 3 (Right arm, top-right landing -> front, along Z)
    addFlight('z', innerR, localW / 2 - 0.1, innerT, localD / 2, y2LandingTop, heightFt, n3);
  }

  worldGroup.add(group);
}


function addShopShutter3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  accentColor: THREE.Color;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, accentColor } = params;
  if (heightFt < 2) return;

  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localD = isOddRot ? block.widthFt : block.depthFt;

  const shutterW = Math.max(2, localW * 0.84);
  const shutterH = Math.min(heightFt * 0.82, Math.max(2, heightFt - 1.2));
  const hoodH = Math.min(0.85, Math.max(0.45, heightFt * 0.08));
  const frontZ = localD / 2 + 0.03;

  const group = new THREE.Group();
  group.position.set(block.xFt + block.widthFt / 2, baseY, block.yFt + block.depthFt / 2);
  group.rotation.y = -(rot * Math.PI) / 180;

  // Rolling shutter curtain panel
  const curtainGeo = new THREE.BoxGeometry(shutterW, shutterH, 0.14);
  const curtainMat = new THREE.MeshLambertMaterial({
    color: accentColor,
    transparent: true,
    opacity: 0.78,
  });
  const curtain = new THREE.Mesh(curtainGeo, curtainMat);
  curtain.position.set(0, shutterH / 2, frontZ);
  curtain.userData = { blockId: block.id };
  group.add(curtain);
  pickables.push(curtain);

  // Top shutter roll box / hood
  const hoodGeo = new THREE.BoxGeometry(shutterW + 0.3, hoodH, 0.45);
  const hoodMat = new THREE.MeshLambertMaterial({
    color: accentColor.clone().multiplyScalar(0.82),
    transparent: true,
    opacity: 0.9,
  });
  const hood = new THREE.Mesh(hoodGeo, hoodMat);
  hood.position.set(0, shutterH + hoodH / 2, frontZ + 0.08);
  hood.userData = { blockId: block.id };
  group.add(hood);
  pickables.push(hood);

  // Horizontal ribbed shutter slats (single LineSegments draw call)
  const slatCount = Math.max(5, Math.min(10, Math.round(shutterH / 1.0)));
  const positions: number[] = [];
  const halfW = shutterW / 2;
  const slatZ = frontZ + 0.08;
  for (let i = 1; i < slatCount; i++) {
    const sy = (i / slatCount) * shutterH;
    positions.push(-halfW, sy, slatZ, halfW, sy, slatZ);
  }
  const slatGeo = new THREE.BufferGeometry();
  slatGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const slatMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75 });
  group.add(new THREE.LineSegments(slatGeo, slatMat));

  // Crisp shutter frame border
  const frameEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(curtainGeo),
    new THREE.LineBasicMaterial({ color: accentColor })
  );
  frameEdges.position.copy(curtain.position);
  group.add(frameEdges);

  worldGroup.add(group);
}


function addBlockDoor3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  blockHeightFt: number;
}) {
  const { worldGroup, pickables, block, baseY, blockHeightFt } = params;
  const door = block.door;
  if (!door?.enabled) return;

  const isHorizWall = door.wall === 'top' || door.wall === 'bottom';
  const wallLenFt = isHorizWall ? block.widthFt : block.depthFt;
  const doorW = Math.max(0.8, Math.min(door.widthFt, wallLenFt - 0.1));
  const doorH = Math.max(0.8, Math.min(door.heightFt, Math.max(1, blockHeightFt)));
  const alongOffset = -wallLenFt / 2 + doorW / 2 + Math.max(0, wallLenFt - doorW) * door.offsetRatio;

  const group = new THREE.Group();
  const centerX = block.xFt + block.widthFt / 2;
  const centerZ = block.yFt + block.depthFt / 2;

  if (door.wall === 'top') {
    group.position.set(centerX + alongOffset, baseY, centerZ - block.depthFt / 2);
  } else if (door.wall === 'bottom') {
    group.position.set(centerX + alongOffset, baseY, centerZ + block.depthFt / 2);
  } else if (door.wall === 'left') {
    group.position.set(centerX - block.widthFt / 2, baseY, centerZ + alongOffset);
    group.rotation.y = Math.PI / 2;
  } else {
    group.position.set(centerX + block.widthFt / 2, baseY, centerZ + alongOffset);
    group.rotation.y = Math.PI / 2;
  }

  const frameMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const leafMat = new THREE.MeshLambertMaterial({
    color: 0xd97706,
    transparent: true,
    opacity: 0.9,
  });
  const handleMat = new THREE.MeshLambertMaterial({ color: 0xfef3c7 });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x451a03 });

  const frameT = 0.16;
  const panelD = 0.18;

  // Left & Right Jambs + Top Lintel
  const jambGeo = new THREE.BoxGeometry(frameT, doorH, panelD + 0.08);
  const leftJamb = new THREE.Mesh(jambGeo, frameMat);
  leftJamb.position.set(-doorW / 2 + frameT / 2, doorH / 2, 0);
  group.add(leftJamb);

  const rightJamb = new THREE.Mesh(jambGeo, frameMat);
  rightJamb.position.set(doorW / 2 - frameT / 2, doorH / 2, 0);
  group.add(rightJamb);

  const lintelGeo = new THREE.BoxGeometry(doorW, frameT, panelD + 0.08);
  const lintel = new THREE.Mesh(lintelGeo, frameMat);
  lintel.position.set(0, doorH - frameT / 2, 0);
  group.add(lintel);

  const innerW = Math.max(0.4, doorW - frameT * 2);
  const innerH = Math.max(0.4, doorH - frameT);

  if (door.type === 'single') {
    const leafGeo = new THREE.BoxGeometry(innerW, innerH, panelD);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(0, innerH / 2, 0);
    leaf.userData = { blockId: block.id };
    group.add(leaf);
    pickables.push(leaf);

    const edges = new THREE.LineSegments(new THREE.EdgesGeometry(leafGeo), edgeMat);
    edges.position.copy(leaf.position);
    group.add(edges);

    const knobGeo = new THREE.BoxGeometry(0.14, 0.35, panelD + 0.12);
    const knob = new THREE.Mesh(knobGeo, handleMat);
    knob.position.set(innerW / 2 - 0.25, innerH * 0.48, 0);
    group.add(knob);
  } else {
    const gap = 0.06;
    const leafW = Math.max(0.2, (innerW - gap) / 2);
    const leafGeo = new THREE.BoxGeometry(leafW, innerH, panelD);

    const leftLeaf = new THREE.Mesh(leafGeo, leafMat);
    leftLeaf.position.set(-leafW / 2 - gap / 2, innerH / 2, 0);
    leftLeaf.userData = { blockId: block.id };
    group.add(leftLeaf);
    pickables.push(leftLeaf);

    const rightLeaf = new THREE.Mesh(leafGeo, leafMat);
    rightLeaf.position.set(leafW / 2 + gap / 2, innerH / 2, 0);
    rightLeaf.userData = { blockId: block.id };
    group.add(rightLeaf);
    pickables.push(rightLeaf);

    const leftEdges = new THREE.LineSegments(new THREE.EdgesGeometry(leafGeo), edgeMat);
    leftEdges.position.copy(leftLeaf.position);
    group.add(leftEdges);

    const rightEdges = new THREE.LineSegments(new THREE.EdgesGeometry(leafGeo), edgeMat);
    rightEdges.position.copy(rightLeaf.position);
    group.add(rightEdges);

    const knobGeo = new THREE.BoxGeometry(0.12, 0.35, panelD + 0.12);
    const knobL = new THREE.Mesh(knobGeo, handleMat);
    knobL.position.set(-gap / 2 - 0.18, innerH * 0.48, 0);
    group.add(knobL);

    const knobR = new THREE.Mesh(knobGeo, handleMat);
    knobR.position.set(gap / 2 + 0.18, innerH * 0.48, 0);
    group.add(knobR);
  }

  worldGroup.add(group);
}


function addBlockWindow3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  win: BlockWindowConfig;
  baseY: number;
  blockHeightFt: number;
}) {
  const { worldGroup, pickables, block, win, baseY, blockHeightFt } = params;
  if (!win.enabled) return;

  const isHorizWall = win.wall === 'top' || win.wall === 'bottom';
  const wallLenFt = isHorizWall ? block.widthFt : block.depthFt;
  const winW = Math.max(0.8, Math.min(win.widthFt, wallLenFt - 0.1));
  const sillY = Math.min(Math.max(0, win.sillHeightFt), Math.max(0, blockHeightFt - 0.8));
  const winH = Math.max(0.6, Math.min(win.heightFt, Math.max(0.6, blockHeightFt - sillY)));
  const alongOffset = -wallLenFt / 2 + winW / 2 + Math.max(0, wallLenFt - winW) * win.offsetRatio;

  const group = new THREE.Group();
  const centerX = block.xFt + block.widthFt / 2;
  const centerZ = block.yFt + block.depthFt / 2;
  const winBaseY = baseY + sillY;

  if (win.wall === 'top') {
    group.position.set(centerX + alongOffset, winBaseY, centerZ - block.depthFt / 2);
  } else if (win.wall === 'bottom') {
    group.position.set(centerX + alongOffset, winBaseY, centerZ + block.depthFt / 2);
  } else if (win.wall === 'left') {
    group.position.set(centerX - block.widthFt / 2, winBaseY, centerZ + alongOffset);
    group.rotation.y = Math.PI / 2;
  } else {
    group.position.set(centerX + block.widthFt / 2, winBaseY, centerZ + alongOffset);
    group.rotation.y = Math.PI / 2;
  }

  const frameMat = new THREE.MeshLambertMaterial({ color: 0x0369a1 });
  const glassMat = new THREE.MeshLambertMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.55,
  });
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x0284c7 });

  const frameT = 0.14;
  const panelD = 0.18;

  // Outer perimeter frame bars (left, right, bottom sill, top header)
  const vGeo = new THREE.BoxGeometry(frameT, winH, panelD + 0.08);
  const leftBar = new THREE.Mesh(vGeo, frameMat);
  leftBar.position.set(-winW / 2 + frameT / 2, winH / 2, 0);
  group.add(leftBar);

  const rightBar = new THREE.Mesh(vGeo, frameMat);
  rightBar.position.set(winW / 2 - frameT / 2, winH / 2, 0);
  group.add(rightBar);

  const hGeo = new THREE.BoxGeometry(winW, frameT, panelD + 0.12);
  const sillBar = new THREE.Mesh(hGeo, frameMat);
  sillBar.position.set(0, frameT / 2, 0);
  group.add(sillBar);

  const topBar = new THREE.Mesh(hGeo, frameMat);
  topBar.position.set(0, winH - frameT / 2, 0);
  group.add(topBar);

  const innerW = Math.max(0.4, winW - frameT * 2);
  const innerH = Math.max(0.3, winH - frameT * 2);

  // Translucent sky-blue glass pane
  const glassGeo = new THREE.BoxGeometry(innerW, innerH, panelD * 0.65);
  const glass = new THREE.Mesh(glassGeo, glassMat);
  glass.position.set(0, winH / 2, 0);
  glass.userData = { blockId: block.id };
  group.add(glass);
  pickables.push(glass);

  const glassEdges = new THREE.LineSegments(new THREE.EdgesGeometry(glassGeo), edgeMat);
  glassEdges.position.copy(glass.position);
  group.add(glassEdges);

  // Center vertical mullion for Split window
  if (win.type === 'split') {
    const mullionGeo = new THREE.BoxGeometry(0.12, innerH, panelD + 0.08);
    const mullion = new THREE.Mesh(mullionGeo, frameMat);
    mullion.position.set(0, winH / 2, 0);
    group.add(mullion);
  }

  worldGroup.add(group);
}


function addCar3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  bodyColor: THREE.Color;
  accentColor: THREE.Color;
  isSelected: boolean;
  isOpaque: boolean;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, bodyColor, accentColor, isSelected, isOpaque } = params;
  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localL = isOddRot ? block.widthFt : block.depthFt;

  const isSuv = block.type === 'car_suv';
  const isSedan = block.type === 'car_sedan';

  const group = new THREE.Group();
  group.position.set(block.xFt + block.widthFt / 2, baseY, block.yFt + block.depthFt / 2);
  group.rotation.y = -(rot * Math.PI) / 180;

  // Exact parking footprint guide on the ground
  const footprintGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(localW, 0.04, localL));
  const footprintMat = new THREE.LineBasicMaterial({
    color: isSelected ? 0x2563eb : accentColor,
    transparent: true,
    opacity: isSelected ? 0.95 : 0.55,
  });
  const footprint = new THREE.LineSegments(footprintGeo, footprintMat);
  footprint.position.set(0, 0.03, 0);
  group.add(footprint);

  const bodyW = localW * 0.9;
  const bodyL = localL * 0.94;
  const wheelR = isSuv ? 1.05 : 0.85;
  const wheelW = 0.58;
  const clearance = isSuv ? 0.68 : 0.45;
  const chassisH = (heightFt - clearance) * (isSuv ? 0.48 : 0.46);
  const cabinH = (heightFt - clearance) * (isSuv ? 0.52 : 0.50);

  const paintColor = bodyColor.clone().lerp(accentColor, 0.45);
  const bodyMat = new THREE.MeshLambertMaterial({
    color: paintColor,
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.9,
  });
  const cabinMat = new THREE.MeshLambertMaterial({
    color: paintColor.clone().lerp(new THREE.Color(0xffffff), 0.16),
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.88,
  });
  const glassMat = new THREE.MeshLambertMaterial({
    color: 0x0f172a,
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.82,
  });
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const edgeMat = new THREE.LineBasicMaterial({ color: isSelected ? 0x2563eb : accentColor });

  // 4 Cylindrical Wheels + Alloy Rims
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.55, wheelR * 0.55, wheelW + 0.04, 12);
  const axleX = bodyW / 2 - wheelW * 0.35;
  const frontZ = -bodyL * 0.31;
  const rearZ = bodyL * 0.31;

  for (const [wx, wz] of [
    [-axleX, frontZ],
    [axleX, frontZ],
    [-axleX, rearZ],
    [axleX, rearZ],
  ]) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(wx, wheelR, wz);
    tire.userData = { blockId: block.id };
    group.add(tire);
    pickables.push(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.copy(tire.position);
    group.add(rim);
  }

  // Lower Body / Chassis
  const chassisGeo = new THREE.BoxGeometry(bodyW, chassisH, bodyL);
  const chassis = new THREE.Mesh(chassisGeo, bodyMat);
  chassis.position.set(0, clearance + chassisH / 2, 0);
  chassis.userData = { blockId: block.id };
  group.add(chassis);
  pickables.push(chassis);

  const chassisEdges = new THREE.LineSegments(new THREE.EdgesGeometry(chassisGeo), edgeMat);
  chassisEdges.position.copy(chassis.position);
  group.add(chassisEdges);

  // Upper Cabin (distinct proportions per Hatchback / Sedan / SUV)
  const cabinW = bodyW * 0.84;
  const cabinL = isSuv ? bodyL * 0.62 : isSedan ? bodyL * 0.46 : bodyL * 0.58;
  const cabinZ = isSuv ? bodyL * 0.14 : isSedan ? bodyL * 0.05 : bodyL * 0.14;
  const cabinY = clearance + chassisH + cabinH / 2;

  const cabinGeo = new THREE.BoxGeometry(cabinW, cabinH, cabinL);
  const cabin = new THREE.Mesh(cabinGeo, cabinMat);
  cabin.position.set(0, cabinY, cabinZ);
  cabin.userData = { blockId: block.id };
  group.add(cabin);
  pickables.push(cabin);

  const cabinEdges = new THREE.LineSegments(new THREE.EdgesGeometry(cabinGeo), edgeMat);
  cabinEdges.position.copy(cabin.position);
  group.add(cabinEdges);

  // Wrap-around dark tinted window band inside cabin
  const glassBandGeo = new THREE.BoxGeometry(cabinW + 0.06, cabinH * 0.64, cabinL + 0.06);
  const glassBand = new THREE.Mesh(glassBandGeo, glassMat);
  glassBand.position.set(0, cabinY - cabinH * 0.04, cabinZ);
  group.add(glassBand);

  // Side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.45, 0.28, 0.35);
  const mirrorY = clearance + chassisH + 0.18;
  const mirrorZ = cabinZ - cabinL / 2 + 0.35;
  for (const mx of [-bodyW / 2 - 0.18, bodyW / 2 + 0.18]) {
    const mirror = new THREE.Mesh(mirrorGeo, accentColor ? tireMat : bodyMat);
    mirror.position.set(mx, mirrorY, mirrorZ);
    group.add(mirror);
  }

  // Front Headlights (-Z) & Rear Taillights (+Z)
  const lightGeo = new THREE.BoxGeometry(bodyW * 0.22, chassisH * 0.3, 0.14);
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const lightY = clearance + chassisH * 0.6;
  for (const lx of [-bodyW * 0.32, bodyW * 0.32]) {
    const hl = new THREE.Mesh(lightGeo, headMat);
    hl.position.set(lx, lightY, -bodyL / 2 - 0.04);
    group.add(hl);

    const tl = new THREE.Mesh(lightGeo, tailMat);
    tl.position.set(lx, lightY, bodyL / 2 + 0.04);
    group.add(tl);
  }

  // SUV extra detail: roof rails + rear-mounted spare tire
  if (isSuv) {
    const railGeo = new THREE.BoxGeometry(0.14, 0.14, cabinL * 0.88);
    const roofY = clearance + chassisH + cabinH + 0.07;
    for (const rx of [-cabinW * 0.38, cabinW * 0.38]) {
      const rail = new THREE.Mesh(railGeo, tireMat);
      rail.position.set(rx, roofY, cabinZ);
      group.add(rail);
    }

    const spareGeo = new THREE.CylinderGeometry(wheelR * 0.85, wheelR * 0.85, 0.55, 14);
    const spare = new THREE.Mesh(spareGeo, tireMat);
    spare.rotation.x = Math.PI / 2;
    spare.position.set(0, clearance + chassisH * 0.8, bodyL / 2 + 0.28);
    group.add(spare);
  }

  worldGroup.add(group);
}


function addPeople3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  accentColor: THREE.Color;
  isSelected: boolean;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, accentColor, isSelected } = params;
  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localD = isOddRot ? block.widthFt : block.depthFt;

  const group = new THREE.Group();
  group.position.set(block.xFt + block.widthFt / 2, baseY, block.yFt + block.depthFt / 2);
  group.rotation.y = -(rot * Math.PI) / 180;

  // Subtle ground footprint marker
  const footprintGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(localW, 0.04, localD));
  const footprintMat = new THREE.LineBasicMaterial({
    color: isSelected ? 0x2563eb : accentColor,
    transparent: true,
    opacity: isSelected ? 0.95 : 0.45,
  });
  const footprint = new THREE.LineSegments(footprintGeo, footprintMat);
  footprint.position.set(0, 0.03, 0);
  group.add(footprint);

  const skinMat = new THREE.MeshLambertMaterial({ color: 0xf1c27d });
  const pantsMat = new THREE.MeshLambertMaterial({ color: 0x334155 });

  const addStandingHuman = (
    offsetX: number,
    personHeightFt: number,
    shirtColor: number,
    isFemale: boolean,
    isChild: boolean
  ) => {
    const h = Math.max(1.8, personHeightFt);
    const headR = h * (isChild ? 0.105 : 0.088);
    const legH = h * 0.45;
    const torsoH = h * 0.36;
    const torsoR = h * (isChild ? 0.082 : 0.075);

    const topMat = new THREE.MeshLambertMaterial({ color: shirtColor });

    // Legs
    const legGeo = new THREE.CylinderGeometry(torsoR * 0.34, torsoR * 0.3, legH, 10);
    for (const lx of [-torsoR * 0.42, torsoR * 0.42]) {
      const leg = new THREE.Mesh(legGeo, isFemale ? topMat : pantsMat);
      leg.position.set(offsetX + lx, legH / 2, 0);
      leg.userData = { blockId: block.id };
      group.add(leg);
      pickables.push(leg);
    }

    // Torso (flared skirt/dress silhouette for female, straight torso for male/children)
    const torsoGeo = new THREE.CylinderGeometry(
      torsoR * 0.85,
      isFemale ? torsoR * 1.45 : torsoR * 0.95,
      torsoH,
      12
    );
    const torso = new THREE.Mesh(torsoGeo, topMat);
    torso.position.set(offsetX, legH + torsoH / 2, 0);
    torso.userData = { blockId: block.id };
    group.add(torso);
    pickables.push(torso);

    // Arms
    const armH = torsoH * 0.88;
    const armGeo = new THREE.CylinderGeometry(torsoR * 0.25, torsoR * 0.22, armH, 8);
    for (const ax of [-torsoR * 1.18, torsoR * 1.18]) {
      const arm = new THREE.Mesh(armGeo, topMat);
      arm.position.set(offsetX + ax, legH + torsoH - armH / 2 - 0.05, 0);
      arm.userData = { blockId: block.id };
      group.add(arm);
      pickables.push(arm);
    }

    // Head
    const headGeo = new THREE.SphereGeometry(headR, 14, 12);
    const head = new THREE.Mesh(headGeo, skinMat);
    head.position.set(offsetX, legH + torsoH + headR * 1.05, 0);
    head.userData = { blockId: block.id };
    group.add(head);
    pickables.push(head);
  };

  if (block.type === 'people_family') {
    const step = localW / 4;
    const x0 = -localW / 2;
    // 1 Male (100% height), 1 Female (93%), Child 1 (73%), Child 2 (58%)
    addStandingHuman(x0 + step * 0.5, heightFt, 0x2563eb, false, false);
    addStandingHuman(x0 + step * 1.5, heightFt * 0.93, 0xdb2777, true, false);
    addStandingHuman(x0 + step * 2.5, heightFt * 0.73, 0xd97706, false, true);
    addStandingHuman(x0 + step * 3.5, heightFt * 0.58, 0x059669, false, true);
  } else {
    const shirtColor =
      block.type === 'person_female'
        ? 0xdb2777
        : block.type === 'person_child'
          ? 0xd97706
          : 0x2563eb;
    addStandingHuman(
      0,
      heightFt,
      shirtColor,
      block.type === 'person_female',
      block.type === 'person_child'
    );
  }

  worldGroup.add(group);
}


function addStairClosureRoof3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  roofColor: THREE.Color;
  edgeColor: THREE.Color;
  isOpaque: boolean;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, roofColor, edgeColor, isOpaque } = params;
  if (heightFt < 0.6) return;

  const overhang = 0.22;
  const slabH = Math.min(0.32, heightFt * 0.25);
  const slabGeo = new THREE.BoxGeometry(
    block.widthFt + overhang * 2,
    slabH,
    block.depthFt + overhang * 2
  );
  const slabMat = new THREE.MeshLambertMaterial({
    color: roofColor,
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.84,
  });

  const slab = new THREE.Mesh(slabGeo, slabMat);
  slab.position.set(
    block.xFt + block.widthFt / 2,
    baseY + heightFt - slabH / 2,
    block.yFt + block.depthFt / 2
  );
  slab.userData = { blockId: block.id };
  worldGroup.add(slab);
  pickables.push(slab);

  const slabEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(slabGeo),
    new THREE.LineBasicMaterial({ color: edgeColor })
  );
  slabEdges.position.copy(slab.position);
  worldGroup.add(slabEdges);
}

function addTwoWheeler3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  bodyColor: THREE.Color;
  accentColor: THREE.Color;
  isSelected: boolean;
  isOpaque: boolean;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, bodyColor, accentColor, isSelected, isOpaque } = params;
  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localL = isOddRot ? block.widthFt : block.depthFt;
  const isScooter = block.type === 'scooter';

  const group = new THREE.Group();
  group.position.set(block.xFt + block.widthFt / 2, baseY, block.yFt + block.depthFt / 2);
  group.rotation.y = -(rot * Math.PI) / 180;

  // Parking footprint outline on the ground
  const footprintGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(localW, 0.04, localL));
  const footprintMat = new THREE.LineBasicMaterial({
    color: isSelected ? 0x2563eb : accentColor,
    transparent: true,
    opacity: isSelected ? 0.95 : 0.55,
  });
  const footprint = new THREE.LineSegments(footprintGeo, footprintMat);
  footprint.position.set(0, 0.03, 0);
  group.add(footprint);

  const scaleH = heightFt / (isScooter ? 3.7 : 3.8);
  const bodyLen = localL * 0.9;
  const wheelR = (isScooter ? 0.62 : 0.92) * Math.min(1.2, Math.max(0.75, scaleH));
  const wheelW = isScooter ? 0.34 : 0.30;

  const paintColor = bodyColor.clone().lerp(accentColor, 0.45);
  const paintMat = new THREE.MeshLambertMaterial({
    color: paintColor,
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.92,
  });
  const tireMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const rimMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
  const seatMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
  const engineMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const edgeMat = new THREE.LineBasicMaterial({ color: isSelected ? 0x2563eb : accentColor });

  const registerPickable = (mesh: THREE.Mesh, withEdges = false) => {
    mesh.userData = { blockId: block.id };
    group.add(mesh);
    pickables.push(mesh);
    if (withEdges) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat);
      edges.position.copy(mesh.position);
      edges.rotation.copy(mesh.rotation);
      group.add(edges);
    }
  };

  // Front & Rear Wheels
  const frontZ = -bodyLen * (isScooter ? 0.34 : 0.36);
  const rearZ = bodyLen * (isScooter ? 0.33 : 0.36);
  const tireGeo = new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 14);
  const rimGeo = new THREE.CylinderGeometry(wheelR * 0.56, wheelR * 0.56, wheelW + 0.04, 12);

  for (const wz of [frontZ, rearZ]) {
    const tire = new THREE.Mesh(tireGeo, tireMat);
    tire.rotation.z = Math.PI / 2;
    tire.position.set(0, wheelR, wz);
    registerPickable(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.copy(tire.position);
    group.add(rim);
  }

  if (isScooter) {
    const bodyW = Math.min(localW * 0.62, 1.55);
    const deckY = wheelR + 0.16;

    // Flat step-through floorboard
    const deckGeo = new THREE.BoxGeometry(bodyW * 0.88, 0.24, bodyLen * 0.42);
    const deck = new THREE.Mesh(deckGeo, tireMat);
    deck.position.set(0, deckY, -bodyLen * 0.04);
    registerPickable(deck);

    // Front leg-shield apron
    const apronH = 1.9 * scaleH;
    const apronGeo = new THREE.BoxGeometry(bodyW * 0.85, apronH, 0.58);
    const apron = new THREE.Mesh(apronGeo, paintMat);
    apron.position.set(0, deckY + apronH / 2 - 0.1, frontZ + 0.28);
    apron.rotation.x = 0.16;
    registerPickable(apron, true);

    // Rear engine/storage cowl
    const cowlH = 1.25 * scaleH;
    const cowlGeo = new THREE.BoxGeometry(bodyW, cowlH, bodyLen * 0.44);
    const cowl = new THREE.Mesh(cowlGeo, paintMat);
    cowl.position.set(0, wheelR + cowlH / 2 + 0.05, rearZ - bodyLen * 0.06);
    registerPickable(cowl, true);

    // Cushioned long seat
    const seatGeo = new THREE.BoxGeometry(bodyW * 0.72, 0.34, bodyLen * 0.4);
    const seat = new THREE.Mesh(seatGeo, seatMat);
    seat.position.set(0, wheelR + cowlH + 0.18, rearZ - bodyLen * 0.06);
    registerPickable(seat);

    // Headlight cowl & Handlebar
    const barY = heightFt * 0.85;
    const barW = Math.min(localW * 0.86, 2.25);
    const barGeo = new THREE.CylinderGeometry(0.06, 0.06, barW, 8);
    const bar = new THREE.Mesh(barGeo, tireMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barY, frontZ + 0.42);
    group.add(bar);

    const visorGeo = new THREE.BoxGeometry(0.55, 0.42, 0.45);
    const visor = new THREE.Mesh(visorGeo, paintMat);
    visor.position.set(0, barY + 0.06, frontZ + 0.36);
    registerPickable(visor, true);

    const headGeo = new THREE.BoxGeometry(0.42, 0.22, 0.12);
    const head = new THREE.Mesh(headGeo, headMat);
    head.position.set(0, barY + 0.04, frontZ + 0.14);
    group.add(head);

    const tailGeo = new THREE.BoxGeometry(0.36, 0.18, 0.12);
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.set(0, wheelR + cowlH * 0.8, rearZ + bodyLen * 0.16);
    group.add(tail);
  } else {
    // Motorbike chassis & engine block
    const engGeo = new THREE.BoxGeometry(0.85, 1.05 * scaleH, bodyLen * 0.3);
    const eng = new THREE.Mesh(engGeo, engineMat);
    eng.position.set(0, wheelR + 0.32, 0.05);
    registerPickable(eng, true);

    // Exhaust muffler pipe on right side
    const pipeGeo = new THREE.CylinderGeometry(0.12, 0.14, bodyLen * 0.42, 8);
    const pipe = new THREE.Mesh(pipeGeo, rimMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(0.42, wheelR * 0.72, rearZ * 0.42);
    group.add(pipe);

    // Sculpted Fuel Tank
    const tankGeo = new THREE.BoxGeometry(1.05, 0.76 * scaleH, bodyLen * 0.25);
    const tank = new THREE.Mesh(tankGeo, paintMat);
    tank.position.set(0, wheelR + 1.15 * scaleH, -bodyLen * 0.09);
    registerPickable(tank, true);

    // Dual Saddle / Seat
    const seatGeo = new THREE.BoxGeometry(0.82, 0.34, bodyLen * 0.32);
    const seat = new THREE.Mesh(seatGeo, seatMat);
    seat.position.set(0, wheelR + 0.9 * scaleH, bodyLen * 0.18);
    registerPickable(seat);

    // Sloped Front Forks + Handlebar + Headlight
    const forkH = heightFt * 0.78 - wheelR * 0.4;
    const forkGeo = new THREE.BoxGeometry(0.56, forkH, 0.18);
    const fork = new THREE.Mesh(forkGeo, rimMat);
    fork.position.set(0, wheelR + forkH * 0.45, frontZ + 0.36);
    fork.rotation.x = 0.28;
    group.add(fork);

    const barY = heightFt * 0.84;
    const barW = Math.min(localW * 0.88, 2.45);
    const barGeo = new THREE.CylinderGeometry(0.06, 0.06, barW, 8);
    const bar = new THREE.Mesh(barGeo, tireMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.set(0, barY, frontZ + 0.65);
    group.add(bar);

    const headGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.32, 12);
    const head = new THREE.Mesh(headGeo, headMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, barY - 0.32, frontZ + 0.28);
    group.add(head);

    const tailGeo = new THREE.BoxGeometry(0.32, 0.18, 0.14);
    const tail = new THREE.Mesh(tailGeo, tailMat);
    tail.position.set(0, wheelR + 0.85 * scaleH, rearZ - 0.1);
    group.add(tail);
  }

  // Twin side mirrors
  const mirrorGeo = new THREE.BoxGeometry(0.24, 0.16, 0.1);
  const mirrorY = heightFt * 0.94;
  const mirrorZ = frontZ + (isScooter ? 0.38 : 0.6);
  const mirrorX = Math.min(localW * 0.38, 1.05);
  for (const mx of [-mirrorX, mirrorX]) {
    const m = new THREE.Mesh(mirrorGeo, tireMat);
    m.position.set(mx, mirrorY, mirrorZ);
    group.add(m);
  }

  worldGroup.add(group);
}

function addDecor3D(params: {
  worldGroup: THREE.Group;
  pickables: THREE.Object3D[];
  block: FloorBlock;
  baseY: number;
  heightFt: number;
  bodyColor: THREE.Color;
  accentColor: THREE.Color;
  isSelected: boolean;
  isOpaque: boolean;
}) {
  const { worldGroup, pickables, block, baseY, heightFt, bodyColor, accentColor, isSelected, isOpaque } = params;
  const rot = block.rotation || 0;
  const isOddRot = rot === 90 || rot === 270;
  const localW = isOddRot ? block.depthFt : block.widthFt;
  const localL = isOddRot ? block.widthFt : block.depthFt;

  const group = new THREE.Group();
  group.position.set(block.xFt + block.widthFt / 2, baseY, block.yFt + block.depthFt / 2);
  group.rotation.y = -(rot * Math.PI) / 180;

  const edgeMat = new THREE.LineBasicMaterial({ color: isSelected ? 0x2563eb : accentColor });
  const addMesh = (mesh: THREE.Mesh, withEdges = false) => {
    mesh.userData = { blockId: block.id };
    group.add(mesh);
    pickables.push(mesh);
    if (withEdges) {
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat);
      edges.position.copy(mesh.position);
      edges.rotation.copy(mesh.rotation);
      group.add(edges);
    }
  };

  if (isSelected) {
    const selGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(localW, 0.04, localL));
    const selBox = new THREE.LineSegments(selGeo, edgeMat);
    selBox.position.set(0, 0.03, 0);
    group.add(selBox);
  }

  const h = Math.max(0.4, heightFt);
  const woodMat = new THREE.MeshLambertMaterial({ color: 0x78350f });
  const clothMat = new THREE.MeshLambertMaterial({
    color: bodyColor.clone().lerp(accentColor, 0.45),
    transparent: !isOpaque,
    opacity: isOpaque ? 1 : 0.94,
  });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf8fafc });

  if (block.type === 'decor_bed') {
    const bw = localW * 0.94;
    const bl = localL * 0.95;
    const baseH = Math.min(0.65, h * 0.3);
    const mattH = Math.min(0.6, h * 0.28);
    const headH = Math.max(1.2, h);

    // Timber frame & headboard
    const frame = new THREE.Mesh(new THREE.BoxGeometry(bw, baseH, bl), woodMat);
    frame.position.set(0, baseH / 2 + 0.15, 0);
    addMesh(frame, true);

    const headboard = new THREE.Mesh(new THREE.BoxGeometry(bw, headH, 0.32), woodMat);
    headboard.position.set(0, headH / 2, -bl / 2 + 0.16);
    addMesh(headboard, true);

    // Mattress
    const matt = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.94, mattH, bl * 0.93), whiteMat);
    matt.position.set(0, baseH + 0.15 + mattH / 2, 0.1);
    addMesh(matt);

    // Two pillows
    const pilY = baseH + 0.15 + mattH + 0.14;
    const pilGeo = new THREE.BoxGeometry(bw * 0.36, 0.28, Math.min(1.2, bl * 0.19));
    for (const px of [-bw * 0.23, bw * 0.23]) {
      const pil = new THREE.Mesh(pilGeo, whiteMat);
      pil.position.set(px, pilY, -bl * 0.3);
      addMesh(pil, true);
    }

    // Folded blanket over lower 60%
    const blanket = new THREE.Mesh(
      new THREE.BoxGeometry(bw * 0.96, mattH * 0.35, bl * 0.58),
      clothMat
    );
    blanket.position.set(0, baseH + 0.15 + mattH + mattH * 0.12, bl * 0.18);
    addMesh(blanket, true);
  } else if (block.type === 'decor_sofa') {
    const sw = localW * 0.94;
    const sd = localL * 0.92;
    const seatH = Math.min(1.25, h * 0.48);
    const backH = h;
    const armW = Math.min(0.65, sw * 0.12);

    // 4 short legs
    const legGeo = new THREE.BoxGeometry(0.2, 0.28, 0.2);
    for (const lx of [-sw / 2 + 0.25, sw / 2 - 0.25]) {
      for (const lz of [-sd / 2 + 0.2, sd / 2 - 0.2]) {
        const leg = new THREE.Mesh(legGeo, woodMat);
        leg.position.set(lx, 0.14, lz);
        group.add(leg);
      }
    }

    // Seat deck + 3 cushions
    const deck = new THREE.Mesh(new THREE.BoxGeometry(sw - armW * 2, seatH * 0.55, sd * 0.9), clothMat);
    deck.position.set(0, 0.28 + seatH * 0.275, 0.08);
    addMesh(deck, true);

    const cushW = (sw - armW * 2 - 0.14) / 3;
    const cushGeo = new THREE.BoxGeometry(cushW, seatH * 0.35, sd * 0.72);
    for (let i = -1; i <= 1; i++) {
      const c = new THREE.Mesh(cushGeo, clothMat);
      c.position.set(i * (cushW + 0.05), 0.28 + seatH * 0.7, sd * 0.12);
      addMesh(c, true);
    }

    // Backrest + armrests
    const back = new THREE.Mesh(new THREE.BoxGeometry(sw, backH - 0.28, sd * 0.24), clothMat);
    back.position.set(0, 0.28 + (backH - 0.28) / 2, -sd / 2 + sd * 0.12);
    addMesh(back, true);

    const armH = Math.min(h * 0.74, seatH + 0.75);
    const armGeo = new THREE.BoxGeometry(armW, armH - 0.28, sd);
    for (const ax of [-sw / 2 + armW / 2, sw / 2 - armW / 2]) {
      const arm = new THREE.Mesh(armGeo, clothMat);
      arm.position.set(ax, 0.28 + (armH - 0.28) / 2, 0);
      addMesh(arm, true);
    }
  } else if (block.type === 'decor_kitchen_single' || block.type === 'decor_kitchen_l') {
    const pw = localW * 0.96;
    const pd = localL * 0.96;
    const isL = block.type === 'decor_kitchen_l';
    const counterH = Math.max(1.2, h);
    const slabT = Math.min(0.2, counterH * 0.08);
    const cabH = counterH - slabT;
    const backsplashH = 0.38;

    const cabMat = new THREE.MeshLambertMaterial({
      color: 0xe2e8f0,
      transparent: !isOpaque,
      opacity: isOpaque ? 1 : 0.9,
    });
    const graniteMat = new THREE.MeshLambertMaterial({ color: 0x1e293b });
    const sinkMat = new THREE.MeshLambertMaterial({ color: 0xcbd5e1 });
    const basinMat = new THREE.MeshLambertMaterial({ color: 0x64748b });
    const hobGlassMat = new THREE.MeshLambertMaterial({ color: 0x0f172a });
    const burnerMat = new THREE.MeshLambertMaterial({ color: 0x475569 });

    const addSinkAt = (sx: number, sz: number, sw: number, sd: number, rotY = 0) => {
      const sinkGrp = new THREE.Group();
      sinkGrp.position.set(sx, counterH + 0.015, sz);
      sinkGrp.rotation.y = rotY;
      const rim = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.04, sd), sinkMat);
      sinkGrp.add(rim);
      const bowl = new THREE.Mesh(new THREE.BoxGeometry(sw * 0.8, 0.05, sd * 0.72), basinMat);
      bowl.position.set(0, 0.01, sd * 0.04);
      sinkGrp.add(bowl);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.55, 8), sinkMat);
      stem.position.set(0, 0.28, -sd * 0.38);
      sinkGrp.add(stem);
      const spout = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.35), sinkMat);
      spout.position.set(0, 0.53, -sd * 0.22);
      sinkGrp.add(spout);
      group.add(sinkGrp);
    };

    const addHobAt = (hx: number, hz: number, hw: number, hd: number, rotY = 0) => {
      const hobGrp = new THREE.Group();
      hobGrp.position.set(hx, counterH + 0.025, hz);
      hobGrp.rotation.y = rotY;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(hw, 0.06, hd), hobGlassMat);
      hobGrp.add(glass);
      const r = Math.min(hw * 0.12, hd * 0.18, 0.22);
      const bGeo = new THREE.CylinderGeometry(r, r, 0.04, 12);
      for (const [bxOff, bzOff, sc] of [
        [-hw * 0.28, hd * 0.08, 1],
        [0, -hd * 0.14, 0.78],
        [hw * 0.28, hd * 0.08, 1],
      ] as const) {
        const b = new THREE.Mesh(bGeo, burnerMat);
        b.scale.set(sc, 1, sc);
        b.position.set(bxOff, 0.04, bzOff);
        hobGrp.add(b);
      }
      group.add(hobGrp);
    };

    if (!isL) {
      // Single-side kitchen platform
      const cab = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.98, cabH, pd * 0.92), cabMat);
      cab.position.set(0, cabH / 2, pd * 0.02);
      addMesh(cab, true);

      const slab = new THREE.Mesh(new THREE.BoxGeometry(pw, slabT, pd), graniteMat);
      slab.position.set(0, cabH + slabT / 2, 0);
      addMesh(slab, true);

      const back = new THREE.Mesh(new THREE.BoxGeometry(pw, backsplashH, 0.12), graniteMat);
      back.position.set(0, counterH + backsplashH / 2, -pd / 2 + 0.06);
      addMesh(back);

      addSinkAt(-pw * 0.24, 0.05, Math.min(pw * 0.25, 2.0), pd * 0.65, 0);
      addHobAt(pw * 0.2, 0.05, Math.min(pw * 0.28, 2.3), pd * 0.65, 0);
    } else {
      // L-shaped kitchen platform (full top arm + left wing joined flush without corner z-fighting)
      const armD = Math.min(2.2, Math.min(pw, pd) * 0.44);
      const wingL = Math.max(0.5, pd - armD);

      // Top Arm
      const topCab = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.98, cabH, armD * 0.92), cabMat);
      topCab.position.set(0, cabH / 2, -pd / 2 + armD / 2 + 0.04);
      addMesh(topCab, true);

      const topSlab = new THREE.Mesh(new THREE.BoxGeometry(pw, slabT, armD), graniteMat);
      topSlab.position.set(0, cabH + slabT / 2, -pd / 2 + armD / 2);
      addMesh(topSlab, true);

      const topBack = new THREE.Mesh(new THREE.BoxGeometry(pw, backsplashH, 0.12), graniteMat);
      topBack.position.set(0, counterH + backsplashH / 2, -pd / 2 + 0.06);
      addMesh(topBack);

      // Left Wing (joining flush cleanly at z = -pd/2 + armD)
      const leftCab = new THREE.Mesh(new THREE.BoxGeometry(armD * 0.92, cabH, wingL * 0.98), cabMat);
      leftCab.position.set(-pw / 2 + armD / 2 + 0.04, cabH / 2, armD / 2);
      addMesh(leftCab, true);

      const leftSlab = new THREE.Mesh(new THREE.BoxGeometry(armD, slabT, wingL), graniteMat);
      leftSlab.position.set(-pw / 2 + armD / 2, cabH + slabT / 2, armD / 2);
      addMesh(leftSlab, true);

      const leftBack = new THREE.Mesh(new THREE.BoxGeometry(0.12, backsplashH, pd), graniteMat);
      leftBack.position.set(-pw / 2 + 0.06, counterH + backsplashH / 2, 0);
      addMesh(leftBack);

      // Hob on top arm + Sink on left wing
      addHobAt(armD * 0.45 + (pw - armD) * 0.08, -pd / 2 + armD / 2 + 0.04, Math.min((pw - armD) * 0.48, 2.3), armD * 0.66, 0);
      addSinkAt(-pw / 2 + armD / 2 + 0.04, armD * 0.5 + wingL * 0.06, Math.min(wingL * 0.46, 2.0), armD * 0.66, Math.PI / 2);
    }
  } else if (block.type === 'decor_commode') {
    const cw = Math.min(localW * 0.85, 1.55);
    const cd = Math.min(localL * 0.9, 2.2);
    const seatH = Math.min(1.4, h * 0.54);

    // Pedestal & oval ceramic bowl
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(cw * 0.34, cw * 0.28, seatH * 0.75, 12), whiteMat);
    ped.position.set(0, seatH * 0.375, cd * 0.14);
    addMesh(ped);

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(cw * 0.45, cw * 0.35, seatH * 0.35, 14), whiteMat);
    bowl.scale.set(1, 1, 1.25);
    bowl.position.set(0, seatH * 0.82, cd * 0.16);
    addMesh(bowl, true);

    // Seat lid + rear cistern flush tank
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(cw * 0.43, cw * 0.43, 0.12, 14), whiteMat);
    lid.scale.set(1, 1, 1.22);
    lid.position.set(0, seatH + 0.05, cd * 0.16);
    addMesh(lid, true);

    const tankH = Math.max(1.0, h * 0.95);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(cw, tankH - 0.4, cd * 0.32), whiteMat);
    tank.position.set(0, 0.4 + (tankH - 0.4) / 2, -cd * 0.32);
    addMesh(tank, true);

    const btn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.08, 10),
      new THREE.MeshLambertMaterial({ color: 0x94a3b8 })
    );
    btn.position.set(0, tankH + 0.02, -cd * 0.32);
    group.add(btn);
  } else if (block.type === 'decor_buckets') {
    const b1H = h;
    const b1RTop = Math.min(localW * 0.24, localL * 0.42, 0.62);
    const b1RBot = b1RTop * 0.76;

    // Large blue plastic bucket + water surface + handle
    const blueMat = new THREE.MeshLambertMaterial({ color: 0x0284c7 });
    const waterMat = new THREE.MeshLambertMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.82 });
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(b1RTop, b1RBot, b1H, 16), blueMat);
    b1.position.set(-localW * 0.2, b1H / 2, 0);
    addMesh(b1, true);

    const water = new THREE.Mesh(new THREE.CylinderGeometry(b1RTop * 0.88, b1RTop * 0.88, 0.06, 14), waterMat);
    water.position.set(-localW * 0.2, b1H * 0.84, 0);
    group.add(water);

    // Mug resting beside bucket 1 + smaller teal bucket 2
    const tealMat = new THREE.MeshLambertMaterial({ color: 0x0d9488 });
    const b2H = b1H * 0.72;
    const b2RTop = b1RTop * 0.75;
    const b2 = new THREE.Mesh(new THREE.CylinderGeometry(b2RTop, b2RTop * 0.76, b2H, 14), tealMat);
    b2.position.set(localW * 0.23, b2H / 2, localL * 0.06);
    addMesh(b2, true);
  } else if (block.type === 'decor_tree') {
    const rad = Math.min(localW, localL) * 0.46;
    const trunkH = h * 0.48;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(Math.max(0.18, rad * 0.14), Math.max(0.24, rad * 0.22), trunkH, 10),
      woodMat
    );
    trunk.position.set(0, trunkH / 2, 0);
    addMesh(trunk);

    const greenDark = new THREE.MeshLambertMaterial({ color: 0x15803d });
    const greenMid = new THREE.MeshLambertMaterial({ color: 0x16a34a });
    const greenLight = new THREE.MeshLambertMaterial({ color: 0x22c55e });
    const crownBaseY = trunkH * 0.85;
    const mainR = rad * 0.76;

    const mainLeaf = new THREE.Mesh(new THREE.DodecahedronGeometry(mainR, 1), greenMid);
    mainLeaf.position.set(0, crownBaseY + mainR * 0.65, 0);
    addMesh(mainLeaf);

    for (const [ox, oy, oz, rScale, mat] of [
      [-rad * 0.38, mainR * 0.35, rad * 0.25, 0.56, greenDark],
      [rad * 0.4, mainR * 0.4, -rad * 0.22, 0.54, greenLight],
      [0, h - crownBaseY - mainR * 0.42, 0, 0.55, greenLight],
    ] as const) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(rad * rScale, 1), mat);
      puff.position.set(ox, crownBaseY + oy, oz);
      addMesh(puff);
    }
  } else if (block.type === 'decor_grass') {
    const turfMat = new THREE.MeshLambertMaterial({ color: 0x22c55e });
    const bladeMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });
    const base = new THREE.Mesh(new THREE.BoxGeometry(localW * 0.9, 0.14, localL * 0.9), turfMat);
    base.position.set(0, 0.07, 0);
    addMesh(base);

    const bladeGeo = new THREE.ConeGeometry(0.16, h, 5);
    const cols = 3;
    const rows = 3;
    for (let ix = 0; ix < cols; ix++) {
      for (let iz = 0; iz < rows; iz++) {
        const gx = ((ix / (cols - 1)) - 0.5) * localW * 0.62;
        const gz = ((iz / (rows - 1)) - 0.5) * localL * 0.62;
        const blade = new THREE.Mesh(bladeGeo, bladeMat);
        blade.position.set(gx, 0.14 + h / 2, gz);
        blade.rotation.z = ((ix - 1) * 0.18);
        blade.rotation.x = ((iz - 1) * 0.16);
        addMesh(blade);
      }
    }
  } else if (block.type === 'decor_plant') {
    const potR = Math.min(localW, localL) * 0.34;
    const potH = Math.min(h * 0.42, 1.35);
    const potMat = new THREE.MeshLambertMaterial({ color: 0xc2410c });
    const soilMat = new THREE.MeshLambertMaterial({ color: 0x451a03 });
    const leafMat = new THREE.MeshLambertMaterial({ color: 0x16a34a });

    const pot = new THREE.Mesh(new THREE.CylinderGeometry(potR, potR * 0.72, potH, 14), potMat);
    pot.position.set(0, potH / 2, 0);
    addMesh(pot, true);

    const soil = new THREE.Mesh(new THREE.CylinderGeometry(potR * 0.88, potR * 0.88, 0.08, 12), soilMat);
    soil.position.set(0, potH - 0.02, 0);
    group.add(soil);

    const frondLen = Math.max(0.6, h - potH);
    const frondGeo = new THREE.BoxGeometry(0.24, frondLen, 0.08);
    for (let i = 0; i < 6; i++) {
      const ang = (i * Math.PI) / 3;
      const pivot = new THREE.Group();
      pivot.position.set(0, potH, 0);
      pivot.rotation.y = ang;
      const frond = new THREE.Mesh(frondGeo, leafMat);
      frond.position.set(0, frondLen * 0.45, frondLen * 0.16);
      frond.rotation.x = 0.42;
      frond.userData = { blockId: block.id };
      pickables.push(frond);
      pivot.add(frond);
      group.add(pivot);
    }
  } else if (block.type === 'decor_flowers') {
    const pw = localW * 0.92;
    const pd = localL * 0.92;
    const boxH = Math.min(0.55, h * 0.4);
    const planter = new THREE.Mesh(new THREE.BoxGeometry(pw, boxH, pd), woodMat);
    planter.position.set(0, boxH / 2, 0);
    addMesh(planter, true);

    const foliage = new THREE.Mesh(
      new THREE.BoxGeometry(pw * 0.88, h * 0.35, pd * 0.84),
      new THREE.MeshLambertMaterial({ color: 0x16a34a })
    );
    foliage.position.set(0, boxH + h * 0.175, 0);
    addMesh(foliage);

    const bloomColors = [0xec4899, 0xf59e0b, 0xef4444, 0xa855f7, 0xf43f5e];
    const bloomGeo = new THREE.DodecahedronGeometry(Math.min(0.28, Math.min(pw, pd) * 0.14), 0);
    for (let i = 0; i < 5; i++) {
      const bxOff = ((i - 2) / 2.4) * pw * 0.65;
      const bzOff = ((i % 2 === 0 ? 1 : -1) * pd * 0.18);
      const bloom = new THREE.Mesh(
        bloomGeo,
        new THREE.MeshLambertMaterial({ color: bloomColors[i % bloomColors.length] })
      );
      bloom.position.set(bxOff, boxH + h * 0.45, bzOff);
      addMesh(bloom);
    }
  }

  worldGroup.add(group);
}

export const Floor3DView: React.FC<Floor3DViewProps> = ({
  designMode,
  unit,
  plot,
  floors,
  activeFloor,
  floorHeightsFt,
  blocks,
  selectedId,
  isDark,
  onSelectBlock,
  onUpdateFloorHeight,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [showAllFloors, setShowAllFloors] = useState<boolean>(true);
  const [isOpaque, setIsOpaque] = useState<boolean>(false);

  const curFloorHeightFt = floorHeightsFt[activeFloor] || DEFAULT_FLOOR_HEIGHT_FT;
  const heightDisplay = roundForUnit(fromFeet(curFloorHeightFt, unit), unit);

  const initialCenter = useMemo(() => {
    if (designMode === 'plot' && plot) {
      return { x: plot.widthFt / 2, z: plot.depthFt / 2, span: Math.max(plot.widthFt, plot.depthFt) };
    }
    if (blocks.length > 0) {
      const minX = Math.min(...blocks.map((b) => b.xFt));
      const maxX = Math.max(...blocks.map((b) => b.xFt + b.widthFt));
      const minZ = Math.min(...blocks.map((b) => b.yFt));
      const maxZ = Math.max(...blocks.map((b) => b.yFt + b.depthFt));
      return {
        x: (minX + maxX) / 2,
        z: (minZ + maxZ) / 2,
        span: Math.max(30, maxX - minX, maxZ - minZ),
      };
    }
    return { x: 20, z: 20, span: 45 };
  }, [blocks, designMode, plot]);

  const cameraStateRef = useRef({
    targetX: initialCenter.x,
    targetY: 3,
    targetZ: initialCenter.z,
    azimuth: Math.PI * 0.25,
    polar: 0.92,
    distance: Math.max(48, initialCenter.span * 1.45),
  });

  const sceneRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    worldGroup: THREE.Group;
    pickables: THREE.Object3D[];
    updateCamera: () => void;
  } | null>(null);

  const resetCamera = () => {
    cameraStateRef.current = {
      targetX: initialCenter.x,
      targetY: 3,
      targetZ: initialCenter.z,
      azimuth: Math.PI * 0.25,
      polar: 0.92,
      distance: Math.max(48, initialCenter.span * 1.45),
    };
    sceneRef.current?.updateCamera();
  };

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.5,
      1000
    );

    const ambient = new THREE.AmbientLight(0xffffff, 1.45);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xffffff, 0xf1f5f9, 0.85);
    scene.add(hemi);

    const dir1 = new THREE.DirectionalLight(0xffffff, 0.4);
    dir1.position.set(80, 120, 60);
    scene.add(dir1);

    const dir2 = new THREE.DirectionalLight(0xffffff, 0.22);
    dir2.position.set(-70, 60, -80);
    scene.add(dir2);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const updateCamera = () => {
      const st = cameraStateRef.current;
      const sinP = Math.sin(st.polar);
      camera.position.set(
        st.targetX + st.distance * sinP * Math.sin(st.azimuth),
        st.targetY + st.distance * Math.cos(st.polar),
        st.targetZ + st.distance * sinP * Math.cos(st.azimuth)
      );
      camera.lookAt(st.targetX, st.targetY, st.targetZ);
      renderer.render(scene, camera);
    };

    sceneRef.current = {
      renderer,
      scene,
      camera,
      worldGroup,
      pickables: [],
      updateCamera,
    };

    updateCamera();

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(1, entry.contentRect.width);
        const h = Math.max(1, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
      }
    });
    ro.observe(container);

    // Mouse interactions:
    // - Direct drag: Pan
    // - Ctrl + drag (or Right-drag): Rotate
    // - Wheel: Zoom
    let isDragging = false;
    let mode: 'pan' | 'rotate' = 'pan';
    let lastX = 0;
    let lastY = 0;
    let dragDist = 0;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 && e.button !== 2) return;
      e.preventDefault();
      isDragging = true;
      mode = e.ctrlKey || e.button === 2 ? 'rotate' : 'pan';
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist = 0;
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragDist += Math.hypot(dx, dy);

      const st = cameraStateRef.current;
      // Allow dynamically toggling Ctrl mid-drag as well
      const activeMode = e.ctrlKey ? 'rotate' : mode;

      if (activeMode === 'rotate') {
        st.azimuth -= dx * 0.0075;
        st.polar = Math.max(0.14, Math.min(Math.PI / 2 - 0.04, st.polar - dy * 0.0075));
      } else {
        const panScale = st.distance * 0.0014;
        const rightX = Math.cos(st.azimuth);
        const rightZ = -Math.sin(st.azimuth);
        const fwdX = -Math.sin(st.azimuth);
        const fwdZ = -Math.cos(st.azimuth);

        st.targetX -= (rightX * dx - fwdX * dy) * panScale;
        st.targetZ -= (rightZ * dx - fwdZ * dy) * panScale;
      }

      updateCamera();
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!isDragging) return;
      isDragging = false;
      if (dragDist < 5 && e.button === 0 && !e.ctrlKey && sceneRef.current) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(sceneRef.current.pickables, false);
        if (hits.length > 0 && hits[0].object.userData?.blockId) {
          onSelectBlock(String(hits[0].object.userData.blockId));
        } else {
          onSelectBlock(null);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const st = cameraStateRef.current;
      const factor = e.deltaY > 0 ? 1.09 : 0.91;
      st.distance = Math.max(14, Math.min(260, st.distance * factor));
      updateCamera();
    };

    const domEl = renderer.domElement;
    domEl.style.touchAction = 'none';

    let touchMode: 'none' | 'rotate' | 'pinch' = 'none';
    let touchLastX = 0;
    let touchLastY = 0;
    let touchDragDist = 0;
    let pinchLastDist = 0;
    let pinchLastMidX = 0;
    let pinchLastMidY = 0;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        e.preventDefault();
        touchMode = 'rotate';
        touchLastX = e.touches[0].clientX;
        touchLastY = e.touches[0].clientY;
        touchDragDist = 0;
      } else if (e.touches.length === 2) {
        e.preventDefault();
        touchMode = 'pinch';
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        pinchLastDist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        pinchLastMidX = (t1.clientX + t2.clientX) / 2;
        pinchLastMidY = (t1.clientY + t2.clientY) / 2;
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (touchMode === 'rotate' && e.touches.length === 1) {
        e.preventDefault();
        const t = e.touches[0];
        const dx = t.clientX - touchLastX;
        const dy = t.clientY - touchLastY;
        touchLastX = t.clientX;
        touchLastY = t.clientY;
        touchDragDist += Math.hypot(dx, dy);

        const st = cameraStateRef.current;
        st.azimuth -= dx * 0.0075;
        st.polar = Math.max(0.14, Math.min(Math.PI / 2 - 0.04, st.polar - dy * 0.0075));
        updateCamera();
      } else if (touchMode === 'pinch' && e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const curDist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
        const curMidX = (t1.clientX + t2.clientX) / 2;
        const curMidY = (t1.clientY + t2.clientY) / 2;

        const st = cameraStateRef.current;
        const zoomFactor = pinchLastDist / curDist;
        st.distance = Math.max(14, Math.min(260, st.distance * zoomFactor));

        const dx = curMidX - pinchLastMidX;
        const dy = curMidY - pinchLastMidY;
        const panScale = st.distance * 0.0014;
        const rightX = Math.cos(st.azimuth);
        const rightZ = -Math.sin(st.azimuth);
        const fwdX = -Math.sin(st.azimuth);
        const fwdZ = -Math.cos(st.azimuth);
        st.targetX -= (rightX * dx - fwdX * dy) * panScale;
        st.targetZ -= (rightZ * dx - fwdZ * dy) * panScale;

        pinchLastDist = curDist;
        pinchLastMidX = curMidX;
        pinchLastMidY = curMidY;
        updateCamera();
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (touchMode === 'rotate' && e.touches.length === 0 && touchDragDist < 8 && sceneRef.current) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((touchLastX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((touchLastY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(sceneRef.current.pickables, false);
        if (hits.length > 0 && hits[0].object.userData?.blockId) {
          onSelectBlock(String(hits[0].object.userData.blockId));
        } else {
          onSelectBlock(null);
        }
      }
      if (e.touches.length === 0) {
        touchMode = 'none';
      } else if (e.touches.length === 1) {
        touchMode = 'rotate';
        touchLastX = e.touches[0].clientX;
        touchLastY = e.touches[0].clientY;
        touchDragDist = 10;
      }
    };

    domEl.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    domEl.addEventListener('wheel', onWheel, { passive: false });
    domEl.addEventListener('touchstart', onTouchStart, { passive: false });
    domEl.addEventListener('touchmove', onTouchMove, { passive: false });
    domEl.addEventListener('touchend', onTouchEnd);
    domEl.addEventListener('touchcancel', onTouchEnd);

    return () => {
      ro.disconnect();
      domEl.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      domEl.removeEventListener('wheel', onWheel);
      domEl.removeEventListener('touchstart', onTouchStart);
      domEl.removeEventListener('touchmove', onTouchMove);
      domEl.removeEventListener('touchend', onTouchEnd);
      domEl.removeEventListener('touchcancel', onTouchEnd);
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
      sceneRef.current = null;
    };
  }, [onSelectBlock]);

  // Rebuild 3D geometry whenever blocks, floor heights, plot, selection, or theme change
  useEffect(() => {
    const ctx = sceneRef.current;
    if (!ctx) return;

    const { scene, worldGroup, pickables, updateCamera } = ctx;
    scene.background = new THREE.Color(isDark ? 0x0b1120 : 0xf1f5f9);

    // Dispose previous meshes cleanly
    while (worldGroup.children.length > 0) {
      const child = worldGroup.children[0];
      worldGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose();
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => {
            if ((m as THREE.MeshBasicMaterial).map) (m as THREE.MeshBasicMaterial).map?.dispose();
            m.dispose();
          });
        } else if (mat) {
          if ((mat as THREE.MeshBasicMaterial).map) (mat as THREE.MeshBasicMaterial).map?.dispose();
          mat.dispose();
        }
      });
    }
    pickables.length = 0;

    // Ground grid
    const gridSize = plot ? Math.max(120, plot.widthFt * 2, plot.depthFt * 2) : 160;
    const grid = new THREE.GridHelper(
      gridSize,
      Math.round(gridSize / 5),
      isDark ? 0x334155 : 0x94a3b8,
      isDark ? 0x1e293b : 0xcbd5e1
    );
    grid.position.set(initialCenter.x, -0.02, initialCenter.z);
    worldGroup.add(grid);

    // Plot boundary slab & border
    if (designMode === 'plot' && plot) {
      const plotGeo = new THREE.PlaneGeometry(plot.widthFt, plot.depthFt);
      const plotMat = new THREE.MeshLambertMaterial({
        color: isDark ? 0x1e293b : 0xffffff,
        side: THREE.DoubleSide,
      });
      const plotMesh = new THREE.Mesh(plotGeo, plotMat);
      plotMesh.rotation.x = -Math.PI / 2;
      plotMesh.position.set(plot.widthFt / 2, 0, plot.depthFt / 2);
      worldGroup.add(plotMesh);

      const borderGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(plot.widthFt, 0.15, plot.depthFt));
      const borderMat = new THREE.LineBasicMaterial({ color: isDark ? 0x60a5fa : 0x1d4ed8 });
      const borderLines = new THREE.LineSegments(borderGeo, borderMat);
      borderLines.position.set(plot.widthFt / 2, 0.08, plot.depthFt / 2);
      worldGroup.add(borderLines);
    }

    // Compute cumulative elevation per floor
    const sortedFloors = [...floors].sort((a, b) => a - b);
    const floorBaseY: Record<number, number> = {};
    let accumY = 0;
    for (const fl of sortedFloors) {
      floorBaseY[fl] = accumY;
      accumY += floorHeightsFt[fl] || DEFAULT_FLOOR_HEIGHT_FT;
    }

    const visibleFloors = showAllFloors ? sortedFloors : [activeFloor];

    // Floor slabs for multi-floor clarity (keep stairwells, OTS shafts, and double-height voids open)
    for (const fl of visibleFloors) {
      if (fl === sortedFloors[0]) continue;
      const fBlocks = blocks.filter((b) => b.floor === fl);
      if (fBlocks.length === 0) continue;
      const baseY = floorBaseY[fl] || 0;
      const slabMat = new THREE.MeshLambertMaterial({
        color: isDark ? 0x334155 : 0xcbd5e1,
        transparent: !isOpaque,
        opacity: isOpaque ? 1 : 0.42,
        depthWrite: isOpaque,
      });
      for (const b of fBlocks) {
        if (
          b.type === 'staircase' ||
          b.type === 'stair_closure' ||
          b.type === 'open_to_sky' ||
          b.type === 'double_height_hall' ||
          isNonAreaOverlayBlock(b.type)
        ) {
          continue;
        }
        const slabGeo = new THREE.BoxGeometry(b.widthFt, 0.25, b.depthFt);
        const slab = new THREE.Mesh(slabGeo, slabMat);
        slab.position.set(b.xFt + b.widthFt / 2, baseY - 0.125, b.yFt + b.depthFt / 2);
        worldGroup.add(slab);
      }
    }

    // Extrude each visible block into 3D
    for (const block of blocks) {
      if (!visibleFloors.includes(block.floor)) continue;

      const tpl = TEMPLATE_BY_TYPE[block.type];
      const baseY = showAllFloors ? floorBaseY[block.floor] || 0 : 0;
      const heightFt = getBlockElevationHeightFt(block, block.floor, sortedFloors, floorHeightsFt);
      const isSelected = block.id === selectedId;
      const isCar = isCarBlock(block.type);
      const isTwoWheeler = isTwoWheelerBlock(block.type);
      const isDecor = isDecorBlock(block.type);
      const isOverlay = isNonAreaOverlayBlock(block.type);

      // Automatically place people, vehicles & artifacts on top of any containing plinth/floor inside their block
      let extraBaseY = 0;
      if (isOverlay) {
        const cxFt = block.xFt + block.widthFt / 2;
        const czFt = block.yFt + block.depthFt / 2;
        const containingHostBlocks = blocks.filter(
          (other) =>
            other.floor === block.floor &&
            !isNonAreaOverlayBlock(other.type) &&
            cxFt >= other.xFt - 0.15 &&
            cxFt <= other.xFt + other.widthFt + 0.15 &&
            czFt >= other.yFt - 0.15 &&
            czFt <= other.yFt + other.depthFt + 0.15
        );
        for (const host of containingHostBlocks) {
          if (
            host.type === 'porch' ||
            host.type === 'garden' ||
            host.type === 'open_to_sky' ||
            host.type === 'entry_veranda'
          ) {
            const slabTop = getBlockElevationHeightFt(host, block.floor, sortedFloors, floorHeightsFt);
            if (slabTop > 0) {
              extraBaseY = Math.max(extraBaseY, slabTop + 0.02);
            }
          } else {
            extraBaseY = Math.max(extraBaseY, 0.03);
          }
        }
      }

      const baseFillStr = block.color || (isDark ? tpl.fillDark : tpl.fillLight);
      const strokeStr = isSelected ? '#2563eb' : isDark ? tpl.strokeDark : tpl.strokeLight;
      // Blend slightly toward the vivid border hue so translucent 3D faces stay colorful instead of greyish
      const vividColor = new THREE.Color(baseFillStr).lerp(
        new THREE.Color(isDark ? tpl.strokeDark : tpl.strokeLight),
        isDark ? 0.18 : 0.26
      );

      if (isCar) {
        addCar3D({
          worldGroup,
          pickables,
          block,
          baseY: baseY + extraBaseY,
          heightFt,
          bodyColor: vividColor,
          accentColor: new THREE.Color(strokeStr),
          isSelected,
          isOpaque,
        });
        continue;
      }

      if (isTwoWheeler) {
        addTwoWheeler3D({
          worldGroup,
          pickables,
          block,
          baseY: baseY + extraBaseY,
          heightFt,
          bodyColor: vividColor,
          accentColor: new THREE.Color(strokeStr),
          isSelected,
          isOpaque,
        });
        continue;
      }

      if (isDecor) {
        addDecor3D({
          worldGroup,
          pickables,
          block,
          baseY: baseY + extraBaseY,
          heightFt,
          bodyColor: vividColor,
          accentColor: new THREE.Color(strokeStr),
          isSelected,
          isOpaque,
        });
        continue;
      }

      if (isPersonBlock(block.type)) {
        addPeople3D({
          worldGroup,
          pickables,
          block,
          baseY: baseY + extraBaseY,
          heightFt,
          accentColor: new THREE.Color(strokeStr),
          isSelected,
        });
        continue;
      }

      const isGroundSlab =
        block.type === 'garden' || block.type === 'porch' || block.type === 'entry_veranda';
      const isTransparentBlock = block.type === 'open_to_sky' || !isOpaque;
      const boxOpacity =
        block.type === 'open_to_sky'
          ? 0.35
          : isOpaque
            ? 1
            : block.type === 'staircase'
              ? 0.14
              : isGroundSlab
                ? 0.72
                : block.type === 'boundary_wall'
                  ? 0.65
                  : 0.46;

      const renderHeightFt = Math.max(0.06, heightFt);
      const boxGeo = new THREE.BoxGeometry(block.widthFt, renderHeightFt, block.depthFt);
      const boxMat = new THREE.MeshLambertMaterial({
        color: vividColor,
        transparent: isTransparentBlock,
        opacity: boxOpacity,
        depthWrite: isOpaque ? block.type !== 'open_to_sky' : isGroundSlab,
      });

      const stairFloorIdx = sortedFloors.indexOf(block.floor);
      const nextFloorNum =
        stairFloorIdx >= 0 && stairFloorIdx + 1 < sortedFloors.length
          ? sortedFloors[stairFloorIdx + 1]
          : null;
      const hasStairAbove =
        block.type === 'staircase' &&
        showAllFloors &&
        nextFloorNum !== null &&
        blocks.some(
          (other) =>
            other.floor === nextFloorNum &&
            (other.type === 'staircase' || other.type === 'stair_closure') &&
            Math.abs(other.xFt - block.xFt) < block.widthFt &&
            Math.abs(other.yFt - block.yFt) < block.depthFt
        );

      let meshMaterial: THREE.Material | THREE.Material[] = boxMat;
      if (block.type === 'staircase') {
        const openFaceMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        // Keep +Y top face transparent (and -Y bottom face open when stacked)
        meshMaterial = [
          boxMat,
          boxMat,
          openFaceMat,
          block.floor > sortedFloors[0] && showAllFloors ? openFaceMat : boxMat,
          boxMat,
          boxMat,
        ];
      } else if (block.type === 'stair_closure') {
        const openFaceMat = new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        // Close +Y top with the overhanging roof cap (when >=0.6ft), keep -Y open above lower floor stairs
        const topFaceMat = renderHeightFt >= 0.6 ? openFaceMat : boxMat;
        const bottomFaceMat =
          block.floor > sortedFloors[0] && showAllFloors ? openFaceMat : boxMat;
        meshMaterial = [boxMat, boxMat, topFaceMat, bottomFaceMat, boxMat, boxMat];
      }

      const mesh = new THREE.Mesh(boxGeo, meshMaterial);
      mesh.position.set(
        block.xFt + block.widthFt / 2,
        baseY + renderHeightFt / 2,
        block.yFt + block.depthFt / 2
      );
      mesh.userData = { blockId: block.id };
      worldGroup.add(mesh);
      pickables.push(mesh);

      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(boxGeo),
        new THREE.LineBasicMaterial({
          color: isSelected ? 0x2563eb : new THREE.Color(strokeStr),
        })
      );
      edges.position.copy(mesh.position);
      worldGroup.add(edges);

      if (block.type === 'staircase') {
        addStaircaseSteps3D({
          worldGroup,
          pickables,
          block,
          baseY,
          heightFt,
          stepColor: vividColor.clone().lerp(new THREE.Color(strokeStr), 0.35),
          edgeColor: new THREE.Color(strokeStr),
          isOpaque,
        });
      }

      if (block.type === 'stair_closure') {
        addStairClosureRoof3D({
          worldGroup,
          pickables,
          block,
          baseY,
          heightFt: renderHeightFt,
          roofColor: vividColor.clone().lerp(new THREE.Color(strokeStr), 0.36),
          edgeColor: new THREE.Color(strokeStr),
          isOpaque,
        });
      }

      if (block.type === 'indian_shop') {
        addShopShutter3D({
          worldGroup,
          pickables,
          block,
          baseY,
          heightFt,
          accentColor: new THREE.Color(strokeStr),
        });
      }

      if (block.door?.enabled) {
        addBlockDoor3D({
          worldGroup,
          pickables,
          block,
          baseY,
          blockHeightFt: renderHeightFt,
        });
      }

      for (const win of getBlockWindows(block)) {
        if (!win.enabled) continue;
        addBlockWindow3D({
          worldGroup,
          pickables,
          block,
          win,
          baseY,
          blockHeightFt: renderHeightFt,
        });
      }

      // Top face label for readable blocks (skip intermediate stacked staircases so label isn't floating inside the shaft)
      if (block.widthFt >= 2 && block.depthFt >= 2 && block.type !== 'boundary_wall' && !hasStairAbove) {
        const rotateLabel = block.depthFt > block.widthFt * 1.25;
        const availLong = rotateLabel ? block.depthFt : block.widthFt;
        const availShort = rotateLabel ? block.widthFt : block.depthFt;
        const aspect = 192 / 512;
        const labelW = Math.min(availLong * 0.92, (availShort * 0.88) / aspect, 14);
        const labelD = labelW * aspect;

        if (labelW >= 1.5 && labelD >= 0.6) {
          const tex = createLabelTexture(
            block.label,
            `${roundForUnit(fromFeet(heightFt, unit), unit)} ${unit} H`,
            isDark
          );
          const labelGeo = new THREE.PlaneGeometry(labelW, labelD);
          const labelMat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            depthWrite: false,
          });
          const labelMesh = new THREE.Mesh(labelGeo, labelMat);
          labelMesh.rotation.x = -Math.PI / 2;
          if (rotateLabel) {
            labelMesh.rotation.z = Math.PI / 2;
          }
          labelMesh.position.set(
            block.xFt + block.widthFt / 2,
            baseY + renderHeightFt + 0.04,
            block.yFt + block.depthFt / 2
          );
          worldGroup.add(labelMesh);
        }
      }
    }

    updateCamera();
  }, [
    activeFloor,
    blocks,
    designMode,
    floorHeightsFt,
    floors,
    initialCenter.x,
    initialCenter.z,
    isDark,
    isOpaque,
    plot,
    selectedId,
    showAllFloors,
    unit,
  ]);

  return (
    <div
      className="relative h-full w-full flex-1 select-none overflow-hidden bg-[var(--bg-canvas)]"
      onContextMenu={(e) => e.preventDefault()}
    >
      <div ref={mountRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Top-left Floor Height & Multi-floor controls */}
      <div className="absolute left-3 top-3 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1.5 sm:left-4 sm:top-4 sm:gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs shadow-md backdrop-blur-sm">
          <span className="font-semibold text-[var(--text-secondary)]">
            Floor {activeFloor} Height ({unit}):
          </span>
          <input
            type="number"
            step="any"
            min="1"
            value={heightDisplay}
            onChange={(e) => {
              const val = Number(e.target.value);
              if (!Number.isFinite(val) || val <= 0) return;
              const ft = Math.max(1, toFeet(val, unit));
              onUpdateFloorHeight(activeFloor, Math.round(ft * 1000) / 1000);
            }}
            className="input-field w-16 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-2 py-0.5 text-xs font-bold text-[var(--text-primary)] focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 p-1 text-xs shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setIsOpaque(false)}
            className={`rounded-lg px-2.5 py-1 font-semibold transition ${
              !isOpaque
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Transparent
          </button>
          <button
            type="button"
            onClick={() => setIsOpaque(true)}
            className={`rounded-lg px-2.5 py-1 font-semibold transition ${
              isOpaque
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Opaque
          </button>
        </div>

        {floors.length > 1 && (
          <button
            type="button"
            onClick={() => setShowAllFloors((v) => !v)}
            className="flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-md backdrop-blur-sm hover:border-blue-400"
          >
            <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
            <span>{showAllFloors ? 'All Floors Stacked' : `Floor ${activeFloor} Only`}</span>
          </button>
        )}
      </div>

      {/* Bottom Controls Hint & Reset Camera */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-1.5 sm:bottom-4 sm:left-4 sm:right-4 sm:gap-2">
        <div className="pointer-events-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 px-2.5 py-1 text-[11px] text-[var(--text-secondary)] shadow-md backdrop-blur-sm sm:px-3 sm:py-1.5 sm:text-xs">
          <span className="hidden sm:inline">
            <span className="font-semibold text-[var(--text-primary)]">Drag:</span> Pan &nbsp;•&nbsp;{' '}
            <span className="font-semibold text-[var(--text-primary)]">Ctrl + Drag:</span> Rotate &nbsp;•&nbsp;{' '}
            <span className="font-semibold text-[var(--text-primary)]">Wheel:</span> Zoom
          </span>
          <span className="sm:hidden">
            <span className="font-semibold text-[var(--text-primary)]">Drag:</span> Rotate &nbsp;•&nbsp;{' '}
            <span className="font-semibold text-[var(--text-primary)]">2-Finger:</span> Pan/Zoom
          </span>
        </div>

        <button
          type="button"
          onClick={resetCamera}
          className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-2.5 py-1 text-[11px] font-semibold text-[var(--text-primary)] shadow-md backdrop-blur-sm hover:border-blue-400 sm:px-3 sm:py-1.5 sm:text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset 3D View
        </button>
      </div>
    </div>
  );
};
