import { historyRepository, settingsRepository } from '@/storage';
import type { RuntimeMessage, RuntimeResponse } from '@/types';
import { serializeError } from '@/utils';
import { CaptureCoordinator } from './captureCoordinator';
import { offscreenManager } from './offscreenManager';

const coordinator = new CaptureCoordinator({
  settingsRepo: settingsRepository,
  historyRepo: historyRepository,
  offscreen: offscreenManager,
  queryActiveTab: async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  },
  getTab: (tabId) => chrome.tabs.get(tabId),
  captureVisibleTab: (windowId) => chrome.tabs.captureVisibleTab(windowId, { format: 'png' }),
  getTabZoom: (tabId) => chrome.tabs.getZoom(tabId),
  injectContentScript: async (tabId) => {
    // Probe whether content script is already mounted to avoid duplicate mounts
    try {
      await chrome.tabs.sendMessage<RuntimeMessage, { pong: true }>(tabId, {
        type: 'PING_SNAPTEXT',
      });
      return;
    } catch {
      // Not injected yet
    }
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content.js'],
    });
  },
  sendToTab: async <T>(tabId: number, message: RuntimeMessage) => {
    return chrome.tabs.sendMessage<RuntimeMessage, T>(tabId, message);
  },
  sendToRuntime: async <T>(message: RuntimeMessage) => {
    return chrome.runtime.sendMessage<RuntimeMessage, RuntimeResponse<T>>(message);
  },
  setActionPopup: (popup) => chrome.action.setPopup({ popup }),
});

async function triggerCaptureFromBackground(tabId?: number): Promise<void> {
  try {
    await coordinator.startCapture(tabId);
  } catch (err) {
    const serialized = serializeError(err);
    // Show subtle badge alert if triggered via shortcut/action on a restricted page
    await chrome.action.setBadgeText({ text: '!' });
    await chrome.action.setBadgeBackgroundColor({ color: '#d13438' });
    await chrome.action.setTitle({ title: `SnapText: ${serialized.message}` });
    setTimeout(() => {
      void chrome.action.setBadgeText({ text: '' });
      void chrome.action.setTitle({ title: 'SnapText – Copy Text from Screen (Alt+C)' });
    }, 3500);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  void coordinator.syncIconBehavior();
});

chrome.runtime.onStartup.addListener(() => {
  void coordinator.syncIconBehavior();
});

settingsRepository.subscribe((settings) => {
  void coordinator.syncIconBehavior(settings);
});

chrome.action.onClicked.addListener((tab) => {
  void triggerCaptureFromBackground(tab.id);
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'start-capture') {
    void triggerCaptureFromBackground();
  }
});

chrome.tabs.onRemoved.addListener((tabId) => {
  coordinator.clearSession(tabId);
});

chrome.runtime.onMessage.addListener(
  (
    message: RuntimeMessage,
    sender,
    sendResponse: (response: RuntimeResponse) => void
  ): boolean => {
    switch (message.type) {
      case 'START_CAPTURE': {
        void coordinator
          .startCapture(message.tabId ?? sender.tab?.id)
          .then((data) => {
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'RUN_CAPTURE_OCR': {
        const tabId = sender.tab?.id ?? coordinator.getLastActiveCaptureTabId();
        if (tabId === null) {
          sendResponse({
            ok: false,
            error: {
              code: 'OCR_FAILED',
              message: 'No active tab associated with this capture.',
              recoverable: true,
            },
          });
          return false;
        }
        void coordinator
          .runOcr({
            tabId,
            rect: message.rect,
            viewport: message.viewport,
            ...(message.language !== undefined ? { languageOverride: message.language } : {}),
            ...(message.ocrMode !== undefined ? { ocrModeOverride: message.ocrMode } : {}),
            ...(message.screenshotDataUrl !== undefined
              ? { screenshotDataUrl: message.screenshotDataUrl }
              : {}),
          })
          .then((data) => {
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'RECAPTURE_VISIBLE_TAB': {
        const tabId = sender.tab?.id ?? coordinator.getLastActiveCaptureTabId();
        if (tabId === null) {
          sendResponse({
            ok: false,
            error: {
              code: 'PERMISSION_DENIED',
              message: 'No active tab to recapture.',
              recoverable: true,
            },
          });
          return false;
        }
        void coordinator
          .recaptureVisibleTab(tabId)
          .then((data) => {
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'OCR_PROGRESS': {
        const activeTabId = coordinator.getLastActiveCaptureTabId();
        if (activeTabId !== null) {
          chrome.tabs.sendMessage(activeTabId, message).catch(() => {
            // Tab closed or overlay dismissed
          });
        }
        return false;
      }

      case 'OPEN_OPTIONS': {
        void chrome.runtime
          .openOptionsPage()
          .then(() => {
            sendResponse({ ok: true, data: { opened: true } });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'OPEN_HISTORY': {
        const url = chrome.runtime.getURL('src/popup/index.html#history');
        void chrome.tabs
          .create({ url })
          .then(() => {
            sendResponse({ ok: true, data: { opened: true } });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'GET_SETTINGS': {
        void settingsRepository
          .get()
          .then((data) => {
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'UPDATE_SETTINGS': {
        void settingsRepository
          .update(message.patch)
          .then((data) => {
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      case 'RESET_SETTINGS': {
        void settingsRepository
          .reset()
          .then((data) => {
            sendResponse({ ok: true, data });
          })
          .catch((err: unknown) => {
            sendResponse({ ok: false, error: serializeError(err) });
          });
        return true;
      }

      default:
        return false;
    }
  }
);
