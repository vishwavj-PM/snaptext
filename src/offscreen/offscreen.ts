import { LocalTesseractEngine } from '@/ocr';
import { clipboardService } from '@/services';
import type { OcrProgressEvent, RuntimeMessage, RuntimeResponse } from '@/types';
import { serializeError } from '@/utils';

const ocrEngine = new LocalTesseractEngine();

function emitProgress(event: OcrProgressEvent): void {
  chrome.runtime.sendMessage<RuntimeMessage>({ type: 'OCR_PROGRESS', event }).catch(() => {
    // Ignore when no UI listener is open
  });
}

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    _sender,
    sendResponse: (response: RuntimeResponse) => void
  ): boolean => {
    if (message.type === 'OFFSCREEN_PREWARM') {
      void ocrEngine
        .prewarm(message.language)
        .then(() => {
          sendResponse({ ok: true, data: { prewarmed: true } });
        })
        .catch((err: unknown) => {
          sendResponse({ ok: false, error: serializeError(err) });
        });
      return true;
    }

    if (message.type === 'OFFSCREEN_RUN_OCR') {
      void (async () => {
        try {
          const result = await ocrEngine.recognize({
            screenshotDataUrl: message.screenshotDataUrl,
            rect: message.rect,
            viewport: message.viewport,
            settings: message.settings,
            ...(message.languageOverride !== undefined
              ? { languageOverride: message.languageOverride }
              : {}),
            ...(message.ocrModeOverride !== undefined
              ? { ocrModeOverride: message.ocrModeOverride }
              : {}),
            onProgress: emitProgress,
          });

          if (message.settings.autoCopy) {
            try {
              await clipboardService.writeText(result.text);
              result.copiedToClipboard = true;
            } catch {
              // Content script will attempt tab-focused clipboard copy as fallback
              result.copiedToClipboard = false;
            }
          }

          sendResponse({ ok: true, data: result });
        } catch (err) {
          sendResponse({ ok: false, error: serializeError(err) });
        }
      })();
      return true;
    }

    if (message.type === 'OFFSCREEN_COPY_CLIPBOARD') {
      void clipboardService
        .writeText(message.text)
        .then(() => {
          sendResponse({ ok: true, data: { copied: true } });
        })
        .catch((err: unknown) => {
          sendResponse({ ok: false, error: serializeError(err) });
        });
      return true;
    }

    return false;
  }
);
