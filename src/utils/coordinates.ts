import type { SelectionRect, ViewportMetrics } from '@/types';

export const MIN_SELECTION_PX = 6;

export interface PixelCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
}

/**
 * Normalizes a drag start/end point pair into a positive-dimension SelectionRect.
 */
export function normalizeDragRect(
  startX: number,
  startY: number,
  endX: number,
  endY: number
): SelectionRect {
  const x = Math.min(startX, endX);
  const y = Math.min(startY, endY);
  const width = Math.abs(endX - startX);
  const height = Math.abs(endY - startY);
  return { x, y, width, height };
}

/**
 * Clamps a CSS selection rectangle to stay strictly within the viewport bounds.
 */
export function clampRectToViewport(
  rect: SelectionRect,
  viewportWidth: number,
  viewportHeight: number
): SelectionRect {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);

  const x = Math.max(0, Math.min(rect.x, safeW - 1));
  const y = Math.max(0, Math.min(rect.y, safeH - 1));
  const maxWidth = Math.max(1, safeW - x);
  const maxHeight = Math.max(1, safeH - y);

  return {
    x,
    y,
    width: Math.max(1, Math.min(rect.width, maxWidth)),
    height: Math.max(1, Math.min(rect.height, maxHeight)),
  };
}

/**
 * Checks whether a selection rectangle meets the minimum size threshold for OCR.
 */
export function isSelectionValid(rect: SelectionRect, minSize = MIN_SELECTION_PX): boolean {
  return rect.width >= minSize && rect.height >= minSize;
}

/**
 * Converts CSS viewport coordinates to exact physical screenshot pixel coordinates.
 *
 * Derives actual image-to-viewport scale directly from the captured bitmap dimensions
 * rather than trusting `devicePixelRatio` alone, ensuring pixel-exact cropping across
 * Retina displays, 2K/4K/Ultrawide monitors, fractional Windows DPI (125%, 150%, 200%),
 * and arbitrary browser zoom levels.
 */
export function mapCssRectToImagePixels(
  cssRect: SelectionRect,
  viewport: ViewportMetrics,
  imageWidth: number,
  imageHeight: number
): PixelCropRect {
  const safeViewportW = Math.max(1, viewport.viewportWidth);
  const safeViewportH = Math.max(1, viewport.viewportHeight);
  const safeImgW = Math.max(1, imageWidth);
  const safeImgH = Math.max(1, imageHeight);

  const clampedCss = clampRectToViewport(cssRect, safeViewportW, safeViewportH);

  const scaleX = safeImgW / safeViewportW;
  const scaleY = safeImgH / safeViewportH;

  const px = Math.max(0, Math.min(Math.floor(clampedCss.x * scaleX), safeImgW - 1));
  const py = Math.max(0, Math.min(Math.floor(clampedCss.y * scaleY), safeImgH - 1));
  const pw = Math.max(1, Math.min(Math.round(clampedCss.width * scaleX), safeImgW - px));
  const ph = Math.max(1, Math.min(Math.round(clampedCss.height * scaleY), safeImgH - py));

  return {
    x: px,
    y: py,
    width: pw,
    height: ph,
    scaleX,
    scaleY,
  };
}
