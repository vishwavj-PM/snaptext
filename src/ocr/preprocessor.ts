import type { OcrMode, PreprocessingOptions } from '@/types';

export interface PixelBuffer {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface PreprocessOutput {
  buffer: PixelBuffer;
  wasInverted: boolean;
  wasRotated: boolean;
  rotationAngle: 0 | 90 | 180 | 270;
  upscaleFactor: number;
  durationMs: number;
}

export function clonePixelBuffer(buf: PixelBuffer): PixelBuffer {
  return {
    width: buf.width,
    height: buf.height,
    data: new Uint8ClampedArray(buf.data),
  };
}

/**
 * Converts RGBA pixels to ITU-R BT.601 grayscale luminance.
 */
export function toGrayscale(buf: PixelBuffer): PixelBuffer {
  const out = clonePixelBuffer(buf);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = Math.round(0.299 * (d[i] ?? 0) + 0.587 * (d[i + 1] ?? 0) + 0.114 * (d[i + 2] ?? 0));
    d[i] = lum;
    d[i + 1] = lum;
    d[i + 2] = lum;
    d[i + 3] = 255;
  }
  return out;
}

/**
 * Detects dark backgrounds (terminals, dark UI, subtitles) and inverts luminance
 * so Tesseract receives dark ink on a light background.
 */
export function autoInvertDarkBackground(buf: PixelBuffer): {
  buffer: PixelBuffer;
  wasInverted: boolean;
} {
  const d = buf.data;
  const totalPixels = buf.width * buf.height;
  if (totalPixels === 0) {
    return { buffer: clonePixelBuffer(buf), wasInverted: false };
  }

  let sum = 0;
  for (let i = 0; i < d.length; i += 4) {
    sum += d[i] ?? 0;
  }
  const meanLum = sum / totalPixels;
  if (meanLum >= 112) {
    return { buffer: clonePixelBuffer(buf), wasInverted: false };
  }

  const out = clonePixelBuffer(buf);
  const od = out.data;
  for (let i = 0; i < od.length; i += 4) {
    const inv = 255 - (od[i] ?? 0);
    od[i] = inv;
    od[i + 1] = inv;
    od[i + 2] = inv;
    od[i + 3] = 255;
  }
  return { buffer: out, wasInverted: true };
}

/**
 * Stretches luminance contrast using 2nd-98th percentile clipping.
 */
export function enhanceContrast(buf: PixelBuffer): PixelBuffer {
  const d = buf.data;
  const totalPixels = buf.width * buf.height;
  if (totalPixels === 0) {
    return clonePixelBuffer(buf);
  }

  const hist = new Uint32Array(256);
  for (let i = 0; i < d.length; i += 4) {
    const v = d[i] ?? 0;
    hist[v] = (hist[v] ?? 0) + 1;
  }

  const lowTarget = Math.floor(totalPixels * 0.02);
  const highTarget = Math.ceil(totalPixels * 0.98);

  let cumulative = 0;
  let low = 0;
  let high = 255;

  for (let v = 0; v < 256; v++) {
    cumulative += hist[v] ?? 0;
    if (cumulative >= lowTarget) {
      low = v;
      break;
    }
  }

  cumulative = 0;
  for (let v = 0; v < 256; v++) {
    cumulative += hist[v] ?? 0;
    if (cumulative >= highTarget) {
      high = v;
      break;
    }
  }

  const span = high - low;
  if (span <= 8) {
    return clonePixelBuffer(buf);
  }

  const out = clonePixelBuffer(buf);
  const od = out.data;
  const scale = 255 / span;
  for (let i = 0; i < od.length; i += 4) {
    const stretched = Math.max(0, Math.min(255, Math.round(((od[i] ?? 0) - low) * scale)));
    od[i] = stretched;
    od[i + 1] = stretched;
    od[i + 2] = stretched;
    od[i + 3] = 255;
  }
  return out;
}

/**
 * 3x3 median filter to suppress compression and salt-and-pepper noise without blurring glyph edges.
 */
export function denoiseMedian3x3(buf: PixelBuffer): PixelBuffer {
  const { width, height, data } = buf;
  if (width < 3 || height < 3) {
    return clonePixelBuffer(buf);
  }

  const out = clonePixelBuffer(buf);
  const od = out.data;
  const windowVals = new Uint8Array(9);

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      let k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const idx = ((y + dy) * width + (x + dx)) * 4;
          windowVals[k++] = data[idx] ?? 0;
        }
      }
      // Insertion sort 9 elements (faster than Array.sort)
      for (let i = 1; i < 9; i++) {
        const key = windowVals[i] ?? 0;
        let j = i - 1;
        while (j >= 0 && (windowVals[j] ?? 0) > key) {
          windowVals[j + 1] = windowVals[j] ?? 0;
          j--;
        }
        windowVals[j + 1] = key;
      }
      const median = windowVals[4] ?? 0;
      const outIdx = (y * width + x) * 4;
      od[outIdx] = median;
      od[outIdx + 1] = median;
      od[outIdx + 2] = median;
      od[outIdx + 3] = 255;
    }
  }
  return out;
}

/**
 * 3x3 sharpening convolution kernel to crisp anti-aliased or blurry text edges.
 */
export function sharpenText(buf: PixelBuffer): PixelBuffer {
  const { width, height, data } = buf;
  if (width < 3 || height < 3) {
    return clonePixelBuffer(buf);
  }

  const out = clonePixelBuffer(buf);
  const od = out.data;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const c = data[(y * width + x) * 4] ?? 0;
      const n = data[((y - 1) * width + x) * 4] ?? 0;
      const s = data[((y + 1) * width + x) * 4] ?? 0;
      const w = data[(y * width + (x - 1)) * 4] ?? 0;
      const e = data[(y * width + (x + 1)) * 4] ?? 0;

      const sharpened = Math.max(0, Math.min(255, 5 * c - n - s - w - e));
      const outIdx = (y * width + x) * 4;
      od[outIdx] = sharpened;
      od[outIdx + 1] = sharpened;
      od[outIdx + 2] = sharpened;
      od[outIdx + 3] = 255;
    }
  }
  return out;
}

/**
 * Bradley-Roth O(W*H) integral-image adaptive thresholding.
 * Handles gradients, shadows, transparent UI layers, and uneven contrast.
 */
export function adaptiveThresholdBradley(
  buf: PixelBuffer,
  windowFraction = 0.125,
  thresholdRatio = 0.14
): PixelBuffer {
  const { width, height, data } = buf;
  if (width === 0 || height === 0) {
    return clonePixelBuffer(buf);
  }

  const integral = new Int32Array(width * height);
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    for (let x = 0; x < width; x++) {
      const val = data[(y * width + x) * 4] ?? 0;
      rowSum += val;
      const above = y > 0 ? (integral[(y - 1) * width + x] ?? 0) : 0;
      integral[y * width + x] = above + rowSum;
    }
  }

  const baseDim = Math.min(Math.max(width, height), Math.min(width, height) * 2);
  const s = Math.max(15, Math.floor(baseDim * windowFraction));
  const halfS = Math.floor(s / 2);
  const factor = 1 - thresholdRatio;

  const out = clonePixelBuffer(buf);
  const od = out.data;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - halfS);
    const y2 = Math.min(height - 1, y + halfS);

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - halfS);
      const x2 = Math.min(width - 1, x + halfS);

      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sumD = integral[y2 * width + x2] ?? 0;
      const sumB = y1 > 0 ? (integral[(y1 - 1) * width + x2] ?? 0) : 0;
      const sumC = x1 > 0 ? (integral[y2 * width + (x1 - 1)] ?? 0) : 0;
      const sumA = y1 > 0 && x1 > 0 ? (integral[(y1 - 1) * width + (x1 - 1)] ?? 0) : 0;

      const regionSum = sumD - sumB - sumC + sumA;
      const pixelVal = data[(y * width + x) * 4] ?? 0;
      const binary = pixelVal * count <= regionSum * factor ? 0 : 255;

      const idx = (y * width + x) * 4;
      od[idx] = binary;
      od[idx + 1] = binary;
      od[idx + 2] = binary;
      od[idx + 3] = 255;
    }
  }

  return out;
}

/**
 * Computes optimal upscale factor for small text selections so glyphs reach >= 30px height
 * while capping huge images to stay memory-safe.
 */
export function computeUpscaleFactor(
  width: number,
  height: number,
  ocrMode: OcrMode,
  upscaleSmallText: boolean
): number {
  if (!upscaleSmallText) {
    return 1;
  }
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);

  if (maxDim > 3200) {
    return ocrMode === 'performance' ? 0.75 : 1;
  }
  if (minDim < 36) {
    return 3;
  }
  if (minDim < 90 || height < 120) {
    return 2;
  }
  return 1;
}

/**
 * Pure bilinear resampler operating on PixelBuffer (works in Worker, Offscreen, and Node tests).
 */
export function resizeBilinear(buf: PixelBuffer, scaleFactor: number): PixelBuffer {
  if (Math.abs(scaleFactor - 1) < 0.01) {
    return clonePixelBuffer(buf);
  }

  const targetW = Math.max(1, Math.round(buf.width * scaleFactor));
  const targetH = Math.max(1, Math.round(buf.height * scaleFactor));
  const out = new Uint8ClampedArray(targetW * targetH * 4);

  const xRatio = buf.width / targetW;
  const yRatio = buf.height / targetH;

  for (let y = 0; y < targetH; y++) {
    const srcY = y * yRatio;
    const y0 = Math.min(buf.height - 1, Math.floor(srcY));
    const y1 = Math.min(buf.height - 1, y0 + 1);
    const wy = srcY - y0;

    for (let x = 0; x < targetW; x++) {
      const srcX = x * xRatio;
      const x0 = Math.min(buf.width - 1, Math.floor(srcX));
      const x1 = Math.min(buf.width - 1, x0 + 1);
      const wx = srcX - x0;

      const i00 = (y0 * buf.width + x0) * 4;
      const i10 = (y0 * buf.width + x1) * 4;
      const i01 = (y1 * buf.width + x0) * 4;
      const i11 = (y1 * buf.width + x1) * 4;

      const outIdx = (y * targetW + x) * 4;
      for (let c = 0; c < 3; c++) {
        const top = (buf.data[i00 + c] ?? 0) * (1 - wx) + (buf.data[i10 + c] ?? 0) * wx;
        const bottom = (buf.data[i01 + c] ?? 0) * (1 - wx) + (buf.data[i11 + c] ?? 0) * wx;
        out[outIdx + c] = Math.round(top * (1 - wy) + bottom * wy);
      }
      out[outIdx + 3] = 255;
    }
  }

  return { width: targetW, height: targetH, data: out };
}

/**
 * Estimates whether text lines are oriented vertically (90 degrees) by comparing
 * row vs column projection variance on binarized dark ink pixels.
 */
export function detectVerticalTextOrientation(buf: PixelBuffer): 0 | 90 {
  const { width, height, data } = buf;
  if (width < 12 || height < 12) {
    return 0;
  }

  // Only suspect vertical orientation when the selection is noticeably tall or square
  if (height < width * 1.15) {
    return 0;
  }

  const rowSums = new Float64Array(height);
  const colSums = new Float64Array(width);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dark = 255 - (data[(y * width + x) * 4] ?? 255);
      rowSums[y] = (rowSums[y] ?? 0) + dark;
      colSums[x] = (colSums[x] ?? 0) + dark;
    }
  }

  const rowVar = normalizedVariance(rowSums, width);
  const colVar = normalizedVariance(colSums, height);

  // If column projection has significantly sharper line gaps than row projection, text is vertical
  return colVar > rowVar * 1.65 ? 90 : 0;
}

function normalizedVariance(arr: Float64Array, normDivisor: number): number {
  if (arr.length === 0 || normDivisor <= 0) return 0;
  let mean = 0;
  for (let i = 0; i < arr.length; i++) {
    mean += (arr[i] ?? 0) / normDivisor;
  }
  mean /= arr.length;
  let variance = 0;
  for (let i = 0; i < arr.length; i++) {
    const diff = (arr[i] ?? 0) / normDivisor - mean;
    variance += diff * diff;
  }
  return variance / arr.length;
}

export function rotate90Clockwise(buf: PixelBuffer): PixelBuffer {
  const { width, height, data } = buf;
  const out = new Uint8ClampedArray(width * height * 4);
  const newW = height;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const srcIdx = (y * width + x) * 4;
      const dstX = height - 1 - y;
      const dstY = x;
      const dstIdx = (dstY * newW + dstX) * 4;
      out[dstIdx] = data[srcIdx] ?? 0;
      out[dstIdx + 1] = data[srcIdx + 1] ?? 0;
      out[dstIdx + 2] = data[srcIdx + 2] ?? 0;
      out[dstIdx + 3] = data[srcIdx + 3] ?? 255;
    }
  }

  return { width: height, height: width, data: out };
}

/**
 * Full deterministic OCR preprocessing pipeline.
 */
export function preprocessImageBuffer(
  input: PixelBuffer,
  options: PreprocessingOptions,
  ocrMode: OcrMode
): PreprocessOutput {
  const start = performance.now();
  let current = clonePixelBuffer(input);
  let wasInverted = false;
  let wasRotated = false;
  let rotationAngle: 0 | 90 | 180 | 270 = 0;

  const upscaleFactor = computeUpscaleFactor(
    current.width,
    current.height,
    ocrMode,
    options.upscaleSmallText
  );
  if (upscaleFactor !== 1) {
    current = resizeBilinear(current, upscaleFactor);
  }

  if (options.grayscale) {
    current = toGrayscale(current);
  }

  if (options.autoInvertDarkBg) {
    const inverted = autoInvertDarkBackground(current);
    current = inverted.buffer;
    wasInverted = inverted.wasInverted;
  }

  if (options.enhanceContrast) {
    current = enhanceContrast(current);
  }

  if (options.denoise && ocrMode === 'accuracy') {
    current = denoiseMedian3x3(current);
  }

  if (options.sharpen) {
    current = sharpenText(current);
  }

  if (options.adaptiveThreshold && ocrMode === 'accuracy') {
    current = adaptiveThresholdBradley(current);
  }

  if (options.autoRotate) {
    const angle = detectVerticalTextOrientation(current);
    if (angle === 90) {
      current = rotate90Clockwise(current);
      wasRotated = true;
      rotationAngle = 90;
    }
  }

  return {
    buffer: current,
    wasInverted,
    wasRotated,
    rotationAngle,
    upscaleFactor,
    durationMs: Math.max(0, performance.now() - start),
  };
}
