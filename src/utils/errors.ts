import type { SerializedSnaptextError, SnaptextErrorCode } from '@/types';
import { SnaptextError } from '@/types';

export function serializeError(err: unknown): SerializedSnaptextError {
  if (err instanceof SnaptextError) {
    const serialized: SerializedSnaptextError = {
      code: err.code,
      message: err.message,
      recoverable: err.recoverable,
    };
    if (err.details !== undefined) {
      serialized.details = err.details;
    }
    return serialized;
  }

  if (err instanceof Error) {
    const inferredCode = inferErrorCode(err.message);
    return {
      code: inferredCode,
      message: getFriendlyErrorMessage(inferredCode, err.message),
      recoverable: inferredCode !== 'BROWSER_INCOMPATIBLE',
      details: err.message,
    };
  }

  return {
    code: 'OCR_FAILED',
    message: 'An unexpected error occurred during text extraction.',
    recoverable: true,
    details: String(err),
  };
}

export function deserializeError(serialized: SerializedSnaptextError): SnaptextError {
  return new SnaptextError(
    serialized.code,
    serialized.message,
    serialized.recoverable,
    serialized.details
  );
}

export function inferErrorCode(rawMessage: string): SnaptextErrorCode {
  const lower = rawMessage.toLowerCase();
  if (
    lower.includes('cannot access') ||
    lower.includes('permission') ||
    lower.includes('restricted') ||
    lower.includes('chrome://') ||
    lower.includes('extensions gallery')
  ) {
    return 'PERMISSION_DENIED';
  }
  if (lower.includes('clipboard') || lower.includes('notallowederror')) {
    return 'CLIPBOARD_DENIED';
  }
  if (lower.includes('cancel')) {
    return 'CAPTURE_CANCELLED';
  }
  if (lower.includes('offscreen') && lower.includes('not supported')) {
    return 'BROWSER_INCOMPATIBLE';
  }
  if (lower.includes('timeout')) {
    return 'OFFSCREEN_TIMEOUT';
  }
  if (lower.includes('traineddata') || lower.includes('language')) {
    return 'LANGUAGE_PACK_MISSING';
  }
  return 'OCR_FAILED';
}

export function getFriendlyErrorMessage(code: SnaptextErrorCode, fallback?: string): string {
  switch (code) {
    case 'NO_TEXT_DETECTED':
      return 'No readable text was detected in the selected region. Try zooming in or enabling Accuracy Mode.';
    case 'PERMISSION_DENIED':
      return 'Chrome blocks screen capture on browser system pages (chrome://) and the Chrome Web Store.';
    case 'CAPTURE_CANCELLED':
      return 'Screen capture was cancelled.';
    case 'CLIPBOARD_DENIED':
      return 'Clipboard write permission was denied. Click "Copy Manually" to copy the extracted text.';
    case 'BROWSER_INCOMPATIBLE':
      return 'This browser version does not support required Chrome Manifest V3 Offscreen/WASM APIs (requires Chrome 116+).';
    case 'OFFSCREEN_TIMEOUT':
      return 'OCR processing timed out. Try selecting a smaller region or switching to Performance Mode.';
    case 'LANGUAGE_PACK_MISSING':
      return 'The selected OCR language pack is not bundled offline. Switch to English or add the .traineddata.gz pack.';
    case 'INVALID_SELECTION':
      return 'Selected region is too small. Drag a larger rectangle around the text.';
    case 'OCR_FAILED':
    default:
      return fallback && fallback.trim().length > 0
        ? fallback
        : 'Text recognition failed. Please try capturing again.';
  }
}
