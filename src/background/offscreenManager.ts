import { SnaptextError } from '@/types';

const OFFSCREEN_PATH = 'src/offscreen/index.html';

export class OffscreenManager {
  private creatingPromise: Promise<void> | null = null;

  assertSupported(): void {
    const offscreenApi =
      typeof chrome !== 'undefined'
        ? (chrome as { offscreen?: typeof chrome.offscreen }).offscreen
        : undefined;
    if (!offscreenApi || typeof WebAssembly === 'undefined') {
      throw new SnaptextError(
        'BROWSER_INCOMPATIBLE',
        'Chrome Offscreen Document or WebAssembly is not supported in this browser.',
        false
      );
    }
  }

  async ensureExists(): Promise<void> {
    this.assertSupported();

    const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_PATH);
    if (typeof chrome.runtime.getContexts === 'function') {
      const contexts = await chrome.runtime.getContexts({
        contextTypes: [chrome.runtime.ContextType.OFFSCREEN_DOCUMENT],
        documentUrls: [offscreenUrl],
      });
      if (contexts.length > 0) {
        return;
      }
    }

    if (this.creatingPromise) {
      await this.creatingPromise;
      return;
    }

    this.creatingPromise = (async () => {
      try {
        await chrome.offscreen.createDocument({
          url: OFFSCREEN_PATH,
          reasons: [
            chrome.offscreen.Reason.CLIPBOARD,
            chrome.offscreen.Reason.WORKERS,
          ],
          justification:
            'Run local offline Tesseract.js WebAssembly OCR in a dedicated worker and perform fallback clipboard writes.',
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (!message.toLowerCase().includes('only a single offscreen')) {
          throw err;
        }
      } finally {
        this.creatingPromise = null;
      }
    })();

    await this.creatingPromise;
  }
}

export const offscreenManager = new OffscreenManager();
