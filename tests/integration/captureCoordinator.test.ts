import { describe, expect, it, vi } from 'vitest';
import { CaptureCoordinator } from '@/background/captureCoordinator';
import { HistoryRepository, MemoryStorageAreaAdapter, SettingsRepository } from '@/storage';
import { SnaptextError, type OcrResult } from '@/types';

function createDeps(overrides?: Partial<ConstructorParameters<typeof CaptureCoordinator>[0]>) {
  const settingsRepo = new SettingsRepository(new MemoryStorageAreaAdapter());
  const historyRepo = new HistoryRepository(new MemoryStorageAreaAdapter());

  const mockOcrResult: OcrResult = {
    text: 'Extracted invoice #402',
    confidence: 97,
    detectedLanguage: 'eng',
    durationMs: 85,
    preprocessDurationMs: 12,
    wasRotated: false,
    wasInverted: false,
    upscaleFactor: 1,
    copiedToClipboard: true,
    warnings: [],
  };

  const deps: ConstructorParameters<typeof CaptureCoordinator>[0] = {
    settingsRepo,
    historyRepo,
    offscreen: {
      assertSupported: vi.fn(),
      ensureExists: vi.fn().mockResolvedValue(undefined),
    },
    queryActiveTab: vi.fn().mockResolvedValue({
      id: 42,
      windowId: 1,
      url: 'https://example.com/docs',
      title: 'Example Docs',
    }),
    getTab: vi.fn().mockResolvedValue({
      id: 42,
      windowId: 1,
      url: 'https://example.com/docs',
      title: 'Example Docs',
    }),
    captureVisibleTab: vi.fn().mockResolvedValue('data:image/png;base64,MOCK'),
    getTabZoom: vi.fn().mockResolvedValue(1.25),
    injectContentScript: vi.fn().mockResolvedValue(undefined),
    sendToTab: vi.fn().mockResolvedValue({ ok: true }),
    sendToRuntime: vi.fn().mockResolvedValue({ ok: true, data: mockOcrResult }),
    setActionPopup: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };

  return { deps, settingsRepo, historyRepo };
}

describe('CaptureCoordinator integration flow', () => {
  it('captures tab, injects overlay, runs OCR, and persists history', async () => {
    const { deps, historyRepo } = createDeps();
    const coordinator = new CaptureCoordinator(deps);

    const started = await coordinator.startCapture();
    expect(started.tabId).toBe(42);
    expect(deps.captureVisibleTab).toHaveBeenCalledWith(1);
    expect(deps.injectContentScript).toHaveBeenCalledWith(42);
    expect(deps.sendToTab).toHaveBeenCalledWith(
      42,
      expect.objectContaining({ type: 'INIT_OVERLAY', zoomFactor: 1.25 })
    );

    const ocrOut = await coordinator.runOcr({
      tabId: 42,
      rect: { x: 20, y: 20, width: 200, height: 60 },
      viewport: { viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1.25, zoomFactor: 1.25 },
    });

    expect(ocrOut.result.text).toBe('Extracted invoice #402');
    expect(ocrOut.historyItem?.sourceTitle).toBe('Example Docs');

    const stored = await historyRepo.list();
    expect(stored).toHaveLength(1);
  });

  it('rejects restricted chrome:// pages with PERMISSION_DENIED', async () => {
    const { deps } = createDeps({
      queryActiveTab: vi.fn().mockResolvedValue({
        id: 7,
        windowId: 1,
        url: 'chrome://settings',
        title: 'Settings',
      }),
    });
    const coordinator = new CaptureCoordinator(deps);

    await expect(coordinator.startCapture()).rejects.toMatchObject({
      code: 'PERMISSION_DENIED',
    } satisfies Partial<SnaptextError>);
  });

  it('handles browser incompatibility when offscreen API is unavailable', async () => {
    const { deps } = createDeps({
      offscreen: {
        assertSupported: () => {
          throw new SnaptextError('BROWSER_INCOMPATIBLE', 'Unsupported', false);
        },
        ensureExists: vi.fn(),
      },
    });
    const coordinator = new CaptureCoordinator(deps);

    await expect(coordinator.startCapture()).rejects.toMatchObject({
      code: 'BROWSER_INCOMPATIBLE',
    } satisfies Partial<SnaptextError>);
  });

  it('clears session safely on tab refresh/close and rejects invalid selections', async () => {
    const { deps } = createDeps();
    const coordinator = new CaptureCoordinator(deps);
    await coordinator.startCapture();

    await expect(
      coordinator.runOcr({
        tabId: 42,
        rect: { x: 5, y: 5, width: 2, height: 2 },
        viewport: { viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1, zoomFactor: 1 },
      })
    ).rejects.toMatchObject({ code: 'INVALID_SELECTION' } satisfies Partial<SnaptextError>);

    coordinator.clearSession(42);
    await expect(
      coordinator.runOcr({
        tabId: 42,
        rect: { x: 5, y: 5, width: 100, height: 50 },
        viewport: { viewportWidth: 1280, viewportHeight: 720, devicePixelRatio: 1, zoomFactor: 1 },
      })
    ).rejects.toMatchObject({ code: 'OCR_FAILED' } satisfies Partial<SnaptextError>);
  });

  it('syncs action popup for instant capture vs popup menu mode', async () => {
    const { deps, settingsRepo } = createDeps();
    const coordinator = new CaptureCoordinator(deps);

    await settingsRepo.update({ iconClickBehavior: 'capture' });
    await coordinator.syncIconBehavior();
    expect(deps.setActionPopup).toHaveBeenCalledWith('');

    await settingsRepo.update({ iconClickBehavior: 'popup' });
    await coordinator.syncIconBehavior();
    expect(deps.setActionPopup).toHaveBeenCalledWith('src/popup/index.html');
  });
});
