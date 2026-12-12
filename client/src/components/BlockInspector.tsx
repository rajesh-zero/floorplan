import React, { useState } from 'react';
import { ArrowLeftRight, Copy, DoorOpen, Layers, Lock, PanelTop, Plus, RotateCw, Trash2, Unlock, X } from 'lucide-react';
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
} from '../types/floor';
import {
  BLOCK_TEMPLATES,
  DEFAULT_DOOR_CONFIG,
  DEFAULT_WINDOW_CONFIG,
  STAIR_VARIANTS,
  TEMPLATE_BY_TYPE,
  WALL_THICKNESS_OPTIONS,
  getBlockWindows,
  isNonAreaOverlayBlock,
  supportsDoor,
} from '../utils/blocks';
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
  onOpenPlotSettings,
  onCloseDrawer,
}) => {
  const [floorTransferMode, setFloorTransferMode] = useState<'move' | 'copy'>('move');
  const defaultFloorHeightFt = floorHeightsFt[activeFloor] || 10;
  const floorBlocks = blocks.filter((b) => b.floor === activeFloor);
  const totalSqFtAllFloors = blocks
    .filter((b) => !isNonAreaOverlayBlock(b.type))
    .reduce((sum, b) => sum + b.widthFt * b.depthFt, 0);
  const floorSqFt = floorBlocks
    .filter((b) => !isNonAreaOverlayBlock(b.type))
    .reduce((sum, b) => sum + b.widthFt * b.depthFt, 0);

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
                        {formatArea(b.widthFt * b.depthFt, unit)}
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
    const nextFt = Math.max(minVal, toFeet(num, unit));
    onUpdateBlock(selectedBlock.id, { [field]: Math.round(nextFt * 1000) / 1000 });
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
                {formatArea(selectedBlock.widthFt * selectedBlock.depthFt, unit)}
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
                onUpdateBlock(selectedBlock.id, {
                  widthFt: selectedBlock.depthFt,
                  depthFt: selectedBlock.widthFt,
                  rotation: (((selectedBlock.rotation || 0) + 90) % 360) as 0 | 90 | 180 | 270,
                })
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

        {/* Boundary Wall Thickness & Orientation */}
        {selectedBlock.type === 'boundary_wall' && (
          <div className="rounded-xl border border-slate-300/80 bg-slate-100/70 p-3 dark:border-slate-700 dark:bg-slate-800/40 space-y-2.5">
            <div className="text-xs font-semibold text-[var(--text-primary)]">
              Boundary Wall Thickness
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

        {/* Door Configuration for Room Blocks */}
        {supportsDoor(selectedBlock.type) && (() => {
          const door: BlockDoorConfig = selectedBlock.door || {
            ...DEFAULT_DOOR_CONFIG,
            enabled: false,
          };
          const wallLengthFt =
            door.wall === 'top' || door.wall === 'bottom'
              ? selectedBlock.widthFt
              : selectedBlock.depthFt;
          const updateDoor = (patch: Partial<BlockDoorConfig>) => {
            onUpdateBlock(selectedBlock.id, {
              door: { ...door, ...patch },
            });
          };
          const doorWidthUnit = roundForUnit(fromFeet(door.widthFt, unit), unit);
          const doorHeightUnit = roundForUnit(fromFeet(door.heightFt, unit), unit);
          const maxDoorW = Math.max(1, wallLengthFt);
          const clampedW = Math.min(door.widthFt, maxDoorW);
          const travelFt = Math.max(0, wallLengthFt - clampedW);
          const offsetFromStartFt = travelFt * door.offsetRatio;

          return (
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3 dark:border-indigo-900/50 dark:bg-indigo-950/20 space-y-3">
              <div className="flex items-center justify-between">
                <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={door.enabled}
                    onChange={(e) => updateDoor({ enabled: e.target.checked })}
                    className="h-3.5 w-3.5 rounded accent-indigo-600"
                  />
                  <DoorOpen className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                  <span>Has Door</span>
                </label>
                {door.enabled && (
                  <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
                    {door.type === 'split' ? 'Split' : 'Single'} • {formatLength(door.widthFt, unit, false)}×{formatLength(door.heightFt, unit)}
                  </span>
                )}
              </div>

              {door.enabled && (
                <div className="space-y-3 pt-0.5">
                  <div>
                    <div className="mb-1 text-[11px] text-[var(--text-muted)]">Wall</div>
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
                          onClick={() => updateDoor({ wall: w.id })}
                          className={`rounded-lg border py-1 text-[11px] font-semibold transition ${
                            door.wall === w.id
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-indigo-400'
                          }`}
                        >
                          {w.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 text-[11px] text-[var(--text-muted)]">Door Type</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'single', label: 'Single Door' },
                          { id: 'split', label: 'Split (Double)' },
                        ] as Array<{ id: DoorType; label: string }>
                      ).map((dt) => (
                        <button
                          key={dt.id}
                          type="button"
                          onClick={() =>
                            updateDoor({
                              type: dt.id,
                              ...(dt.id === 'split' && door.widthFt < 4 ? { widthFt: 5 } : {}),
                              ...(dt.id === 'single' && door.widthFt > 4.5 ? { widthFt: 3 } : {}),
                            })
                          }
                          className={`rounded-lg border py-1 text-xs font-semibold transition ${
                            door.type === dt.id
                              ? 'border-indigo-600 bg-indigo-600 text-white'
                              : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-indigo-400'
                          }`}
                        >
                          {dt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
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
                          updateDoor({ widthFt: Math.round(ft * 1000) / 1000 });
                        }}
                        className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)]"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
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
                          updateDoor({ heightFt: Math.round(ft * 1000) / 1000 });
                        }}
                        className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)]"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="text-[var(--text-muted)]">Position on Wall</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {Math.abs(door.offsetRatio - 0.5) < 0.02
                          ? 'Center'
                          : `${formatLength(offsetFromStartFt, unit)} offset`}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={Math.round(door.offsetRatio * 100)}
                      onChange={(e) => updateDoor({ offsetRatio: Number(e.target.value) / 100 })}
                      className="w-full accent-indigo-600"
                    />
                  </div>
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
                    const offsetFromStartFt = travelFt * win.offsetRatio;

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
                          <button
                            type="button"
                            onClick={() => removeWinAt(idx)}
                            title="Remove window"
                            className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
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
                                ] as Array<{ id: DoorType; label: string }>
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

                            <div className="grid grid-cols-3 gap-1.5">
                              <div>
                                <label className="mb-0.5 block text-[10px] text-[var(--text-muted)]">
                                  Width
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
                                  Height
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
                                  Sill Ht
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
                            </div>

                            <div>
                              <div className="mb-0.5 flex items-center justify-between text-[10px]">
                                <span className="text-[var(--text-muted)]">Position on Wall</span>
                                <span className="font-semibold text-[var(--text-primary)]">
                                  {Math.abs(win.offsetRatio - 0.5) < 0.02
                                    ? 'Center'
                                    : `${formatLength(offsetFromStartFt, unit)} offset`}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={0}
                                max={100}
                                step={1}
                                value={Math.round(win.offsetRatio * 100)}
                                onChange={(e) => updateWinAt(idx, { offsetRatio: Number(e.target.value) / 100 })}
                                className="w-full accent-sky-600"
                              />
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
