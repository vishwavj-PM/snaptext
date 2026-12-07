import type { SnaptextSettings } from '@/types';
import {
  ACCURACY_PREPROCESSING,
  DEFAULT_SETTINGS,
  PERFORMANCE_PREPROCESSING,
} from '@/types';
import type { StorageAreaAdapter } from './storageAdapter';

export const SETTINGS_STORAGE_KEY = 'snaptext_settings_v1';

export class SettingsRepository {
  private readonly storage: StorageAreaAdapter;

  constructor(storage: StorageAreaAdapter) {
    this.storage = storage;
  }

  async get(): Promise<SnaptextSettings> {
    const raw = await this.storage.get<Partial<SnaptextSettings>>([SETTINGS_STORAGE_KEY]);
    const saved = raw[SETTINGS_STORAGE_KEY];
    if (!saved) {
      return structuredClone(DEFAULT_SETTINGS);
    }
    return this.mergeWithDefaults(saved);
  }

  async update(patch: Partial<SnaptextSettings>): Promise<SnaptextSettings> {
    const current = await this.get();
    let nextPreprocessing = current.preprocessing;

    if (patch.ocrMode && patch.ocrMode !== current.ocrMode && !patch.preprocessing) {
      nextPreprocessing =
        patch.ocrMode === 'performance'
          ? { ...PERFORMANCE_PREPROCESSING }
          : { ...ACCURACY_PREPROCESSING };
    } else if (patch.preprocessing) {
      nextPreprocessing = { ...current.preprocessing, ...patch.preprocessing };
    }

    const next: SnaptextSettings = {
      ...current,
      ...patch,
      customShortcut: patch.customShortcut
        ? { ...current.customShortcut, ...patch.customShortcut }
        : current.customShortcut,
      preprocessing: nextPreprocessing,
    };

    await this.storage.set({ [SETTINGS_STORAGE_KEY]: next });
    return next;
  }

  async reset(): Promise<SnaptextSettings> {
    const fresh = structuredClone(DEFAULT_SETTINGS);
    await this.storage.set({ [SETTINGS_STORAGE_KEY]: fresh });
    return fresh;
  }

  subscribe(callback: (settings: SnaptextSettings) => void): () => void {
    if (!this.storage.onChanged) {
      return () => {};
    }
    return this.storage.onChanged((changes) => {
      const change = changes[SETTINGS_STORAGE_KEY];
      if (change) {
        const next = change.newValue
          ? this.mergeWithDefaults(change.newValue as Partial<SnaptextSettings>)
          : structuredClone(DEFAULT_SETTINGS);
        callback(next);
      }
    });
  }

  private mergeWithDefaults(saved: Partial<SnaptextSettings>): SnaptextSettings {
    const savedShortcut = saved.customShortcut;
    const isPreviousDefaultShortcut =
      savedShortcut?.altKey === true &&
      savedShortcut.ctrlKey === false &&
      savedShortcut.shiftKey === true &&
      savedShortcut.metaKey === false &&
      savedShortcut.key.toUpperCase() === 'X';

    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      customShortcut: isPreviousDefaultShortcut
        ? { ...DEFAULT_SETTINGS.customShortcut }
        : { ...DEFAULT_SETTINGS.customShortcut, ...(savedShortcut ?? {}) },
      preprocessing: {
        ...DEFAULT_SETTINGS.preprocessing,
        ...(saved.preprocessing ?? {}),
      },
    };
  }
}
