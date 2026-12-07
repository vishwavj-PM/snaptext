import React from 'react';
import { AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';

interface StatusBannerProps {
  variant: 'error' | 'success';
  message: string;
  onRetry?: () => void;
  onDismiss?: () => void;
}

export const StatusBanner: React.FC<StatusBannerProps> = ({
  variant,
  message,
  onRetry,
  onDismiss,
}) => {
  const isError = variant === 'error';
  return (
    <div
      role={isError ? 'alert' : 'status'}
      className={`flex items-start justify-between gap-2 rounded-fluent border p-2.5 text-xs ${
        isError
          ? 'border-red-300 bg-red-50 text-red-800 dark:border-red-500/30 dark:bg-red-950/40 dark:text-red-200'
          : 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-200'
      }`}
    >
      <div className="flex items-start gap-2">
        {isError ? (
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        )}
        <span>{message}</span>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {onRetry ? (
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold underline hover:no-underline"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Retry
          </button>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="rounded px-1.5 py-0.5 font-bold hover:bg-black/10"
          >
            ×
          </button>
        ) : null}
      </div>
    </div>
  );
};
