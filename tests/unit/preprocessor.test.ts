import { describe, expect, it } from 'vitest';
import {
  adaptiveThresholdBradley,
  autoInvertDarkBackground,
  computeUpscaleFactor,
  denoiseMedian3x3,
  detectVerticalTextOrientation,
  enhanceContrast,
  preprocessImageBuffer,
  rotate90Clockwise,
  sharpenText,
  toGrayscale,
  type PixelBuffer,
} from '@/ocr';
import { ACCURACY_PREPROCESSING } from '@/types';

function makeSolidBuffer(width: number, height: number, r: number, g: number, b: number): PixelBuffer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return { width, height, data };
}

describe('OCR preprocessing pipeline', () => {
  it('converts color pixels to ITU-R BT.601 grayscale', () => {
    const buf = makeSolidBuffer(4, 4, 100, 150, 200);
    const gray = toGrayscale(buf);
    const expected = Math.round(0.299 * 100 + 0.587 * 150 + 0.114 * 200);
    expect(gray.data[0]).toBe(expected);
    expect(gray.data[1]).toBe(expected);
    expect(gray.data[2]).toBe(expected);
  });

  it('auto-inverts dark background (terminal / dark UI) while preserving light background', () => {
    const dark = makeSolidBuffer(8, 8, 20, 20, 20);
    const invResult = autoInvertDarkBackground(dark);
    expect(invResult.wasInverted).toBe(true);
    expect(invResult.buffer.data[0]).toBe(235);

    const light = makeSolidBuffer(8, 8, 240, 240, 240);
    const lightResult = autoInvertDarkBackground(light);
    expect(lightResult.wasInverted).toBe(false);
    expect(lightResult.buffer.data[0]).toBe(240);
  });

  it('stretches low-contrast text to full dynamic range', () => {
    const buf = makeSolidBuffer(10, 10, 120, 120, 120);
    // Add dark text pixels
    for (let i = 0; i < 20; i++) {
      const idx = i * 4;
      buf.data[idx] = 80;
      buf.data[idx + 1] = 80;
      buf.data[idx + 2] = 80;
    }
    const enhanced = enhanceContrast(buf);
    expect(enhanced.data[0]).toBe(0);
    expect(enhanced.data[25 * 4]).toBe(255);
  });

  it('removes salt-and-pepper noise with 3x3 median filter', () => {
    const buf = makeSolidBuffer(5, 5, 255, 255, 255);
    // Single isolated noisy black pixel at (2, 2)
    const center = (2 * 5 + 2) * 4;
    buf.data[center] = 0;
    buf.data[center + 1] = 0;
    buf.data[center + 2] = 0;

    const denoised = denoiseMedian3x3(buf);
    expect(denoised.data[center]).toBe(255);
  });

  it('sharpens blurry text edges', () => {
    const buf = makeSolidBuffer(5, 5, 200, 200, 200);
    const center = (2 * 5 + 2) * 4;
    buf.data[center] = 50;
    const sharpened = sharpenText(buf);
    expect(sharpened.data[center]).toBeLessThan(50);
  });

  it('binarizes uneven gradient backgrounds via Bradley adaptive thresholding', () => {
    const width = 40;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        // Gradient background from 140 to 240 with dark glyph stroke at x=20
        const bg = 140 + Math.round((x / width) * 100);
        const val = x >= 19 && x <= 21 && y >= 4 && y <= 15 ? Math.max(0, bg - 110) : bg;
        const idx = (y * width + x) * 4;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }

    const bin = adaptiveThresholdBradley({ width, height, data });
    const strokeIdx = (10 * width + 20) * 4;
    const bgIdx = (10 * width + 5) * 4;
    expect(bin.data[strokeIdx]).toBe(0);
    expect(bin.data[bgIdx]).toBe(255);
  });

  it('upscales tiny text and caps huge images', () => {
    expect(computeUpscaleFactor(120, 24, 'accuracy', true)).toBe(3);
    expect(computeUpscaleFactor(200, 70, 'accuracy', true)).toBe(2);
    expect(computeUpscaleFactor(3840, 2160, 'performance', true)).toBe(0.75);
  });

  it('detects and rotates vertical text columns 90 degrees', () => {
    // Tall image with vertical dark stripes (vertical text lines)
    const width = 24;
    const height = 60;
    const buf = makeSolidBuffer(width, height, 255, 255, 255);
    for (let y = 4; y < height - 4; y++) {
      for (const xCol of [6, 7, 16, 17]) {
        const idx = (y * width + xCol) * 4;
        buf.data[idx] = 0;
        buf.data[idx + 1] = 0;
        buf.data[idx + 2] = 0;
      }
    }

    expect(detectVerticalTextOrientation(buf)).toBe(90);
    const rotated = rotate90Clockwise(buf);
    expect(rotated.width).toBe(60);
    expect(rotated.height).toBe(24);
  });

  it('runs end-to-end preprocessing pipeline cleanly on tiny dark-theme capture', () => {
    const tinyDark = makeSolidBuffer(80, 24, 18, 22, 30);
    // Light text stroke
    for (let x = 10; x < 70; x++) {
      const idx = (12 * 80 + x) * 4;
      tinyDark.data[idx] = 240;
      tinyDark.data[idx + 1] = 245;
      tinyDark.data[idx + 2] = 250;
    }

    const out = preprocessImageBuffer(tinyDark, ACCURACY_PREPROCESSING, 'accuracy');
    expect(out.wasInverted).toBe(true);
    expect(out.upscaleFactor).toBe(3);
    expect(out.buffer.width).toBe(240);
    expect(out.buffer.height).toBe(72);
  });
});
