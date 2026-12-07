import React, { useState } from 'react';
import { Keyboard } from 'lucide-react';
import { DEFAULT_SHORTCUT, type ShortcutBinding } from '@/types';
import { shortcutFromKeyboardEvent } from '@/utils';

interface ShortcutRecorderProps {
  value: ShortcutBinding;
  onChange: (binding: ShortcutBinding) => void;
}

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({ value, onChange }) => {
  const [recording, setRecording] = useState(false);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.key === 'Escape') {
      setRecording(false);
      return;
    }

    const parsed = shortcutFromKeyboardEvent(e.nativeEvent);
    if (parsed) {
      onChange(parsed);
      setRecording(false);
    }
  };

  const openChromeShortcuts = () => {
    if (typeof chrome !== 'undefined' && chrome.tabs?.create) {
      void chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRecording((r) => !r)}
          onKeyDown={handleKeyDown}
          aria-pressed={recording}
          className={`fluent-btn-secondary px-3 py-2 text-xs ${
            recording ? 'border-brand-500 ring-2 ring-brand-500/30' : ''
          }`}
        >
          <Keyboard className="h-3.5 w-3.5" aria-hidden="true" />
          {recording ? 'Press key combination (e.g. Alt+C)...' : `Shortcut: ${value.display}`}
        </button>

        <button
          type="button"
          onClick={() => onChange(DEFAULT_SHORTCUT)}
          className="fluent-btn-secondary text-xs"
        >
          Reset to Alt+C
        </button>

        <button
          type="button"
          onClick={openChromeShortcuts}
          className="fluent-btn-secondary text-xs"
        >
          Open Chrome Global Shortcuts
        </button>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Global shortcut defaults to <kbd className="rounded border px-1 py-0.5 font-mono">Alt+C</kbd> via
        Chrome Commands. Customize the in-page shortcut above or manage global bindings at{' '}
        <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-white/10">
          chrome://extensions/shortcuts
        </code>
        .
      </p>
    </div>
  );
};
