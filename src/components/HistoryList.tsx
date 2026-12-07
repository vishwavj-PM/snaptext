import React, { useState } from 'react';
import { Check, Copy, Download, Search, Trash2 } from 'lucide-react';
import { clipboardService } from '@/services';
import type { ExportFormat, HistoryItem } from '@/types';
import { downloadExportFile, formatHistoryExport } from '@/utils';

interface HistoryListProps {
  items: HistoryItem[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onDelete: (id: string) => Promise<void>;
  onClearAll: () => Promise<void>;
  compact?: boolean;
}

export const HistoryList: React.FC<HistoryListProps> = ({
  items,
  searchQuery,
  onSearchChange,
  onDelete,
  onClearAll,
  compact = false,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const handleCopy = async (item: HistoryItem) => {
    await clipboardService.writeText(item.text);
    setCopiedId(item.id);
    setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
  };

  const handleExport = (format: ExportFormat, targetItems: HistoryItem[]) => {
    if (targetItems.length === 0) return;
    const content = formatHistoryExport(targetItems, format);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadExportFile(content, `snaptext-captures-${stamp}.${format}`, format);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search captured text or page..."
            aria-label="Search capture history"
            className="w-full rounded-fluent border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 dark:border-white/15 dark:bg-surface-dark dark:text-slate-100"
          />
        </div>

        {items.length > 0 ? (
          <div className="flex items-center gap-1">
            {(['txt', 'md', 'json'] as ExportFormat[]).map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => handleExport(fmt, items)}
                title={`Export visible captures as .${fmt}`}
                className="fluent-btn-secondary px-2 py-1 text-[11px] uppercase"
              >
                <Download className="h-3 w-3" aria-hidden="true" />
                {fmt}
              </button>
            ))}

            {confirmClear ? (
              <button
                type="button"
                onClick={() => {
                  void onClearAll();
                  setConfirmClear(false);
                }}
                className="rounded-fluent bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700"
              >
                Confirm Clear
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="fluent-btn-secondary px-2 py-1 text-[11px] text-red-600 dark:text-red-400"
              >
                Clear All
              </button>
            )}
          </div>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="fluent-card p-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {searchQuery.trim()
            ? 'No captures match your search.'
            : 'No local capture history yet. Capture any screen region to save it here.'}
        </div>
      ) : (
        <ul className={`space-y-2 ${compact ? 'max-h-72 overflow-y-auto pr-1' : ''}`}>
          {items.map((item) => (
            <li key={item.id} className="fluent-card p-3 transition hover:border-brand-500/40">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                    {item.sourceTitle || item.sourceUrl || 'Screen Capture'}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{new Date(item.createdAt).toLocaleString()}</span>
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium uppercase dark:bg-white/10">
                      {item.language}
                    </span>
                    <span>{Math.round(item.confidence)}% conf</span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void handleCopy(item)}
                    aria-label="Copy captured text"
                    className="fluent-btn-secondary px-2 py-1 text-[11px]"
                  >
                    {copiedId === item.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                        Copied ✓
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDelete(item.id)}
                    aria-label="Delete capture from history"
                    className="fluent-btn-secondary px-2 py-1 text-[11px] text-red-600 dark:text-red-400"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <pre className="mt-2 max-h-24 overflow-auto whitespace-pre-wrap break-words rounded-fluent bg-slate-50 p-2 font-mono text-[11px] text-slate-700 dark:bg-black/30 dark:text-slate-200">
                {item.text}
              </pre>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
