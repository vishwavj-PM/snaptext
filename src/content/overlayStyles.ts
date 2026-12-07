export function getOverlayCss(): string {
  return `
    :host {
      all: initial;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, "Inter", Roboto, sans-serif;
      color-scheme: light dark;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    .st-root {
      --st-accent: #2563eb;
      --st-accent-bright: #60a5fa;
      --st-bg-surface: rgba(255, 255, 255, 0.96);
      --st-bg-subtle: rgba(243, 244, 246, 0.95);
      --st-text-primary: #111827;
      --st-text-secondary: #4b5563;
      --st-border: rgba(0, 0, 0, 0.12);
      --st-success: #107c10;
      --st-error: #c42b1c;
      --st-shadow: 0 10px 30px rgba(0, 0, 0, 0.24), 0 2px 8px rgba(0, 0, 0, 0.12);
      --st-dim: rgba(8, 12, 20, 0.52);
    }

    .st-root[data-theme="dark"] {
      --st-accent: #1d4ed8;
      --st-accent-bright: #60a5fa;
      --st-bg-surface: rgba(32, 32, 36, 0.96);
      --st-bg-subtle: rgba(46, 46, 52, 0.95);
      --st-text-primary: #f9fafb;
      --st-text-secondary: #d1d5db;
      --st-border: rgba(255, 255, 255, 0.14);
      --st-success: #54b054;
      --st-error: #ff6b6b;
      --st-shadow: 0 12px 34px rgba(0, 0, 0, 0.48), 0 2px 8px rgba(0, 0, 0, 0.28);
    }

    .st-root[data-high-contrast="true"] {
      --st-accent: #60a5fa;
      --st-accent-bright: #60a5fa;
      --st-bg-surface: #000000;
      --st-bg-subtle: #111111;
      --st-text-primary: #ffffff;
      --st-text-secondary: #60a5fa;
      --st-border: #ffffff;
      --st-success: #00ff00;
      --st-error: #ff4444;
      --st-dim: rgba(0, 0, 0, 0.72);
    }

    .st-overlay {
      position: fixed;
      inset: 0;
      z-index: 2147483646;
      user-select: none;
      -webkit-user-select: none;
      touch-action: none;
      cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'%3E%3Cpath d='M12 1v22M1 12h22' stroke='%23000' stroke-width='4'/%3E%3Cpath d='M12 1v22M1 12h22' stroke='%23fff' stroke-width='2'/%3E%3C/svg%3E") 12 12, crosshair;
      overflow: hidden;
    }

    .st-overlay[data-large-cursor="true"] {
      cursor: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'%3E%3Cpath d='M24 1v46M1 24h46' stroke='%23000' stroke-width='6'/%3E%3Cpath d='M24 1v46M1 24h46' stroke='%23fff' stroke-width='3'/%3E%3C/svg%3E") 24 24, crosshair;
    }

    .st-backdrop-full {
      position: fixed;
      inset: 0;
      background: var(--st-dim);
      pointer-events: none;
      transition: opacity 120ms ease-out;
    }

    .st-selection {
      position: fixed;
      border: 1px solid var(--st-accent);
      border-radius: 0;
      box-shadow: 0 0 0 99999px var(--st-dim);
      pointer-events: auto;
      will-change: left, top, width, height;
      cursor: move;
      display: none;
    }

    .st-selection.is-active {
      display: block;
    }

    .st-toolbar {
      position: fixed;
      top: 16px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 2147483647;
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      border-radius: 12px;
      background: var(--st-bg-surface);
      color: var(--st-text-primary);
      border: 1px solid var(--st-border);
      box-shadow: var(--st-shadow);
      backdrop-filter: blur(14px);
      font-size: 12px;
      pointer-events: auto;
      cursor: default;
      animation: stFadeDown 150ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .st-brand-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 8px;
      background: rgba(15, 108, 189, 0.12);
      color: var(--st-accent);
      font-size: 12px;
    }

    .st-btn {
      appearance: none;
      border: 1px solid var(--st-border);
      background: var(--st-bg-subtle);
      color: var(--st-text-primary);
      border-radius: 7px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      transition: background 120ms ease, border-color 120ms ease, transform 80ms ease;
    }

    .st-btn:hover {
      border-color: var(--st-accent);
    }

    .st-btn:focus-visible {
      outline: 2px solid var(--st-accent-bright);
      outline-offset: 2px;
    }

    .st-btn[aria-pressed="true"], .st-btn.is-primary {
      background: var(--st-accent);
      color: #ffffff;
      border-color: var(--st-accent);
    }

    .st-btn-danger {
      color: var(--st-error);
    }

    .st-select {
      border: 1px solid var(--st-border);
      background: var(--st-bg-subtle);
      color: var(--st-text-primary);
      border-radius: 7px;
      padding: 4px 8px;
      font-size: 12px;
      cursor: pointer;
    }

    .st-hint {
      position: fixed;
      bottom: 20px;
      left: 50%;
      transform: translateX(-50%);
      padding: 6px 14px;
      border-radius: 999px;
      background: var(--st-bg-surface);
      color: var(--st-text-secondary);
      border: 1px solid var(--st-border);
      box-shadow: var(--st-shadow);
      font-size: 12px;
      pointer-events: none;
      white-space: nowrap;
    }

    .st-toast {
      position: fixed;
      right: 20px;
      bottom: 20px;
      width: 360px;
      max-width: calc(100vw - 32px);
      z-index: 2147483647;
      background: var(--st-bg-surface);
      color: var(--st-text-primary);
      border: 1px solid var(--st-border);
      border-radius: 12px;
      box-shadow: var(--st-shadow);
      backdrop-filter: blur(16px);
      padding: 14px;
      pointer-events: auto;
      animation: stToastIn 180ms cubic-bezier(0.16, 1, 0.3, 1);
    }

    .st-toast-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 8px;
    }

    .st-toast-title {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 700;
    }

    .st-status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--st-success);
      flex-shrink: 0;
    }

    .st-status-dot.is-error {
      background: var(--st-error);
    }

    .st-status-dot.is-loading {
      background: var(--st-accent);
      animation: stPulse 1s infinite ease-in-out;
    }

    .st-meta-badges {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 11px;
      color: var(--st-text-secondary);
      margin-bottom: 8px;
    }

    .st-badge {
      padding: 2px 7px;
      border-radius: 999px;
      background: var(--st-bg-subtle);
      border: 1px solid var(--st-border);
      font-weight: 600;
    }

    .st-preview {
      max-height: 112px;
      overflow: auto;
      padding: 8px 10px;
      border-radius: 8px;
      background: var(--st-bg-subtle);
      border: 1px solid var(--st-border);
      font-size: 12px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
      user-select: text;
      -webkit-user-select: text;
      margin-bottom: 10px;
    }

    .st-progress-track {
      height: 5px;
      border-radius: 999px;
      background: var(--st-bg-subtle);
      overflow: hidden;
      margin-top: 8px;
    }

    .st-progress-fill {
      height: 100%;
      background: var(--st-accent);
      transition: width 120ms linear;
    }

    .st-toast-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .st-sr-only {
      position: absolute;
      width: 1px;
      height: 1px;
      padding: 0;
      margin: -1px;
      overflow: hidden;
      clip: rect(0, 0, 0, 0);
      white-space: nowrap;
      border: 0;
    }

    .st-root[data-reduced-motion="true"] *,
    .st-root[data-reduced-motion="true"] .st-toolbar,
    .st-root[data-reduced-motion="true"] .st-toast {
      animation: none !important;
      transition: none !important;
    }

    @media (prefers-reduced-motion: reduce) {
      .st-toolbar,
      .st-toast,
      .st-backdrop-full,
      .st-btn,
      .st-progress-fill {
        animation: none !important;
        transition: none !important;
      }
    }

    @keyframes stFadeDown {
      from { opacity: 0; transform: translate(-50%, -8px); }
      to { opacity: 1; transform: translate(-50%, 0); }
    }

    @keyframes stToastIn {
      from { opacity: 0; transform: translateY(10px) scale(0.97); }
      to { opacity: 1; transform: translateY(0) scale(1); }
    }

    @keyframes stPulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.4; }
    }
  `;
}
