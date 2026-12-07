import type { OcrLanguageCode, OcrMode } from './settings';

export interface SelectionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ViewportMetrics {
  viewportWidth: number;
  viewportHeight: number;
  devicePixelRatio: number;
  zoomFactor: number;
  screenLeft?: number;
  screenTop?: number;
}

export interface CaptureRegionPayload {
  screenshotDataUrl: string;
  rect: SelectionRect;
  viewport: ViewportMetrics;
  language: OcrLanguageCode;
  autoDetectLanguage: boolean;
  ocrMode: OcrMode;
  batchIndex?: number;
}

export interface OcrResult {
  text: string;
  confidence: number;
  detectedLanguage: OcrLanguageCode;
  durationMs: number;
  preprocessDurationMs: number;
  wasRotated: boolean;
  wasInverted: boolean;
  upscaleFactor: number;
  copiedToClipboard: boolean;
  warnings: string[];
}

export interface HistoryItem {
  id: string;
  text: string;
  confidence: number;
  language: OcrLanguageCode;
  createdAt: number;
  sourceUrl: string;
  sourceTitle: string;
  thumbnailDataUrl?: string;
  charCount: number;
  wordCount: number;
}

export type ExportFormat = 'txt' | 'md' | 'json';

export interface OcrProgressEvent {
  status: string;
  progress: number;
  stage: 'initializing' | 'preprocessing' | 'recognizing' | 'postprocessing' | 'done';
}

export type SnaptextErrorCode =
  | 'NO_TEXT_DETECTED'
  | 'OCR_FAILED'
  | 'PERMISSION_DENIED'
  | 'CAPTURE_CANCELLED'
  | 'CLIPBOARD_DENIED'
  | 'BROWSER_INCOMPATIBLE'
  | 'OFFSCREEN_TIMEOUT'
  | 'LANGUAGE_PACK_MISSING'
  | 'INVALID_SELECTION';

export class SnaptextError extends Error {
  public readonly code: SnaptextErrorCode;
  public readonly recoverable: boolean;
  public readonly details?: string;

  constructor(code: SnaptextErrorCode, message: string, recoverable = true, details?: string) {
    super(message);
    this.name = 'SnaptextError';
    this.code = code;
    this.recoverable = recoverable;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

export interface SerializedSnaptextError {
  code: SnaptextErrorCode;
  message: string;
  recoverable: boolean;
  details?: string;
}
