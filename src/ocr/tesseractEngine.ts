import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import type {
  OcrLanguageCode,
  OcrMode,
  OcrProgressEvent,
  OcrResult,
  SelectionRect,
  SnaptextSettings,
  ViewportMetrics,
} from '@/types';
import { SnaptextError, SUPPORTED_LANGUAGES } from '@/types';
import { mapCssRectToImagePixels } from '@/utils';
import { detectLanguageFromText, postprocessOcrText } from './postprocessor';
import { preprocessImageBuffer, type PixelBuffer } from './preprocessor';

export interface OcrRecognizeParams {
  screenshotDataUrl: string;
  rect: SelectionRect;
  viewport: ViewportMetrics;
  settings: SnaptextSettings;
  languageOverride?: OcrLanguageCode;
  ocrModeOverride?: OcrMode;
  onProgress?: (event: OcrProgressEvent) => void;
}

export interface TesseractWorkerFactory {
  create(
    lang: string,
    onProgress?: (status: string, progress: number) => void
  ): Promise<Worker>;
}

const IDLE_TERMINATE_MS = 5 * 60 * 1000;
const RETRY_CONFIDENCE_THRESHOLD = 55;

export class LocalTesseractEngine {
  private worker: Worker | null = null;
  private activeLanguage: OcrLanguageCode | null = null;
  private initPromise: Promise<Worker> | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private progressHandler: ((status: string, progress: number) => void) | null = null;
  private readonly workerFactory: TesseractWorkerFactory;

  constructor(workerFactory?: TesseractWorkerFactory) {
    this.workerFactory = workerFactory ?? createExtensionWorkerFactory();
  }

  /**
   * Pre-warms the local WebAssembly worker while the user begins selecting a region,
   * reducing post-selection OCR startup latency well below 150ms.
   */
  async prewarm(language: OcrLanguageCode): Promise<void> {
    await this.ensureWorker(language);
  }

  async recognize(params: OcrRecognizeParams): Promise<OcrResult> {
    const totalStart = performance.now();
    const language = params.languageOverride ?? params.settings.ocrLanguage;
    const ocrMode = params.ocrModeOverride ?? params.settings.ocrMode;

    this.validateLanguageAvailable(language);
    this.resetIdleTimer();

    params.onProgress?.({
      status: 'Initializing local OCR engine…',
      progress: 0.1,
      stage: 'initializing',
    });

    const worker = await this.ensureWorker(language, (status, progress) => {
      params.onProgress?.({
        status,
        progress: Math.min(0.95, 0.35 + progress * 0.6),
        stage: 'recognizing',
      });
    });

    params.onProgress?.({
      status: 'Cropping & enhancing image…',
      progress: 0.25,
      stage: 'preprocessing',
    });

    const cropped = await cropScreenshotToPixelBuffer(
      params.screenshotDataUrl,
      params.rect,
      params.viewport
    );

    params.onProgress?.({
      status: 'Extracting text locally…',
      progress: 0.45,
      stage: 'recognizing',
    });

    const firstAttempt = await runOcrAttempt(
      worker,
      cropped,
      params.settings.preprocessing,
      ocrMode,
      PSM.AUTO
    );
    let bestAttempt = firstAttempt;
    let preprocessDurationMs = firstAttempt.preprocessed.durationMs;

    if (
      firstAttempt.confidence < RETRY_CONFIDENCE_THRESHOLD ||
      !firstAttempt.text
    ) {
      params.onProgress?.({
        status: 'Retrying with alternate local image processing…',
        progress: 0.7,
        stage: 'recognizing',
      });

      const alternateOptions = {
        ...params.settings.preprocessing,
        adaptiveThreshold: !params.settings.preprocessing.adaptiveThreshold,
        sharpen: !params.settings.preprocessing.sharpen,
        denoise: !params.settings.preprocessing.denoise,
      };
      const retryAttempt = await runOcrAttempt(
        worker,
        cropped,
        alternateOptions,
        ocrMode,
        PSM.SPARSE_TEXT
      );
      preprocessDurationMs += retryAttempt.preprocessed.durationMs;

      if (
        retryAttempt.text &&
        (!bestAttempt.text || retryAttempt.confidence > bestAttempt.confidence)
      ) {
        bestAttempt = retryAttempt;
      }
    }

    params.onProgress?.({
      status: 'Formatting output…',
      progress: 0.96,
      stage: 'postprocessing',
    });

    const cleanedText = bestAttempt.text;
    if (!cleanedText) {
      throw new SnaptextError(
        'NO_TEXT_DETECTED',
        'No readable text was detected in the selected region.',
        true
      );
    }

    const detectedLanguage = params.settings.autoDetectLanguage
      ? detectLanguageFromText(cleanedText, language)
      : language;

    const warnings: string[] = [];
    if (bestAttempt.confidence > 0 && bestAttempt.confidence < 55) {
      warnings.push('Low OCR confidence — consider zooming in or enabling Accuracy Mode.');
    }

    params.onProgress?.({
      status: 'Complete',
      progress: 1,
      stage: 'done',
    });

    this.resetIdleTimer();

    return {
      text: cleanedText,
      confidence: Math.round(Math.max(0, Math.min(100, bestAttempt.confidence))),
      detectedLanguage,
      durationMs: Math.round(performance.now() - totalStart),
      preprocessDurationMs: Math.round(preprocessDurationMs),
      wasRotated: bestAttempt.preprocessed.wasRotated,
      wasInverted: bestAttempt.preprocessed.wasInverted,
      upscaleFactor: bestAttempt.preprocessed.upscaleFactor,
      copiedToClipboard: false,
      warnings,
    };
  }

  async terminate(): Promise<void> {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
    this.progressHandler = null;
    if (this.worker) {
      await this.worker.terminate();
      this.worker = null;
      this.activeLanguage = null;
    }
    this.initPromise = null;
  }

  private validateLanguageAvailable(language: OcrLanguageCode): void {
    const meta = SUPPORTED_LANGUAGES.find((item) => item.code === language);
    if (!meta) {
      throw new SnaptextError(
        'LANGUAGE_PACK_MISSING',
        `Unsupported OCR language: ${language}`,
        true
      );
    }
  }

  private async ensureWorker(
    language: OcrLanguageCode,
    onProgress?: (status: string, progress: number) => void
  ): Promise<Worker> {
    this.progressHandler = onProgress ?? null;

    if (this.worker && this.activeLanguage === language) {
      return this.worker;
    }

    if (this.worker && this.activeLanguage !== language) {
      await this.terminate();
    }

    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      try {
        const w = await this.workerFactory.create(language, (status, progress) => {
          this.progressHandler?.(status, progress);
        });
        this.worker = w;
        this.activeLanguage = language;
        this.resetIdleTimer();
        return w;
      } catch (err) {
        this.worker = null;
        this.activeLanguage = null;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.toLowerCase().includes('traineddata') || msg.toLowerCase().includes('fetch')) {
          throw new SnaptextError(
            'LANGUAGE_PACK_MISSING',
            `Offline language data for "${language}" was not found in assets/tessdata/.`,
            true,
            msg
          );
        }
        throw new SnaptextError('OCR_FAILED', `Failed to start local OCR worker: ${msg}`, true, msg);
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  private resetIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
    }
    this.idleTimer = setTimeout(() => {
      void this.terminate();
    }, IDLE_TERMINATE_MS);
  }
}

interface OcrAttempt {
  text: string;
  confidence: number;
  preprocessed: Omit<ReturnType<typeof preprocessImageBuffer>, 'buffer'>;
}

async function runOcrAttempt(
  worker: Worker,
  input: PixelBuffer,
  preprocessingOptions: SnaptextSettings['preprocessing'],
  ocrMode: OcrMode,
  pageSegmentationMode: PSM
): Promise<OcrAttempt> {
  const preprocessed = preprocessImageBuffer(input, preprocessingOptions, ocrMode);
  const imageBlob = await pixelBufferToPngBlob(preprocessed.buffer);
  const metadata = {
    wasInverted: preprocessed.wasInverted,
    wasRotated: preprocessed.wasRotated,
    rotationAngle: preprocessed.rotationAngle,
    upscaleFactor: preprocessed.upscaleFactor,
    durationMs: preprocessed.durationMs,
  };
  await worker.setParameters({
    tessedit_pageseg_mode: pageSegmentationMode,
    preserve_interword_spaces: '1',
  });

  try {
    const response = await worker.recognize(imageBlob);
    return {
      text: postprocessOcrText(response.data.text),
      confidence: response.data.confidence,
      preprocessed: metadata,
    };
  } catch (err) {
    throw new SnaptextError(
      'OCR_FAILED',
      err instanceof Error ? err.message : 'Local WebAssembly OCR execution failed.',
      true
    );
  }
}

function createExtensionWorkerFactory(): TesseractWorkerFactory {
  return {
    async create(lang: string, onProgress?: (status: string, progress: number) => void) {
      const getUrl = (path: string) =>
        typeof chrome !== 'undefined' && chrome.runtime?.getURL
          ? chrome.runtime.getURL(path)
          : path;

      return createWorker(lang, OEM.LSTM_ONLY, {
        workerPath: getUrl('assets/tesseract/worker.min.js'),
        corePath: getUrl('assets/tesseract'),
        langPath: getUrl('assets/tessdata'),
        workerBlobURL: false,
        gzip: true,
        cacheMethod: 'write',
        logger: (info) => {
          if (typeof info.progress === 'number') {
            onProgress?.(info.status, info.progress);
          }
        },
      });
    },
  };
}

export async function cropScreenshotToPixelBuffer(
  screenshotDataUrl: string,
  cssRect: SelectionRect,
  viewport: ViewportMetrics
): Promise<PixelBuffer> {
  const response = await fetch(screenshotDataUrl);
  const blob = await response.blob();
  const bitmap = await createImageBitmap(blob);

  try {
    const pixelRect = mapCssRectToImagePixels(cssRect, viewport, bitmap.width, bitmap.height);
    const canvas = new OffscreenCanvas(pixelRect.width, pixelRect.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new SnaptextError('BROWSER_INCOMPATIBLE', '2D canvas context unavailable.', false);
    }

    ctx.drawImage(
      bitmap,
      pixelRect.x,
      pixelRect.y,
      pixelRect.width,
      pixelRect.height,
      0,
      0,
      pixelRect.width,
      pixelRect.height
    );

    const imgData = ctx.getImageData(0, 0, pixelRect.width, pixelRect.height);
    return {
      width: imgData.width,
      height: imgData.height,
      data: imgData.data,
    };
  } finally {
    bitmap.close();
  }
}

export async function pixelBufferToPngBlob(buf: PixelBuffer): Promise<Blob> {
  const canvas = new OffscreenCanvas(buf.width, buf.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new SnaptextError('BROWSER_INCOMPATIBLE', 'OffscreenCanvas 2D context unavailable.', false);
  }
  const imageData = new ImageData(new Uint8ClampedArray(buf.data), buf.width, buf.height);
  ctx.putImageData(imageData, 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
}
