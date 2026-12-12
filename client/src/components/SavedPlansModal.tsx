import React, { useEffect, useState } from 'react';
import { Copy, FileSpreadsheet, FolderOpen, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import type { FloorPlanRecord, FloorPlanSummary } from '../types/floor';

interface SavedPlansModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoadPlan: (plan: FloorPlanRecord) => void;
}

export const SavedPlansModal: React.FC<SavedPlansModalProps> = ({ isOpen, onClose, onLoadPlan }) => {
  const [plans, setPlans] = useState<FloorPlanSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadList = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.listPlans();
      setPlans(res.plans);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved plans');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadList();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleOpen = async (id: number) => {
    try {
      const res = await api.getPlan(id);
      onLoadPlan(res.plan);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open plan');
    }
  };

  const handleDuplicate = async (id: number) => {
    try {
      await api.duplicatePlan(id);
      await loadList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate plan');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.deletePlan(id);
      setPlans((prev) => prev.filter((p) => p.id !== id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete plan');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 backdrop-blur-sm sm:p-4">
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-4">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <h2 className="text-base font-semibold text-[var(--text-primary)]">Saved Floor Plans</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-surface-muted)]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto p-5">
          {error && (
            <div className="mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">Loading your plans...</div>
          ) : plans.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-10 text-center text-sm text-[var(--text-muted)]">
              No saved plans yet. Click Save in the top toolbar to store your current design.
            </div>
          ) : (
            <div className="space-y-2.5">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)]/60 px-4 py-3"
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
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleOpen(p.id)}
                      className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      Open
                    </button>
                    <a
                      href={`/api/plans/${p.id}/export.csv`}
                      className="rounded-lg border border-[var(--border-strong)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                      title="Download CSV schedule"
                    >
                      <FileSpreadsheet className="h-4 w-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => handleDuplicate(p.id)}
                      className="rounded-lg border border-[var(--border-strong)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                      title="Duplicate plan"
                    >
                      <Copy className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id)}
                      className="rounded-lg border border-[var(--border-strong)] p-1.5 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"
                      title="Delete plan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
