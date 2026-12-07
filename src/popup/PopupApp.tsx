import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  History,
  Info,
  ScanText,
  Settings,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { HistoryList, LanguageSelect, StatusBanner, ToggleSwitch } from '@/components';
import { useHistory, useSettings, useTheme } from '@/hooks';
import { clipboardService, sendRuntimeMessage } from '@/services';
import { historyRepository, settingsRepository } from '@/storage';
import type { OcrLanguageCode, OcrMode } from '@/types';
import { serializeError } from '@/utils';

type PopupTab = 'capture' | 'history' | 'settings' | 'about';

interface PopupAppProps {
  initialTab?: PopupTab;
  settingsRepo?: typeof settingsRepository;
  historyRepo?: typeof historyRepository;
}

export const PopupApp: React.FC<PopupAppProps> = ({
  initialTab,
  settingsRepo = settingsRepository,
  historyRepo = historyRepository,
}) => {
  const { settings, updateSettings } = useSettings(settingsRepo);
  const { items, filteredItems, searchQuery, setSearchQuery, deleteItem, clearAll } =
    useHistory(historyRepo);

  useTheme(settings.theme, settings.highContrastMode, settings.reducedMotion);

  const [activeTab, setActiveTab] = useState<PopupTab>(() => {
    if (initialTab) return initialTab;
    return typeof window !== 'undefined' && window.location.hash === '#history'
      ? 'history'
      : 'capture';
  });
  const [capturing, setCapturing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedRecentId, setCopiedRecentId] = useState<string | null>(null);

  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#history') {
        setActiveTab('history');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleStartCapture = async () => {
    setErrorMessage(null);
    setCapturing(true);
    try {
      await sendRuntimeMessage({ type: 'START_CAPTURE', source: 'popup' });
      if (settings.autoClosePopup && typeof window !== 'undefined') {
        window.close();
      }
    } catch (err) {
      setErrorMessage(serializeError(err).message);
    } finally {
      setCapturing(false);
    }
  };

  const handleOpenOptions = () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.openOptionsPage) {
      void chrome.runtime.openOptionsPage();
    } else {
      void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
    }
  };

  const recentItems = items.slice(0, 3);

  return (
    <div className="flex min-h-[480px] w-full flex-col bg-surface-subtle text-slate-900 dark:bg-surface-dark dark:text-slate-100">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-white/10 dark:bg-surface-darkSubtle">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-fluent bg-brand-500 text-white shadow-sm">
            <ScanText className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-sm font-bold leading-tight">SnapText</h1>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Copy Text from Screen
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleOpenOptions}
          aria-label="Open full settings"
          title="Open Options"
          className="fluent-btn-secondary px-2.5 py-1.5"
        >
          <Settings className="h-3.5 w-3.5" aria-hidden="true" />
          Options
        </button>
      </header>

      {/* Navigation Tabs */}
      <nav
        aria-label="Popup sections"
        className="grid grid-cols-4 gap-1 border-b border-slate-200 bg-white px-3 py-1.5 dark:border-white/10 dark:bg-surface-darkSubtle"
      >
        {(
          [
            { id: 'capture', label: 'Capture', icon: Camera },
            { id: 'history', label: `History (${items.length})`, icon: History },
            { id: 'settings', label: 'Settings', icon: Settings },
            { id: 'about', label: 'About', icon: Info },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center justify-center gap-1 rounded-fluent px-2 py-1.5 text-xs font-medium transition ${
                active
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-white/10'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className="flex-1 space-y-3 p-3.5">
        {errorMessage ? (
          <StatusBanner
            variant="error"
            message={errorMessage}
            onRetry={() => void handleStartCapture()}
            onDismiss={() => setErrorMessage(null)}
          />
        ) : null}

        {activeTab === 'capture' ? (
          <div className="animate-fade-slide-up space-y-3">
            {/* Hero Capture Action */}
            <section className="fluent-card p-3.5">
              <button
                type="button"
                onClick={() => void handleStartCapture()}
                disabled={capturing}
                className="fluent-btn-primary w-full py-2.5 text-sm shadow-sm"
              >
                <Camera className="h-4 w-4" aria-hidden="true" />
                {capturing ? 'Starting Capture…' : 'Capture Screen'}
                <kbd className="ml-auto rounded bg-white/20 px-1.5 py-0.5 font-mono text-[11px]">
                  {settings.customShortcut.display}
                </kbd>
              </button>

              <div className="mt-3 grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="popup-language"
                    className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    OCR Language
                  </label>
                  <LanguageSelect
                    id="popup-language"
                    compact
                    value={settings.ocrLanguage}
                    onChange={(lang: OcrLanguageCode) => void updateSettings({ ocrLanguage: lang })}
                  />
                </div>
                <div>
                  <label
                    htmlFor="popup-processing-mode"
                    className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                  >
                    Processing Mode
                  </label>
                  <select
                    id="popup-processing-mode"
                    value={settings.ocrMode}
                    onChange={(e) =>
                      void updateSettings({ ocrMode: e.target.value as OcrMode })
                    }
                    className="w-full rounded-fluent border border-slate-300 bg-white px-2 py-1.5 text-[11px] dark:border-white/15 dark:bg-surface-dark"
                  >
                    <option value="performance">Performance Mode (Faster)</option>
                    <option value="accuracy">Accuracy Mode</option>
                  </select>
                </div>
              </div>
            </section>

            {/* Recent Captures */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Recent Captures
                </h2>
                {items.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="text-xs font-medium text-brand-500 hover:underline"
                  >
                    View All ({items.length})
                  </button>
                ) : null}
              </div>

              {recentItems.length === 0 ? (
                <div className="fluent-card p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                  Press <kbd className="rounded border px-1 py-0.5 font-mono">{settings.customShortcut.display}</kbd> or click{' '}
                  <strong>Capture Screen</strong> to extract text from any page.
                </div>
              ) : (
                <ul className="space-y-2">
                  {recentItems.map((item) => (
                    <li key={item.id} className="fluent-card p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                          {item.sourceTitle || 'Screen Capture'}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            void clipboardService.writeText(item.text).then(() => {
                              setCopiedRecentId(item.id);
                              setTimeout(() => setCopiedRecentId(null), 1300);
                            });
                          }}
                          className="fluent-btn-secondary px-2 py-0.5 text-[11px]"
                        >
                          {copiedRecentId === item.id ? (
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
                      </div>
                      <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-slate-600 dark:text-slate-300">
                        {item.text}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        ) : null}

        {activeTab === 'history' ? (
          <div className="animate-fade-slide-up">
            <HistoryList
              compact
              items={filteredItems}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onDelete={deleteItem}
              onClearAll={clearAll}
            />
          </div>
        ) : null}

        {activeTab === 'settings' ? (
          <div className="animate-fade-slide-up space-y-3">
            <section className="fluent-card divide-y divide-slate-200 px-3.5 py-2 dark:divide-white/10">
              <ToggleSwitch
                id="popup-auto-copy"
                label="Auto Copy to Clipboard"
                description="Immediately copy extracted text after OCR completes."
                checked={settings.autoCopy}
                onChange={(checked) => void updateSettings({ autoCopy: checked })}
              />
              <ToggleSwitch
                id="popup-history-toggle"
                label="Save Capture History"
                description={`Store up to ${settings.maxHistoryItems} captures locally.`}
                checked={settings.historyEnabled}
                onChange={(checked) => void updateSettings({ historyEnabled: checked })}
              />
            </section>

            <section className="fluent-card p-3.5">
              <label
                htmlFor="popup-theme-select"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
              >
                Appearance Theme
              </label>
              <select
                id="popup-theme-select"
                value={settings.theme}
                onChange={(e) =>
                  void updateSettings({ theme: e.target.value as typeof settings.theme })
                }
                className="w-full rounded-fluent border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-white/15 dark:bg-surface-dark"
              >
                <option value="auto">Auto (System)</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>

              <button
                type="button"
                onClick={handleOpenOptions}
                className="fluent-btn-secondary mt-3 w-full py-2 text-xs"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Open Full Options & Accessibility Settings
              </button>
            </section>
          </div>
        ) : null}

        {activeTab === 'about' ? (
          <div className="animate-fade-slide-up space-y-3">
            <section className="fluent-card space-y-2.5 p-4 text-xs">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <ShieldCheck className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                Zero-Server Privacy Guarantee
              </div>
              <p className="leading-relaxed text-slate-600 dark:text-slate-300">
                <strong>SnapText v1.0.0</strong> runs Tesseract WebAssembly OCR completely inside
                your local Chrome Offscreen Document. No screenshots, text, telemetry, cookies, or
                analytics ever leave your device.
              </p>
              <ul className="list-disc space-y-1 pl-4 text-slate-600 dark:text-slate-300">
                <li>Global Shortcut: <kbd className="rounded border px-1 font-mono">{settings.customShortcut.display}</kbd></li>
                <li>Hold <kbd className="rounded border px-1 font-mono">Space</kbd> while dragging to move selection</li>
                <li>Press <kbd className="rounded border px-1 font-mono">Esc</kbd> anytime to cancel</li>
                <li>MIT Licensed Open Source Chrome Extension (MV3)</li>
              </ul>
            </section>
          </div>
        ) : null}
      </main>
    </div>
  );
};
