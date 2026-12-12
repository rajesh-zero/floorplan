import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Plus, X } from 'lucide-react';
import type { MeasurementUnit, RoomBlockType, StairVariant, WallThicknessIn } from '../types/floor';
import {
  BLOCK_TEMPLATES,
  STAIR_VARIANTS,
  WALL_THICKNESS_OPTIONS,
  getTemplateDefaultSizeFt,
  type BlockCreateOptions,
} from '../utils/blocks';
import { formatLength } from '../utils/units';
import { StaircaseMiniIcon } from './StaircaseSvg';

interface BlockPaletteProps {
  unit: MeasurementUnit;
  selectedStairVariant: StairVariant;
  selectedWallThickness: WallThicknessIn;
  onSelectStairVariant: (variant: StairVariant) => void;
  onSelectWallThickness: (thickness: WallThicknessIn) => void;
  onAddBlock: (type: RoomBlockType, options?: BlockCreateOptions) => void;
  onCloseDrawer?: () => void;
}

const CATEGORIES: Array<{ id: string; title: string; types: RoomBlockType[] }> = [
  {
    id: 'living',
    title: 'Living & Dining',
    types: ['hall', 'hall_dining', 'dining', 'double_height_hall'],
  },
  {
    id: 'private',
    title: 'Bedrooms & Study',
    types: ['bedroom', 'master_bedroom', 'study'],
  },
  {
    id: 'service',
    title: 'Kitchen & Baths',
    types: ['kitchen', 'bathroom', 'common_bathroom', 'washroom', 'utility'],
  },
  {
    id: 'circulation',
    title: 'Stairs & Passages',
    types: ['staircase', 'stair_closure', 'corridor'],
  },
  {
    id: 'outdoor',
    title: 'Outdoor, Garden & Walls',
    types: ['entry_veranda', 'garden', 'open_to_sky', 'boundary_wall', 'balcony', 'porch'],
  },
  {
    id: 'commercial_custom',
    title: 'Shops & Custom',
    types: ['indian_shop', 'custom'],
  },
  {
    id: 'vehicles',
    title: 'Vehicles & Parking (Realistic)',
    types: ['car_hatchback', 'car_sedan', 'car_suv', 'scooter', 'motorbike'],
  },
  {
    id: 'people',
    title: 'People & Scale (Adjustable)',
    types: ['people_family', 'person_male', 'person_female', 'person_child'],
  },
  {
    id: 'decor',
    title: 'Furniture, Kitchen & Plants',
    types: [
      'decor_bed',
      'decor_sofa',
      'decor_kitchen_single',
      'decor_kitchen_l',
      'decor_commode',
      'decor_buckets',
      'decor_tree',
      'decor_grass',
      'decor_plant',
      'decor_flowers',
    ],
  },
];

export const BlockPalette: React.FC<BlockPaletteProps> = ({
  unit,
  selectedStairVariant,
  selectedWallThickness,
  onSelectStairVariant,
  onSelectWallThickness,
  onAddBlock,
  onCloseDrawer,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(CATEGORIES[0].id);

  const toggleCategory = (id: string) => {
    setExpandedId((prev) => (prev === id ? null : id));
  };

  return (
    <aside className="blueprint-scroll flex h-full w-full flex-col overflow-y-auto border-r border-[var(--border-strong)] bg-slate-100/85 dark:bg-slate-900/90 lg:w-72 lg:shrink-0">
      <div className="border-b border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
            Room Blocks
          </h2>
          <div className="flex items-center gap-1.5">
            <span className="rounded-md bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {CATEGORIES.length} groups
            </span>
            {onCloseDrawer && (
              <button
                type="button"
                onClick={onCloseDrawer}
                className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] lg:hidden"
                aria-label="Close blocks drawer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
        <p className="mt-0.5 text-[11px] text-[var(--text-secondary)]">
          Click or drag any block onto the canvas. Blocks snap edge-to-edge.
        </p>
      </div>

      <div className="space-y-2 p-2.5">
        {CATEGORIES.map((cat) => {
          const isExpanded = expandedId === cat.id;
          return (
            <div
              key={cat.id}
              className={`overflow-hidden rounded-xl border transition ${
                isExpanded
                  ? 'border-blue-500/60 bg-[var(--bg-surface)] shadow-md dark:border-blue-400/50'
                  : 'border-slate-300/80 bg-[var(--bg-surface)] hover:border-slate-400 dark:border-slate-700/80 dark:hover:border-slate-600'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleCategory(cat.id)}
                aria-expanded={isExpanded}
                className={`flex w-full items-center justify-between px-3 py-2.5 text-left transition ${
                  isExpanded
                    ? 'border-b border-blue-200/70 bg-blue-50/90 text-blue-950 dark:border-blue-900/60 dark:bg-blue-950/50 dark:text-blue-100'
                    : 'text-[var(--text-primary)] hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isExpanded ? (
                    <ChevronDown className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                  )}
                  <span className="text-[11px] font-bold uppercase tracking-wide">
                    {cat.title}
                  </span>
                </div>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    isExpanded
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                  }`}
                >
                  {cat.types.length}
                </span>
              </button>

              {isExpanded && (
                <div className="space-y-1.5 bg-slate-50/70 p-2 dark:bg-slate-900/50">
              {cat.types.map((type) => {
                const tpl = BLOCK_TEMPLATES.find((t) => t.type === type)!;
                const isStair = type === 'staircase';
                const isWall = type === 'boundary_wall';
                const { widthFt: defW, depthFt: defD } = getTemplateDefaultSizeFt(type, {
                  stairVariant: selectedStairVariant,
                  wallThicknessIn: selectedWallThickness,
                });

                return (
                  <div
                    key={type}
                    className="group rounded-xl border border-slate-200/90 bg-[var(--bg-surface)] p-2 shadow-2xs transition hover:border-blue-500 hover:shadow-sm dark:border-slate-700 dark:hover:border-blue-400"
                  >
                    <div
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-floorcraft-block',
                          JSON.stringify({
                            type,
                            stairVariant: selectedStairVariant,
                            wallThicknessIn: selectedWallThickness,
                          })
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() =>
                        onAddBlock(type, {
                          stairVariant: selectedStairVariant,
                          wallThicknessIn: selectedWallThickness,
                        })
                      }
                      className="flex cursor-pointer items-center justify-between gap-2"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-7 w-2.5 shrink-0 rounded-full shadow-2xs"
                          style={{ backgroundColor: tpl.badgeColor }}
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                            {tpl.label}
                          </div>
                          <div className="text-[11px] font-medium text-[var(--text-secondary)]">
                            {isWall
                              ? `${formatLength(defW, unit)} × ${selectedWallThickness} in`
                              : `${formatLength(defW, unit)} × ${formatLength(defD, unit)}`}
                          </div>
                        </div>
                      </div>
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-100 text-slate-700 transition group-hover:border-blue-600 group-hover:bg-blue-600 group-hover:text-white dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200">
                        <Plus className="h-3.5 w-3.5" />
                      </span>
                    </div>

                    {isWall && (
                      <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                        <div className="mb-1 text-[10px] font-medium text-[var(--text-muted)]">
                          Wall Thickness
                        </div>
                        <div className="grid grid-cols-2 gap-1">
                          {WALL_THICKNESS_OPTIONS.map((opt) => (
                            <button
                              key={opt.inches}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectWallThickness(opt.inches);
                              }}
                              className={`rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                selectedWallThickness === opt.inches
                                  ? 'border-slate-700 bg-slate-800 text-white dark:border-slate-300 dark:bg-slate-200 dark:text-slate-900'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-slate-500'
                              }`}
                            >
                              {opt.shortLabel}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {isStair && (
                      <div className="mt-2 border-t border-[var(--border-subtle)] pt-2">
                        <div className="mb-1 text-[10px] font-medium text-[var(--text-muted)]">
                          Stair Style
                        </div>
                        <div className="grid grid-cols-3 gap-1">
                          {STAIR_VARIANTS.map((variant) => (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectStairVariant(variant.id);
                              }}
                              title={variant.description}
                              className={`flex flex-col items-center rounded-lg border px-1 py-1.5 text-[10px] font-medium transition ${
                                selectedStairVariant === variant.id
                                  ? 'border-orange-500 bg-orange-500/10 text-orange-600 dark:text-orange-400'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-orange-400'
                              }`}
                            >
                              <StaircaseMiniIcon variant={variant.id} className="mb-0.5 h-5 w-5" />
                              <span className="truncate">{variant.shortLabel}</span>
                            </button>
                          ))}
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
        })}
      </div>
    </aside>
  );
};
