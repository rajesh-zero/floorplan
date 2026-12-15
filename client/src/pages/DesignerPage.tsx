import { mountTV } from '../utils/tvMount';
import { isBedroom, isFixture, migrateFixtures, placeFixture, updateWithFixtures } from '../utils/fixtures';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  FolderOpen,
  Layers,
  LayoutGrid,
  Magnet,
  Menu,
  Monitor,
  Moon,
  Redo2,
  Ruler,
  Save,
  Settings2,
  SlidersHorizontal,
  Square,
  Sun,
  Undo2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { AuthModal } from '../components/AuthModal';
import { BlockInspector } from '../components/BlockInspector';
import { BlockPalette } from '../components/BlockPalette';
import { Floor3DView } from '../components/Floor3DView';
import { FloorCanvas } from '../components/FloorCanvas';
import { ProjectSetupModal } from '../components/ProjectSetupModal';
import { SavedPlansModal } from '../components/SavedPlansModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type {
  DesignMode,
  FloorBlock,
  FloorPlanData,
  FloorPlanRecord,
  MeasurementUnit,
  PlotConfig,
  RoomBlockType,
  StairVariant,
  ThemePreference,
  WallThicknessIn,
} from '../types/floor';
import { getBlockWindows, slidingWindowTarget, createBlockFromTemplate, isNonAreaOverlayBlock, type BlockCreateOptions } from '../utils/blocks';
import { exportCanvasPng, exportCanvasSvg, exportPlanJson, exportScheduleCsv } from '../utils/export';
import {
  getBlockAreaSqFt,
  mergeBlocksIntoOne,
  scalePartsForResize,
  splitMergedBlock,
} from '../utils/mergeGeometry';
import { findNextBlockPosition, snapBlockPosition } from '../utils/snapping';
import { areaFromSqFt, formatLength, fromFeet, getDefaultGridStepFt, getUnitSnapPresets } from '../utils/units';

const INITIAL_DATA: FloorPlanData = {
  version: 1,
  floors: [1],
  activeFloor: 1,
  plot: {
    widthFt: 40,
    depthFt: 60,
    roadFacing: 'south',
    setbackFrontFt: 0,
    setbackBackFt: 0,
    setbackLeftFt: 0,
    setbackRightFt: 0,
  },
  blocks: [],
  snapToGrid: true,
  snapToBlocks: true,
  preventOverlap: true,
  gridStepFt: 1,
};

function PanelToggle({ side, collapsed, onToggle }: {
  side: 'left' | 'right';
  collapsed: boolean;
  onToggle: () => void;
}) {
  const left = side === 'left';
  const Icon = left !== collapsed ? ChevronLeft : ChevronRight;
  const label = `${collapsed ? 'Show' : 'Hide'} ${left ? 'block palette' : 'inspector'}`;
  return (
    <div className="relative z-30 hidden w-0 shrink-0 lg:block">
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={!collapsed}
        onClick={onToggle}
        className={`absolute top-1/2 flex h-12 w-6 -translate-y-1/2 items-center justify-center border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] shadow-sm hover:text-[var(--accent-primary)] ${left ? 'left-0 rounded-r-lg' : 'right-0 rounded-l-lg'}`}
      >
        <Icon size={16} />
      </button>
    </div>
  );
}

export const DesignerPage: React.FC = () => {
  const { user } = useAuth();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [planId, setPlanId] = useState<number | null>(null);
  const [title, setTitle] = useState<string>('Untitled Floor Plan');
  const [designMode, setDesignMode] = useState<DesignMode>('plot');
  const [unit, setUnit] = useState<MeasurementUnit>('ft');
  const [planData, setPlanData] = useState<FloorPlanData>(INITIAL_DATA);
  const [historyPast, setHistoryPast] = useState<FloorPlanData[]>([]);
  const [historyFuture, setHistoryFuture] = useState<FloorPlanData[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedStairVariant, setSelectedStairVariant] = useState<StairVariant>('single');
  const [selectedWallThickness, setSelectedWallThickness] = useState<WallThicknessIn>(5);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [isPlayMode, setIsPlayMode] = useState<boolean>(false);

  const [setupOpen, setSetupOpen] = useState<boolean>(true);
  const [hasInitialized, setHasInitialized] = useState<boolean>(false);
  const [authOpen, setAuthOpen] = useState<boolean>(false);
  const [savedOpen, setSavedOpen] = useState<boolean>(false);
  const [menuOpen, setMenuOpen] = useState<boolean>(false);
  const [paletteHidden, setPaletteHidden] = useState(false);
  const [inspectorHidden, setInspectorHidden] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'palette' | 'inspector'>('none');
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [pendingDeleteFloor, setPendingDeleteFloor] = useState<number | null>(null);
  const [autoSave, setAutoSave] = useState<boolean>(() => {
    try {
      return localStorage.getItem('fd_autosave') === 'true';
    } catch {
      return false;
    }
  });
  const [dirtyVersion, setDirtyVersion] = useState<number>(0);
  const savedVersionRef = useRef<number>(0);
  const saveInFlightRef = useRef<boolean>(false);

  const markDirty = useCallback(() => {
    setDirtyVersion((v) => v + 1);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2800);
  }, []);

  const handlePlayModeChange = useCallback((playing: boolean) => {
    setIsPlayMode(playing);
    if (playing) {
      setMobilePanel('none');
      setMenuOpen(false);
    }
  }, []);

  const isFullScreenPlay = viewMode === '3d' && isPlayMode;

  const commitPlanChange = useCallback((updater: (prev: FloorPlanData) => FloorPlanData) => {
    setPlanData((prev) => {
      const next = updater(prev);
      setHistoryPast((past) => [...past.slice(-39), prev]);
      setHistoryFuture([]);
      return next;
    });
    markDirty();
  }, [markDirty]);

  const handleUndo = useCallback(() => {
    setHistoryPast((past) => {
      if (past.length === 0) return past;
      const previous = past[past.length - 1];
      setPlanData((cur) => {
        setHistoryFuture((fut) => [cur, ...fut]);
        return previous;
      });
      markDirty();
      return past.slice(0, -1);
    });
  }, [markDirty]);

  const handleRedo = useCallback(() => {
    setHistoryFuture((fut) => {
      if (fut.length === 0) return fut;
      const next = fut[0];
      setPlanData((cur) => {
        setHistoryPast((past) => [...past, cur]);
        return next;
      });
      markDirty();
      return fut.slice(1);
    });
  }, [markDirty]);

  const activeFloorBlocks = planData.blocks.filter((b) => b.floor === planData.activeFloor);

  const addSlidingWindow = useCallback((point?: { x: number; z: number }) => {
    const target = slidingWindowTarget(activeFloorBlocks, selectedId, point);
    if (!target) {
      showToast('Select an unlocked rectangular room or drop on a free section of its wall.');
      return;
    }
    const { block, window } = target;
    commitPlanChange(prev => ({
      ...prev, blocks: prev.blocks.map(b => b.id === block.id
        ? { ...b, window: undefined, windows: [...getBlockWindows(b), window] } : b),
    }));
    setSelectedId(block.id);
    showToast('Sliding window added. Edit it under Windows in the room inspector.');
  }, [activeFloorBlocks, selectedId, commitPlanChange, showToast]);

  const addFixture = useCallback((block: FloorBlock, drop: boolean) => {
    const selected = activeFloorBlocks.find(b => b.id === selectedId);
    const center = drop ? block : selected;
    const room = center && activeFloorBlocks.find(r => isBedroom(r) &&
      center.xFt+center.widthFt/2 >= r.xFt && center.xFt+center.widthFt/2 <= r.xFt+r.widthFt &&
      center.yFt+center.depthFt/2 >= r.yFt && center.yFt+center.depthFt/2 <= r.yFt+r.depthFt);
    if (!room && !drop) return false;
    const candidate = room && !drop ? { ...block, yFt: room.yFt,
      xFt: room.xFt + (block.type === 'wardrobe' ? 0 : room.widthFt-block.widthFt) } : block;
    const placed = placeFixture(candidate, activeFloorBlocks, room);
    if (!placed) showToast('Make more space in the bedroom before adding this block.');
    else {
      if (room && placed.yFt + placed.depthFt >= room.yFt + room.depthFt - 0.01) placed.rotation = 180;
      commitPlanChange(prev => ({ ...prev, blocks: [...prev.blocks, placed] }));
      setSelectedId(placed.id);
    }
    return true;
  }, [activeFloorBlocks, selectedId, showToast, commitPlanChange]);

  const handleAddBlock = useCallback(
    (type: RoomBlockType, options?: BlockCreateOptions) => {
      if (type === 'sliding_window') return addSlidingWindow();
      const temp = createBlockFromTemplate(type, planData.blocks, planData.activeFloor, 0, 0, {
        stairVariant: options?.stairVariant || selectedStairVariant,
        wallThicknessIn: options?.wallThicknessIn || selectedWallThickness,
      });
      if (isFixture(type) && addFixture(temp, false)) return;
      const pos = findNextBlockPosition({
        widthFt: temp.widthFt,
        depthFt: temp.depthFt,
        peers: activeFloorBlocks,
        plot: designMode === 'plot' ? planData.plot : null,
        gridStepFt: planData.gridStepFt,
      });
      const candidate = { ...temp, xFt: pos.xFt, yFt: pos.yFt };
      const block = type === 'decor_tv' && selectedId ? mountTV(candidate,activeFloorBlocks,selectedId) : candidate;
      commitPlanChange((prev) => ({
        ...prev,
        blocks: [...prev.blocks, block],
      }));
      setSelectedId(block.id);
    },
    [
      activeFloorBlocks,
      addFixture,
      selectedId,
      addSlidingWindow,
      commitPlanChange,
      designMode,
      planData.activeFloor,
      planData.blocks,
      planData.gridStepFt,
      planData.plot,
      selectedStairVariant,
      selectedWallThickness,
    ]
  );

  const handleDropNewBlock = useCallback(
    (type: RoomBlockType, xFt: number, yFt: number, options?: BlockCreateOptions) => {
      if (type === 'sliding_window') return addSlidingWindow({ x: xFt, z: yFt });
      const dropped = createBlockFromTemplate(type, planData.blocks, planData.activeFloor, xFt, yFt, {
        stairVariant: options?.stairVariant || selectedStairVariant,
        wallThicknessIn: options?.wallThicknessIn || selectedWallThickness,
      });
      const block = type === 'decor_tv' ? mountTV(dropped,planData.blocks) : dropped;
      if (isFixture(type) && addFixture(block, true)) return;
      commitPlanChange((prev) => ({
        ...prev,
        blocks: [...prev.blocks, block],
      }));
      setSelectedId(block.id);
    },
    [addFixture, addSlidingWindow, commitPlanChange, planData.activeFloor, planData.blocks, selectedStairVariant, selectedWallThickness]
  );

  const dragStartSnapshot = useRef<FloorPlanData | null>(null);

  const handleMoveBlock = useCallback(
    (id: string, xFt: number, yFt: number, commit = false) => {
      if (!commit) {
        setPlanData((prev) => {
          if (!dragStartSnapshot.current) dragStartSnapshot.current = prev;
          return {
            ...prev,
            blocks: updateWithFixtures(prev.blocks, id, { xFt, yFt }),
          };
        });
      } else {
        const snap = dragStartSnapshot.current;
        dragStartSnapshot.current = null;
        if (snap) {
          setHistoryPast((past) => [...past.slice(-39), snap]);
          setHistoryFuture([]);
          markDirty();
        }
      }
    },
    [markDirty]
  );

  const handleResizeBlock = useCallback(
    (
      id: string,
      next: { xFt: number; yFt: number; widthFt: number; depthFt: number },
      commit = false
    ) => {
      if (!commit) {
        setPlanData((prev) => {
          if (!dragStartSnapshot.current) dragStartSnapshot.current = prev;
          const b = prev.blocks.find(b => b.id === id);
          if (!b) return prev;
          const parts = scalePartsForResize(b.parts, b.widthFt, b.depthFt, next.widthFt, next.depthFt);
          return {
            ...prev,
            blocks: updateWithFixtures(prev.blocks, id, { ...next, ...(parts ? { parts } : {}) }),
          };
        });
      } else {
        const snap = dragStartSnapshot.current;
        dragStartSnapshot.current = null;
        if (snap) {
          setHistoryPast((past) => [...past.slice(-39), snap]);
          setHistoryFuture([]);
          markDirty();
        }
      }
    },
    [markDirty]
  );

  const handleUpdateBlock = useCallback(
    (id: string, patch: Partial<FloorBlock>) => {
      commitPlanChange((prev) => ({
        ...prev,
        blocks: updateWithFixtures(prev.blocks, id, patch),
      }));
    },
    [commitPlanChange]
  );

  const handleDuplicateBlock = useCallback(
    (id: string) => {
      const target = planData.blocks.find((b) => b.id === id);
      if (!target) return;
      const pos = findNextBlockPosition({
        widthFt: target.widthFt,
        depthFt: target.depthFt,
        peers: activeFloorBlocks,
        plot: designMode === 'plot' ? planData.plot : null,
        gridStepFt: planData.gridStepFt,
      });
      const copy: FloorBlock = {
        ...target,
        id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        mountWallId: undefined,
        label: `${target.label} Copy`,
        locked: false,
        xFt: pos.xFt,
        yFt: pos.yFt,
      };
      commitPlanChange((prev) => ({
        ...prev,
        blocks: [...prev.blocks, copy],
      }));
      setSelectedId(copy.id);
    },
    [activeFloorBlocks, commitPlanChange, designMode, planData.blocks, planData.gridStepFt, planData.plot]
  );

  const handleDeleteBlock = useCallback(
    (id: string) => {
      const target = planData.blocks.find((b) => b.id === id);
      if (target?.locked) {
        showToast('Block is locked — unlock it first');
        return;
      }
      commitPlanChange((prev) => ({
        ...prev,
        blocks: prev.blocks.filter(b => b.id !== id).map(b =>
          b.mountWallId === id ? { ...b, mountWallId: undefined } : b),
      }));
      setSelectedId((cur) => (cur === id ? null : cur));
    },
    [commitPlanChange, planData.blocks, showToast]
  );

  const handleToggleLockAllFloor = useCallback(
    (locked: boolean) => {
      commitPlanChange((prev) => ({
        ...prev,
        blocks: prev.blocks.map((b) => (b.floor === prev.activeFloor ? { ...b, locked } : b)),
      }));
      showToast(locked ? `Locked all blocks on Floor ${planData.activeFloor}` : `Unlocked all blocks on Floor ${planData.activeFloor}`);
    },
    [commitPlanChange, planData.activeFloor, showToast]
  );

  const handleMergeBlocks = useCallback(
    (primaryId: string, otherIds: string[]) => {
      const primary = planData.blocks.find((b) => b.id === primaryId);
      const others = planData.blocks.filter((b) => otherIds.includes(b.id));
      if (!primary || others.length === 0) return;

      const merged = mergeBlocksIntoOne(primary, others);
      const removeIds = new Set(otherIds);
      commitPlanChange((prev) => ({
        ...prev,
        blocks: prev.blocks
          .filter((b) => !removeIds.has(b.id))
          .map((b) => (b.id === primaryId ? merged : b)),
      }));
      setSelectedId(merged.id);
      showToast(`Merged ${others.length + 1} ${merged.label} blocks`);
    },
    [commitPlanChange, planData.blocks, showToast]
  );

  const handleSplitBlock = useCallback(
    (blockId: string) => {
      const target = planData.blocks.find((b) => b.id === blockId);
      if (!target || !target.parts || target.parts.length <= 1) return;
      const pieces = splitMergedBlock(
        target,
        () => `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
      );
      commitPlanChange((prev) => ({
        ...prev,
        blocks: prev.blocks.flatMap((b) => (b.id === blockId ? pieces : [b])),
      }));
      showToast(`Split into ${pieces.length} separate blocks`);
    },
    [commitPlanChange, planData.blocks, showToast]
  );

  const handleUpdateFloorHeight = useCallback(
    (floor: number, heightFt: number) => {
      commitPlanChange((prev) => ({
        ...prev,
        floorHeightsFt: {
          ...(prev.floorHeightsFt || {}),
          [floor]: heightFt,
        },
      }));
    },
    [commitPlanChange]
  );

  const handleSendBlockToFloor = useCallback(
    (id: string, targetFloor: number, mode: 'move' | 'copy') => {
      const target = planData.blocks.find((b) => b.id === id);
      if (!target) return;
      if (mode === 'move' && target.floor === targetFloor) return;

      commitPlanChange((prev) => {
        const nextFloors = prev.floors.includes(targetFloor)
          ? prev.floors
          : [...prev.floors, targetFloor].sort((a, b) => a - b);

        if (mode === 'move') {
          return {
            ...prev,
            floors: nextFloors,
            blocks: prev.blocks.map((b) => (b.id === id ? { ...b, floor: targetFloor } : b)),
          };
        }

        const copy: FloorBlock = {
          ...target,
          id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          floor: targetFloor,
          locked: false,
        };
        return {
          ...prev,
          floors: nextFloors,
          blocks: [...prev.blocks, copy],
        };
      });

      if (mode === 'move' && targetFloor !== planData.activeFloor) {
        setSelectedId(null);
      }
      showToast(
        `${mode === 'move' ? 'Moved' : 'Copied'} "${target.label}" to Floor ${targetFloor}`
      );
    },
    [commitPlanChange, planData.activeFloor, planData.blocks, showToast]
  );

  const performSave = useCallback(
    async (silent = false) => {
      if (!user) {
        if (!silent) {
          setAuthOpen(true);
          showToast('Sign in to save floor plans to your account');
        }
        return;
      }
      if (saveInFlightRef.current) return;

      const targetVersion = dirtyVersion;
      saveInFlightRef.current = true;
      setSaving(true);
      try {
        const totalSqFt = planData.blocks
          .filter((b) => !isNonAreaOverlayBlock(b.type))
          .reduce((sum, b) => sum + getBlockAreaSqFt(b), 0);
        const payload = {
          title: title.trim() || 'Untitled Floor Plan',
          designMode,
          unit,
          plotWidth:
            designMode === 'plot' && planData.plot
              ? Number(fromFeet(planData.plot.widthFt, unit).toFixed(2))
              : null,
          plotDepth:
            designMode === 'plot' && planData.plot
              ? Number(fromFeet(planData.plot.depthFt, unit).toFixed(2))
              : null,
          builtArea: Number(areaFromSqFt(totalSqFt, unit).toFixed(2)),
          planData,
        };

        if (planId) {
          const res = await api.updatePlan(planId, payload);
          setPlanId(res.plan.id);
        } else {
          const res = await api.createPlan(payload);
          setPlanId(res.plan.id);
        }
        savedVersionRef.current = Math.max(savedVersionRef.current, targetVersion);
        if (!silent) {
          showToast('Floor plan saved');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Save failed');
      } finally {
        saveInFlightRef.current = false;
        setSaving(false);
      }
    },
    [designMode, dirtyVersion, planData, planId, showToast, title, unit, user]
  );

  const handleSave = useCallback(() => performSave(false), [performSave]);

  const dirtyVersionRef = dirtyVersion;
  const prevUserRef = useRef(user);

  useEffect(() => {
    const prevUser = prevUserRef.current;
    prevUserRef.current = user;
    if (prevUser && !user) {
      setPlanId(null);
      setTitle('Untitled Floor Plan');
      setDesignMode('plot');
      setUnit('ft');
      setPlanData(INITIAL_DATA);
      setHistoryPast([]);
      setHistoryFuture([]);
      setSelectedId(null);
      setPendingDeleteFloor(null);
      setDirtyVersion(0);
      savedVersionRef.current = 0;
      setViewMode('2d');
      setHasInitialized(false);
      setSavedOpen(false);
      setMenuOpen(false);
      setSetupOpen(true);
      showToast('Signed out — opened plan closed');
    }
  }, [showToast, user]);

  useEffect(() => {
    if (!autoSave || !user || !hasInitialized || saving) return;
    if (dirtyVersionRef <= savedVersionRef.current) return;

    const timer = window.setTimeout(() => {
      void performSave(true);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [autoSave, dirtyVersionRef, hasInitialized, performSave, saving, user]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void handleSave();
        return;
      }

      if (inInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd' && selectedId) {
        e.preventDefault();
        handleDuplicateBlock(selectedId);
        return;
      }

      if (e.key.toLowerCase() === 'l' && selectedId) {
        e.preventDefault();
        const blk = planData.blocks.find((b) => b.id === selectedId);
        if (blk) {
          handleUpdateBlock(blk.id, { locked: !blk.locked });
          showToast(blk.locked ? `Unlocked "${blk.label}"` : `Locked "${blk.label}"`);
        }
        return;
      }

      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        e.preventDefault();
        handleDeleteBlock(selectedId);
        return;
      }

      if (selectedId && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        const blk = planData.blocks.find((b) => b.id === selectedId);
        if (!blk) return;
        if (blk.locked) {
          showToast('Block is locked — press L or click Unlock to move');
          return;
        }
        const step = e.shiftKey ? 0.25 : planData.gridStepFt;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        const snapped = snapBlockPosition({
          candidateX: blk.xFt + dx,
          candidateY: blk.yFt + dy,
          widthFt: blk.widthFt,
          depthFt: blk.depthFt,
          movingId: blk.id,
          peers: activeFloorBlocks,
          plot: designMode === 'plot' ? planData.plot : null,
          snapToBlocks: false,
          snapToGrid: false,
          preventOverlap: false,
          gridStepFt: planData.gridStepFt,
          snapThresholdFt: 0,
        });
        handleUpdateBlock(blk.id, { xFt: snapped.xFt, yFt: snapped.yFt });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeFloorBlocks,
    designMode,
    handleDeleteBlock,
    handleDuplicateBlock,
    handleRedo,
    handleSave,
    handleUndo,
    handleUpdateBlock,
    planData.blocks,
    planData.gridStepFt,
    planData.plot,
    selectedId,
    showToast,
  ]);

  const handleLoadPlan = (record: FloorPlanRecord) => {
    setPlanId(record.id);
    setTitle(record.title);
    setDesignMode(record.designMode);
    setUnit(record.unit);
    setPlanData(migrateFixtures(record.planData));
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedId(null);
    setDirtyVersion(0);
    savedVersionRef.current = 0;
    setHasInitialized(true);
    setSetupOpen(false);
    showToast(`Loaded "${record.title}"`);
  };

  const handleSetupConfirm = (cfg: {
    title: string;
    designMode: DesignMode;
    unit: MeasurementUnit;
    plot: PlotConfig | null;
  }) => {
    setTitle(cfg.title);
    setDesignMode(cfg.designMode);
    setUnit(cfg.unit);
    setPlanData((prev) => ({
      ...prev,
      plot: cfg.plot,
      gridStepFt: getDefaultGridStepFt(cfg.unit),
    }));
    setHasInitialized(true);
    setSetupOpen(false);
    markDirty();
  };

  const handleNewBlankPlan = () => {
    setPlanId(null);
    setTitle('New Floor Plan');
    setPlanData({
      ...INITIAL_DATA,
      gridStepFt: getDefaultGridStepFt(unit),
    });
    setHistoryPast([]);
    setHistoryFuture([]);
    setSelectedId(null);
    setDirtyVersion(0);
    savedVersionRef.current = 0;
    setSetupOpen(true);
  };

  const handleUnitSwitch = (nextUnit: MeasurementUnit) => {
    setUnit(nextUnit);
    setPlanData((prev) => ({
      ...prev,
      gridStepFt: getDefaultGridStepFt(nextUnit),
    }));
    markDirty();
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        if (parsed?.planData && Array.isArray(parsed.planData.blocks)) {
          setPlanId(null);
          setTitle(parsed.title || 'Imported Floor Plan');
          setDesignMode(parsed.designMode === 'floorplan' ? 'floorplan' : 'plot');
          setUnit(parsed.unit === 'in' || parsed.unit === 'm' ? parsed.unit : 'ft');
          setPlanData(migrateFixtures(parsed.planData));
          setHistoryPast([]);
          setHistoryFuture([]);
          setSelectedId(null);
          setHasInitialized(true);
          setSetupOpen(false);
          markDirty();
          showToast('Floor plan imported');
        } else {
          showToast('Invalid floor plan JSON file');
        }
      } catch {
        showToast('Could not read JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [menuOpen]);

  const selectedBlock = planData.blocks.find((b) => b.id === selectedId) || null;
  const snapPresets = getUnitSnapPresets(unit);

  const plotAndUnitControls = (
    <>
      <button
        type="button"
        onClick={() => setSetupOpen(true)}
        className="flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-blue-500 hover:text-blue-600"
        title="Configure Plot or Floorplan Mode"
      >
        <Settings2 className="h-3.5 w-3.5" />
        <span>
          {designMode === 'plot' && planData.plot
            ? `Plot ${formatLength(planData.plot.widthFt, unit, false)}×${formatLength(
                planData.plot.depthFt,
                unit
              )}`
            : 'Open Floorplan'}
        </span>
      </button>

      {/* Measurement Standard Switcher */}
      <div className="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-0.5">
        <Ruler className="ml-1.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
        {(['ft', 'in', 'm'] as MeasurementUnit[]).map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => handleUnitSwitch(u)}
            className={`rounded-md px-2 py-0.5 text-xs font-semibold transition ${
              unit === u
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {u}
          </button>
        ))}
      </div>
    </>
  );

  const canvasToolControls = (
    <>
      <div className="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-1.5 py-1">
        <button
          type="button"
          onClick={() => {
            setPlanData((p) => ({ ...p, snapToBlocks: !p.snapToBlocks }));
            markDirty();
          }}
          className={`flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium transition ${
            planData.snapToBlocks
              ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300'
              : 'text-[var(--text-muted)]'
          }`}
          title="Snap edges side-by-side to neighbor blocks"
        >
          <Magnet className="h-3.5 w-3.5" /> Snap
        </button>
        <button
          type="button"
          onClick={() => {
            setPlanData((p) => ({ ...p, preventOverlap: !p.preventOverlap }));
            markDirty();
          }}
          className={`rounded-md px-2 py-0.5 text-xs font-medium transition ${
            planData.preventOverlap
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'text-[var(--text-muted)]'
          }`}
          title="Automatically dock side-by-side without overlapping"
        >
          No Overlap
        </button>
        <select
          value={planData.gridStepFt}
          onChange={(e) => {
            setPlanData((p) => ({ ...p, gridStepFt: Number(e.target.value) }));
            markDirty();
          }}
          className="rounded bg-transparent px-1 py-0.5 text-xs font-medium text-[var(--text-secondary)] focus:outline-none"
          title="Grid snap increment"
        >
          {snapPresets.map((sp) => (
            <option key={sp.label} value={sp.stepFt} className="bg-[var(--bg-surface)]">
              Grid: {sp.label}
            </option>
          ))}
        </select>
      </div>

      {/* Floor Switcher */}
      <div className="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-1.5 py-1">
        <Layers className="h-3.5 w-3.5 text-[var(--text-muted)]" />
        {planData.floors.map((fl) => {
          const isActive = planData.activeFloor === fl;
          const canDelete = planData.floors.length > 1;
          return (
            <div
              key={fl}
              className={`group flex items-center rounded transition ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  setPlanData((p) => ({ ...p, activeFloor: fl }));
                  setSelectedId(null);
                }}
                className={`py-0.5 text-xs font-semibold ${canDelete ? 'pl-2 pr-1' : 'px-2'}`}
              >
                F{fl}
              </button>
              {canDelete && (
                <button
                  type="button"
                  onClick={() => setPendingDeleteFloor(fl)}
                  title={`Delete Floor ${fl}`}
                  aria-label={`Delete Floor ${fl}`}
                  className={`mr-0.5 rounded p-0.5 transition ${
                    isActive
                      ? 'text-blue-100 hover:bg-blue-700 hover:text-white'
                      : 'text-[var(--text-muted)] opacity-60 hover:bg-red-500/15 hover:text-red-500 group-hover:opacity-100'
                  }`}
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={() => {
            const nextFloor = Math.max(...planData.floors) + 1;
            commitPlanChange((prev) => ({
              ...prev,
              floors: [...prev.floors, nextFloor],
              activeFloor: nextFloor,
            }));
            setSelectedId(null);
          }}
          className="rounded px-1.5 py-0.5 text-xs font-semibold text-blue-600 hover:bg-[var(--bg-surface)] dark:text-blue-400"
          title="Add upper floor"
        >
          +
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={handleUndo}
          disabled={historyPast.length === 0}
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35"
          title="Undo (Ctrl/Cmd+Z)"
        >
          <Undo2 className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={handleRedo}
          disabled={historyFuture.length === 0}
          className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] disabled:opacity-35"
          title="Redo (Ctrl/Cmd+Shift+Z)"
        >
          <Redo2 className="h-4 w-4" />
        </button>
      </div>
    </>
  );

  return (
    <div className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      {/* Top Toolbar */}
      <header
        className={
          isFullScreenPlay
            ? 'hidden'
            : 'flex h-12 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 sm:h-14 sm:gap-3 sm:px-3'
        }
      >
        <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2.5 lg:flex-initial">
          <div className="flex shrink-0 items-center gap-2">
            <img src="/favicon.svg" alt="Floorplan" className="h-7 w-7 rounded-lg" />
            <span className="hidden text-sm font-bold tracking-tight text-[var(--text-primary)] xl:inline">
              Floorplan
            </span>
          </div>

          <div ref={menuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] px-2 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-blue-400 sm:gap-1.5 sm:px-3"
            >
              <Menu className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Menu</span>
              <ChevronDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
            </button>

            {menuOpen && (
              <div className="absolute left-0 top-full z-40 mt-1.5 w-60 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    handleNewBlankPlan();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <FilePlus2 className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>New Floor Plan</span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={() => {
                      setSavedOpen(true);
                      setMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    <FolderOpen className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <span>Saved Plans</span>
                  </button>
                )}

                <label
                  className="flex w-full cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                  title="Automatically save every edit to your account"
                >
                  <span>Auto Save</span>
                  <input
                    type="checkbox"
                    checked={autoSave}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAutoSave(checked);
                      try {
                        localStorage.setItem('fd_autosave', String(checked));
                      } catch {
                        // Ignore storage errors
                      }
                      if (checked && !user) {
                        setAuthOpen(true);
                        setMenuOpen(false);
                        showToast('Sign in to enable Auto Save');
                      }
                    }}
                    className="h-3.5 w-3.5 rounded accent-blue-600"
                  />
                </label>

                <div className="my-1.5 h-px bg-[var(--border-subtle)]" />

                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Export & Import
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!svgRef.current) {
                      showToast('Switch to 2D view to export PNG');
                    } else {
                      exportCanvasPng(svgRef.current, title);
                    }
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Export PNG Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!svgRef.current) {
                      showToast('Switch to 2D view to export SVG');
                    } else {
                      exportCanvasSvg(svgRef.current, title);
                    }
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Export Vector SVG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportScheduleCsv(title, unit, planData);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Export CSV Room Schedule</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    exportPlanJson(title, unit, designMode, planData);
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Export JSON Backup</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    fileInputRef.current?.click();
                    setMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  <Upload className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span>Import JSON File</span>
                </button>

                <div className="my-1.5 h-px bg-[var(--border-subtle)]" />

                <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Theme
                </div>
                <div className="grid grid-cols-3 gap-1 px-2 pb-1">
                  {(
                    [
                      { id: 'system', label: 'System', Icon: Monitor },
                      { id: 'light', label: 'Light', Icon: Sun },
                      { id: 'dark', label: 'Dark', Icon: Moon },
                    ] as Array<{ id: ThemePreference; label: string; Icon: React.ComponentType<{ className?: string }> }>
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setTheme(id)}
                      className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium transition ${
                        theme === id
                          ? 'bg-blue-600 text-white shadow-xs'
                          : 'bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportJson}
            className="hidden"
          />

          <input
            type="text"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              markDirty();
            }}
            aria-label="Project title"
            className="min-w-0 flex-1 truncate rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-sm font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] focus:border-blue-500 focus:bg-[var(--bg-surface-muted)] focus:outline-none sm:w-36 sm:flex-initial sm:px-2"
          />

          <div className="hidden items-center gap-2 lg:flex">{plotAndUnitControls}</div>
        </div>

        {/* Center Canvas Controls on Desktop */}
        <div className="hidden items-center gap-2 lg:flex">{canvasToolControls}</div>

        {/* Right Toolbar: 2D/3D Toggle, Save, Account */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="flex items-center rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-0.5">
            <button
              type="button"
              onClick={() => {
                setViewMode('2d');
                setIsPlayMode(false);
              }}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                viewMode === '2d'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="2D Floor Plan Editor"
            >
              <Square className="h-3 w-3" />
              <span>2D</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('3d')}
              className={`flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold transition sm:px-2.5 ${
                viewMode === '3d'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
              title="3D Architectural View"
            >
              <Box className="h-3.5 w-3.5" />
              <span>3D</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-blue-700 disabled:opacity-60 sm:gap-1.5 sm:px-3"
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {saving
                ? 'Saving...'
                : autoSave && user && planId !== null && dirtyVersion <= savedVersionRef.current
                  ? 'Saved'
                  : 'Save'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAuthOpen(true)}
            className="flex items-center gap-1 rounded-lg border border-[var(--border-strong)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] sm:gap-1.5 sm:px-2.5"
          >
            <User className="h-3.5 w-3.5" />
            <span className="max-w-16 truncate sm:max-w-24">{user ? user.name : 'Sign In'}</span>
          </button>
        </div>
      </header>

      {/* Mobile & Tablet Horizontal Tool Strip */}
      {!isFullScreenPlay && (
        <div className="no-scrollbar flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 lg:hidden">
          {plotAndUnitControls}
          {canvasToolControls}
        </div>
      )}

      {/* Main Workspace */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Blocks Drawer (Slide-over on mobile/tablet, static sidebar on desktop) */}
        {!isFullScreenPlay && mobilePanel === 'palette' && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
            onClick={() => setMobilePanel('none')}
          />
        )}
        <div
          className={
            isFullScreenPlay
              ? 'hidden'
              : `fixed inset-y-0 left-0 z-50 w-[85vw] max-w-xs transform transition-transform duration-200 lg:static lg:z-auto ${paletteHidden ? 'lg:hidden' : 'lg:flex'} lg:w-auto lg:max-w-none lg:translate-x-0 ${
                  mobilePanel === 'palette' ? 'translate-x-0' : '-translate-x-full'
                }`
          }
        >
          <BlockPalette
            unit={unit}
            selectedStairVariant={selectedStairVariant}
            selectedWallThickness={selectedWallThickness}
            onSelectStairVariant={setSelectedStairVariant}
            onSelectWallThickness={setSelectedWallThickness}
            onAddBlock={(type, options) => {
              handleAddBlock(type, options);
              setMobilePanel('none');
            }}
            onCloseDrawer={() => setMobilePanel('none')}
          />
        </div>

        {!isFullScreenPlay && (
          <PanelToggle side="left" collapsed={paletteHidden} onToggle={() => setPaletteHidden((hidden) => !hidden)} />
        )}

        {viewMode === '2d' ? (
          <FloorCanvas
            svgRef={svgRef}
            designMode={designMode}
            unit={unit}
            plot={planData.plot}
            blocks={activeFloorBlocks}
            allBlocks={planData.blocks}
            activeFloor={planData.activeFloor}
            selectedId={selectedId}
            snapToGrid={planData.snapToGrid}
            snapToBlocks={planData.snapToBlocks}
            preventOverlap={planData.preventOverlap}
            gridStepFt={planData.gridStepFt}
            isDark={resolvedTheme === 'dark'}
            onSelectBlock={setSelectedId}
            onMoveBlock={handleMoveBlock}
            onResizeBlock={handleResizeBlock}
            onDropNewBlock={handleDropNewBlock}
          />
        ) : (
          <Floor3DView
            designMode={designMode}
            unit={unit}
            plot={planData.plot}
            floors={planData.floors}
            activeFloor={planData.activeFloor}
            floorHeightsFt={planData.floorHeightsFt || {}}
            blocks={planData.blocks}
            selectedId={selectedId}
            isDark={resolvedTheme === 'dark'}
            onSelectBlock={setSelectedId}
            onUpdateFloorHeight={handleUpdateFloorHeight}
            onPlayModeChange={handlePlayModeChange}
          />
        )}

        {!isFullScreenPlay && (
          <PanelToggle side="right" collapsed={inspectorHidden} onToggle={() => setInspectorHidden((hidden) => !hidden)} />
        )}

        {/* Quick-edit floating pill on mobile when a block is selected */}
        {!isFullScreenPlay && selectedBlock && mobilePanel === 'none' && (
          <button
            type="button"
            onClick={() => setMobilePanel('inspector')}
            className="fixed bottom-16 right-3 z-30 flex items-center gap-1.5 rounded-full bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg hover:bg-blue-700 lg:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="max-w-36 truncate">Edit {selectedBlock.label}</span>
          </button>
        )}

        {/* Right Properties Drawer (Slide-over on mobile/tablet, static sidebar on desktop) */}
        {!isFullScreenPlay && mobilePanel === 'inspector' && (
          <div
            className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[1px] lg:hidden"
            onClick={() => setMobilePanel('none')}
          />
        )}
        <div
          className={
            isFullScreenPlay
              ? 'hidden'
              : `fixed inset-y-0 right-0 z-50 w-[88vw] max-w-sm transform transition-transform duration-200 lg:static lg:z-auto ${inspectorHidden ? 'lg:hidden' : 'lg:flex'} lg:w-auto lg:max-w-none lg:translate-x-0 ${
                  mobilePanel === 'inspector' ? 'translate-x-0' : 'translate-x-full'
                }`
          }
        >
          <BlockInspector
            unit={unit}
            designMode={designMode}
            plot={planData.plot}
            floors={planData.floors}
            activeFloor={planData.activeFloor}
            floorHeightsFt={planData.floorHeightsFt || {}}
            blocks={planData.blocks}
            selectedBlock={selectedBlock}
            onSelectBlock={setSelectedId}
            onUpdateBlock={handleUpdateBlock}
            onDuplicateBlock={handleDuplicateBlock}
            onDeleteBlock={handleDeleteBlock}
            onToggleLockAllFloor={handleToggleLockAllFloor}
            onUpdateFloorHeight={handleUpdateFloorHeight}
            onSendBlockToFloor={handleSendBlockToFloor}
            onMergeBlocks={handleMergeBlocks}
            onSplitBlock={handleSplitBlock}
            onOpenPlotSettings={() => {
              setSetupOpen(true);
              setMobilePanel('none');
            }}
            onCloseDrawer={() => setMobilePanel('none')}
          />
        </div>
      </main>

      {/* Mobile Bottom Dock */}
      {!isFullScreenPlay && (
        <nav className="grid shrink-0 grid-cols-2 gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] lg:hidden">
          <button
            type="button"
            onClick={() => setMobilePanel((p) => (p === 'palette' ? 'none' : 'palette'))}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              mobilePanel === 'palette'
                ? 'border-blue-500 bg-blue-600 text-white'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
            }`}
          >
            <LayoutGrid className="h-4 w-4" />
            <span>Add Blocks</span>
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel((p) => (p === 'inspector' ? 'none' : 'inspector'))}
            className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
              mobilePanel === 'inspector'
                ? 'border-blue-500 bg-blue-600 text-white'
                : selectedBlock
                  ? 'border-blue-500/60 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
                  : 'border-[var(--border-strong)] bg-[var(--bg-surface-muted)] text-[var(--text-primary)]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span className="truncate">
              {selectedBlock ? `Properties: ${selectedBlock.label}` : 'Plan & Properties'}
            </span>
          </button>
        </nav>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-16 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900 px-4 py-2 text-xs font-medium text-white shadow-xl dark:bg-slate-800">
          {toast}
        </div>
      )}

      {/* Modals */}
      <ProjectSetupModal
        key={`${setupOpen}-${unit}-${designMode}`}
        isOpen={setupOpen}
        canClose={hasInitialized}
        user={user}
        initialTitle={title}
        initialMode={designMode}
        initialUnit={unit}
        initialPlot={planData.plot}
        onClose={() => setSetupOpen(false)}
        onRequestAuth={() => setAuthOpen(true)}
        onImportJson={() => fileInputRef.current?.click()}
        onLoadPlan={handleLoadPlan}
        onConfirm={handleSetupConfirm}
      />

      <AuthModal isOpen={authOpen} onClose={() => setAuthOpen(false)} />

      <SavedPlansModal
        isOpen={savedOpen}
        onClose={() => setSavedOpen(false)}
        onLoadPlan={handleLoadPlan}
      />

      {pendingDeleteFloor !== null && (() => {
        const targetFloor = pendingDeleteFloor;
        const count = planData.blocks.filter((b) => b.floor === targetFloor).length;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-sm rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-2xl">
              <h3 className="text-base font-semibold text-[var(--text-primary)]">
                Delete Floor {targetFloor}?
              </h3>
              <p className="mt-1.5 text-xs text-[var(--text-muted)]">
                {count > 0
                  ? `This will remove Floor ${targetFloor} and all ${count} room block(s) on it.`
                  : `Are you sure you want to remove empty Floor ${targetFloor}?`}
              </p>
              <div className="mt-4 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingDeleteFloor(null)}
                  className="rounded-lg border border-[var(--border-strong)] px-3.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitPlanChange((prev) => {
                      const remaining = prev.floors.filter((f) => f !== targetFloor);
                      const nextActive =
                        prev.activeFloor === targetFloor
                          ? remaining[remaining.length - 1] ?? 1
                          : prev.activeFloor;
                      return {
                        ...prev,
                        floors: remaining,
                        activeFloor: nextActive,
                        blocks: prev.blocks.filter((b) => b.floor !== targetFloor),
                      };
                    });
                    setSelectedId(null);
                    setPendingDeleteFloor(null);
                    showToast(`Deleted Floor ${targetFloor}`);
                  }}
                  className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Delete Floor
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
