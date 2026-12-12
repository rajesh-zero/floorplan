import React, { useEffect, useState } from 'react';
import { Compass, FolderOpen, Grid2x2, Maximize2, Ruler, Upload, User, X } from 'lucide-react';
import { api } from '../api/client';
import type {
  DesignMode,
  FloorPlanRecord,
  FloorPlanSummary,
  MeasurementUnit,
  PlotConfig,
  RoadFacing,
  UserAccount,
} from '../types/floor';
import { fromFeet, toFeet } from '../utils/units';

interface ProjectSetupModalProps {
  isOpen: boolean;
  canClose: boolean;
  user: UserAccount | null;
  initialTitle: string;
  initialMode: DesignMode;
  initialUnit: MeasurementUnit;
  initialPlot: PlotConfig | null;
  onClose: () => void;
  onRequestAuth: () => void;
  onImportJson: () => void;
  onLoadPlan: (plan: FloorPlanRecord) => void;
  onConfirm: (config: {
    title: string;
    designMode: DesignMode;
    unit: MeasurementUnit;
    plot: PlotConfig | null;
  }) => void;
}

const PLOT_PRESETS_FT = [
  { label: '30 × 40 ft', w: 30, d: 40 },
  { label: '30 × 50 ft', w: 30, d: 50 },
  { label: '40 × 60 ft', w: 40, d: 60 },
  { label: '50 × 80 ft', w: 50, d: 80 },
];

export const ProjectSetupModal: React.FC<ProjectSetupModalProps> = ({
  isOpen,
  canClose,
  user,
  initialTitle,
  initialMode,
  initialUnit,
  initialPlot,
  onClose,
  onRequestAuth,
  onImportJson,
  onLoadPlan,
  onConfirm,
}) => {
  const [modalTab, setModalTab] = useState<'new' | 'existing'>('new');
  const [savedPlans, setSavedPlans] = useState<FloorPlanSummary[]>([]);
  const [loadingPlans, setLoadingPlans] = useState<boolean>(false);
  const [openingId, setOpeningId] = useState<number | null>(null);

  const [title, setTitle] = useState(initialTitle || 'My Floor Plan');
  const [mode, setMode] = useState<DesignMode>(initialMode || 'plot');
  const [unit, setUnit] = useState<MeasurementUnit>(initialUnit || 'ft');

  const defaultW = initialPlot?.widthFt ?? 40;
  const defaultD = initialPlot?.depthFt ?? 60;

  const [widthInput, setWidthInput] = useState<string>(String(Number(fromFeet(defaultW, unit).toFixed(2))));
  const [depthInput, setDepthInput] = useState<string>(String(Number(fromFeet(defaultD, unit).toFixed(2))));
  const [roadFacing, setRoadFacing] = useState<RoadFacing>(initialPlot?.roadFacing ?? 'south');
  const [setbackFront, setSetbackFront] = useState<string>(
    String(Number(fromFeet(initialPlot?.setbackFrontFt ?? 0, unit).toFixed(2)))
  );
  const [setbackBack, setSetbackBack] = useState<string>(
    String(Number(fromFeet(initialPlot?.setbackBackFt ?? 0, unit).toFixed(2)))
  );
  const [setbackSides, setSetbackSides] = useState<string>(
    String(Number(fromFeet(initialPlot?.setbackLeftFt ?? 0, unit).toFixed(2)))
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !user) {
      setSavedPlans([]);
      return;
    }
    let active = true;
    setLoadingPlans(true);
    api
      .listPlans()
      .then((res) => {
        if (!active) return;
        setSavedPlans(res.plans);
        if (!canClose && res.plans.length > 0) {
          setModalTab('existing');
        }
      })
      .catch(() => {
        if (active) setSavedPlans([]);
      })
      .finally(() => {
        if (active) setLoadingPlans(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, user, canClose]);

  if (!isOpen) return null;

  const handleOpenExisting = async (id: number) => {
    setError(null);
    setOpeningId(id);
    try {
      const res = await api.getPlan(id);
      onLoadPlan(res.plan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open saved plan');
    } finally {
      setOpeningId(null);
    }
  };

  const handleUnitChange = (nextUnit: MeasurementUnit) => {
    const wFt = toFeet(Number(widthInput) || 40, unit);
    const dFt = toFeet(Number(depthInput) || 60, unit);
    const sfFt = toFeet(Number(setbackFront) || 0, unit);
    const sbFt = toFeet(Number(setbackBack) || 0, unit);
    const ssFt = toFeet(Number(setbackSides) || 0, unit);

    setUnit(nextUnit);
    setWidthInput(String(Number(fromFeet(wFt, nextUnit).toFixed(2))));
    setDepthInput(String(Number(fromFeet(dFt, nextUnit).toFixed(2))));
    setSetbackFront(String(Number(fromFeet(sfFt, nextUnit).toFixed(2))));
    setSetbackBack(String(Number(fromFeet(sbFt, nextUnit).toFixed(2))));
    setSetbackSides(String(Number(fromFeet(ssFt, nextUnit).toFixed(2))));
  };

  const applyPresetFt = (wFt: number, dFt: number) => {
    setMode('plot');
    setWidthInput(String(Number(fromFeet(wFt, unit).toFixed(2))));
    setDepthInput(String(Number(fromFeet(dFt, unit).toFixed(2))));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedTitle = title.trim() || 'Untitled Floor Plan';

    if (mode === 'floorplan') {
      onConfirm({
        title: trimmedTitle,
        designMode: 'floorplan',
        unit,
        plot: null,
      });
      return;
    }

    const wVal = Number(widthInput);
    const dVal = Number(depthInput);
    if (!Number.isFinite(wVal) || wVal <= 0 || !Number.isFinite(dVal) || dVal <= 0) {
      setError('Please enter valid positive plot width and depth.');
      return;
    }

    const widthFt = toFeet(wVal, unit);
    const depthFt = toFeet(dVal, unit);
    const sfFt = Math.max(0, toFeet(Number(setbackFront) || 0, unit));
    const sbFt = Math.max(0, toFeet(Number(setbackBack) || 0, unit));
    const ssFt = Math.max(0, toFeet(Number(setbackSides) || 0, unit));

    if (sfFt + sbFt >= depthFt || ssFt * 2 >= widthFt) {
      setError('Setbacks cannot exceed the total plot width or depth.');
      return;
    }

    onConfirm({
      title: trimmedTitle,
      designMode: 'plot',
      unit,
      plot: {
        widthFt,
        depthFt,
        roadFacing,
        setbackFrontFt: sfFt,
        setbackBackFt: sbFt,
        setbackLeftFt: ssFt,
        setbackRightFt: ssFt,
      },
    });
  };

  const previewW = Math.max(1, Number(widthInput) || 40);
  const previewD = Math.max(1, Number(depthInput) || 60);
  const previewArea = (previewW * previewD).toLocaleString(undefined, { maximumFractionDigits: 2 });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="blueprint-scroll max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-6 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              {modalTab === 'existing' ? 'Open Existing Floor Plan' : 'Design Setup'}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {modalTab === 'existing'
                ? 'Resume one of your saved floor plans or switch to start a new layout.'
                : 'Choose whether to build inside a plot boundary or design a standalone blocky floor plan.'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {!user && (
              <button
                type="button"
                onClick={onRequestAuth}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <User className="h-3.5 w-3.5" />
                Sign In to Open Saved
              </button>
            )}
            {user && modalTab === 'new' && savedPlans.length > 0 && (
              <button
                type="button"
                onClick={() => setModalTab('existing')}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <FolderOpen className="h-3.5 w-3.5" />
                Open Existing ({savedPlans.length})
              </button>
            )}
            {canClose && (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]"
                aria-label="Close setup"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>

        {modalTab === 'existing' && user ? (
          <div className="space-y-4 p-6">
            {error && (
              <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </div>
            )}

            {loadingPlans ? (
              <div className="py-10 text-center text-sm text-[var(--text-muted)]">
                Loading your saved plans...
              </div>
            ) : savedPlans.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border-strong)] p-8 text-center">
                <p className="text-sm font-medium text-[var(--text-primary)]">No saved floor plans yet</p>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Create your first floor plan to save and resume it anytime.
                </p>
                <button
                  type="button"
                  onClick={() => setModalTab('new')}
                  className="mt-4 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Start New Plan
                </button>
              </div>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {savedPlans.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 px-4 py-3 transition hover:border-blue-400"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[var(--text-primary)]">{p.title}</div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                        <span className="rounded bg-blue-500/10 px-1.5 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                          {p.designMode === 'plot'
                            ? `Plot ${p.plotWidth} × ${p.plotDepth} ${p.unit}`
                            : 'Open Floorplan'}
                        </span>
                        <span>{p.blockCount} blocks</span>
                        <span>Built: {p.builtArea} sq {p.unit}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={openingId === p.id}
                      onClick={() => void handleOpenExisting(p.id)}
                      className="shrink-0 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {openingId === p.id ? 'Opening...' : 'Open'}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
              <button
                type="button"
                onClick={onImportJson}
                className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
              >
                <Upload className="h-4 w-4" />
                Import JSON
              </button>
              <div className="flex items-center gap-2">
                {canClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setModalTab('new')}
                  className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  + Start New Plan
                </button>
              </div>
            </div>
          </div>
        ) : (
        <form onSubmit={handleSubmit} className="space-y-5 p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Project Name
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Corner Plot 3BHK"
                className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:border-blue-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Ruler className="h-3.5 w-3.5" /> Measurement Standard
              </label>
              <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface-muted)] p-1">
                {(['ft', 'in', 'm'] as MeasurementUnit[]).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => handleUnitChange(u)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition ${
                      unit === u
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
                    }`}
                  >
                    {u === 'ft' ? 'Feet (ft)' : u === 'in' ? 'Inches (in)' : 'Meters (m)'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-2 block text-xs font-medium text-[var(--text-secondary)]">
              How would you like to start?
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('plot')}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                  mode === 'plot'
                    ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20 dark:bg-blue-950/30'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-blue-400'
                }`}
              >
                <div className="rounded-lg bg-blue-600/10 p-2 text-blue-600 dark:text-blue-400">
                  <Maximize2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Design with Plot</div>
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Define exact plot dimensions, setbacks, and snap room blocks inside your boundary.
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('floorplan')}
                className={`flex items-start gap-3 rounded-xl border p-4 text-left transition ${
                  mode === 'floorplan'
                    ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-500/20 dark:bg-blue-950/30'
                    : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-blue-400'
                }`}
              >
                <div className="rounded-lg bg-emerald-600/10 p-2 text-emerald-600 dark:text-emerald-400">
                  <Grid2x2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--text-primary)]">Just the Floorplan</div>
                  <div className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Snap rooms freely side-by-side on an open architectural grid without plot limits.
                  </div>
                </div>
              </button>
            </div>
          </div>

          {mode === 'plot' && (
            <div className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-[var(--text-secondary)]">
                  Plot Dimensions ({unit})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {PLOT_PRESETS_FT.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPresetFt(preset.w, preset.d)}
                      className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-blue-500 hover:text-blue-600"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-muted)]">Plot Width ({unit})</label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={widthInput}
                    onChange={(e) => setWidthInput(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-muted)]">Plot Depth ({unit})</label>
                  <input
                    type="number"
                    step="any"
                    min="1"
                    value={depthInput}
                    onChange={(e) => setDepthInput(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-sm font-medium text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-xs text-[var(--text-muted)]">
                    <Compass className="h-3 w-3" /> Road Edge
                  </label>
                  <select
                    value={roadFacing}
                    onChange={(e) => setRoadFacing(e.target.value as RoadFacing)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-sm text-[var(--text-primary)]"
                  >
                    <option value="south">Bottom (South)</option>
                    <option value="north">Top (North)</option>
                    <option value="east">Right (East)</option>
                    <option value="west">Left (West)</option>
                  </select>
                </div>
                <div className="flex flex-col justify-end">
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5">
                    <div className="text-[10px] uppercase text-[var(--text-muted)]">Plot Area</div>
                    <div className="text-sm font-semibold text-blue-600 dark:text-blue-400">
                      {previewArea} sq {unit}
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Front Setback ({unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={setbackFront}
                    onChange={(e) => setSetbackFront(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Rear Setback ({unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={setbackBack}
                    onChange={(e) => setSetbackBack(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] text-[var(--text-muted)]">
                    Side Setbacks ({unit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={setbackSides}
                    onChange={(e) => setSetbackSides(e.target.value)}
                    className="input-field w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={onImportJson}
              className="flex items-center gap-1.5 rounded-lg border border-[var(--border-strong)] px-3.5 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
            >
              <Upload className="h-4 w-4" />
              Import JSON
            </button>
            <div className="flex items-center gap-2">
              {canClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-[var(--border-strong)] px-4 py-2 text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]"
                >
                  Cancel
                </button>
              )}
              <button
                type="submit"
                className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
              >
                {mode === 'plot' ? 'Start Designing on Plot' : 'Start Open Floorplan'}
              </button>
            </div>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};
