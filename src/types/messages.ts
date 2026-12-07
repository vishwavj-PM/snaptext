import type {
  HistoryItem,
  OcrProgressEvent,
  OcrResult,
  SelectionRect,
  SerializedSnaptextError,
  ViewportMetrics,
} from './capture';
import type { OcrLanguageCode, OcrMode, SnaptextSettings } from './settings';

export type RuntimeMessage =
  | { type: 'PING_SNAPTEXT' }
  | { type: 'START_CAPTURE'; tabId?: number; source?: 'popup' | 'shortcut' | 'action' | 'retry' }
  | { type: 'CANCEL_CAPTURE'; reason?: string }
  | {
      type: 'INIT_OVERLAY';
      screenshotDataUrl: string;
      settings: SnaptextSettings;
      zoomFactor: number;
    }
  | {
      type: 'RUN_CAPTURE_OCR';
      rect: SelectionRect;
      viewport: ViewportMetrics;
      language?: OcrLanguageCode;
      ocrMode?: OcrMode;
      screenshotDataUrl?: string;
    }
  | {
      type: 'OFFSCREEN_PREWARM';
      language: OcrLanguageCode;
    }
  | {
      type: 'OFFSCREEN_RUN_OCR';
      screenshotDataUrl: string;
      rect: SelectionRect;
      viewport: ViewportMetrics;
      settings: SnaptextSettings;
      languageOverride?: OcrLanguageCode;
      ocrModeOverride?: OcrMode;
    }
  | {
      type: 'OFFSCREEN_COPY_CLIPBOARD';
      text: string;
    }
  | { type: 'OCR_PROGRESS'; event: OcrProgressEvent }
  | {
      type: 'CAPTURE_COMPLETE';
      result: OcrResult;
      historyItem?: HistoryItem;
    }
  | {
      type: 'CAPTURE_ERROR';
      error: SerializedSnaptextError;
    }
  | { type: 'OPEN_HISTORY' }
  | { type: 'OPEN_OPTIONS' }
  | { type: 'GET_SETTINGS' }
  | { type: 'UPDATE_SETTINGS'; patch: Partial<SnaptextSettings> }
  | { type: 'RESET_SETTINGS' }
  | { type: 'RECAPTURE_VISIBLE_TAB' };

export type RuntimeResponse<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: SerializedSnaptextError };
