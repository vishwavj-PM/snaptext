import React, { useState } from 'react';
import {
  Accessibility,
  Cpu,
  History,
  Keyboard,
  Palette,
  RotateCcw,
  ScanText,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import {
  HistoryList,
  LanguageSelect,
  ShortcutRecorder,
  StatusBanner,
  ToggleSwitch,
} from '@/components';
import { useHistory, useSettings, useTheme } from '@/hooks';
import { historyRepository, settingsRepository } from '@/storage';
import type { IconClickBehavior, OcrMode, ThemeMode } from '@/types';

interface OptionsAppProps {
  settingsRepo?: typeof settingsRepository;
  historyRepo?: typeof historyRepository;
}

export const OptionsApp: React.FC<OptionsAppProps> = ({
  settingsRepo = settingsRepository,
  historyRepo = historyRepository,
}) => {
  const { settings, updateSettings, resetSettings } = useSettings(settingsRepo);
  const { items, filteredItems, searchQuery, setSearchQuery, deleteItem, clearAll } =
    useHistory(historyRepo);

  useTheme(settings.theme, settings.highContrastMode, settings.reducedMotion);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const notifySaved = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 2500);
  };

  return (
    <div className="min-h-screen bg-surface-subtle text-slate-900 dark:bg-surface-dark dark:text-slate-100">
      <div className="mx-auto max-w-4xl px-6 py-8">
        {/* Top Banner */}
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-fluentLg bg-brand-500 text-white shadow-fluent">
              <ScanText className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold">SnapText Settings</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Configure local WebAssembly OCR, shortcuts, appearance, and accessibility.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {confirmReset ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void resetSettings().then(() => {
                      setConfirmReset(false);
                      notifySaved('Settings reset to factory defaults.');
                    });
                  }}
                  className="rounded-fluent bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Confirm Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="fluent-btn-secondary"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="fluent-btn-secondary text-red-600 dark:text-red-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset Settings
              </button>
            )}
          </div>
        </header>

        {statusMessage ? (
          <div className="mb-5">
            <StatusBanner
              variant="success"
              message={statusMessage}
              onDismiss={() => setStatusMessage(null)}
            />
          </div>
        ) : null}

        <div className="space-y-6">
          {/* OCR & Language */}
          <section className="fluent-card p-5">
            <div className="mb-4 flex items-center gap-2">
              <Cpu className="h-4 w-4 text-brand-500" aria-hidden="true" />
              <h2 className="text-base font-semibold">OCR Engine & Language</h2>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label
                  htmlFor="options-language"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Primary OCR Language
                </label>
                <LanguageSelect
                  id="options-language"
                  value={settings.ocrLanguage}
                  onChange={(ocrLanguage) => {
                    void updateSettings({ ocrLanguage }).then(() =>
                      notifySaved(`OCR language set to ${ocrLanguage}.`)
                    );
                  }}
                />
              </div>

              <div>
                <label
                  htmlFor="options-processing-mode"
                  className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
                >
                  Processing Mode
                </label>
                <select
                  id="options-processing-mode"
                  value={settings.ocrMode}
                  onChange={(e) => {
                    const mode = e.target.value as OcrMode;
                    const title = mode === 'performance' ? 'Performance Mode' : 'Accuracy Mode';
                    void updateSettings({ ocrMode: mode }).then(() =>
                      notifySaved(`Switched to ${title}.`)
                    );
                  }}
                  className="w-full max-w-sm rounded-fluent border border-slate-300 bg-white px-3 py-2 text-xs dark:border-white/15 dark:bg-surface-dark"
                >
                  <option value="performance">Performance Mode (Faster)</option>
                  <option value="accuracy">Accuracy Mode (More processing)</option>
                </select>
              </div>
            </div>

            <div className="mt-4 divide-y divide-slate-200 border-t border-slate-200 pt-2 dark:divide-white/10 dark:border-white/10">
              <ToggleSwitch
                id="opt-auto-detect-lang"
                label="Auto-Detect Language Script"
                description="Automatically detect script (Latin, CJK, Cyrillic, Arabic) in OCR output."
                checked={settings.autoDetectLanguage}
                onChange={(v) => void updateSettings({ autoDetectLanguage: v })}
              />
              <ToggleSwitch
                id="opt-upscale"
                label="Upscale Small Text"
                description="Automatically 2x–3x upscale tiny UI text before OCR."
                checked={settings.preprocessing.upscaleSmallText}
                onChange={(v) =>
                  void updateSettings({
                    preprocessing: { ...settings.preprocessing, upscaleSmallText: v },
                  })
                }
              />
              <ToggleSwitch
                id="opt-adaptive"
                label="Adaptive Thresholding"
                description="Local binarization for uneven backgrounds. Low-confidence OCR automatically compares thresholded and grayscale variants."
                checked={settings.preprocessing.adaptiveThreshold}
                onChange={(v) =>
                  void updateSettings({
                    preprocessing: { ...settings.preprocessing, adaptiveThreshold: v },
                  })
                }
              />
              <ToggleSwitch
                id="opt-auto-rotate"
                label="Auto-Rotate Vertical Text"
                description="Detect and rotate 90° vertical text columns automatically."
                checked={settings.preprocessing.autoRotate}
                onChange={(v) =>
                  void updateSettings({
                    preprocessing: { ...settings.preprocessing, autoRotate: v },
                  })
                }
              />
            </div>
          </section>

          {/* Behavior & Clipboard */}
          <section className="fluent-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Sliders className="h-4 w-4 text-brand-500" aria-hidden="true" />
              <h2 className="text-base font-semibold">Capture & Clipboard Behavior</h2>
            </div>

            <div className="mb-3">
              <label
                htmlFor="opt-icon-click"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Extension Icon Click Action
              </label>
              <select
                id="opt-icon-click"
                value={settings.iconClickBehavior}
                onChange={(e) =>
                  void updateSettings({
                    iconClickBehavior: e.target.value as IconClickBehavior,
                  })
                }
                className="w-full max-w-sm rounded-fluent border border-slate-300 bg-white px-3 py-2 text-xs dark:border-white/15 dark:bg-surface-dark"
              >
                <option value="popup">Open Popup Menu (Capture, History, Language)</option>
                <option value="capture">Start Screen Capture Immediately (PowerToys style)</option>
              </select>
            </div>

            <div className="divide-y divide-slate-200 dark:divide-white/10">
              <ToggleSwitch
                id="opt-auto-copy"
                label="Auto Copy"
                description="Automatically copy extracted text to clipboard."
                checked={settings.autoCopy}
                onChange={(v) => void updateSettings({ autoCopy: v })}
              />
              <ToggleSwitch
                id="opt-auto-close"
                label="Auto Close Popup"
                description="Automatically close the popup window when starting capture."
                checked={settings.autoClosePopup}
                onChange={(v) => void updateSettings({ autoClosePopup: v })}
              />
              <ToggleSwitch
                id="opt-copy-toast"
                label="Copy Notification Toast"
                description='Show "Copied ✓" toast with quick actions after OCR.'
                checked={settings.showCopyNotification}
                onChange={(v) => void updateSettings({ showCopyNotification: v })}
              />
              <ToggleSwitch
                id="opt-history-toggle"
                label="Capture History"
                description="Save last 25 captures in local Chrome storage."
                checked={settings.historyEnabled}
                onChange={(v) => void updateSettings({ historyEnabled: v })}
              />
              <ToggleSwitch
                id="opt-pin-default"
                label="Pin Overlay by Default"
                description="Keep selection pinned for resizing/moving before pressing Enter."
                checked={settings.pinOverlayByDefault}
                onChange={(v) => void updateSettings({ pinOverlayByDefault: v })}
              />
            </div>
          </section>

          {/* Shortcut Help */}
          <section className="fluent-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Keyboard className="h-4 w-4 text-brand-500" aria-hidden="true" />
              <h2 className="text-base font-semibold">Keyboard Shortcut</h2>
            </div>
            <ShortcutRecorder
              value={settings.customShortcut}
              onChange={(customShortcut) => {
                void updateSettings({ customShortcut }).then(() =>
                  notifySaved(`Shortcut updated to ${customShortcut.display}.`)
                );
              }}
            />
          </section>

          {/* Theme & Accessibility */}
          <section className="fluent-card p-5">
            <div className="mb-3 flex items-center gap-2">
              <Palette className="h-4 w-4 text-brand-500" aria-hidden="true" />
              <h2 className="text-base font-semibold">Theme & Accessibility</h2>
            </div>

            <div className="mb-4">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200">
                Color Theme
              </span>
              <div className="flex gap-2">
                {(['auto', 'light', 'dark'] as ThemeMode[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={settings.theme === t}
                    onClick={() => void updateSettings({ theme: t })}
                    className={`rounded-fluent border px-4 py-1.5 text-xs font-semibold capitalize transition ${
                      settings.theme === t
                        ? 'border-brand-500 bg-brand-500 text-white'
                        : 'border-slate-300 bg-white text-slate-700 dark:border-white/15 dark:bg-surface-dark dark:text-slate-200'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-slate-200 border-t border-slate-200 pt-2 dark:divide-white/10 dark:border-white/10">
              <div className="flex items-center gap-2 py-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
                Accessibility Options
              </div>
              <ToggleSwitch
                id="opt-high-contrast"
                label="High Contrast Mode"
                description="Boosts contrast on overlay borders, badges, and UI controls."
                checked={settings.highContrastMode}
                onChange={(v) => void updateSettings({ highContrastMode: v })}
              />
              <ToggleSwitch
                id="opt-reduced-motion"
                label="Reduced Motion"
                description="Disables animations and transitions across overlay and UI."
                checked={settings.reducedMotion}
                onChange={(v) => void updateSettings({ reducedMotion: v })}
              />
              <ToggleSwitch
                id="opt-large-cursor"
                label="Large Crosshair Cursor"
                description="Uses a high-visibility 48px crosshair cursor during screen capture."
                checked={settings.largeCursor}
                onChange={(v) => void updateSettings({ largeCursor: v })}
              />
            </div>
          </section>

          {/* Local History Management */}
          <section className="fluent-card p-5">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-brand-500" aria-hidden="true" />
                <h2 className="text-base font-semibold">Local Capture History ({items.length})</h2>
              </div>
            </div>
            <HistoryList
              items={filteredItems}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onDelete={deleteItem}
              onClearAll={clearAll}
            />
          </section>

          {/* Security Footer */}
          <footer className="flex items-center justify-between rounded-fluentLg border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs text-emerald-900 dark:border-emerald-500/20 dark:bg-emerald-950/30 dark:text-emerald-200">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Snaptext performs all OCR locally via WebAssembly. Zero network requests, zero
                telemetry, zero tracking.
              </span>
            </div>
            <span className="font-mono font-semibold">v1.0.0</span>
          </footer>
        </div>
      </div>
    </div>
  );
};
