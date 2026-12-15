import React, { useState } from 'react';
import { ArrowLeftRight, Combine, Copy, DoorOpen, Layers, Lock, PanelTop, Plus, RotateCw, Split, Trash2, Unlock, X } from 'lucide-react';
import type {
  BlockDoorConfig,
  BlockWindowConfig,
  DesignMode,
  DoorType,
  DoorWall,
  FloorBlock,
  MeasurementUnit,
  PlotConfig,
  RoomBlockType,
  StairDirection,
  StairVariant,
  WallThicknessIn,
  WindowType,
} from '../types/floor';
import {
  BLOCK_TEMPLATES,
  DEFAULT_DOOR_CONFIG,
  DEFAULT_WINDOW_CONFIG,
  STAIR_VARIANTS,
  TEMPLATE_BY_TYPE,
  WALL_THICKNESS_OPTIONS,
  getBlockDoors,
  getBlockWindows,
  isGateBlock,
  isNonAreaOverlayBlock,
  supportsDoor,
} from '../utils/blocks';
import {
  findMergeCandidates,
  getBlockAreaSqFt,
  rotateBlockWithParts,
  scalePartsForResize,
} from '../utils/mergeGeometry';
import { formatArea, formatLength, fromFeet, roundForUnit, toFeet } from '../utils/units';
import { StaircaseMiniIcon } from './StaircaseSvg';

interface BlockInspectorProps {
  unit: MeasurementUnit;
  designMode: DesignMode;
  plot: PlotConfig | null;
  floors: number[];
  activeFloor: number;
  floorHeightsFt: Record<number, number>;
  blocks: FloorBlock[];
  selectedBlock: FloorBlock | null;
  onSelectBlock: (id: string) => void;
  onUpdateBlock: (id: string, patch: Partial<FloorBlock>) => void;
  onDuplicateBlock: (id: string) => void;
  onDeleteBlock: (id: string) => void;
  onToggleLockAllFloor: (locked: boolean) => void;
  onUpdateFloorHeight: (floor: number, heightFt: number) => void;
  onSendBlockToFloor: (id: string, targetFloor: number, mode: 'move' | 'copy') => void;
  onMergeBlocks: (primaryId: string, otherIds: string[]) => void;
  onSplitBlock: (id: string) => void;
  onOpenPlotSettings: () => void;
  onCloseDrawer?: () => void;
}

export const BlockInspector: React.FC<BlockInspectorProps> = ({
  unit,
  designMode,
  plot,
  floors,
  activeFloor,
  floorHeightsFt,
  blocks,
  selectedBlock,
  onSelectBlock,
  onUpdateBlock,
  onDuplicateBlock,
  onDeleteBlock,
  onToggleLockAllFloor,
  onUpdateFloorHeight,
  onSendBlockToFloor,
  onMergeBlocks,
  onSplitBlock,
  onOpenPlotSettings,
  onCloseDrawer,
}) => {
  const [floorTransferMode, setFloorTransferMode] = useState<'move' | 'copy'>('move');
  const defaultFloorHeightFt = floorHeightsFt[activeFloor] || 10;
  const floorBlocks = blocks.filter((b) => b.floor === activeFloor);
  const totalSqFtAllFloors = blocks
    .filter((b) => !isNonAreaOverlayBlock(b.type))
    .reduce((sum, b) => sum + getBlockAreaSqFt(b), 0);
  const floorSqFt = floorBlocks
    .filter((b) => !isNonAreaOverlayBlock(b.type))
    .reduce((sum, b) => sum + getBlockAreaSqFt(b), 0);

  if (!selectedBlock) {
    return (
      <aside className="blueprint-scroll flex h-full w-full flex-col overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:w-80 lg:shrink-0">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
              Plan Overview
            </h2>
            {onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] lg:hidden"
                aria-label="Close inspector drawer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
            Select any block on the canvas to edit exact dimensions, rotation, or stair layout.
          </p>
        </div>

        <div className="space-y-4 p-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                {designMode === 'plot' ? 'Plot Boundary' : 'Open Floorplan'}
              </span>
              <button
                type="button"
                onClick={onOpenPlotSettings}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                Edit Setup
              </button>
            </div>
            {designMode === 'plot' && plot ? (
              <div className="mt-2 space-y-1 text-xs text-[var(--text-secondary)]">
                <div className="flex justify-between">
                  <span>Dimensions</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatLength(plot.widthFt, unit)} × {formatLength(plot.depthFt, unit)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Plot Area</span>
                  <span className="font-semibold text-[var(--text-primary)]">
                    {formatArea(plot.widthFt * plot.depthFt, unit)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Ground Coverage</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    {((floorSqFt / (plot.widthFt * plot.depthFt)) * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                Free-form layout mode. Switch to Plot mode anytime via Edit Setup.
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">Floor {activeFloor} Area</div>
              <div className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                {formatArea(floorSqFt, unit)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">Total All Floors</div>
              <div className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                {formatArea(totalSqFtAllFloors, unit)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-2.5">
            <div>
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                Floor {activeFloor} Default Height
              </div>
              <div className="text-[11px] text-[var(--text-muted)]">Used in 3D view unless block overrides</div>
            </div>
            <div className="flex items-center gap-1">
              <input
                type="number"
                step="any"
                min="1"
                value={roundForUnit(fromFeet(defaultFloorHeightFt, unit), unit)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (!Number.isFinite(val) || val <= 0) return;
                  onUpdateFloorHeight(activeFloor, Math.max(1, Math.round(toFeet(val, unit) * 1000) / 1000));
                }}
                className="input-field w-16 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-right text-xs font-bold text-[var(--text-primary)]"
              />
              <span className="text-xs text-[var(--text-muted)]">{unit}</span>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                Blocks on Floor {activeFloor} ({floorBlocks.length})
              </h3>
              {floorBlocks.length > 0 && (() => {
                const allLocked = floorBlocks.every((b) => Boolean(b.locked));
                return (
                  <button
                    type="button"
                    onClick={() => onToggleLockAllFloor(!allLocked)}
                    className="flex items-center gap-1 rounded-md border border-[var(--border-strong)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-amber-500 hover:text-amber-600 dark:hover:text-amber-400"
                    title={allLocked ? 'Unlock all blocks on this floor' : 'Lock all blocks on this floor'}
                  >
                    {allLocked ? <Unlock className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                    <span>{allLocked ? 'Unlock All' : 'Lock All'}</span>
                  </button>
                );
              })()}
            </div>
            {floorBlocks.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-center text-xs text-[var(--text-muted)]">
                No blocks placed on Floor {activeFloor} yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {floorBlocks.map((b) => {
                  const tpl = TEMPLATE_BY_TYPE[b.type];
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectBlock(b.id)}
                      className="flex w-full items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 px-2.5 py-2 text-left transition hover:border-blue-400 hover:bg-[var(--bg-surface)]"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-4 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: tpl.badgeColor }}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                            <span className="truncate">{b.label}</span>
                            {b.locked && <Lock className="h-3 w-3 shrink-0 text-amber-500" />}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {formatLength(b.widthFt, unit, false)} × {formatLength(b.depthFt, unit)}
                          </div>
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-[var(--text-secondary)]">
                        {formatArea(getBlockAreaSqFt(b), unit)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </aside>
    );
  }

  const tpl = TEMPLATE_BY_TYPE[selectedBlock.type];
  const isLocked = Boolean(selectedBlock.locked);
  const blockFloorDefaultFt = floorHeightsFt[selectedBlock.floor] || 10;
  const effectiveHeightFt =
    typeof selectedBlock.heightFt === 'number' && selectedBlock.heightFt >= 0
      ? selectedBlock.heightFt
      : selectedBlock.type === 'garden' || selectedBlock.type === 'open_to_sky'
        ? 0.4
        : selectedBlock.type === 'porch'
          ? 0.8
          : selectedBlock.type === 'entry_veranda'
            ? 0
            : selectedBlock.type === 'double_height_hall'
              ? blockFloorDefaultFt * 2
              : tpl.defaultHeightFt ?? blockFloorDefaultFt;
  const widthInUnit = roundForUnit(fromFeet(selectedBlock.widthFt, unit), unit);
  const depthInUnit = roundForUnit(fromFeet(selectedBlock.depthFt, unit), unit);
  const heightInUnit = roundForUnit(fromFeet(effectiveHeightFt, unit), unit);
  const xInUnit = roundForUnit(fromFeet(selectedBlock.xFt, unit), unit);
  const yInUnit = roundForUnit(fromFeet(selectedBlock.yFt, unit), unit);

  const handleDimChange = (field: 'widthFt' | 'depthFt', raw: string) => {
    if (isLocked) return;
    const num = Number(raw);
    if (!Number.isFinite(num) || num <= 0) return;
    const minVal = field === 'widthFt' ? tpl.minWidthFt : tpl.minDepthFt;
    const nextFt = Math.round(Math.max(minVal, toFeet(num, unit)) * 1000) / 1000;
    const nextW = field === 'widthFt' ? nextFt : selectedBlock.widthFt;
    const nextD = field === 'depthFt' ? nextFt : selectedBlock.depthFt;
    const nextParts = scalePartsForResize(
      selectedBlock.parts,
      selectedBlock.widthFt,
      selectedBlock.depthFt,
      nextW,
      nextD
    );
    onUpdateBlock(selectedBlock.id, {
      [field]: nextFt,
      ...(nextParts ? { parts: nextParts } : {}),
    });
  };

  const handleHeightChange = (raw: string) => {
    if (isLocked) return;
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) return;
    const nextFt = Math.max(0, toFeet(num, unit));
    onUpdateBlock(selectedBlock.id, { heightFt: Math.round(nextFt * 1000) / 1000 });
  };

  const handlePosChange = (field: 'xFt' | 'yFt', raw: string) => {
    if (isLocked) return;
    const num = Number(raw);
    if (!Number.isFinite(num)) return;
    const nextFt = toFeet(num, unit);
    onUpdateBlock(selectedBlock.id, { [field]: Math.round(nextFt * 1000) / 1000 });
  };

  return (
    <aside className="blueprint-scroll flex h-full w-full flex-col overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:w-80 lg:shrink-0">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: tpl.badgeColor }} />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
            Block Properties
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onUpdateBlock(selectedBlock.id, { locked: !isLocked })}
            title={isLocked ? 'Unlock block (L)' : 'Lock block position & size (L)'}
            className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition ${
              isLocked
                ? 'bg-amber-500/15 text-amber-700 hover:bg-amber-500/25 dark:text-amber-300'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
            }`}
          >
            {isLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            <span>{isLocked ? 'Locked' : 'Lock'}</span>
          </button>
          <button
            type="button"
            onClick={() => onDuplicateBlock(selectedBlock.id)}
            title="Duplicate block"
            className="rounded-md p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
          >
            <Copy className="h-4 w-4" />
          </button>
          <button
            type="button"
            disabled={isLocked}
            onClick={() => onDeleteBlock(selectedBlock.id)}
            title={isLocked ? 'Unlock block before deleting' : 'Delete block'}
            className="rounded-md p-1.5 text-red-500 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-35 dark:hover:bg-red-950/40"
          >
            <Trash2 className="h-4 w-4" />
          </button>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              className="ml-0.5 rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] lg:hidden"
              aria-label="Close block properties"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4 p-4">
        {isLocked && (
          <div className="flex items-center justify-between rounded-xl border border-amber-400/50 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/30 dark:text-amber-200">
            <span className="flex items-center gap-1.5 font-medium">
              <Lock className="h-3.5 w-3.5" /> Position & size locked
            </span>
            <button
              type="button"
              onClick={() => onUpdateBlock(selectedBlock.id, { locked: false })}
              className="font-semibold underline hover:no-underline"
            >
              Unlock
            </button>
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Room Label</label>
          <input
            type="text"
            value={selectedBlock.label}
            onChange={(e) => onUpdateBlock(selectedBlock.id, { label: e.target.value })}
            className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm text-[var(--text-primary)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Block Type</label>
            <select
              value={selectedBlock.type}
              onChange={(e) => {
                const nextType = e.target.value as RoomBlockType;
                onUpdateBlock(selectedBlock.id, {
                  type: nextType,
                  ...(nextType === 'staircase' && !selectedBlock.stairVariant
                    ? { stairVariant: 'single', stairDirection: 'cw' }
                    : {}),
                });
              }}
              className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {BLOCK_TEMPLATES.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Floor Level</label>
            <select
              value={selectedBlock.floor}
              onChange={(e) => {
                const nextFloor = Number(e.target.value);
                onSendBlockToFloor(selectedBlock.id, nextFloor, 'move');
              }}
              className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
            >
              {floors.map((f) => (
                <option key={f} value={f}>
                  Floor {f}
                </option>
              ))}
              <option value={Math.max(...floors) + 1}>
                + Floor {Math.max(...floors) + 1}
              </option>
            </select>
          </div>
        </div>

        {/* Send / Copy Block to Any Floor */}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--text-secondary)]">
              <Layers className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
              <span>Send to Floor</span>
            </span>
            <div className="grid grid-cols-2 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setFloorTransferMode('move')}
                className={`rounded-md px-2 py-0.5 transition ${
                  floorTransferMode === 'move'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Move
              </button>
              <button
                type="button"
                onClick={() => setFloorTransferMode('copy')}
                className={`rounded-md px-2 py-0.5 transition ${
                  floorTransferMode === 'copy'
                    ? 'bg-blue-600 text-white'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                Copy
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {floors.map((fl) => {
              const isCurrent = selectedBlock.floor === fl;
              const disabled = floorTransferMode === 'move' && isCurrent;
              return (
                <button
                  key={fl}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSendBlockToFloor(selectedBlock.id, fl, floorTransferMode)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    isCurrent
                      ? 'border-blue-600 bg-blue-600/15 text-blue-700 dark:text-blue-300'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-blue-500 hover:text-blue-600'
                  } disabled:cursor-default`}
                  title={
                    isCurrent
                      ? `Currently on Floor ${fl}`
                      : `${floorTransferMode === 'move' ? 'Move' : 'Copy'} block to Floor ${fl}`
                  }
                >
                  F{fl}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() =>
                onSendBlockToFloor(selectedBlock.id, Math.max(...floors) + 1, floorTransferMode)
              }
              className="rounded-lg border border-dashed border-blue-400 bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
              title={`Create Floor ${Math.max(...floors) + 1} and ${floorTransferMode} this block there`}
            >
              + F{Math.max(...floors) + 1}
            </button>
          </div>
        </div>

        {/* Merge Attached Same-Type Blocks / Split Merged Shape */}
        {(() => {
          const { directNeighbors, connectedGroup } = findMergeCandidates(selectedBlock, floorBlocks);
          const isMerged = Boolean(selectedBlock.parts && selectedBlock.parts.length > 1);
          if (directNeighbors.length === 0 && !isMerged) return null;

          const anyLocked =
            isLocked || connectedGroup.some((n) => Boolean(n.locked));

          return (
            <div className="rounded-xl border border-emerald-300/80 bg-emerald-50/70 p-3 dark:border-emerald-800/60 dark:bg-emerald-950/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  <Combine className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {directNeighbors.length > 0
                      ? `Merge Attached (${directNeighbors.length})`
                      : `Merged Shape (${selectedBlock.parts?.length || 1} parts)`}
                  </span>
                </span>
                {isMerged && (
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => onSplitBlock(selectedBlock.id)}
                    className="flex items-center gap-1 rounded-md border border-emerald-400/70 bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100/60 disabled:opacity-45 dark:text-emerald-300"
                    title="Split merged shape back into individual rectangles"
                  >
                    <Split className="h-3 w-3" />
                    Split
                  </button>
                )}
              </div>

              {directNeighbors.length > 0 && (
                <div className="space-y-1.5">
                  {directNeighbors.map((neighbor) => {
                    const neighborLocked = isLocked || Boolean(neighbor.locked);
                    return (
                      <div
                        key={neighbor.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200/80 bg-[var(--bg-surface)] px-2.5 py-1.5 dark:border-emerald-900/50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1 truncate text-xs font-semibold text-[var(--text-primary)]">
                            <span className="truncate">{neighbor.label}</span>
                            {neighbor.locked && <Lock className="h-3 w-3 shrink-0 text-amber-500" />}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {formatLength(neighbor.widthFt, unit, false)} × {formatLength(neighbor.depthFt, unit)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onMergeBlocks(selectedBlock.id, [neighbor.id])}
                          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                        >
                          {neighborLocked ? 'Unlock & Merge' : 'Merge'}
                        </button>
                      </div>
                    );
                  })}

                  {connectedGroup.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        onMergeBlocks(
                          selectedBlock.id,
                          connectedGroup.map((n) => n.id)
                        )
                      }
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Combine className="h-3.5 w-3.5" />
                      <span>
                        {anyLocked
                          ? `Unlock & Merge All (${connectedGroup.length + 1})`
                          : `Merge All Connected (${connectedGroup.length + 1})`}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()}

        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--text-primary)]">Size ({unit})</span>
            <div className="flex items-center gap-2">
              {selectedBlock.heightFt !== undefined && !isLocked && (
                <button
                  type="button"
                  onClick={() => onUpdateBlock(selectedBlock.id, { heightFt: undefined })}
                  className="text-[11px] font-medium text-[var(--text-muted)] underline hover:text-[var(--text-primary)]"
                >
                  Reset Ht
                </button>
              )}
              <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                {formatArea(getBlockAreaSqFt(selectedBlock), unit)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Width</label>
              <input
                type="number"
                step="any"
                min="0.1"
                disabled={isLocked}
                value={widthInUnit}
                onChange={(e) => handleDimChange('widthFt', e.target.value)}
                className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-55"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Depth</label>
              <input
                type="number"
                step="any"
                min="0.1"
                disabled={isLocked}
                value={depthInUnit}
                onChange={(e) => handleDimChange('depthFt', e.target.value)}
                className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-55"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] text-[var(--text-muted)]">3D Ht</label>
              <input
                type="number"
                step="any"
                min="0"
                disabled={isLocked}
                value={heightInUnit}
                onChange={(e) => handleHeightChange(e.target.value)}
                title="Custom 3D block height"
                className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-55"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              disabled={isLocked}
              onClick={() =>
                onUpdateBlock(selectedBlock.id, rotateBlockWithParts(selectedBlock))
              }
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-blue-400 disabled:opacity-45"
            >
              <RotateCw className="h-3.5 w-3.5" /> Rotate 90°
            </button>
            <button
              type="button"
              disabled={isLocked}
              onClick={() => onUpdateBlock(selectedBlock.id, { depthFt: selectedBlock.widthFt })}
              className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-blue-400 disabled:opacity-45"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" /> Make Square
            </button>
          </div>
        </div>

        {/* Main Gate Open / Closed & Orientation Controls */}
        {isGateBlock(selectedBlock.type) && (
          <div className="rounded-xl border border-amber-300/80 bg-amber-50/60 p-3 dark:border-amber-800/60 dark:bg-amber-950/25 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                Main Gate State
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateBlock(selectedBlock.id, { gateOpen: !selectedBlock.gateOpen })
                }
                className={`rounded-md border px-2.5 py-0.5 text-[11px] font-semibold transition ${
                  selectedBlock.gateOpen
                    ? 'border-emerald-500 bg-emerald-600 text-white'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-amber-500'
                }`}
                title="Toggle Main Gate open or closed in 2D and 3D"
              >
                {selectedBlock.gateOpen ? 'Open' : 'Closed'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (selectedBlock.widthFt < selectedBlock.depthFt) {
                    onUpdateBlock(selectedBlock.id, {
                      widthFt: selectedBlock.depthFt,
                      depthFt: selectedBlock.widthFt,
                    });
                  }
                }}
                className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                  selectedBlock.widthFt >= selectedBlock.depthFt
                    ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Horizontal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedBlock.widthFt >= selectedBlock.depthFt) {
                    onUpdateBlock(selectedBlock.id, {
                      widthFt: selectedBlock.depthFt,
                      depthFt: selectedBlock.widthFt,
                    });
                  }
                }}
                className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                  selectedBlock.widthFt < selectedBlock.depthFt
                    ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Vertical
              </button>
            </div>
          </div>
        )}

        {/* Boundary / Grill Wall Thickness & Orientation */}
        {selectedBlock.type === 'boundary_wall' && (
          <fieldset disabled={isLocked} className="space-y-2 rounded-xl border border-[var(--border-strong)] p-3">
            <legend className="px-1 text-xs font-semibold">Wall finish</legend>
            <div className="grid grid-cols-2 gap-2">
              {(['plain','brick','stone','slats'] as const).map(pattern => (
                <button type="button" key={pattern}
                  aria-pressed={(selectedBlock.wallPattern ?? 'plain') === pattern}
                  onClick={() => onUpdateBlock(selectedBlock.id, { wallPattern: pattern })}
                  className="rounded-lg border border-[var(--border-strong)] p-2 text-xs capitalize aria-pressed:border-blue-500 aria-pressed:bg-blue-500/10">
                  <span className="mb-1 block h-5 rounded" style={{ background: ({
                    plain: '#94a3b8', brick: 'repeating-linear-gradient(#a64e32 0 5px,#eed9bb 5px 6px)',
                    stone: 'repeating-linear-gradient(#64748b 0 8px,#cbd5e1 8px 10px)',
                    slats: 'repeating-linear-gradient(90deg,#945331 0 6px,#36291d 6px 8px)',
                  })[pattern] }} />
                  {pattern}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        {selectedBlock.type === 'decor_tv' && (
          <label className="block text-xs font-medium">
            Screen bottom above floor ({unit})
            <input type="number" min={0} step="any" disabled={isLocked}
              className="my-2 w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2"
              value={roundForUnit(fromFeet(selectedBlock.mountHeightFt ?? 3, unit), unit)}
              onChange={e => onUpdateBlock(selectedBlock.id, { mountHeightFt: Math.max(0,toFeet(Number(e.target.value),unit)) })} />
            {selectedBlock.mountWallId ? 'Mounted to wall' : 'Drag near a room or boundary wall to mount.'}
          </label>
        )}
        {(selectedBlock.type === 'boundary_wall' || selectedBlock.type === 'grill_wall') && (
          <div className="rounded-xl border border-slate-300/80 bg-slate-100/70 p-3 dark:border-slate-700 dark:bg-slate-800/40 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              {selectedBlock.type === 'grill_wall' ? 'Grill Wall Base Thickness' : 'Boundary Wall Thickness'}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {WALL_THICKNESS_OPTIONS.map((opt) => {
                const currentInches: WallThicknessIn =
                  selectedBlock.wallThicknessIn ||
                  (Math.min(selectedBlock.widthFt, selectedBlock.depthFt) > 0.65 ? 10 : 5);
                const active = currentInches === opt.inches;
                return (
                  <button
                    key={opt.inches}
                    type="button"
                    onClick={() => {
                      const isHorizontal = selectedBlock.widthFt >= selectedBlock.depthFt;
                      onUpdateBlock(selectedBlock.id, {
                        wallThicknessIn: opt.inches,
                        ...(isHorizontal ? { depthFt: opt.feet } : { widthFt: opt.feet }),
                      });
                    }}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'border-slate-800 bg-slate-800 text-white dark:border-slate-200 dark:bg-slate-200 dark:text-slate-900'
                        : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-slate-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  if (selectedBlock.widthFt < selectedBlock.depthFt) {
                    onUpdateBlock(selectedBlock.id, {
                      widthFt: selectedBlock.depthFt,
                      depthFt: selectedBlock.widthFt,
                    });
                  }
                }}
                className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                  selectedBlock.widthFt >= selectedBlock.depthFt
                    ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Horizontal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (selectedBlock.widthFt >= selectedBlock.depthFt) {
                    onUpdateBlock(selectedBlock.id, {
                      widthFt: selectedBlock.depthFt,
                      depthFt: selectedBlock.widthFt,
                    });
                  }
                }}
                className={`rounded-lg border px-2 py-1 text-xs font-medium ${
                  selectedBlock.widthFt < selectedBlock.depthFt
                    ? 'border-blue-500 bg-blue-500/10 text-blue-600 dark:text-blue-400'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                Vertical
              </button>
            </div>
          </div>
        )}

        {/* Wall Name Plate Text, Mount Height & Facing */}
        {selectedBlock.type === 'decor_nameplate' && (() => {
          const mountFt =
            typeof selectedBlock.mountHeightFt === 'number' ? selectedBlock.mountHeightFt : 4.5;
          const mountUnit = roundForUnit(fromFeet(mountFt, unit), unit);
          const rotLabel =
            (selectedBlock.rotation || 0) === 0
              ? 'Bottom / Road (Front)'
              : selectedBlock.rotation === 90
                ? 'Left Side'
                : selectedBlock.rotation === 180
                  ? 'Top Side'
                  : 'Right Side';
          return (
            <div className="rounded-xl border border-amber-300/80 bg-amber-50/60 p-3 dark:border-amber-800/60 dark:bg-amber-950/25 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Wall Name Plate
                </span>
                <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Faces: {rotLabel}
                </span>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-[var(--text-secondary)]">
                  Custom Name on Plate
                </label>
                <input
                  type="text"
                  value={selectedBlock.label}
                  onChange={(e) => onUpdateBlock(selectedBlock.id, { label: e.target.value })}
                  placeholder="e.g. Sharma Villa (use | for 2 lines)"
                  className="input-field w-full rounded-lg border border-amber-400/80 bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm font-semibold text-[var(--text-primary)] focus:border-amber-600 focus:outline-none"
                />
              </div>
              <div>
                <div className="mb-1 text-[11px] text-[var(--text-muted)]">Plate Finish</div>
                <div className="grid grid-cols-4 gap-1">
                  {[
                    { name: 'Slate', hex: '#0f172a' },
                    { name: 'Teak', hex: '#451a03' },
                    { name: 'Emerald', hex: '#064e3b' },
                    { name: 'Marble', hex: '#f8fafc' },
                  ].map((finish) => {
                    const active = (selectedBlock.color || '#0f172a') === finish.hex;
                    return (
                      <button
                        key={finish.hex}
                        type="button"
                        onClick={() => onUpdateBlock(selectedBlock.id, { color: finish.hex })}
                        className={`flex items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-semibold transition ${
                          active
                            ? 'border-amber-600 bg-amber-500/20 text-amber-950 dark:text-amber-100'
                            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full border border-slate-400/60"
                          style={{ backgroundColor: finish.hex }}
                        />
                        <span>{finish.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Mount Ht ({unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    disabled={isLocked}
                    value={mountUnit}
                    onChange={(e) => {
                      if (isLocked) return;
                      const num = Number(e.target.value);
                      if (!Number.isFinite(num) || num < 0) return;
                      const ft = Math.max(0, toFeet(num, unit));
                      onUpdateBlock(selectedBlock.id, {
                        mountHeightFt: Math.round(ft * 1000) / 1000,
                      });
                    }}
                    title="Height from floor/ground to bottom of wall name plate"
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-55"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() =>
                      onUpdateBlock(selectedBlock.id, rotateBlockWithParts(selectedBlock))
                    }
                    className="flex w-full items-center justify-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-amber-500 disabled:opacity-45"
                  >
                    <RotateCw className="h-3.5 w-3.5" /> Flip Facing
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Staircase Configuration */}
        {selectedBlock.type === 'staircase' && (
          <div className="rounded-xl border border-orange-300/60 bg-orange-50/50 p-3 dark:border-orange-900/50 dark:bg-orange-950/20 space-y-3">
            <div className="text-xs font-semibold text-orange-700 dark:text-orange-300">
              Staircase Configuration
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {STAIR_VARIANTS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() =>
                    onUpdateBlock(selectedBlock.id, {
                      stairVariant: v.id as StairVariant,
                      widthFt: v.recommendedSizeFt.width,
                      depthFt: v.recommendedSizeFt.depth,
                    })
                  }
                  className={`flex flex-col items-center rounded-lg border p-2 text-center transition ${
                    (selectedBlock.stairVariant || 'single') === v.id
                      ? 'border-orange-500 bg-orange-500/15 text-orange-700 dark:text-orange-300'
                      : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                  }`}
                >
                  <StaircaseMiniIcon variant={v.id} className="mb-1 h-6 w-6" />
                  <span className="text-[10px] font-semibold leading-tight">{v.shortLabel}</span>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateBlock(selectedBlock.id, {
                    rotation: (((selectedBlock.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270,
                  })
                }
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-orange-400"
              >
                Turn Entry ({selectedBlock.rotation || 0}°)
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateBlock(selectedBlock.id, {
                    stairDirection:
                      (selectedBlock.stairDirection || 'cw') === 'cw'
                        ? ('ccw' as StairDirection)
                        : ('cw' as StairDirection),
                  })
                }
                className="rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-orange-400"
              >
                Flow: {(selectedBlock.stairDirection || 'cw') === 'cw' ? 'Clockwise' : 'Counter-CW'}
              </button>
            </div>
          </div>
        )}

        {/* Doors Configuration for Room Blocks (supports multiple doors & doorless cutouts) */}
        {supportsDoor(selectedBlock.type) && (() => {
          const doorsList = getBlockDoors(selectedBlock);
          const blockWallHeightFt = selectedBlock.heightFt ?? defaultFloorHeightFt;
          const saveDoors = (nextList: BlockDoorConfig[]) => {
            onUpdateBlock(selectedBlock.id, {
              doors: nextList,
              door: undefined,
            });
          };

          const addDoor = () => {
            const wallOrder: DoorWall[] = ['bottom', 'top', 'left', 'right'];
            const usedWalls = new Set(doorsList.map((d) => d.wall));
            const nextWall = wallOrder.find((w) => !usedWalls.has(w)) || 'bottom';
            const wallLengthFt =
              nextWall === 'top' || nextWall === 'bottom'
                ? selectedBlock.widthFt
                : selectedBlock.depthFt;
            const nextDoor: BlockDoorConfig = {
              ...DEFAULT_DOOR_CONFIG,
              id: `door_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
              wall: nextWall,
              widthFt: Math.min(DEFAULT_DOOR_CONFIG.widthFt, Math.max(1, wallLengthFt)),
              enabled: true,
            };
            saveDoors([...doorsList, nextDoor]);
          };

          const updateDoorAt = (idx: number, patch: Partial<BlockDoorConfig>) => {
            saveDoors(doorsList.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
          };

          const removeDoorAt = (idx: number) => {
            saveDoors(doorsList.filter((_, i) => i !== idx));
          };

          return (
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <DoorOpen className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Doors ({doorsList.length})</span>
                </div>
                <button
                  type="button"
                  onClick={addDoor}
                  className="flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Door</span>
                </button>
              </div>

              {doorsList.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  No doors added yet. Click <strong>Add Door</strong> to place one or more doors or doorless wall cutouts on any wall.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {doorsList.map((door, idx) => {
                    const wallLengthFt =
                      door.wall === 'top' || door.wall === 'bottom'
                        ? selectedBlock.widthFt
                        : selectedBlock.depthFt;
                    const doorWidthUnit = roundForUnit(fromFeet(door.widthFt, unit), unit);
                    const doorHeightUnit = roundForUnit(fromFeet(door.heightFt, unit), unit);
                    const maxDoorW = Math.max(1, wallLengthFt);
                    const clampedW = Math.min(door.widthFt, maxDoorW);
                    const travelFt = Math.max(0, wallLengthFt - clampedW);
                    const doorOffsetUnit = roundForUnit(fromFeet(travelFt * door.offsetRatio, unit), unit);
                    const isOpening = door.type === 'opening';

                    return (
                      <div
                        key={door.id || idx}
                        className="rounded-lg border border-indigo-200/70 bg-[var(--bg-surface)] p-2.5 dark:border-indigo-900/50 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={door.enabled}
                              onChange={(e) => updateDoorAt(idx, { enabled: e.target.checked })}
                              className="h-3.5 w-3.5 rounded accent-indigo-600"
                            />
                            <span>{isOpening ? `Opening ${idx + 1}` : `Door ${idx + 1}`}</span>
                            <span className="text-[11px] font-normal text-indigo-600 dark:text-indigo-300">
                              ({door.wall} • {formatLength(door.widthFt, unit, false)}×{formatLength(door.heightFt, unit)})
                            </span>
                          </label>
                          <div className="flex items-center gap-1">
                            {door.enabled &&
                              (isOpening ? (
                                <span
                                  className="rounded-md border border-teal-500/60 bg-teal-500/15 px-2 py-0.5 text-[10px] font-semibold text-teal-700 dark:text-teal-300"
                                  title="Doorless wall cutout is always open in 2D & 3D"
                                >
                                  Cutout
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => updateDoorAt(idx, { isOpen: !door.isOpen })}
                                  className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                    door.isOpen
                                      ? 'border-emerald-500 bg-emerald-600 text-white'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-indigo-400'
                                  }`}
                                  title="Open or close door in 3D (Play mode also opens all doors)"
                                >
                                  {door.isOpen ? 'Open' : 'Closed'}
                                </button>
                              ))}
                            <button
                              type="button"
                              onClick={() => removeDoorAt(idx)}
                              title="Remove door"
                              className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {door.enabled && (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-4 gap-1">
                              {(
                                [
                                  { id: 'top', label: 'Top' },
                                  { id: 'bottom', label: 'Bottom' },
                                  { id: 'left', label: 'Left' },
                                  { id: 'right', label: 'Right' },
                                ] as Array<{ id: DoorWall; label: string }>
                              ).map((w) => (
                                <button
                                  key={w.id}
                                  type="button"
                                  onClick={() => updateDoorAt(idx, { wall: w.id })}
                                  className={`rounded-md border py-1 text-[11px] font-semibold transition ${
                                    door.wall === w.id
                                      ? 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-indigo-400'
                                  }`}
                                >
                                  {w.label}
                                </button>
                              ))}
                            </div>

                            <div className="grid grid-cols-3 gap-1">
                              {(
                                [
                                  { id: 'single', label: 'Single', title: 'Single hinged door' },
                                  { id: 'split', label: 'Split (2x)', title: 'Double leaf split door' },
                                  {
                                    id: 'opening',
                                    label: 'Doorless',
                                    title: 'Doorless cutout in wall (great for open kitchen attached to hall)',
                                  },
                                ] as Array<{ id: DoorType; label: string; title: string }>
                              ).map((dt) => (
                                <button
                                  key={dt.id}
                                  type="button"
                                  title={dt.title}
                                  onClick={() =>
                                    updateDoorAt(idx, {
                                      type: dt.id,
                                      ...(dt.id === 'opening' ? { isOpen: true } : {}),
                                      ...(dt.id === 'opening' && door.widthFt <= 3.5
                                        ? { widthFt: Math.round(Math.min(wallLengthFt, 6) * 1000) / 1000 }
                                        : {}),
                                      ...(dt.id === 'split' && door.widthFt < 4
                                        ? { widthFt: Math.round(Math.min(wallLengthFt, 5) * 1000) / 1000 }
                                        : {}),
                                      ...(dt.id === 'single' && door.widthFt > 4.5
                                        ? { widthFt: Math.round(Math.min(wallLengthFt, 3) * 1000) / 1000 }
                                        : {}),
                                    })
                                  }
                                  className={`rounded-md border py-1 text-[11px] font-semibold transition ${
                                    door.type === dt.id
                                      ? dt.id === 'opening'
                                        ? 'border-teal-600 bg-teal-600 text-white'
                                        : 'border-indigo-600 bg-indigo-600 text-white'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-indigo-400'
                                  }`}
                                >
                                  {dt.label}
                                </button>
                              ))}
                            </div>

                            {isOpening && (
                              <div className="flex items-center justify-between gap-2 rounded-md bg-teal-500/10 px-2 py-1 text-[10px] text-teal-800 dark:text-teal-200">
                                <span>Wall cutout without door/frame</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateDoorAt(idx, {
                                      widthFt: Math.round(wallLengthFt * 1000) / 1000,
                                      heightFt: Math.round(blockWallHeightFt * 1000) / 1000,
                                      offsetRatio: 0.5,
                                      isOpen: true,
                                    })
                                  }
                                  title="Cut out the full width & height of this wall"
                                  className="shrink-0 rounded border border-teal-600/50 bg-[var(--bg-surface)] px-1.5 py-0.5 font-semibold text-teal-700 hover:bg-teal-600 hover:text-white dark:text-teal-300"
                                >
                                  Full Wall
                                </button>
                              </div>
                            )}

                            <div className="grid grid-cols-3 gap-1.5">
                              <div>
                                <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                                  Width ({unit})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.5"
                                  value={doorWidthUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num <= 0) return;
                                    const ft = Math.max(1, Math.min(wallLengthFt, toFeet(num, unit)));
                                    updateDoorAt(idx, { widthFt: Math.round(ft * 1000) / 1000 });
                                  }}
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                                />
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                                  Height ({unit})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="1"
                                  value={doorHeightUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num <= 0) return;
                                    const ft = Math.max(2, toFeet(num, unit));
                                    updateDoorAt(idx, { heightFt: Math.round(ft * 1000) / 1000 });
                                  }}
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                                />
                              </div>
                              <div>
                                <div className="mb-0.5 flex items-center justify-between gap-1">
                                  <label className="block text-[10px] text-[var(--text-muted)]">
                                    Offset ({unit})
                                  </label>
                                  {travelFt > 0.001 && (
                                    <button
                                      type="button"
                                      onClick={() => updateDoorAt(idx, { offsetRatio: 0.5 })}
                                      className="text-[10px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                                      title="Center door along wall"
                                    >
                                      Center
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  disabled={travelFt <= 0.001}
                                  value={doorOffsetUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num < 0 || travelFt <= 0.001) return;
                                    const targetFt = Math.max(0, Math.min(travelFt, toFeet(num, unit)));
                                    updateDoorAt(idx, {
                                      offsetRatio: Math.max(0, Math.min(1, targetFt / travelFt)),
                                    });
                                  }}
                                  title={`Distance from start of wall (max ${roundForUnit(fromFeet(travelFt, unit), unit)} ${unit})`}
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {/* Windows Configuration for Room Blocks (supports multiple windows) */}
        {supportsDoor(selectedBlock.type) && (() => {
          const windowsList = getBlockWindows(selectedBlock);
          const saveWindows = (nextList: BlockWindowConfig[]) => {
            onUpdateBlock(selectedBlock.id, {
              windows: nextList,
              window: undefined,
            });
          };

          const addWindow = () => {
            const wallOrder: DoorWall[] = ['top', 'right', 'bottom', 'left'];
            const usedWalls = new Set(windowsList.map((w) => w.wall));
            const nextWall = wallOrder.find((w) => !usedWalls.has(w)) || 'top';
            const nextWin: BlockWindowConfig = {
              ...DEFAULT_WINDOW_CONFIG,
              id: `win_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
              wall: nextWall,
              enabled: true,
            };
            saveWindows([...windowsList, nextWin]);
          };

          const updateWinAt = (idx: number, patch: Partial<BlockWindowConfig>) => {
            saveWindows(windowsList.map((item, i) => (i === idx ? { ...item, ...patch } : item)));
          };

          const removeWinAt = (idx: number) => {
            saveWindows(windowsList.filter((_, i) => i !== idx));
          };

          return (
            <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3 dark:border-sky-900/50 dark:bg-sky-950/20 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <PanelTop className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  <span>Windows ({windowsList.length})</span>
                </div>
                <button
                  type="button"
                  onClick={addWindow}
                  className="flex items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-700"
                >
                  <Plus className="h-3 w-3" />
                  <span>Add Window</span>
                </button>
              </div>

              {windowsList.length === 0 ? (
                <p className="text-[11px] text-[var(--text-muted)]">
                  No windows added yet. Click <strong>Add Window</strong> to place one or more windows on any wall.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {windowsList.map((win, idx) => {
                    const wallLengthFt =
                      win.wall === 'top' || win.wall === 'bottom'
                        ? selectedBlock.widthFt
                        : selectedBlock.depthFt;
                    const winWidthUnit = roundForUnit(fromFeet(win.widthFt, unit), unit);
                    const winHeightUnit = roundForUnit(fromFeet(win.heightFt, unit), unit);
                    const winSillUnit = roundForUnit(fromFeet(win.sillHeightFt, unit), unit);
                    const clampedW = Math.min(win.widthFt, Math.max(1, wallLengthFt));
                    const travelFt = Math.max(0, wallLengthFt - clampedW);
                    const winOffsetUnit = roundForUnit(fromFeet(travelFt * win.offsetRatio, unit), unit);

                    return (
                      <div
                        key={win.id || idx}
                        className="rounded-lg border border-sky-200/70 bg-[var(--bg-surface)] p-2.5 dark:border-sky-900/50 space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                            <input
                              type="checkbox"
                              checked={win.enabled}
                              onChange={(e) => updateWinAt(idx, { enabled: e.target.checked })}
                              className="h-3.5 w-3.5 rounded accent-sky-600"
                            />
                            <span>Window {idx + 1}</span>
                            <span className="text-[11px] font-normal text-sky-600 dark:text-sky-300">
                              ({win.wall} • {formatLength(win.widthFt, unit, false)}×{formatLength(win.heightFt, unit)})
                            </span>
                          </label>
                          <div className="flex items-center gap-1">
                            {win.enabled && (
                              <button
                                type="button"
                                onClick={() => updateWinAt(idx, { isOpen: !win.isOpen })}
                                className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold transition ${
                                  win.isOpen
                                    ? 'border-emerald-500 bg-emerald-600 text-white'
                                    : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-sky-400'
                                }`}
                                title="Open or close window in 2D & 3D (cuts open wall view when Open)"
                              >
                                {win.isOpen ? 'Open' : 'Closed'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => removeWinAt(idx)}
                              title="Remove window"
                              className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {win.enabled && (
                          <div className="space-y-2.5">
                            <div className="grid grid-cols-4 gap-1">
                              {(
                                [
                                  { id: 'top', label: 'Top' },
                                  { id: 'bottom', label: 'Bottom' },
                                  { id: 'left', label: 'Left' },
                                  { id: 'right', label: 'Right' },
                                ] as Array<{ id: DoorWall; label: string }>
                              ).map((w) => (
                                <button
                                  key={w.id}
                                  type="button"
                                  onClick={() => updateWinAt(idx, { wall: w.id })}
                                  className={`rounded-md border py-1 text-[11px] font-semibold transition ${
                                    win.wall === w.id
                                      ? 'border-sky-600 bg-sky-600 text-white'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-sky-400'
                                  }`}
                                >
                                  {w.label}
                                </button>
                              ))}
                            </div>

                            <div className="grid grid-cols-2 gap-1.5">
                              {(
                                [
                                  { id: 'single', label: 'Single Window' },
                                  { id: 'split', label: 'Split (Double)' },
                                  { id: 'sliding', label: 'Sliding' },
                                ] as Array<{ id: WindowType; label: string }>
                              ).map((wt) => (
                                <button
                                  key={wt.id}
                                  type="button"
                                  onClick={() =>
                                    updateWinAt(idx, {
                                      type: wt.id,
                                      ...(wt.id === 'split' && win.widthFt < 4.5 ? { widthFt: 6 } : {}),
                                      ...(wt.id === 'single' && win.widthFt > 5 ? { widthFt: 4 } : {}),
                                    })
                                  }
                                  className={`rounded-md border py-1 text-[11px] font-semibold transition ${
                                    win.type === wt.id
                                      ? 'border-sky-600 bg-sky-600 text-white'
                                      : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:border-sky-400'
                                  }`}
                                >
                                  {wt.label}
                                </button>
                              ))}
                            </div>

                            <div className="grid grid-cols-2 gap-1.5">
                              <div>
                                <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                                  Width ({unit})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.5"
                                  value={winWidthUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num <= 0) return;
                                    const ft = Math.max(1, Math.min(wallLengthFt, toFeet(num, unit)));
                                    updateWinAt(idx, { widthFt: Math.round(ft * 1000) / 1000 });
                                  }}
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                                />
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                                  Height ({unit})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0.5"
                                  value={winHeightUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num <= 0) return;
                                    const ft = Math.max(1, toFeet(num, unit));
                                    updateWinAt(idx, { heightFt: Math.round(ft * 1000) / 1000 });
                                  }}
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                                />
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                                  Sill Ht ({unit})
                                </label>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={winSillUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num < 0) return;
                                    const ft = Math.max(0, toFeet(num, unit));
                                    updateWinAt(idx, { sillHeightFt: Math.round(ft * 1000) / 1000 });
                                  }}
                                  title="Height from floor to bottom of window"
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)]"
                                />
                              </div>
                              <div>
                                <div className="mb-0.5 flex items-center justify-between gap-1">
                                  <label className="block text-[10px] text-[var(--text-muted)]">
                                    Offset ({unit})
                                  </label>
                                  {travelFt > 0.001 && (
                                    <button
                                      type="button"
                                      onClick={() => updateWinAt(idx, { offsetRatio: 0.5 })}
                                      className="text-[10px] font-medium text-sky-600 hover:underline dark:text-sky-400"
                                      title="Center window along wall"
                                    >
                                      Center
                                    </button>
                                  )}
                                </div>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  disabled={travelFt <= 0.001}
                                  value={winOffsetUnit}
                                  onChange={(e) => {
                                    const num = Number(e.target.value);
                                    if (!Number.isFinite(num) || num < 0 || travelFt <= 0.001) return;
                                    const targetFt = Math.max(0, Math.min(travelFt, toFeet(num, unit)));
                                    updateWinAt(idx, {
                                      offsetRatio: Math.max(0, Math.min(1, targetFt / travelFt)),
                                    });
                                  }}
                                  title={`Offset from start of wall (max ${roundForUnit(fromFeet(travelFt, unit), unit)} ${unit})`}
                                  className="input-field w-full rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-1.5 py-1 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">X Position ({unit})</label>
            <input
              type="number"
              step="any"
              disabled={isLocked}
              value={xInUnit}
              onChange={(e) => handlePosChange('xFt', e.target.value)}
              className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] disabled:opacity-55"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] text-[var(--text-muted)]">Y Position ({unit})</label>
            <input
              type="number"
              step="any"
              disabled={isLocked}
              value={yInUnit}
              onChange={(e) => handlePosChange('yFt', e.target.value)}
              className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] disabled:opacity-55"
            />
          </div>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
            Block Color {selectedBlock.type === 'custom' ? '(Custom)' : '(Optional)'}
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {['#e0f2fe', '#ede9fe', '#fef3c7', '#ccfbf1', '#ffe4e6', '#ffedd5', '#dcfce7', '#e2e8f0'].map((swatch) => (
              <button
                key={swatch}
                type="button"
                onClick={() => onUpdateBlock(selectedBlock.id, { color: swatch })}
                className={`h-6 w-6 rounded-md border transition ${
                  selectedBlock.color === swatch
                    ? 'scale-110 border-blue-600 ring-2 ring-blue-500/30'
                    : 'border-[var(--border-strong)] hover:scale-105'
                }`}
                style={{ backgroundColor: swatch }}
                title={`Set color ${swatch}`}
              />
            ))}
            {selectedBlock.color && (
              <button
                type="button"
                onClick={() => onUpdateBlock(selectedBlock.id, { color: undefined })}
                className="rounded-md border border-[var(--border-strong)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">Notes</label>
          <textarea
            rows={2}
            value={selectedBlock.notes || ''}
            onChange={(e) => onUpdateBlock(selectedBlock.id, { notes: e.target.value })}
            placeholder="Optional room notes (e.g. east window, wardrobe wall)"
            className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs text-[var(--text-primary)]"
          />
        </div>
      </div>
    </aside>
  );
};
