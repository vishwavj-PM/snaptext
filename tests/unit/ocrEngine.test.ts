import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Worker } from 'tesseract.js';
import { PSM } from 'tesseract.js';
import { LocalTesseractEngine, type TesseractWorkerFactory } from '@/ocr';
import { DEFAULT_SETTINGS, type SnaptextError } from '@/types';

describe('LocalTesseractEngine', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        blob: () => Promise.resolve(new Blob(['png'], { type: 'image/png' })),
      })
    );

    vi.stubGlobal(
      'createImageBitmap',
      vi.fn().mockResolvedValue({
        width: 400,
        height: 200,
        close: vi.fn(),
      })
    );

    const mockImageData = new Uint8ClampedArray(100 * 40 * 4).fill(240);
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        width: number;
        height: number;
        constructor(w: number, h: number) {
          this.width = w;
          this.height = h;
        }
        getContext() {
          return {
            drawImage: vi.fn(),
            getImageData: () => ({ width: this.width, height: this.height, data: mockImageData }),
            putImageData: vi.fn(),
          };
        }
        convertToBlob() {
          return Promise.resolve(new Blob(['processed'], { type: 'image/png' }));
        }
      }
    );

    vi.stubGlobal(
      'ImageData',
      class {
        data: Uint8ClampedArray;
        width: number;
        height: number;
        constructor(data: Uint8ClampedArray, width: number, height: number) {
          this.data = data;
          this.width = width;
          this.height = height;
        }
      }
    );
  });

  it('prewarms worker, runs OCR, reports confidence & cleans output', async () => {
    const mockWorker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn().mockResolvedValue({
        data: { text: '  Hello   World  \n\n', confidence: 94.4 },
      }),
      terminate: vi.fn().mockResolvedValue(undefined),
    } as unknown as Worker;

    const create = vi.fn().mockResolvedValue(mockWorker);
    const factory: TesseractWorkerFactory = { create };

    const engine = new LocalTesseractEngine(factory);
    await engine.prewarm('eng');
    expect(create).toHaveBeenCalledTimes(1);

    const result = await engine.recognize({
      screenshotDataUrl: 'data:image/png;base64,AA==',
      rect: { x: 10, y: 10, width: 100, height: 40 },
      viewport: { viewportWidth: 400, viewportHeight: 200, devicePixelRatio: 1, zoomFactor: 1 },
      settings: DEFAULT_SETTINGS,
    });

    // Reuses warm worker without recreating
    expect(create).toHaveBeenCalledTimes(1);
    expect(result.text).toBe('  Hello   World');
    expect(result.confidence).toBe(94);
    expect(result.detectedLanguage).toBe('eng');

    await engine.terminate();
  });

  it('retries low-confidence OCR with alternate thresholding and keeps the best result', async () => {
    const mockWorker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi
        .fn()
        .mockResolvedValueOnce({ data: { text: 'Weak result', confidence: 52 } })
        .mockResolvedValueOnce({ data: { text: 'Improved result', confidence: 91 } }),
      terminate: vi.fn().mockResolvedValue(undefined),
    } as unknown as Worker;
    const engine = new LocalTesseractEngine({
      create: vi.fn().mockResolvedValue(mockWorker),
    });

    const result = await engine.recognize({
      screenshotDataUrl: 'data:image/png;base64,AA==',
      rect: { x: 0, y: 0, width: 100, height: 40 },
      viewport: { viewportWidth: 400, viewportHeight: 200, devicePixelRatio: 1, zoomFactor: 1 },
      settings: DEFAULT_SETTINGS,
    });

    expect(mockWorker.recognize).toHaveBeenCalledTimes(2);
    expect(mockWorker.setParameters).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ tessedit_pageseg_mode: PSM.AUTO })
    );
    expect(mockWorker.setParameters).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ tessedit_pageseg_mode: PSM.SPARSE_TEXT })
    );
    expect(result.text).toBe('Improved result');
    expect(result.confidence).toBe(91);

    await engine.terminate();
  });

  it('uses the first usable result without a slower retry', async () => {
    const mockWorker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn().mockResolvedValue({
        data: { text: 'Recognized text', confidence: 72 },
      }),
      terminate: vi.fn().mockResolvedValue(undefined),
    } as unknown as Worker;
    const engine = new LocalTesseractEngine({
      create: vi.fn().mockResolvedValue(mockWorker),
    });

    const result = await engine.recognize({
      screenshotDataUrl: 'data:image/png;base64,AA==',
      rect: { x: 0, y: 0, width: 100, height: 40 },
      viewport: { viewportWidth: 400, viewportHeight: 200, devicePixelRatio: 1, zoomFactor: 1 },
      settings: DEFAULT_SETTINGS,
    });

    expect(mockWorker.recognize).toHaveBeenCalledTimes(1);
    expect(result.text).toBe('Recognized text');

    await engine.terminate();
  });

  it('throws NO_TEXT_DETECTED when OCR returns empty text', async () => {
    const mockWorker = {
      setParameters: vi.fn().mockResolvedValue(undefined),
      recognize: vi.fn().mockResolvedValue({ data: { text: '   \n ', confidence: 0 } }),
      terminate: vi.fn().mockResolvedValue(undefined),
    } as unknown as Worker;

    const engine = new LocalTesseractEngine({
      create: vi.fn().mockResolvedValue(mockWorker),
    });

    await expect(
      engine.recognize({
        screenshotDataUrl: 'data:image/png;base64,AA==',
        rect: { x: 0, y: 0, width: 100, height: 40 },
        viewport: { viewportWidth: 400, viewportHeight: 200, devicePixelRatio: 1, zoomFactor: 1 },
        settings: DEFAULT_SETTINGS,
      })
    ).rejects.toMatchObject({ code: 'NO_TEXT_DETECTED' } satisfies Partial<SnaptextError>);

    await engine.terminate();
  });

  it('throws LANGUAGE_PACK_MISSING when traineddata fetch fails', async () => {
    const engine = new LocalTesseractEngine({
      create: vi.fn().mockRejectedValue(new Error('Failed to fetch jpn.traineddata.gz')),
    });

    await expect(engine.prewarm('jpn')).rejects.toMatchObject({
      code: 'LANGUAGE_PACK_MISSING',
    } satisfies Partial<SnaptextError>);
  });
});
