import type { HistoryRepository, SettingsRepository } from '@/storage';
import type {
  HistoryItem,
  OcrResult,
  RuntimeMessage,
  RuntimeResponse,
  SelectionRect,
  SnaptextSettings,
  ViewportMetrics,
} from '@/types';
import { SnaptextError } from '@/types';
import { deserializeError, isCapturableUrl, isSelectionValid } from '@/utils';
import type { OffscreenManager } from './offscreenManager';

export interface CaptureSession {
  tabId: number;
  windowId: number;
  url: string;
  title: string;
  screenshotDataUrl: string;
  zoomFactor: number;
  createdAt: number;
}

export interface CaptureCoordinatorDeps {
  settingsRepo: SettingsRepository;
  historyRepo: HistoryRepository;
  offscreen: Pick<OffscreenManager, 'ensureExists' | 'assertSupported'>;
  queryActiveTab: () => Promise<chrome.tabs.Tab | undefined>;
  getTab: (tabId: number) => Promise<chrome.tabs.Tab>;
  captureVisibleTab: (windowId: number) => Promise<string>;
  getTabZoom: (tabId: number) => Promise<number>;
  injectContentScript: (tabId: number) => Promise<void>;
  sendToTab: <T = unknown>(tabId: number, message: RuntimeMessage) => Promise<T>;
  sendToRuntime: <T = unknown>(message: RuntimeMessage) => Promise<RuntimeResponse<T>>;
  setActionPopup: (popup: string) => Promise<void>;
}

export class CaptureCoordinator {
  private readonly deps: CaptureCoordinatorDeps;
  private readonly sessions = new Map<number, CaptureSession>();
  private lastActiveCaptureTabId: number | null = null;

  constructor(deps: CaptureCoordinatorDeps) {
    this.deps = deps;
  }

  getLastActiveCaptureTabId(): number | null {
    return this.lastActiveCaptureTabId;
  }

  async syncIconBehavior(settings?: SnaptextSettings): Promise<void> {
    const resolved = settings ?? (await this.deps.settingsRepo.get());
    const popupPath = resolved.iconClickBehavior === 'capture' ? '' : 'src/popup/index.html';
    await this.deps.setActionPopup(popupPath);
  }

  async startCapture(explicitTabId?: number): Promise<{ tabId: number }> {
    this.deps.offscreen.assertSupported();

    const tab =
      explicitTabId !== undefined
        ? await this.deps.getTab(explicitTabId)
        : await this.deps.queryActiveTab();

    if (!tab?.id) {
      throw new SnaptextError('PERMISSION_DENIED', 'No active browser tab found to capture.', true);
    }

    if (!isCapturableUrl(tab.url)) {
      throw new SnaptextError(
        'PERMISSION_DENIED',
        'Chrome blocks capture on system pages (chrome://, edge://) and the Chrome Web Store.',
        false
      );
    }

    const settings = await this.deps.settingsRepo.get();

    // Capture the visible screen immediately while user gesture / activeTab is fresh
    let screenshotDataUrl: string;
    try {
      screenshotDataUrl = await this.deps.captureVisibleTab(tab.windowId);
    } catch (err) {
      throw new SnaptextError(
        'PERMISSION_DENIED',
        'Screen capture permission was denied for this tab.',
        true,
        err instanceof Error ? err.message : String(err)
      );
    }

    const zoomFactor = await this.deps.getTabZoom(tab.id).catch(() => 1);
    const session: CaptureSession = {
      tabId: tab.id,
      windowId: tab.windowId,
      url: tab.url ?? '',
      title: tab.title ?? 'Captured Page',
      screenshotDataUrl,
      zoomFactor,
      createdAt: Date.now(),
    };
    this.sessions.set(tab.id, session);
    this.lastActiveCaptureTabId = tab.id;

    // Pre-warm offscreen Tesseract worker in parallel while user drags selection
    void this.prewarmOffscreen(settings.ocrLanguage);

    try {
      await this.deps.injectContentScript(tab.id);
      await this.deps.sendToTab(tab.id, {
        type: 'INIT_OVERLAY',
        screenshotDataUrl,
        settings,
        zoomFactor,
      });
    } catch (err) {
      throw new SnaptextError(
        'PERMISSION_DENIED',
        'Unable to display capture overlay on this page. Refresh the tab and try again.',
        true,
        err instanceof Error ? err.message : String(err)
      );
    }

    return { tabId: tab.id };
  }

  async recaptureVisibleTab(tabId: number): Promise<{ screenshotDataUrl: string; zoomFactor: number }> {
    const tab = await this.deps.getTab(tabId);
    if (!tab.id || !isCapturableUrl(tab.url)) {
      throw new SnaptextError('PERMISSION_DENIED', 'Cannot recapture this tab.', false);
    }

    const screenshotDataUrl = await this.deps.captureVisibleTab(tab.windowId);
    const zoomFactor = await this.deps.getTabZoom(tab.id).catch(() => 1);

    this.sessions.set(tab.id, {
      tabId: tab.id,
      windowId: tab.windowId,
      url: tab.url ?? '',
      title: tab.title ?? 'Captured Page',
      screenshotDataUrl,
      zoomFactor,
      createdAt: Date.now(),
    });
    this.lastActiveCaptureTabId = tab.id;

    return { screenshotDataUrl, zoomFactor };
  }

  async runOcr(params: {
    tabId: number;
    rect: SelectionRect;
    viewport: ViewportMetrics;
    languageOverride?: SnaptextSettings['ocrLanguage'];
    ocrModeOverride?: SnaptextSettings['ocrMode'];
    screenshotDataUrl?: string;
  }): Promise<{ result: OcrResult; historyItem?: HistoryItem }> {
    if (!isSelectionValid(params.rect)) {
      throw new SnaptextError(
        'INVALID_SELECTION',
        'Selected region is too small. Drag a larger area around the text.',
        true
      );
    }

    const session = this.sessions.get(params.tabId);
    const screenshotDataUrl = params.screenshotDataUrl ?? session?.screenshotDataUrl;
    if (!screenshotDataUrl) {
      throw new SnaptextError(
        'OCR_FAILED',
        'Capture session expired. Please start capture again.',
        true
      );
    }

    const settings = await this.deps.settingsRepo.get();
    await this.deps.offscreen.ensureExists();

    const response = await this.deps.sendToRuntime<OcrResult>({
      type: 'OFFSCREEN_RUN_OCR',
      screenshotDataUrl,
      rect: params.rect,
      viewport: params.viewport,
      settings,
      ...(params.languageOverride !== undefined ? { languageOverride: params.languageOverride } : {}),
      ...(params.ocrModeOverride !== undefined ? { ocrModeOverride: params.ocrModeOverride } : {}),
    });

    if (!response.ok) {
      throw deserializeError(response.error);
    }

    const result = response.data;
    let historyItem: HistoryItem | undefined;

    if (settings.historyEnabled && result.text.trim().length > 0) {
      historyItem = await this.deps.historyRepo.add(
        {
          text: result.text,
          confidence: result.confidence,
          language: result.detectedLanguage,
          sourceUrl: session?.url ?? '',
          sourceTitle: session?.title ?? 'Captured Screen',
        },
        settings.maxHistoryItems
      );
    }

    return historyItem ? { result, historyItem } : { result };
  }

  clearSession(tabId: number): void {
    this.sessions.delete(tabId);
  }

  private async prewarmOffscreen(language: SnaptextSettings['ocrLanguage']): Promise<void> {
    try {
      await this.deps.offscreen.ensureExists();
      await this.deps.sendToRuntime({ type: 'OFFSCREEN_PREWARM', language });
    } catch {
      // Non-fatal; full OCR flow will report any compatibility issue
    }
  }
}
