import { describe, expect, it } from 'vitest';
import {
  clampRectToViewport,
  isSelectionValid,
  mapCssRectToImagePixels,
  normalizeDragRect,
} from '@/utils';

describe('coordinates & multi-DPI scaling', () => {
  it('normalizes reverse-direction drag coordinates', () => {
    const rect = normalizeDragRect(300, 240, 100, 90);
    expect(rect).toEqual({ x: 100, y: 90, width: 200, height: 150 });
  });

  it('clamps selection strictly within viewport', () => {
    const clamped = clampRectToViewport({ x: -20, y: 500, width: 400, height: 300 }, 1280, 720);
    expect(clamped).toEqual({ x: 0, y: 500, width: 400, height: 220 });
  });

  it('rejects tiny accidental click selections', () => {
    expect(isSelectionValid({ x: 10, y: 10, width: 3, height: 4 })).toBe(false);
    expect(isSelectionValid({ x: 10, y: 10, width: 40, height: 20 })).toBe(true);
  });

  it('maps CSS pixels accurately on Retina 2x displays', () => {
    const result = mapCssRectToImagePixels(
      { x: 100, y: 50, width: 250, height: 80 },
      { viewportWidth: 1440, viewportHeight: 900, devicePixelRatio: 2, zoomFactor: 1 },
      2880,
      1800
    );
    expect(result).toEqual({
      x: 200,
      y: 100,
      width: 500,
      height: 160,
      scaleX: 2,
      scaleY: 2,
    });
  });

  it('handles 125%, 150%, 200% DPI & browser zoom on 4K and Ultrawide screens', () => {
    const cases = [
      { vw: 1536, vh: 864, iw: 1920, ih: 1080, zoom: 1.25 }, // 125%
      { vw: 1280, vh: 720, iw: 1920, ih: 1080, zoom: 1.5 }, // 150%
      { vw: 1920, vh: 1080, iw: 3840, ih: 2160, zoom: 2.0 }, // 4K @ 200%
      { vw: 3440, vh: 1440, iw: 3440, ih: 1440, zoom: 1.0 }, // Ultrawide
    ];

    for (const c of cases) {
      const mapped = mapCssRectToImagePixels(
        { x: 100, y: 100, width: 200, height: 100 },
        { viewportWidth: c.vw, viewportHeight: c.vh, devicePixelRatio: c.zoom, zoomFactor: c.zoom },
        c.iw,
        c.ih
      );
      expect(mapped.x).toBe(Math.floor(100 * (c.iw / c.vw)));
      expect(mapped.width).toBe(Math.round(200 * (c.iw / c.vw)));
      expect(mapped.x + mapped.width).toBeLessThanOrEqual(c.iw);
      expect(mapped.y + mapped.height).toBeLessThanOrEqual(c.ih);
    }
  });
});
