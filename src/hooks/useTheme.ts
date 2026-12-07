import { useEffect } from 'react';
import type { ThemeMode } from '@/types';

export function useTheme(
  theme: ThemeMode,
  highContrastMode: boolean,
  reducedMotion: boolean
): void {
  useEffect(() => {
    const root = document.documentElement;
    const media =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)')
        : null;

    const apply = () => {
      const isDark = theme === 'dark' || (theme === 'auto' && Boolean(media?.matches));
      root.classList.toggle('dark', isDark);
      root.classList.toggle('high-contrast', highContrastMode);
      root.classList.toggle('reduced-motion', reducedMotion);
    };

    apply();

    if (theme === 'auto' && media) {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
    return undefined;
  }, [theme, highContrastMode, reducedMotion]);
}
