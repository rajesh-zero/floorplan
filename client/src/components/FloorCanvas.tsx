import { fixtureGeometry, isFixture } from '../utils/fixtures';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Eye, EyeOff, Focus, Maximize, Minus, Plus } from 'lucide-react';
import type {
  DesignMode,
  FloorBlock,
  MeasurementUnit,
  PlotConfig,
  RoomBlockType,
  SnapGuide,
  StairVariant,
  WallThicknessIn,
} from '../types/floor';
import {
  TEMPLATE_BY_TYPE,
  getBlockDoors,
  getBlockWindows,
  getTemplateDefaultSizeFt,
  isCarBlock,
  isDecorBlock,
  isGateBlock,
  isNonAreaOverlayBlock,
  isPersonBlock,
  isTwoWheelerBlock,
  isVehicleBlock,
  type BlockCreateOptions,
} from '../utils/blocks';
import {
  blocksOverlap,
  blocksShouldAvoidOverlap,
  isBlockInsidePlot,
  snapBlockPosition,
  snapValueToStep,
} from '../utils/snapping';
import {
  getBlockAreaSqFt,
  getBlockPrimaryLabelRect,
  getBlockUnionSvgPath,
  getBlockWorldParts,
} from '../utils/mergeGeometry';
import { formatArea, formatLength, fromFeet } from '../utils/units';
import { CarSvg } from './CarSvg';
import { DecorSvg } from './DecorSvg';
import { PersonSvg } from './PersonSvg';
import { StaircaseSvg } from './StaircaseSvg';
import { TwoWheelerSvg } from './TwoWheelerSvg';

interface FloorCanvasProps {
  svgRef: React.RefObject<SVGSVGElement | null>;
  designMode: DesignMode;
  unit: MeasurementUnit;
  plot: PlotConfig | null;
  blocks: FloorBlock[];
  allBlocks: FloorBlock[];
  activeFloor: number;
  selectedId: string | null;
  snapToGrid: boolean;
  snapToBlocks: boolean;
  preventOverlap: boolean;
  gridStepFt: number;
  isDark: boolean;
  onSelectBlock: (id: string | null) => void;
  onMoveBlock: (id: string, xFt: number, yFt: number, commit?: boolean) => void;
  onResizeBlock: (
    id: string,
    next: { xFt: number; yFt: number; widthFt: number; depthFt: number },
    commit?: boolean
  ) => void;
  onDropNewBlock: (type: RoomBlockType, xFt: number, yFt: number, options?: BlockCreateOptions) => void;
}

type ResizeHandle = 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw';

type DragState =
  | {
      kind: 'pan';
      startClientX: number;
      startClientY: number;
      origPanX: number;
      origPanY: number;
    }
  | {
      kind: 'move';
      blockId: string;
      startClientX: number;
      startClientY: number;
      origXFt: number;
      origYFt: number;
      widthFt: number;
      depthFt: number;
      moved: boolean;
    }
  | {
      kind: 'resize';
      blockId: string;
      handle: ResizeHandle;
      startClientX: number;
      startClientY: number;
      origXFt: number;
      origYFt: number;
      origW: number;
      origD: number;
      minW: number;
      minD: number;
    };

const HANDLE_CURSORS: Record<ResizeHandle, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
};

export const FloorCanvas: React.FC<FloorCanvasProps> = ({
  svgRef,
  designMode,
  unit,
  plot,
  blocks,
  allBlocks,
  activeFloor,
  selectedId,
  snapToGrid,
  snapToBlocks,
  preventOverlap,
  gridStepFt,
  isDark,
  onSelectBlock,
  onMoveBlock,
  onResizeBlock,
  onDropNewBlock,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewport, setViewport] = useState({ width: 1000, height: 700 });
  const [pxPerFt, setPxPerFt] = useState<number>(13);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 110, y: 80 });
  const [guides, setGuides] = useState<SnapGuide[]>([]);
  const [spacePressed, setSpacePressed] = useState(false);
  const [dragState, setDragState] = useState<DragState | null>(null);
  const [liveBadge, setLiveBadge] = useState<string | null>(null);
  const [showLowerFloors, setShowLowerFloors] = useState<boolean>(true);
  const pinchRef = useRef<{
    dist: number;
    midX: number;
    midY: number;
    pxPerFt: number;
    panX: number;
    panY: number;
  } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setViewport({
          width: Math.max(240, entry.contentRect.width),
          height: Math.max(240, entry.contentRect.height),
        });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const fitToView = useCallback(() => {
    let minX = 0;
    let minY = 0;
    let maxX = plot ? plot.widthFt : 40;
    let maxY = plot ? plot.depthFt : 35;

    if (blocks.length > 0 && !plot) {
      minX = Math.min(...blocks.map((b) => b.xFt));
      minY = Math.min(...blocks.map((b) => b.yFt));
      maxX = Math.max(...blocks.map((b) => b.xFt + b.widthFt));
      maxY = Math.max(...blocks.map((b) => b.yFt + b.depthFt));
    } else if (blocks.length > 0 && plot) {
      minX = Math.min(0, ...blocks.map((b) => b.xFt));
      minY = Math.min(0, ...blocks.map((b) => b.yFt));
      maxX = Math.max(plot.widthFt, ...blocks.map((b) => b.xFt + b.widthFt));
      maxY = Math.max(plot.depthFt, ...blocks.map((b) => b.yFt + b.depthFt));
    }

    const spanW = Math.max(10, maxX - minX);
    const spanH = Math.max(10, maxY - minY);
    const padX = viewport.width < 640 ? 56 : 140;
    const padY = viewport.width < 640 ? 72 : 120;
    const scaleX = (viewport.width - padX) / spanW;
    const scaleY = (viewport.height - padY) / spanH;
    const nextPxPerFt = Math.max(6, Math.min(28, Math.min(scaleX, scaleY)));

    const contentW = spanW * nextPxPerFt;
    const contentH = spanH * nextPxPerFt;
    setPxPerFt(nextPxPerFt);
    setPan({
      x: (viewport.width - contentW) / 2 - minX * nextPxPerFt,
      y: (viewport.height - contentH) / 2 - minY * nextPxPerFt,
    });
  }, [blocks, plot, viewport.height, viewport.width]);

  // Fit on initial plot mode change
  const prevPlotSig = useRef<string>('');
  useEffect(() => {
    const sig = plot ? `${designMode}-${plot.widthFt}-${plot.depthFt}` : designMode;
    if (sig !== prevPlotSig.current) {
      prevPlotSig.current = sig;
      fitToView();
    }
  }, [designMode, plot, fitToView]);

  const screenToWorldFt = useCallback(
    (clientX: number, clientY: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect) return { xFt: 0, yFt: 0 };
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      return {
        xFt: (sx - pan.x) / pxPerFt,
        yFt: (sy - pan.y) / pxPerFt,
      };
    },
    [pan.x, pan.y, pxPerFt]
  );

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const nextZoom = Math.max(5, Math.min(48, pxPerFt * factor));
    const ratio = nextZoom / pxPerFt;
    setPan({
      x: mx - (mx - pan.x) * ratio,
      y: my - (my - pan.y) * ratio,
    });
    setPxPerFt(nextZoom);
  };

  const doubleHeightVoidsBelow = useMemo(() => {
    if (activeFloor <= 1) return [];
    return allBlocks.filter(
      (b) =>
        b.floor === activeFloor - 1 &&
        (b.type === 'double_height_hall' || b.type === 'open_to_sky')
    );
  }, [activeFloor, allBlocks]);

  const lowerFloorBlocks = useMemo(() => {
    if (activeFloor <= 1 || !showLowerFloors) return [];
    return allBlocks
      .filter((b) => b.floor < activeFloor)
      .sort((a, b) => a.floor - b.floor);
  }, [activeFloor, allBlocks, showLowerFloors]);

  useEffect(() => {
    if (!dragState) return;

    const applyPointerMove = (clientX: number, clientY: number, isTouch: boolean) => {
      const dxPx = clientX - dragState.startClientX;
      const dyPx = clientY - dragState.startClientY;

      if (dragState.kind === 'pan') {
        setPan({ x: dragState.origPanX + dxPx, y: dragState.origPanY + dyPx });
        return;
      }

      if (dragState.kind === 'move') {
        if (isTouch && !dragState.moved && Math.hypot(dxPx, dyPx) < 4) {
          return;
        }
        const candX = dragState.origXFt + dxPx / pxPerFt;
        const candY = dragState.origYFt + dyPx / pxPerFt;
        const movingBlock = blocks.find((b) => b.id === dragState.blockId);
        const snapped = snapBlockPosition({
          candidateX: candX,
          candidateY: candY,
          widthFt: dragState.widthFt,
          depthFt: dragState.depthFt,
          movingId: dragState.blockId,
          movingType: movingBlock?.type,
          movingParts: movingBlock?.parts,
          peers: blocks,
          referencePeers: lowerFloorBlocks,
          plot: designMode === 'plot' ? plot : null,
          snapToBlocks,
          snapToGrid,
          preventOverlap,
          gridStepFt,
          snapThresholdFt: Math.max(0.65, 10 / pxPerFt),
        });
        dragState.moved = true;
        setGuides(snapped.guides);
        setLiveBadge(`${formatLength(snapped.xFt, unit)}, ${formatLength(snapped.yFt, unit)}`);
        onMoveBlock(dragState.blockId, snapped.xFt, snapped.yFt, false);
        return;
      }

      if (dragState.kind === 'resize') {
        const dxFt = dxPx / pxPerFt;
        const dyFt = dyPx / pxPerFt;
        let x1 = dragState.origXFt;
        let y1 = dragState.origYFt;
        let x2 = dragState.origXFt + dragState.origW;
        let y2 = dragState.origYFt + dragState.origD;

        const snapEdgeX = (val: number) => {
          const thr = Math.max(0.5, 9 / pxPerFt);
          if (snapToBlocks) {
            for (const p of [...blocks, ...lowerFloorBlocks]) {
              if (p.id === dragState.blockId) continue;
              if (Math.abs(val - p.xFt) <= thr) return p.xFt;
              if (Math.abs(val - (p.xFt + p.widthFt)) <= thr) return p.xFt + p.widthFt;
            }
          }
          if (designMode === 'plot' && plot) {
            if (Math.abs(val) <= thr) return 0;
            if (Math.abs(val - plot.widthFt) <= thr) return plot.widthFt;
          }
          return snapToGrid ? snapValueToStep(val, gridStepFt) : val;
        };

        const snapEdgeY = (val: number) => {
          const thr = Math.max(0.5, 9 / pxPerFt);
          if (snapToBlocks) {
            for (const p of [...blocks, ...lowerFloorBlocks]) {
              if (p.id === dragState.blockId) continue;
              if (Math.abs(val - p.yFt) <= thr) return p.yFt;
              if (Math.abs(val - (p.yFt + p.depthFt)) <= thr) return p.yFt + p.depthFt;
            }
          }
          if (designMode === 'plot' && plot) {
            if (Math.abs(val) <= thr) return 0;
            if (Math.abs(val - plot.depthFt) <= thr) return plot.depthFt;
          }
          return snapToGrid ? snapValueToStep(val, gridStepFt) : val;
        };

        const h = dragState.handle;
        if (h.includes('w')) x1 = Math.min(x2 - dragState.minW, snapEdgeX(dragState.origXFt + dxFt));
        if (h.includes('e')) x2 = Math.max(x1 + dragState.minW, snapEdgeX(dragState.origXFt + dragState.origW + dxFt));
        if (h.includes('n')) y1 = Math.min(y2 - dragState.minD, snapEdgeY(dragState.origYFt + dyFt));
        if (h.includes('s')) y2 = Math.max(y1 + dragState.minD, snapEdgeY(dragState.origYFt + dragState.origD + dyFt));

        const nextW = Math.round((x2 - x1) * 1000) / 1000;
        const nextD = Math.round((y2 - y1) * 1000) / 1000;
        const nextX = Math.round(x1 * 1000) / 1000;
        const nextY = Math.round(y1 * 1000) / 1000;

        setLiveBadge(`${formatLength(nextW, unit)} × ${formatLength(nextD, unit)}`);
        onResizeBlock(dragState.blockId, { xFt: nextX, yFt: nextY, widthFt: nextW, depthFt: nextD }, false);
      }
    };

    const handleMouseMove = (e: MouseEvent) => applyPointerMove(e.clientX, e.clientY, false);
    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      e.preventDefault();
      applyPointerMove(e.touches[0].clientX, e.touches[0].clientY, true);
    };

    const finishDrag = () => {
      if (dragState.kind === 'move' && dragState.moved) {
        const blk = blocks.find((b) => b.id === dragState.blockId);
        if (blk) onMoveBlock(blk.id, blk.xFt, blk.yFt, true);
      } else if (dragState.kind === 'resize') {
        const blk = blocks.find((b) => b.id === dragState.blockId);
        if (blk) {
          onResizeBlock(
            blk.id,
            { xFt: blk.xFt, yFt: blk.yFt, widthFt: blk.widthFt, depthFt: blk.depthFt },
            true
          );
        }
      }
      setGuides([]);
      setLiveBadge(null);
      setDragState(null);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', finishDrag);
    window.addEventListener('touchmove', handleTouchMove, { passive: false });
    window.addEventListener('touchend', finishDrag);
    window.addEventListener('touchcancel', finishDrag);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', finishDrag);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', finishDrag);
      window.removeEventListener('touchcancel', finishDrag);
    };
  }, [
    blocks,
    designMode,
    dragState,
    gridStepFt,
    lowerFloorBlocks,
    onMoveBlock,
    onResizeBlock,
    plot,
    preventOverlap,
    pxPerFt,
    snapToBlocks,
    snapToGrid,
    unit,
  ]);

  const gridSpacingPx = Math.max(8, gridStepFt * pxPerFt);
  const majorSpacingPx = gridSpacingPx * 5;

  const rulerStepFt = useMemo(() => {
    const minLabelPx = 56;
    const rawFt = minLabelPx / pxPerFt;
    if (unit === 'm') {
      const stepsM = [0.5, 1, 2, 5, 10, 20];
      const targetM = rawFt * 0.3048;
      const chosenM = stepsM.find((s) => s >= targetM) || 20;
      return chosenM / 0.3048;
    }
    const stepsFt = [1, 2, 5, 10, 20, 50];
    return stepsFt.find((s) => s >= rawFt) || 50;
  }, [pxPerFt, unit]);

  const topTicks = useMemo(() => {
    const startFt = Math.floor((-pan.x) / pxPerFt / rulerStepFt) * rulerStepFt;
    const endFt = Math.ceil((viewport.width - pan.x) / pxPerFt / rulerStepFt) * rulerStepFt;
    const arr: Array<{ ft: number; px: number; label: string }> = [];
    for (let ft = startFt; ft <= endFt; ft += rulerStepFt) {
      const px = pan.x + ft * pxPerFt;
      if (px >= 24 && px <= viewport.width) {
        const val = fromFeet(ft, unit);
        const label = Number.isInteger(val) ? String(val) : val.toFixed(1);
        arr.push({ ft, px, label });
      }
    }
    return arr;
  }, [pan.x, pxPerFt, rulerStepFt, unit, viewport.width]);

  const leftTicks = useMemo(() => {
    const startFt = Math.floor((-pan.y) / pxPerFt / rulerStepFt) * rulerStepFt;
    const endFt = Math.ceil((viewport.height - pan.y) / pxPerFt / rulerStepFt) * rulerStepFt;
    const arr: Array<{ ft: number; px: number; label: string }> = [];
    for (let ft = startFt; ft <= endFt; ft += rulerStepFt) {
      const px = pan.y + ft * pxPerFt;
      if (px >= 24 && px <= viewport.height) {
        const val = fromFeet(ft, unit);
        const label = Number.isInteger(val) ? String(val) : val.toFixed(1);
        arr.push({ ft, px, label });
      }
    }
    return arr;
  }, [pan.y, pxPerFt, rulerStepFt, unit, viewport.height]);

  const floorAreaSqFt = useMemo(
    () =>
      blocks
        .filter((b) => !isNonAreaOverlayBlock(b.type))
        .reduce((acc, b) => acc + getBlockAreaSqFt(b), 0),
    [blocks]
  );

  const orderedBlocks = useMemo(
    () => [
      ...blocks.filter((b) => !isNonAreaOverlayBlock(b.type)),
      ...blocks.filter((b) => b.type === 'decor_grass' || b.type === 'decor_flowers'),
      ...blocks.filter((b) => isFixture(b.type)),
      ...blocks.filter((b) => isVehicleBlock(b.type)),
      ...blocks.filter(
        (b) => isDecorBlock(b.type) && b.type !== 'decor_grass' && b.type !== 'decor_flowers'
      ),
      ...blocks.filter((b) => b.type === 'railing'),
      ...blocks.filter((b) => isPersonBlock(b.type)),
    ],
    [blocks]
  );

  const selectedBlock = blocks.find((b) => b.id === selectedId) || null;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-floorcraft-block')) {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
        }
      }}
      onDrop={(e) => {
        const raw = e.dataTransfer.getData('application/x-floorcraft-block');
        if (!raw) return;
        e.preventDefault();
        try {
          const parsed = JSON.parse(raw) as {
            type: RoomBlockType;
            stairVariant?: StairVariant;
            wallThicknessIn?: WallThicknessIn;
          };
          const world = screenToWorldFt(e.clientX, e.clientY);
          if (parsed.type === 'sliding_window') {
            onDropNewBlock(parsed.type, world.xFt, world.yFt);
            return;
          }
          const { widthFt: w, depthFt: d } = getTemplateDefaultSizeFt(parsed.type, {
            stairVariant: parsed.stairVariant,
            wallThicknessIn: parsed.wallThicknessIn,
          });
          const snapped = snapBlockPosition({
            candidateX: world.xFt - w / 2,
            candidateY: world.yFt - d / 2,
            widthFt: w,
            depthFt: d,
            movingId: '__new__',
            movingType: parsed.type,
            peers: blocks,
            plot: designMode === 'plot' ? plot : null,
            snapToBlocks,
            snapToGrid,
            preventOverlap,
            gridStepFt,
            snapThresholdFt: Math.max(0.8, 12 / pxPerFt),
          });
          onDropNewBlock(parsed.type, snapped.xFt, snapped.yFt, {
            stairVariant: parsed.stairVariant,
            wallThicknessIn: parsed.wallThicknessIn,
          });
        } catch {
          // Ignore invalid drop payload
        }
      }}
      onMouseDown={(e) => {
        if (e.button === 1 || spacePressed) {
          e.preventDefault();
          setDragState({
            kind: 'pan',
            startClientX: e.clientX,
            startClientY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          });
          return;
        }
        if (e.target === svgRef.current || (e.target as HTMLElement).dataset?.bg === 'true') {
          onSelectBlock(null);
          setDragState({
            kind: 'pan',
            startClientX: e.clientX,
            startClientY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
          });
        }
      }}
      onTouchStart={(e) => {
        if (e.touches.length === 2) {
          e.preventDefault();
          const rect = containerRef.current?.getBoundingClientRect();
          if (!rect) return;
          const t1 = e.touches[0];
          const t2 = e.touches[1];
          pinchRef.current = {
            dist: Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY)),
            midX: (t1.clientX + t2.clientX) / 2 - rect.left,
            midY: (t1.clientY + t2.clientY) / 2 - rect.top,
            pxPerFt,
            panX: pan.x,
            panY: pan.y,
          };
          return;
        }
        if (e.touches.length === 1) {
          if (e.target === svgRef.current || (e.target as HTMLElement).dataset?.bg === 'true') {
            onSelectBlock(null);
            setDragState({
              kind: 'pan',
              startClientX: e.touches[0].clientX,
              startClientY: e.touches[0].clientY,
              origPanX: pan.x,
              origPanY: pan.y,
            });
          }
        }
      }}
      onTouchMove={(e) => {
        const p = pinchRef.current;
        if (e.touches.length === 2 && p) {
          e.preventDefault();
          const rect = containerRef.current?.getBoundingClientRect();
          if (!rect) return;
          const t1 = e.touches[0];
          const t2 = e.touches[1];
          const curDist = Math.max(10, Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY));
          const curMidX = (t1.clientX + t2.clientX) / 2 - rect.left;
          const curMidY = (t1.clientY + t2.clientY) / 2 - rect.top;
          const nextZoom = Math.max(5, Math.min(48, p.pxPerFt * (curDist / p.dist)));
          const ratio = nextZoom / p.pxPerFt;
          setPxPerFt(nextZoom);
          setPan({
            x: curMidX - (p.midX - p.panX) * ratio,
            y: curMidY - (p.midY - p.panY) * ratio,
          });
        }
      }}
      onTouchEnd={(e) => {
        if (e.touches.length < 2) {
          pinchRef.current = null;
        }
      }}
      style={{ touchAction: 'none' }}
      className={`relative h-full w-full flex-1 select-none overflow-hidden bg-[var(--bg-canvas)] ${
        spacePressed ? 'cursor-grab' : 'cursor-default'
      }`}
    >
      <svg ref={svgRef} width={viewport.width} height={viewport.height} className="block h-full w-full">
        <defs>
          <pattern
            id="fd-grid-minor"
            width={gridSpacingPx}
            height={gridSpacingPx}
            patternUnits="userSpaceOnUse"
            x={pan.x % gridSpacingPx}
            y={pan.y % gridSpacingPx}
          >
            <path
              d={`M ${gridSpacingPx} 0 L 0 0 0 ${gridSpacingPx}`}
              fill="none"
              stroke="var(--grid-minor)"
              strokeWidth="1"
            />
          </pattern>
          <pattern
            id="fd-grid-major"
            width={majorSpacingPx}
            height={majorSpacingPx}
            patternUnits="userSpaceOnUse"
            x={pan.x % majorSpacingPx}
            y={pan.y % majorSpacingPx}
          >
            <rect width={majorSpacingPx} height={majorSpacingPx} fill="url(#fd-grid-minor)" />
            <path
              d={`M ${majorSpacingPx} 0 L 0 0 0 ${majorSpacingPx}`}
              fill="none"
              stroke="var(--grid-major)"
              strokeWidth="1"
            />
          </pattern>
          <pattern id="fd-brick" width="16" height="8" patternUnits="userSpaceOnUse">
            <rect width="16" height="8" fill="#b65c43" />
            <path d="M0 0H16M0 4H16M4 0V4M12 4V8" stroke="#ffe4cc" strokeWidth="0.8" />
          </pattern>
          <pattern id="fd-stone" width="20" height="12" patternUnits="userSpaceOnUse">
            <rect width="20" height="12" fill="#94a3b8" />
            <path d="M0 0H20M0 6H20M5 0V6M15 6V12" stroke="#475569" />
          </pattern>
          <pattern id="fd-slats" width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="#ae754d" />
            <path d="M0 0V6" stroke="#412815" strokeWidth="2" />
          </pattern>
          <pattern id="fd-wall-hatch"  width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke={isDark ? '#e2e8f0' : '#334155'} strokeOpacity="0.45" strokeWidth="2" />
          </pattern>
        </defs>

        <rect data-bg="true" width={viewport.width} height={viewport.height} fill="url(#fd-grid-major)" />

        <g transform={`translate(${pan.x}, ${pan.y})`}>
          {/* Plot Boundary */}
          {designMode === 'plot' && plot && (
            <g>
              <rect
                x={0}
                y={0}
                width={plot.widthFt * pxPerFt}
                height={plot.depthFt * pxPerFt}
                fill={isDark ? 'rgba(30, 41, 59, 0.25)' : 'rgba(255, 255, 255, 0.72)'}
                stroke={isDark ? '#60a5fa' : '#1d4ed8'}
                strokeWidth={2.5}
              />

              {/* Setbacks */}
              {(plot.setbackFrontFt > 0 ||
                plot.setbackBackFt > 0 ||
                plot.setbackLeftFt > 0 ||
                plot.setbackRightFt > 0) && (
                <rect
                  x={plot.setbackLeftFt * pxPerFt}
                  y={plot.setbackBackFt * pxPerFt}
                  width={Math.max(0, (plot.widthFt - plot.setbackLeftFt - plot.setbackRightFt) * pxPerFt)}
                  height={Math.max(0, (plot.depthFt - plot.setbackBackFt - plot.setbackFrontFt) * pxPerFt)}
                  fill="none"
                  stroke={isDark ? '#94a3b8' : '#64748b'}
                  strokeDasharray="6 4"
                  strokeWidth={1.25}
                />
              )}

              {/* Plot Width Dimension Callout */}
              <text
                x={(plot.widthFt * pxPerFt) / 2}
                y={-12}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                fill={isDark ? '#93c5fd' : '#1e40af'}
              >
                Plot Width: {formatLength(plot.widthFt, unit)}
              </text>

              {/* Plot Depth Dimension Callout */}
              <text
                x={-14}
                y={(plot.depthFt * pxPerFt) / 2}
                textAnchor="middle"
                fontSize={12}
                fontWeight={600}
                fill={isDark ? '#93c5fd' : '#1e40af'}
                transform={`rotate(-90, -14, ${(plot.depthFt * pxPerFt) / 2})`}
              >
                Plot Depth: {formatLength(plot.depthFt, unit)}
              </text>

              {/* Road Facing Label */}
              {(() => {
                const pw = plot.widthFt * pxPerFt;
                const pd = plot.depthFt * pxPerFt;
                if (plot.roadFacing === 'south') {
                  return (
                    <g>
                      <rect x={0} y={pd + 6} width={pw} height={18} rx={4} fill="#334155" fillOpacity={0.18} />
                      <text x={pw / 2} y={pd + 19} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748b">
                        ROAD SIDE (FRONT)
                      </text>
                    </g>
                  );
                }
                if (plot.roadFacing === 'north') {
                  return (
                    <g>
                      <rect x={0} y={-40} width={pw} height={18} rx={4} fill="#334155" fillOpacity={0.18} />
                      <text x={pw / 2} y={-27} textAnchor="middle" fontSize={10} fontWeight={700} fill="#64748b">
                        ROAD SIDE (FRONT)
                      </text>
                    </g>
                  );
                }
                if (plot.roadFacing === 'east') {
                  return (
                    <text
                      x={pw + 18}
                      y={pd / 2}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={700}
                      fill="#64748b"
                      transform={`rotate(90, ${pw + 18}, ${pd / 2})`}
                    >
                      ROAD SIDE
                    </text>
                  );
                }
                return (
                  <text
                    x={-34}
                    y={pd / 2}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={700}
                    fill="#64748b"
                    transform={`rotate(-90, -34, ${pd / 2})`}
                  >
                    ROAD SIDE
                  </text>
                );
              })()}
            </g>
          )}

          {/* Translucent Lower Floors Underlay when designing higher floors */}
          {lowerFloorBlocks.map((below) => {
            const tpl = TEMPLATE_BY_TYPE[below.type];
            const bx = below.xFt * pxPerFt;
            const by = below.yFt * pxPerFt;
            const bw = below.widthFt * pxPerFt;
            const bh = below.depthFt * pxPerFt;
            const isImmediateBelow = below.floor === activeFloor - 1;
            const fill = below.color || (isDark ? tpl.fillDark : tpl.fillLight);
            const stroke = isDark ? tpl.strokeDark : tpl.strokeLight;

            const belowParts = getBlockWorldParts(below);
            const isMergedBelow = belowParts.length > 1;
            const belowLabelRect = getBlockPrimaryLabelRect(below);
            const lbx = belowLabelRect.xFt * pxPerFt;
            const lby = belowLabelRect.yFt * pxPerFt;
            const lbw = belowLabelRect.widthFt * pxPerFt;
            const lbh = belowLabelRect.depthFt * pxPerFt;

            return (
              <g
                key={`below-${below.id}`}
                pointerEvents="none"
                opacity={isImmediateBelow ? 0.34 : 0.16}
              >
                {isMergedBelow ? (
                  <>
                    {belowParts.map((part, pIdx) => (
                      <rect
                        key={pIdx}
                        x={part.xFt * pxPerFt}
                        y={part.yFt * pxPerFt}
                        width={part.widthFt * pxPerFt}
                        height={part.depthFt * pxPerFt}
                        fill={fill}
                      />
                    ))}
                    <path
                      d={getBlockUnionSvgPath(below, pxPerFt)}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={1.2}
                      strokeDasharray="4 3"
                    />
                  </>
                ) : (
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={1.2}
                    strokeDasharray="4 3"
                  />
                )}
                {below.type === 'staircase' && (
                  <StaircaseSvg
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    variant={below.stairVariant || 'single'}
                    direction={below.stairDirection || 'cw'}
                    rotation={below.rotation || 0}
                    strokeColor={stroke}
                  />
                )}
                {lbw > 34 && lbh > 22 && (
                  <text
                    x={lbx + lbw / 2}
                    y={lby + lbh / 2}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontSize={Math.max(8.5, Math.min(11, lbw / 10))}
                    fontWeight={600}
                    fill={isDark ? '#cbd5e1' : '#334155'}
                  >
                    F{below.floor}: {below.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* 2D Door, Doorless Opening & Window Symbols (rendered above room borders so shared walls open cleanly) */}
          {orderedBlocks.map((block) => {
            const doors = getBlockDoors(block).filter((d) => d.enabled);
            const windows = getBlockWindows(block).filter((w) => w.enabled);
            if (doors.length === 0 && windows.length === 0) return null;

            const tpl = TEMPLATE_BY_TYPE[block.type];
            const bx = block.xFt * pxPerFt;
            const by = block.yFt * pxPerFt;
            const bw = block.widthFt * pxPerFt;
            const bh = block.depthFt * pxPerFt;
            const hasOverlap =
              preventOverlap &&
              blocks.some(
                (other) =>
                  other.id !== block.id &&
                  blocksShouldAvoidOverlap(block.type, other.type) &&
                  blocksOverlap(block, other)
              );
            const outOfPlot = designMode === 'plot' && !isBlockInsidePlot(block, plot);
            const stroke = hasOverlap || outOfPlot ? '#ef4444' : isDark ? tpl.strokeDark : tpl.strokeLight;

            return (
              <g key={`openings-${block.id}`} pointerEvents="none">
                {doors.map((door, dIdx) => {
                  const isHorizWall = door.wall === 'top' || door.wall === 'bottom';
                  const wallPx = isHorizWall ? bw : bh;
                  const doorWPx = Math.min(
                    door.widthFt * pxPerFt,
                    door.type === 'opening' ? wallPx : wallPx * 0.96
                  );
                  const startPx = Math.max(0, wallPx - doorWPx) * door.offsetRatio;
                  const half = doorWPx / 2;

                  let transform = '';
                  if (door.wall === 'top') {
                    transform = `translate(${bx + startPx}, ${by})`;
                  } else if (door.wall === 'bottom') {
                    transform = `translate(${bx + startPx}, ${by + bh}) scale(1, -1)`;
                  } else if (door.wall === 'left') {
                    transform = `translate(${bx}, ${by + startPx}) rotate(90) scale(1, -1)`;
                  } else {
                    transform = `translate(${bx + bw}, ${by + startPx}) rotate(90)`;
                  }

                  if (door.type === 'opening') {
                    const showJambTicks = doorWPx < wallPx - 2;
                    return (
                      <g key={door.id || `door-${dIdx}`} transform={transform} pointerEvents="none">
                        <line
                          x1={0}
                          y1={0}
                          x2={doorWPx}
                          y2={0}
                          stroke={isDark ? '#0f172a' : '#ffffff'}
                          strokeWidth={4}
                        />
                        <line
                          x1={0}
                          y1={0}
                          x2={doorWPx}
                          y2={0}
                          stroke={stroke}
                          strokeWidth={1.15}
                          strokeDasharray="4 3"
                          opacity={0.68}
                        />
                        {showJambTicks && (
                          <>
                            <line x1={0} y1={-2.5} x2={0} y2={2.5} stroke={stroke} strokeWidth={1.6} opacity={0.85} />
                            <line x1={doorWPx} y1={-2.5} x2={doorWPx} y2={2.5} stroke={stroke} strokeWidth={1.6} opacity={0.85} />
                          </>
                        )}
                      </g>
                    );
                  }

                  return (
                    <g key={door.id || `door-${dIdx}`} transform={transform} pointerEvents="none" opacity={0.78}>
                      <line
                        x1={0}
                        y1={0}
                        x2={doorWPx}
                        y2={0}
                        stroke={isDark ? '#0f172a' : '#ffffff'}
                        strokeWidth={3.6}
                      />
                      <line x1={0} y1={-2} x2={0} y2={2} stroke={stroke} strokeWidth={1.6} />
                      <line x1={doorWPx} y1={-2} x2={doorWPx} y2={2} stroke={stroke} strokeWidth={1.6} />

                      {door.type === 'single' ? (
                        <>
                          <line x1={0} y1={0} x2={0} y2={doorWPx} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M 0 ${doorWPx} A ${doorWPx} ${doorWPx} 0 0 0 ${doorWPx} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                        </>
                      ) : (
                        <>
                          <line x1={0} y1={0} x2={0} y2={half} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M 0 ${half} A ${half} ${half} 0 0 0 ${half} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                          <line x1={doorWPx} y1={0} x2={doorWPx} y2={half} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M ${doorWPx} ${half} A ${half} ${half} 0 0 1 ${half} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                        </>
                      )}
                    </g>
                  );
                })}

                {windows.map((win, wIdx) => {
                  const isHorizWall = win.wall === 'top' || win.wall === 'bottom';
                  const wallPx = isHorizWall ? bw : bh;
                  const winWPx = Math.min(win.widthFt * pxPerFt, wallPx * 0.96);
                  const startPx = Math.max(0, wallPx - winWPx) * win.offsetRatio;

                  let transform = '';
                  if (win.wall === 'top') {
                    transform = `translate(${bx + startPx}, ${by})`;
                  } else if (win.wall === 'bottom') {
                    transform = `translate(${bx + startPx}, ${by + bh})`;
                  } else if (win.wall === 'left') {
                    transform = `translate(${bx}, ${by + startPx}) rotate(90)`;
                  } else {
                    transform = `translate(${bx + bw}, ${by + startPx}) rotate(90)`;
                  }

                  const glassStroke = isDark ? '#38bdf8' : '#0284c7';
                  const isOpenWin = Boolean(win.isOpen);
                  const leafOutSign = win.wall === 'top' || win.wall === 'left' ? -1 : 1;
                  const sashLen = Math.min(14, win.type === 'split' ? winWPx * 0.48 : winWPx * 0.72);
                  return (
                    <g key={win.id || `win-${wIdx}`} transform={transform} pointerEvents="none" opacity={0.88}>
                      <rect
                        x={0}
                        y={-2.5}
                        width={winWPx}
                        height={5}
                        fill={isOpenWin ? (isDark ? '#0f172a' : '#ffffff') : isDark ? '#0c4a6e' : '#e0f2fe'}
                        stroke={glassStroke}
                        strokeWidth={1.2}
                        strokeDasharray={isOpenWin ? '3 2' : undefined}
                      />
                      {!isOpenWin && (
                        <line x1={0} y1={0} x2={winWPx} y2={0} stroke={glassStroke} strokeWidth={1.1} />
                      )}
                      {win.type === 'sliding' && (
                        <path d={`M0 -1 H${winWPx/2} M${isOpenWin ? 0 : winWPx/2} 1 h${winWPx/2}`}
                          stroke={glassStroke} strokeWidth={1.6} />
                      )}
                      {!isOpenWin && win.type === 'split' && (
                        <line
                          x1={winWPx / 2}
                          y1={-2.5}
                          x2={winWPx / 2}
                          y2={2.5}
                          stroke={glassStroke}
                          strokeWidth={1.5}
                        />
                      )}
                      {isOpenWin && win.type === 'single' && (
                        <line
                          x1={0}
                          y1={0}
                          x2={sashLen * 0.5}
                          y2={leafOutSign * sashLen * 0.86}
                          stroke={glassStroke}
                          strokeWidth={1.6}
                        />
                      )}
                      {isOpenWin && win.type === 'split' && (
                        <>
                          <line
                            x1={0}
                            y1={0}
                            x2={sashLen * 0.45}
                            y2={leafOutSign * sashLen * 0.86}
                            stroke={glassStroke}
                            strokeWidth={1.6}
                          />
                          <line
                            x1={winWPx}
                            y1={0}
                            x2={winWPx - sashLen * 0.45}
                            y2={leafOutSign * sashLen * 0.86}
                            stroke={glassStroke}
                            strokeWidth={1.6}
                          />
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Double-height void projection from floor below */}
          {doubleHeightVoidsBelow.map((voidBlock) => {
            const vx = voidBlock.xFt * pxPerFt;
            const vy = voidBlock.yFt * pxPerFt;
            const vw = voidBlock.widthFt * pxPerFt;
            const vh = voidBlock.depthFt * pxPerFt;
            return (
              <g key={`void-${voidBlock.id}`} pointerEvents="none">
                <rect
                  x={vx}
                  y={vy}
                  width={vw}
                  height={vh}
                  fill="none"
                  stroke="#0891b2"
                  strokeDasharray="6 4"
                  strokeWidth={1.5}
                  opacity={0.75}
                />
                <line x1={vx} y1={vy} x2={vx + vw} y2={vy + vh} stroke="#0891b2" strokeDasharray="4 4" opacity={0.5} />
                <line x1={vx + vw} y1={vy} x2={vx} y2={vy + vh} stroke="#0891b2" strokeDasharray="4 4" opacity={0.5} />
                <text
                  x={vx + vw / 2}
                  y={vy + vh / 2}
                  textAnchor="middle"
                  fontSize={10}
                  fontWeight={700}
                  fill="#0891b2"
                >
                  {voidBlock.type === 'open_to_sky' ? 'OTS BELOW' : 'OPEN BELOW'} ({voidBlock.label})
                </text>
              </g>
            );
          })}

          {/* 2D Door, Doorless Opening & Window Symbols (rendered above room borders so shared walls open cleanly) */}
          {orderedBlocks.map((block) => {
            const doors = getBlockDoors(block).filter((d) => d.enabled);
            const windows = getBlockWindows(block).filter((w) => w.enabled);
            if (doors.length === 0 && windows.length === 0) return null;

            const tpl = TEMPLATE_BY_TYPE[block.type];
            const bx = block.xFt * pxPerFt;
            const by = block.yFt * pxPerFt;
            const bw = block.widthFt * pxPerFt;
            const bh = block.depthFt * pxPerFt;
            const hasOverlap =
              preventOverlap &&
              blocks.some(
                (other) =>
                  other.id !== block.id &&
                  blocksShouldAvoidOverlap(block.type, other.type) &&
                  blocksOverlap(block, other)
              );
            const outOfPlot = designMode === 'plot' && !isBlockInsidePlot(block, plot);
            const stroke = hasOverlap || outOfPlot ? '#ef4444' : isDark ? tpl.strokeDark : tpl.strokeLight;

            return (
              <g key={`openings-${block.id}`} pointerEvents="none">
                {doors.map((door, dIdx) => {
                  const isHorizWall = door.wall === 'top' || door.wall === 'bottom';
                  const wallPx = isHorizWall ? bw : bh;
                  const doorWPx = Math.min(
                    door.widthFt * pxPerFt,
                    door.type === 'opening' ? wallPx : wallPx * 0.96
                  );
                  const startPx = Math.max(0, wallPx - doorWPx) * door.offsetRatio;
                  const half = doorWPx / 2;

                  let transform = '';
                  if (door.wall === 'top') {
                    transform = `translate(${bx + startPx}, ${by})`;
                  } else if (door.wall === 'bottom') {
                    transform = `translate(${bx + startPx}, ${by + bh}) scale(1, -1)`;
                  } else if (door.wall === 'left') {
                    transform = `translate(${bx}, ${by + startPx}) rotate(90) scale(1, -1)`;
                  } else {
                    transform = `translate(${bx + bw}, ${by + startPx}) rotate(90)`;
                  }

                  if (door.type === 'opening') {
                    const showJambTicks = doorWPx < wallPx - 2;
                    return (
                      <g key={door.id || `door-${dIdx}`} transform={transform} pointerEvents="none">
                        <line
                          x1={0}
                          y1={0}
                          x2={doorWPx}
                          y2={0}
                          stroke={isDark ? '#0f172a' : '#ffffff'}
                          strokeWidth={4}
                        />
                        <line
                          x1={0}
                          y1={0}
                          x2={doorWPx}
                          y2={0}
                          stroke={stroke}
                          strokeWidth={1.15}
                          strokeDasharray="4 3"
                          opacity={0.68}
                        />
                        {showJambTicks && (
                          <>
                            <line x1={0} y1={-2.5} x2={0} y2={2.5} stroke={stroke} strokeWidth={1.6} opacity={0.85} />
                            <line x1={doorWPx} y1={-2.5} x2={doorWPx} y2={2.5} stroke={stroke} strokeWidth={1.6} opacity={0.85} />
                          </>
                        )}
                      </g>
                    );
                  }

                  return (
                    <g key={door.id || `door-${dIdx}`} transform={transform} pointerEvents="none" opacity={0.78}>
                      <line
                        x1={0}
                        y1={0}
                        x2={doorWPx}
                        y2={0}
                        stroke={isDark ? '#0f172a' : '#ffffff'}
                        strokeWidth={3.6}
                      />
                      <line x1={0} y1={-2} x2={0} y2={2} stroke={stroke} strokeWidth={1.6} />
                      <line x1={doorWPx} y1={-2} x2={doorWPx} y2={2} stroke={stroke} strokeWidth={1.6} />

                      {door.type === 'single' ? (
                        <>
                          <line x1={0} y1={0} x2={0} y2={doorWPx} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M 0 ${doorWPx} A ${doorWPx} ${doorWPx} 0 0 0 ${doorWPx} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                        </>
                      ) : (
                        <>
                          <line x1={0} y1={0} x2={0} y2={half} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M 0 ${half} A ${half} ${half} 0 0 0 ${half} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                          <line x1={doorWPx} y1={0} x2={doorWPx} y2={half} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M ${doorWPx} ${half} A ${half} ${half} 0 0 1 ${half} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                        </>
                      )}
                    </g>
                  );
                })}

                {windows.map((win, wIdx) => {
                  const isHorizWall = win.wall === 'top' || win.wall === 'bottom';
                  const wallPx = isHorizWall ? bw : bh;
                  const winWPx = Math.min(win.widthFt * pxPerFt, wallPx * 0.96);
                  const startPx = Math.max(0, wallPx - winWPx) * win.offsetRatio;

                  let transform = '';
                  if (win.wall === 'top') {
                    transform = `translate(${bx + startPx}, ${by})`;
                  } else if (win.wall === 'bottom') {
                    transform = `translate(${bx + startPx}, ${by + bh})`;
                  } else if (win.wall === 'left') {
                    transform = `translate(${bx}, ${by + startPx}) rotate(90)`;
                  } else {
                    transform = `translate(${bx + bw}, ${by + startPx}) rotate(90)`;
                  }

                  const glassStroke = isDark ? '#38bdf8' : '#0284c7';
                  const isOpenWin = Boolean(win.isOpen);
                  const leafOutSign = win.wall === 'top' || win.wall === 'left' ? -1 : 1;
                  const sashLen = Math.min(14, win.type === 'split' ? winWPx * 0.48 : winWPx * 0.72);
                  return (
                    <g key={win.id || `win-${wIdx}`} transform={transform} pointerEvents="none" opacity={0.88}>
                      <rect
                        x={0}
                        y={-2.5}
                        width={winWPx}
                        height={5}
                        fill={isOpenWin ? (isDark ? '#0f172a' : '#ffffff') : isDark ? '#0c4a6e' : '#e0f2fe'}
                        stroke={glassStroke}
                        strokeWidth={1.2}
                        strokeDasharray={isOpenWin ? '3 2' : undefined}
                      />
                      {!isOpenWin && (
                        <line x1={0} y1={0} x2={winWPx} y2={0} stroke={glassStroke} strokeWidth={1.1} />
                      )}
                      {win.type === 'sliding' && (
                        <path d={`M0 -1 H${winWPx/2} M${isOpenWin ? 0 : winWPx/2} 1 h${winWPx/2}`}
                          stroke={glassStroke} strokeWidth={1.6} />
                      )}
                      {!isOpenWin && win.type === 'split' && (
                        <line
                          x1={winWPx / 2}
                          y1={-2.5}
                          x2={winWPx / 2}
                          y2={2.5}
                          stroke={glassStroke}
                          strokeWidth={1.5}
                        />
                      )}
                      {isOpenWin && win.type === 'single' && (
                        <line
                          x1={0}
                          y1={0}
                          x2={sashLen * 0.5}
                          y2={leafOutSign * sashLen * 0.86}
                          stroke={glassStroke}
                          strokeWidth={1.6}
                        />
                      )}
                      {isOpenWin && win.type === 'split' && (
                        <>
                          <line
                            x1={0}
                            y1={0}
                            x2={sashLen * 0.45}
                            y2={leafOutSign * sashLen * 0.86}
                            stroke={glassStroke}
                            strokeWidth={1.6}
                          />
                          <line
                            x1={winWPx}
                            y1={0}
                            x2={winWPx - sashLen * 0.45}
                            y2={leafOutSign * sashLen * 0.86}
                            stroke={glassStroke}
                            strokeWidth={1.6}
                          />
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Room Blocks (rooms first, vehicles layered on top) */}
          {orderedBlocks.map((block) => {
            const tpl = TEMPLATE_BY_TYPE[block.type];
            const bx = block.xFt * pxPerFt;
            const by = block.yFt * pxPerFt;
            const bw = block.widthFt * pxPerFt;
            const bh = block.depthFt * pxPerFt;
            const isSelected = block.id === selectedId;

            const hasOverlap =
              preventOverlap &&
              blocks.some(
                (other) =>
                  other.id !== block.id &&
                  blocksShouldAvoidOverlap(block.type, other.type) &&
                  blocksOverlap(block, other)
              );
            const outOfPlot = designMode === 'plot' && !isBlockInsidePlot(block, plot);
            const hasWarning = hasOverlap || outOfPlot;

            const fill = block.color || (isDark ? tpl.fillDark : tpl.fillLight);
            const stroke = hasWarning ? '#ef4444' : isDark ? tpl.strokeDark : tpl.strokeLight;
            const areaSqFt = getBlockAreaSqFt(block);
            const worldParts = getBlockWorldParts(block);
            const isMerged = worldParts.length > 1;
            const labelRect = getBlockPrimaryLabelRect(block);
            const lx = labelRect.xFt * pxPerFt;
            const ly = labelRect.yFt * pxPerFt;
            const lw = labelRect.widthFt * pxPerFt;
            const lh = labelRect.depthFt * pxPerFt;
            const rectFillOpacity =
              block.type === 'open_to_sky'
                ? 0.55
                : block.type === 'stair_closure'
                  ? 0.78
                  : block.type === 'decor_kitchen_l'
                    ? 0.14
                    : isDecorBlock(block.type)
                      ? 0.32
                      : 0.9;

            return (
              <g
                key={block.id}
                onMouseDown={(e) => {
                  if (e.button !== 0 || spacePressed) return;
                  e.stopPropagation();
                  onSelectBlock(block.id);
                  if (block.locked) return;
                  setDragState({
                    kind: 'move',
                    blockId: block.id,
                    startClientX: e.clientX,
                    startClientY: e.clientY,
                    origXFt: block.xFt,
                    origYFt: block.yFt,
                    widthFt: block.widthFt,
                    depthFt: block.depthFt,
                    moved: false,
                  });
                }}
                onTouchStart={(e) => {
                  if (e.touches.length !== 1) return;
                  e.stopPropagation();
                  onSelectBlock(block.id);
                  if (block.locked) return;
                  setDragState({
                    kind: 'move',
                    blockId: block.id,
                    startClientX: e.touches[0].clientX,
                    startClientY: e.touches[0].clientY,
                    origXFt: block.xFt,
                    origYFt: block.yFt,
                    widthFt: block.widthFt,
                    depthFt: block.depthFt,
                    moved: false,
                  });
                }}
                style={{ cursor: block.locked ? 'pointer' : 'move' }}
              >
                {isMerged ? (
                  <>
                    {worldParts.map((part, pIdx) => (
                      <rect
                        key={pIdx}
                        x={part.xFt * pxPerFt}
                        y={part.yFt * pxPerFt}
                        width={part.widthFt * pxPerFt}
                        height={part.depthFt * pxPerFt}
                        fill={fill}
                        fillOpacity={rectFillOpacity}
                      />
                    ))}
                    <path
                      d={getBlockUnionSvgPath(block, pxPerFt)}
                      fill="none"
                      stroke={stroke}
                      strokeWidth={isSelected ? 2.8 : 1.8}
                      strokeDasharray={hasWarning ? '5 3' : block.type === 'open_to_sky' ? '6 4' : undefined}
                      strokeLinejoin="round"
                    />
                  </>
                ) : (
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    fill={fill}
                    fillOpacity={rectFillOpacity}
                    stroke={stroke}
                    strokeWidth={isSelected ? 2.8 : 1.8}
                    strokeDasharray={hasWarning ? '5 3' : block.type === 'open_to_sky' ? '6 4' : undefined}
                  />
                )}

                {/* Double-height hall & Open-to-sky architectural cross */}
                {(block.type === 'double_height_hall' || block.type === 'open_to_sky') && (
                  <g pointerEvents="none" opacity={0.5}>
                    <line x1={bx} y1={by} x2={bx + bw} y2={by + bh} stroke={stroke} strokeDasharray="5 4" strokeWidth={1.2} />
                    <line x1={bx + bw} y1={by} x2={bx} y2={by + bh} stroke={stroke} strokeDasharray="5 4" strokeWidth={1.2} />
                  </g>
                )}

                {/* Stair Enclosure / Mumty closed roof cap architectural projection */}
                {block.type === 'stair_closure' && bw > 20 && bh > 20 && (() => {
                  const inset = Math.min(7, Math.min(bw, bh) * 0.16);
                  return (
                    <g pointerEvents="none" opacity={0.62}>
                      <rect
                        x={bx + inset}
                        y={by + inset}
                        width={Math.max(4, bw - inset * 2)}
                        height={Math.max(4, bh - inset * 2)}
                        fill={stroke}
                        fillOpacity={0.14}
                        stroke={stroke}
                        strokeWidth={1.2}
                      />
                      <line x1={bx} y1={by} x2={bx + inset} y2={by + inset} stroke={stroke} strokeWidth={1} />
                      <line x1={bx + bw} y1={by} x2={bx + bw - inset} y2={by + inset} stroke={stroke} strokeWidth={1} />
                      <line x1={bx} y1={by + bh} x2={bx + inset} y2={by + bh - inset} stroke={stroke} strokeWidth={1} />
                      <line x1={bx + bw} y1={by + bh} x2={bx + bw - inset} y2={by + bh - inset} stroke={stroke} strokeWidth={1} />
                    </g>
                  );
                })()}

                {/* Kitchen L-counter architectural cue */}
                {block.type === 'kitchen' && bw > 40 && bh > 40 && (
                  <path
                    d={`M ${bx + 3} ${by + 3} H ${bx + bw * 0.65} V ${by + 12} H ${bx + 12} V ${by + bh * 0.6} H ${
                      bx + 3
                    } Z`}
                    fill={stroke}
                    fillOpacity={0.22}
                    pointerEvents="none"
                  />
                )}

                {/* Indian Shop rolling shutter edge cue (rotates with block.rotation) */}
                {block.type === 'indian_shop' && bw > 24 && bh > 24 && (() => {
                  const rot = block.rotation || 0;
                  if (rot === 90) {
                    return (
                      <g pointerEvents="none">
                        <rect x={bx} y={by + 4} width={6} height={Math.max(8, bh - 8)} fill={stroke} fillOpacity={0.35} />
                        <line x1={bx + 6} y1={by + 4} x2={bx + 6} y2={by + bh - 4} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.3} />
                      </g>
                    );
                  }
                  if (rot === 180) {
                    return (
                      <g pointerEvents="none">
                        <rect x={bx + 4} y={by} width={Math.max(8, bw - 8)} height={6} fill={stroke} fillOpacity={0.35} />
                        <line x1={bx + 4} y1={by + 6} x2={bx + bw - 4} y2={by + 6} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.3} />
                      </g>
                    );
                  }
                  if (rot === 270) {
                    return (
                      <g pointerEvents="none">
                        <rect x={bx + bw - 6} y={by + 4} width={6} height={Math.max(8, bh - 8)} fill={stroke} fillOpacity={0.35} />
                        <line x1={bx + bw - 6} y1={by + 4} x2={bx + bw - 6} y2={by + bh - 4} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.3} />
                      </g>
                    );
                  }
                  return (
                    <g pointerEvents="none">
                      <rect x={bx + 4} y={by + bh - 6} width={Math.max(8, bw - 8)} height={6} fill={stroke} fillOpacity={0.35} />
                      <line x1={bx + 4} y1={by + bh - 6} x2={bx + bw - 4} y2={by + bh - 6} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.3} />
                    </g>
                  );
                })()}

                {/* Custom block subtle inner frame */}
                {block.type === 'custom' && bw > 24 && bh > 24 && (
                  <rect
                    x={bx + 4}
                    y={by + 4}
                    width={Math.max(4, bw - 8)}
                    height={Math.max(4, bh - 8)}
                    fill="none"
                    stroke={stroke}
                    strokeOpacity={0.4}
                    strokeDasharray="4 3"
                    strokeWidth={1}
                    pointerEvents="none"
                  />
                )}

                {/* Garden / Lawn stipple texture */}
                {block.type === 'garden' && bw > 28 && bh > 28 && (
                  <g pointerEvents="none" fill={stroke} fillOpacity={0.35}>
                    <circle cx={bx + bw * 0.22} cy={by + bh * 0.25} r={2.2} />
                    <circle cx={bx + bw * 0.78} cy={by + bh * 0.28} r={2.2} />
                    <circle cx={bx + bw * 0.25} cy={by + bh * 0.76} r={2.2} />
                    <circle cx={bx + bw * 0.76} cy={by + bh * 0.74} r={2.2} />
                  </g>
                )}

                {/* Foyer decorative corner planters + threshold cue */}
                {block.type === 'entry_veranda' && bw > 30 && bh > 24 && (
                  <g pointerEvents="none" opacity={0.55}>
                    <circle cx={bx + 9} cy={by + 9} r={3.5} fill="#16a34a" fillOpacity={0.45} stroke="#15803d" strokeWidth={1} />
                    <circle cx={bx + bw - 9} cy={by + 9} r={3.5} fill="#16a34a" fillOpacity={0.45} stroke="#15803d" strokeWidth={1} />
                    <line x1={bx + 4} y1={by + bh - 4} x2={bx + bw - 4} y2={by + bh - 4} stroke={stroke} strokeDasharray="3 2" strokeWidth={1.2} />
                  </g>
                )}

                {/* Boundary Wall masonry hatch + expanded hit target for thin walls */}
                {block.type === 'boundary_wall' && (
                  <>
                    <rect
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      fill={block.wallPattern && block.wallPattern !== 'plain' ? `url(#fd-${block.wallPattern})` : 'url(#fd-wall-hatch)'}
                      pointerEvents="none"
                    />
                    <rect
                      x={bx - (bw < 12 ? 4 : 0)}
                      y={by - (bh < 12 ? 4 : 0)}
                      width={Math.max(bw, 12)}
                      height={Math.max(bh, 12)}
                      fill="transparent"
                    />
                  </>
                )}

                {/* Grill Wall 2D bars + posts cue + expanded hit target */}
                {(block.type === 'grill_wall' || block.type === 'railing') && (() => {
                  const isHoriz = bw >= bh;
                  const lenPx = isHoriz ? bw : bh;
                  const count = Math.max(2, Math.floor(lenPx / 10));
                  return (
                    <>
                      <g pointerEvents="none">
                        {isHoriz ? (
                          <>
                            <line
                              x1={bx + 2}
                              y1={by + bh / 2}
                              x2={bx + bw - 2}
                              y2={by + bh / 2}
                              stroke={stroke}
                              strokeWidth={1.3}
                            />
                            {Array.from({ length: count + 1 }, (_, gi) => {
                              const gx = bx + (gi / count) * bw;
                              return (
                                <line
                                  key={gi}
                                  x1={gx}
                                  y1={by + 1}
                                  x2={gx}
                                  y2={by + bh - 1}
                                  stroke={stroke}
                                  strokeWidth={gi === 0 || gi === count ? 2.2 : 1.1}
                                />
                              );
                            })}
                          </>
                        ) : (
                          <>
                            <line
                              x1={bx + bw / 2}
                              y1={by + 2}
                              x2={bx + bw / 2}
                              y2={by + bh - 2}
                              stroke={stroke}
                              strokeWidth={1.3}
                            />
                            {Array.from({ length: count + 1 }, (_, gi) => {
                              const gy = by + (gi / count) * bh;
                              return (
                                <line
                                  key={gi}
                                  x1={bx + 1}
                                  y1={gy}
                                  x2={bx + bw - 1}
                                  y2={gy}
                                  stroke={stroke}
                                  strokeWidth={gi === 0 || gi === count ? 2.2 : 1.1}
                                />
                              );
                            })}
                          </>
                        )}
                      </g>
                      <rect
                        x={bx - (bw < 12 ? 4 : 0)}
                        y={by - (bh < 12 ? 4 : 0)}
                        width={Math.max(bw, 12)}
                        height={Math.max(bh, 12)}
                        fill="transparent"
                      />
                    </>
                  );
                })()}

                {/* Main Gates (Double Swing, Sliding Steel, Pedestrian Wicket) */}
                {isGateBlock(block.type) && (() => {
                  const isHoriz = bw >= bh;
                  const lenPx = isHoriz ? bw : bh;
                  const thickPx = isHoriz ? bh : bw;
                  const pillarPx = Math.min(lenPx * 0.16, Math.max(6, thickPx * 1.15));
                  const innerLen = Math.max(4, lenPx - pillarPx * 2);
                  const transform = isHoriz
                    ? `translate(${bx}, ${by + bh / 2})`
                    : `translate(${bx + bw / 2}, ${by}) rotate(90)`;
                  const openSwing = Boolean(block.gateOpen);

                  return (
                    <>
                      <g transform={transform} pointerEvents="none">
                        {/* Masonry Left & Right Gate Pillars */}
                        <rect
                          x={0}
                          y={-pillarPx / 2}
                          width={pillarPx}
                          height={pillarPx}
                          rx={1}
                          fill={stroke}
                          fillOpacity={0.75}
                        />
                        <rect
                          x={lenPx - pillarPx}
                          y={-pillarPx / 2}
                          width={pillarPx}
                          height={pillarPx}
                          rx={1}
                          fill={stroke}
                          fillOpacity={0.75}
                        />

                        {block.type === 'gate_sliding' ? (
                          <>
                            <line
                              x1={pillarPx}
                              y1={-1.5}
                              x2={lenPx - pillarPx}
                              y2={-1.5}
                              stroke={stroke}
                              strokeDasharray="3 2"
                              strokeWidth={1.1}
                            />
                            <rect
                              x={openSwing ? pillarPx + innerLen * 0.52 : pillarPx}
                              y={-2}
                              width={openSwing ? innerLen * 0.48 : innerLen}
                              height={4}
                              fill={stroke}
                              fillOpacity={0.5}
                              stroke={stroke}
                              strokeWidth={1.2}
                            />
                            <line
                              x1={pillarPx + innerLen * 0.25}
                              y1={4.5}
                              x2={pillarPx + innerLen * 0.75}
                              y2={4.5}
                              stroke={stroke}
                              strokeWidth={1.2}
                            />
                          </>
                        ) : block.type === 'gate_double' ? (
                          (() => {
                            const halfL = innerLen / 2;
                            return (
                              <>
                                {!openSwing && (
                                  <line
                                    x1={pillarPx}
                                    y1={0}
                                    x2={lenPx - pillarPx}
                                    y2={0}
                                    stroke={stroke}
                                    strokeWidth={2}
                                  />
                                )}
                                <line
                                  x1={pillarPx}
                                  y1={0}
                                  x2={pillarPx + (openSwing ? halfL * 0.35 : 0)}
                                  y2={openSwing ? -halfL * 0.92 : -halfL}
                                  stroke={stroke}
                                  strokeWidth={1.4}
                                  strokeOpacity={openSwing ? 0.95 : 0.45}
                                />
                                <path
                                  d={`M ${pillarPx} ${-halfL} A ${halfL} ${halfL} 0 0 1 ${pillarPx + halfL} 0`}
                                  fill="none"
                                  stroke={stroke}
                                  strokeDasharray="3 2"
                                  strokeWidth={1}
                                  opacity={0.75}
                                />
                                <line
                                  x1={lenPx - pillarPx}
                                  y1={0}
                                  x2={lenPx - pillarPx - (openSwing ? halfL * 0.35 : 0)}
                                  y2={openSwing ? -halfL * 0.92 : -halfL}
                                  stroke={stroke}
                                  strokeWidth={1.4}
                                  strokeOpacity={openSwing ? 0.95 : 0.45}
                                />
                                <path
                                  d={`M ${lenPx - pillarPx} ${-halfL} A ${halfL} ${halfL} 0 0 0 ${pillarPx + halfL} 0`}
                                  fill="none"
                                  stroke={stroke}
                                  strokeDasharray="3 2"
                                  strokeWidth={1}
                                  opacity={0.75}
                                />
                              </>
                            );
                          })()
                        ) : (
                          <>
                            {!openSwing && (
                              <line
                                x1={pillarPx}
                                y1={0}
                                x2={lenPx - pillarPx}
                                y2={0}
                                stroke={stroke}
                                strokeWidth={2}
                              />
                            )}
                            <line
                              x1={pillarPx}
                              y1={0}
                              x2={pillarPx + (openSwing ? innerLen * 0.35 : 0)}
                              y2={openSwing ? -innerLen * 0.92 : -innerLen}
                              stroke={stroke}
                              strokeWidth={1.4}
                              strokeOpacity={openSwing ? 0.95 : 0.45}
                            />
                            <path
                              d={`M ${pillarPx} ${-innerLen} A ${innerLen} ${innerLen} 0 0 1 ${lenPx - pillarPx} 0`}
                              fill="none"
                              stroke={stroke}
                              strokeDasharray="3 2"
                              strokeWidth={1}
                              opacity={0.75}
                            />
                          </>
                        )}
                      </g>
                      <rect
                        x={bx - (bw < 12 ? 4 : 0)}
                        y={by - (bh < 12 ? 4 : 0)}
                        width={Math.max(bw, 12)}
                        height={Math.max(bh, 12)}
                        fill="transparent"
                      />
                    </>
                  );
                })()}

                {/* Staircase geometry */}
                {block.type === 'staircase' && (
                  <StaircaseSvg
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    variant={block.stairVariant || 'single'}
                    direction={block.stairDirection || 'cw'}
                    rotation={block.rotation || 0}
                    strokeColor={stroke}
                  />
                )}

                {/* Car top-down silhouette */}
                {isCarBlock(block.type) && (
                  <CarSvg
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    type={block.type}
                    rotation={block.rotation || 0}
                    strokeColor={stroke}
                  />
                )}

                {/* Two-wheeler (Scooter / Motorbike) top-down silhouette */}
                {isTwoWheelerBlock(block.type) && (
                  <TwoWheelerSvg
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    type={block.type}
                    rotation={block.rotation || 0}
                    strokeColor={stroke}
                  />
                )}

                {/* Standing People scale silhouettes */}
                {isPersonBlock(block.type) && (
                  <PersonSvg
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    type={block.type}
                    rotation={block.rotation || 0}
                    strokeColor={stroke}
                  />
                )}

                {/* Furniture, bath fixtures & garden decor symbols */}
                {block.type === 'decor_tv' && (
                  <rect x={bx-3} y={by-3} width={bw+6} height={bh+6} fill="transparent" />
                )}
                {isDecorBlock(block.type) && (
                  <>
                    <DecorSvg
                      x={bx}
                      y={by}
                      width={bw}
                      height={bh}
                      type={block.type}
                      rotation={block.rotation || 0}
                      strokeColor={stroke}
                    />
                    {block.type === 'decor_nameplate' && (
                      <>
                        <rect
                          x={bx - (bw < 12 ? 4 : 0)}
                          y={by - (bh < 12 ? 4 : 0)}
                          width={Math.max(bw, 12)}
                          height={Math.max(bh, 12)}
                          fill="transparent"
                        />
                        {Math.max(bw, bh) > 16 && block.label && (() => {
                          const rot = block.rotation || 0;
                          const tx =
                            rot === 90 ? bx - 5 : rot === 270 ? bx + bw + 5 : bx + bw / 2;
                          const ty =
                            rot === 180 ? by - 6 : rot === 0 ? by + bh + 10 : by + bh / 2;
                          const anchor = rot === 90 ? 'end' : rot === 270 ? 'start' : 'middle';
                          return (
                            <text
                              x={tx}
                              y={ty}
                              textAnchor={anchor}
                              dominantBaseline="middle"
                              fontSize={9.5}
                              fontWeight={700}
                              fill={isDark ? '#fcd34d' : '#92400e'}
                              pointerEvents="none"
                            >
                              {block.label.replace(/\|/g, ' · ')}
                            </text>
                          );
                        })()}
                      </>
                    )}
                  </>
                )}

                {/* Labels */}
                {isFixture(block.type) && (
                  <text x={lx+lw/2} y={ly+lh/2} textAnchor="middle" dominantBaseline="central"
                    pointerEvents="none" fontWeight={700} fill={isDark ? '#fff' : '#0f172a'}
                    transform={lh>lw ? `rotate(-90 ${lx+lw/2} ${ly+lh/2})` : undefined}
                    fontSize={Math.min(12,Math.max(lw,lh)/Math.max(3,block.label.length*0.65),Math.min(lw,lh)*0.7)}>
                    {block.label}
                  </text>
                )}
                {!isFixture(block.type) && !block.type.startsWith('decor_table') && lw > 34 && lh > 26 && (
                  <g pointerEvents="none">
                    <text
                      x={lx + lw / 2}
                      y={ly + lh / 2 - (lh > 54 ? 6 : 0)}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={Math.max(9, Math.min(13, lw / 9))}
                      fontWeight={700}
                      fill={isDark ? '#f8fafc' : '#0f172a'}
                    >
                      {block.label}
                    </text>
                    {lh > 46 && (
                      <text
                        x={lx + lw / 2}
                        y={ly + lh / 2 + 10}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={10}
                        fontWeight={600}
                        fill={isDark ? '#cbd5e1' : '#334155'}
                      >
                        {isMerged
                          ? `Merged (${worldParts.length} parts)`
                          : `${formatLength(block.widthFt, unit, false)} × ${formatLength(block.depthFt, unit)}`}
                      </text>
                    )}
                    {!isNonAreaOverlayBlock(block.type) && lh > 68 && lw > 64 && (
                      <text
                        x={lx + lw / 2}
                        y={ly + lh / 2 + 23}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={9}
                        fill={isDark ? '#94a3b8' : '#64748b'}
                      >
                        {formatArea(areaSqFt, unit)}
                      </text>
                    )}
                  </g>
                )}

                {isFixture(block.type) && (
                  <g pointerEvents="none">
                    {fixtureGeometry(block).walls.map((line,i) => (
                      <line key={i} x1={line.x1*pxPerFt} x2={line.x2*pxPerFt}
                        y1={line.z1*pxPerFt} y2={line.z2*pxPerFt} stroke={stroke} strokeWidth={3} />
                    ))}
                  </g>
                )}

                {hasWarning && lw > 50 && (
                  <text
                    x={lx + 5}
                    y={ly + 12}
                    fontSize={9}
                    fontWeight={700}
                    fill="#ef4444"
                    pointerEvents="none"
                  >
                    {outOfPlot ? 'OUTSIDE PLOT' : 'OVERLAP'}
                  </text>
                )}

                {block.locked && lw > 20 && lh > 18 && (
                  <g transform={`translate(${lx + lw - 15}, ${ly + 5})`} pointerEvents="none">
                    <rect x={0} y={0} width={11} height={11} rx={2.5} fill={isDark ? '#0f172a' : '#ffffff'} fillOpacity={0.85} />
                    <path
                      d="M3.5 5V3.8a2 2 0 1 1 4 0V5M2.8 5h5.4v4H2.8z"
                      fill="none"
                      stroke="#d97706"
                      strokeWidth={1.15}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </g>
                )}
              </g>
            );
          })}

          {/* 2D Door, Doorless Opening & Window Symbols (rendered above room borders so shared walls open cleanly) */}
          {orderedBlocks.map((block) => {
            const doors = getBlockDoors(block).filter((d) => d.enabled);
            const windows = getBlockWindows(block).filter((w) => w.enabled);
            if (doors.length === 0 && windows.length === 0) return null;

            const tpl = TEMPLATE_BY_TYPE[block.type];
            const bx = block.xFt * pxPerFt;
            const by = block.yFt * pxPerFt;
            const bw = block.widthFt * pxPerFt;
            const bh = block.depthFt * pxPerFt;
            const hasOverlap =
              preventOverlap &&
              blocks.some(
                (other) =>
                  other.id !== block.id &&
                  blocksShouldAvoidOverlap(block.type, other.type) &&
                  blocksOverlap(block, other)
              );
            const outOfPlot = designMode === 'plot' && !isBlockInsidePlot(block, plot);
            const stroke = hasOverlap || outOfPlot ? '#ef4444' : isDark ? tpl.strokeDark : tpl.strokeLight;

            return (
              <g key={`openings-${block.id}`} pointerEvents="none">
                {doors.map((door, dIdx) => {
                  const isHorizWall = door.wall === 'top' || door.wall === 'bottom';
                  const wallPx = isHorizWall ? bw : bh;
                  const doorWPx = Math.min(
                    door.widthFt * pxPerFt,
                    door.type === 'opening' ? wallPx : wallPx * 0.96
                  );
                  const startPx = Math.max(0, wallPx - doorWPx) * door.offsetRatio;
                  const half = doorWPx / 2;

                  let transform = '';
                  if (door.wall === 'top') {
                    transform = `translate(${bx + startPx}, ${by})`;
                  } else if (door.wall === 'bottom') {
                    transform = `translate(${bx + startPx}, ${by + bh}) scale(1, -1)`;
                  } else if (door.wall === 'left') {
                    transform = `translate(${bx}, ${by + startPx}) rotate(90) scale(1, -1)`;
                  } else {
                    transform = `translate(${bx + bw}, ${by + startPx}) rotate(90)`;
                  }

                  if (door.type === 'opening') {
                    const showJambTicks = doorWPx < wallPx - 2;
                    return (
                      <g key={door.id || `door-${dIdx}`} transform={transform} pointerEvents="none">
                        <line
                          x1={0}
                          y1={0}
                          x2={doorWPx}
                          y2={0}
                          stroke={isDark ? '#0f172a' : '#ffffff'}
                          strokeWidth={4}
                        />
                        <line
                          x1={0}
                          y1={0}
                          x2={doorWPx}
                          y2={0}
                          stroke={stroke}
                          strokeWidth={1.15}
                          strokeDasharray="4 3"
                          opacity={0.68}
                        />
                        {showJambTicks && (
                          <>
                            <line x1={0} y1={-2.5} x2={0} y2={2.5} stroke={stroke} strokeWidth={1.6} opacity={0.85} />
                            <line x1={doorWPx} y1={-2.5} x2={doorWPx} y2={2.5} stroke={stroke} strokeWidth={1.6} opacity={0.85} />
                          </>
                        )}
                      </g>
                    );
                  }

                  return (
                    <g key={door.id || `door-${dIdx}`} transform={transform} pointerEvents="none" opacity={0.78}>
                      <line
                        x1={0}
                        y1={0}
                        x2={doorWPx}
                        y2={0}
                        stroke={isDark ? '#0f172a' : '#ffffff'}
                        strokeWidth={3.6}
                      />
                      <line x1={0} y1={-2} x2={0} y2={2} stroke={stroke} strokeWidth={1.6} />
                      <line x1={doorWPx} y1={-2} x2={doorWPx} y2={2} stroke={stroke} strokeWidth={1.6} />

                      {door.type === 'single' ? (
                        <>
                          <line x1={0} y1={0} x2={0} y2={doorWPx} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M 0 ${doorWPx} A ${doorWPx} ${doorWPx} 0 0 0 ${doorWPx} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                        </>
                      ) : (
                        <>
                          <line x1={0} y1={0} x2={0} y2={half} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M 0 ${half} A ${half} ${half} 0 0 0 ${half} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                          <line x1={doorWPx} y1={0} x2={doorWPx} y2={half} stroke={stroke} strokeWidth={1.5} />
                          <path
                            d={`M ${doorWPx} ${half} A ${half} ${half} 0 0 1 ${half} 0`}
                            fill="none"
                            stroke={stroke}
                            strokeWidth={1.1}
                            strokeDasharray="3 2"
                          />
                        </>
                      )}
                    </g>
                  );
                })}

                {windows.map((win, wIdx) => {
                  const isHorizWall = win.wall === 'top' || win.wall === 'bottom';
                  const wallPx = isHorizWall ? bw : bh;
                  const winWPx = Math.min(win.widthFt * pxPerFt, wallPx * 0.96);
                  const startPx = Math.max(0, wallPx - winWPx) * win.offsetRatio;

                  let transform = '';
                  if (win.wall === 'top') {
                    transform = `translate(${bx + startPx}, ${by})`;
                  } else if (win.wall === 'bottom') {
                    transform = `translate(${bx + startPx}, ${by + bh})`;
                  } else if (win.wall === 'left') {
                    transform = `translate(${bx}, ${by + startPx}) rotate(90)`;
                  } else {
                    transform = `translate(${bx + bw}, ${by + startPx}) rotate(90)`;
                  }

                  const glassStroke = isDark ? '#38bdf8' : '#0284c7';
                  const isOpenWin = Boolean(win.isOpen);
                  const leafOutSign = win.wall === 'top' || win.wall === 'left' ? -1 : 1;
                  const sashLen = Math.min(14, win.type === 'split' ? winWPx * 0.48 : winWPx * 0.72);
                  return (
                    <g key={win.id || `win-${wIdx}`} transform={transform} pointerEvents="none" opacity={0.88}>
                      <rect
                        x={0}
                        y={-2.5}
                        width={winWPx}
                        height={5}
                        fill={isOpenWin ? (isDark ? '#0f172a' : '#ffffff') : isDark ? '#0c4a6e' : '#e0f2fe'}
                        stroke={glassStroke}
                        strokeWidth={1.2}
                        strokeDasharray={isOpenWin ? '3 2' : undefined}
                      />
                      {!isOpenWin && (
                        <line x1={0} y1={0} x2={winWPx} y2={0} stroke={glassStroke} strokeWidth={1.1} />
                      )}
                      {win.type === 'sliding' && (
                        <path d={`M0 -1 H${winWPx/2} M${isOpenWin ? 0 : winWPx/2} 1 h${winWPx/2}`}
                          stroke={glassStroke} strokeWidth={1.6} />
                      )}
                      {!isOpenWin && win.type === 'split' && (
                        <line
                          x1={winWPx / 2}
                          y1={-2.5}
                          x2={winWPx / 2}
                          y2={2.5}
                          stroke={glassStroke}
                          strokeWidth={1.5}
                        />
                      )}
                      {isOpenWin && win.type === 'single' && (
                        <line
                          x1={0}
                          y1={0}
                          x2={sashLen * 0.5}
                          y2={leafOutSign * sashLen * 0.86}
                          stroke={glassStroke}
                          strokeWidth={1.6}
                        />
                      )}
                      {isOpenWin && win.type === 'split' && (
                        <>
                          <line
                            x1={0}
                            y1={0}
                            x2={sashLen * 0.45}
                            y2={leafOutSign * sashLen * 0.86}
                            stroke={glassStroke}
                            strokeWidth={1.6}
                          />
                          <line
                            x1={winWPx}
                            y1={0}
                            x2={winWPx - sashLen * 0.45}
                            y2={leafOutSign * sashLen * 0.86}
                            stroke={glassStroke}
                            strokeWidth={1.6}
                          />
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* Alignment / Snap Guide Lines */}
          {guides.map((g, idx) =>
            g.axis === 'x' ? (
              <line
                key={`gx-${idx}`}
                x1={g.posFt * pxPerFt}
                y1={g.startFt * pxPerFt - 20}
                x2={g.posFt * pxPerFt}
                y2={g.endFt * pxPerFt + 20}
                stroke={g.kind === 'plot' ? '#f59e0b' : '#06b6d4'}
                strokeWidth={1.5}
                strokeDasharray="4 3"
                pointerEvents="none"
              />
            ) : (
              <line
                key={`gy-${idx}`}
                x1={g.startFt * pxPerFt - 20}
                y1={g.posFt * pxPerFt}
                x2={g.endFt * pxPerFt + 20}
                y2={g.posFt * pxPerFt}
                stroke={g.kind === 'plot' ? '#f59e0b' : '#06b6d4'}
                strokeWidth={1.5}
                strokeDasharray="4 3"
                pointerEvents="none"
              />
            )
          )}

          {/* Selection Resize Handles */}
          {selectedBlock &&
            (() => {
              const bx = selectedBlock.xFt * pxPerFt;
              const by = selectedBlock.yFt * pxPerFt;
              const bw = selectedBlock.widthFt * pxPerFt;
              const bh = selectedBlock.depthFt * pxPerFt;
              const tpl = TEMPLATE_BY_TYPE[selectedBlock.type];

              const allHandles: Array<{ id: ResizeHandle; hx: number; hy: number }> = [
                { id: 'nw', hx: bx, hy: by },
                { id: 'n', hx: bx + bw / 2, hy: by },
                { id: 'ne', hx: bx + bw, hy: by },
                { id: 'e', hx: bx + bw, hy: by + bh / 2 },
                { id: 'se', hx: bx + bw, hy: by + bh },
                { id: 's', hx: bx + bw / 2, hy: by + bh },
                { id: 'sw', hx: bx, hy: by + bh },
                { id: 'w', hx: bx, hy: by + bh / 2 },
              ];
              const handles = allHandles.filter((h) => {
                if ((h.id === 'n' || h.id === 's') && bw < 22) return false;
                if ((h.id === 'e' || h.id === 'w') && bh < 22) return false;
                return true;
              });

              return (
                <g>
                  <rect
                    x={bx}
                    y={by}
                    width={bw}
                    height={bh}
                    fill="none"
                    stroke={selectedBlock.locked ? '#f59e0b' : '#2563eb'}
                    strokeWidth={1.6}
                    strokeDasharray={selectedBlock.locked ? '5 3' : undefined}
                    pointerEvents="none"
                  />
                  {!selectedBlock.locked &&
                    handles.map((h) => (
                      <g
                        key={h.id}
                        style={{ cursor: HANDLE_CURSORS[h.id] }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setDragState({
                            kind: 'resize',
                            blockId: selectedBlock.id,
                            handle: h.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origXFt: selectedBlock.xFt,
                            origYFt: selectedBlock.yFt,
                            origW: selectedBlock.widthFt,
                            origD: selectedBlock.depthFt,
                            minW: tpl.minWidthFt,
                            minD: tpl.minDepthFt,
                          });
                        }}
                        onTouchStart={(e) => {
                          if (e.touches.length !== 1) return;
                          e.stopPropagation();
                          setDragState({
                            kind: 'resize',
                            blockId: selectedBlock.id,
                            handle: h.id,
                            startClientX: e.touches[0].clientX,
                            startClientY: e.touches[0].clientY,
                            origXFt: selectedBlock.xFt,
                            origYFt: selectedBlock.yFt,
                            origW: selectedBlock.widthFt,
                            origD: selectedBlock.depthFt,
                            minW: tpl.minWidthFt,
                            minD: tpl.minDepthFt,
                          });
                        }}
                      >
                        <rect
                          x={h.hx - 11}
                          y={h.hy - 11}
                          width={22}
                          height={22}
                          fill="transparent"
                        />
                        <rect
                          x={h.hx - 4.5}
                          y={h.hy - 4.5}
                          width={9}
                          height={9}
                          rx={2}
                          fill="#ffffff"
                          stroke="#2563eb"
                          strokeWidth={1.8}
                        />
                      </g>
                    ))}
                </g>
              );
            })()}
        </g>

        {/* Top Ruler */}
        <g pointerEvents="none">
          <rect
            x={24}
            y={0}
            width={viewport.width}
            height={24}
            fill={isDark ? '#0f172a' : '#f1f5f9'}
            stroke="var(--border-subtle)"
          />
          {topTicks.map((t) => (
            <g key={`tx-${t.ft}`} transform={`translate(${t.px}, 0)`}>
              <line x1={0} y1={17} x2={0} y2={24} stroke="var(--text-muted)" strokeWidth={1} />
              <text x={3} y={13} fontSize={9.5} fill="var(--text-muted)">
                {t.label}
              </text>
            </g>
          ))}
        </g>

        {/* Left Ruler */}
        <g pointerEvents="none">
          <rect
            x={0}
            y={24}
            width={24}
            height={viewport.height}
            fill={isDark ? '#0f172a' : '#f1f5f9'}
            stroke="var(--border-subtle)"
          />
          {leftTicks.map((t) => (
            <g key={`ty-${t.ft}`} transform={`translate(0, ${t.px})`}>
              <line x1={17} y1={0} x2={24} y2={0} stroke="var(--text-muted)" strokeWidth={1} />
              <text
                x={12}
                y={-3}
                fontSize={9.5}
                fill="var(--text-muted)"
                transform="rotate(-90, 12, -3)"
              >
                {t.label}
              </text>
            </g>
          ))}
          <rect x={0} y={0} width={24} height={24} fill={isDark ? '#1e293b' : '#e2e8f0'} />
          <text x={12} y={15} textAnchor="middle" fontSize={9} fontWeight={700} fill="var(--text-secondary)">
            {unit}
          </text>
        </g>
      </svg>

      {/* Live drag/resize badge */}
      {liveBadge && (
        <div className="pointer-events-none absolute left-1/2 top-9 -translate-x-1/2 rounded-full bg-slate-900/90 px-3 py-1 text-xs font-semibold text-white shadow-lg">
          {liveBadge}
        </div>
      )}

      {/* Empty canvas helper (only on Floor 1 or when no lower floor underlay exists) */}
      {blocks.length === 0 && lowerFloorBlocks.length === 0 && (
        <div className="pointer-events-none absolute left-1/2 top-1/2 w-[82%] max-w-xs -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]/85 px-4 py-3 text-center shadow-sm backdrop-blur-xs sm:px-6 sm:py-4">
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            {designMode === 'plot' ? 'Your plot is ready' : 'Open Floorplan Canvas'}
          </div>
          <div className="mt-1 text-xs text-[var(--text-muted)]">
            Tap or drag any block from Room Blocks to place &amp; snap it here.
          </div>
        </div>
      )}

      {/* Bottom Canvas HUD */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-1.5 sm:bottom-4 sm:left-9 sm:right-4 sm:gap-2">
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 text-[11px] shadow-md backdrop-blur-sm sm:gap-3 sm:px-3.5 sm:text-xs">
          <div>
            <span className="text-[var(--text-muted)]">Floor {activeFloor} Built: </span>
            <span className="font-semibold text-[var(--text-primary)]">{formatArea(floorAreaSqFt, unit)}</span>
          </div>
          {designMode === 'plot' && plot && (
            <>
              <span className="h-3.5 w-px bg-[var(--border-strong)]" />
              <div>
                <span className="text-[var(--text-muted)]">Plot: </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {formatArea(plot.widthFt * plot.depthFt, unit)}
                </span>
                <span className="ml-1.5 rounded bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  {((floorAreaSqFt / (plot.widthFt * plot.depthFt)) * 100).toFixed(1)}% coverage
                </span>
              </div>
            </>
          )}
          {activeFloor > 1 && (
            <>
              <span className="h-3.5 w-px bg-[var(--border-strong)]" />
              <button
                type="button"
                onClick={() => setShowLowerFloors((v) => !v)}
                className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold transition ${
                  showLowerFloors
                    ? 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]'
                }`}
                title="Show or hide lower floor ghost underlay"
              >
                {showLowerFloors ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
                <span>Lower Floors: {showLowerFloors ? 'On' : 'Off'}</span>
              </button>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 p-1 shadow-md backdrop-blur-sm">
          <button
            type="button"
            onClick={() => setPxPerFt((z) => Math.max(5, z * 0.85))}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            title="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-12 text-center text-xs font-semibold text-[var(--text-primary)]">
            {Math.round((pxPerFt / 13) * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setPxPerFt((z) => Math.min(48, z * 1.15))}
            className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            title="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={fitToView}
            className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            title="Fit plan to screen"
          >
            {designMode === 'plot' ? <Maximize className="h-3.5 w-3.5" /> : <Focus className="h-3.5 w-3.5" />}
            Fit
          </button>
        </div>
      </div>
    </div>
  );
};
