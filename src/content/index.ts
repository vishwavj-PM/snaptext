import { sendRuntimeMessage } from '@/services';
import { settingsRepository } from '@/storage';
import type { RuntimeMessage, RuntimeResponse, SnaptextSettings } from '@/types';
import { matchesShortcut } from '@/utils';
import { OverlayController } from './overlayController';

declare global {
  interface Window {
    __SNAPTEXT_MOUNTED__?: boolean;
  }
}

if (!window.__SNAPTEXT_MOUNTED__) {
  window.__SNAPTEXT_MOUNTED__ = true;

  const controller = new OverlayController();
  let cachedSettings: SnaptextSettings | null = null;

  void settingsRepository.get().then((s) => {
    cachedSettings = s;
  });

  settingsRepository.subscribe((next) => {
    cachedSettings = next;
  });

  // Configurable in-page fallback shortcut listener in addition to Chrome commands
  window.addEventListener(
    'keydown',
    (event) => {
      if (!cachedSettings) return;
      const target = event.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (isEditable) return;

      if (matchesShortcut(event, cachedSettings.customShortcut)) {
        event.preventDefault();
        void sendRuntimeMessage({ type: 'START_CAPTURE', source: 'shortcut' });
      }
    },
    true
  );

  chrome.runtime.onMessage.addListener(
    (
      message: RuntimeMessage | { type: 'PING_SNAPTEXT' },
      _sender,
      sendResponse: (response: RuntimeResponse | { pong: true }) => void
    ): boolean => {
      if (message.type === 'PING_SNAPTEXT') {
        sendResponse({ pong: true });
        return false;
      }

      if (message.type === 'INIT_OVERLAY') {
        cachedSettings = message.settings;
        controller.open(message.screenshotDataUrl, message.settings, message.zoomFactor);
        sendResponse({ ok: true, data: { mounted: true } });
        return false;
      }

      if (message.type === 'OCR_PROGRESS') {
        controller.handleProgress(message.event);
        return false;
      }

      if (message.type === 'CANCEL_CAPTURE') {
        controller.closeOverlayOnly();
        sendResponse({ ok: true, data: { cancelled: true } });
        return false;
      }

      return false;
    }
  );
}
