import { describe, expect, it } from 'vitest';
import { HistoryRepository, MemoryStorageAreaAdapter, SettingsRepository } from '@/storage';
import {
  ACCURACY_PREPROCESSING,
  DEFAULT_SETTINGS,
  DEFAULT_SHORTCUT,
  PERFORMANCE_PREPROCESSING,
} from '@/types';
import { formatHistoryExport } from '@/utils';

describe('SettingsRepository', () => {
  it('returns defaults, persists updates, switches preprocessing presets, and resets', async () => {
    const repo = new SettingsRepository(new MemoryStorageAreaAdapter());

    const initial = await repo.get();
    expect(initial).toEqual(DEFAULT_SETTINGS);

    const perf = await repo.update({ ocrMode: 'performance', theme: 'dark', ocrLanguage: 'jpn' });
    expect(perf.ocrMode).toBe('performance');
    expect(perf.theme).toBe('dark');
    expect(perf.ocrLanguage).toBe('jpn');
    expect(perf.preprocessing).toEqual(PERFORMANCE_PREPROCESSING);

    const acc = await repo.update({ ocrMode: 'accuracy' });
    expect(acc.preprocessing).toEqual(ACCURACY_PREPROCESSING);

    const reset = await repo.reset();
    expect(reset).toEqual(DEFAULT_SETTINGS);
  });

  it('migrates the previous default shortcut while preserving custom shortcuts', async () => {
    const storage = new MemoryStorageAreaAdapter();
    const previousSettings = {
      ...DEFAULT_SETTINGS,
      customShortcut: {
        ...DEFAULT_SETTINGS.customShortcut,
        shiftKey: true,
        key: 'X',
        display: 'Alt+Shift+X',
      },
    };
    await storage.set({ snaptext_settings_v1: previousSettings });

    const repo = new SettingsRepository(storage);
    expect((await repo.get()).customShortcut).toEqual(DEFAULT_SHORTCUT);

    await repo.update({
      customShortcut: {
        ...DEFAULT_SHORTCUT,
        key: 'K',
        display: 'Alt+K',
      },
    });
    expect((await repo.get()).customShortcut.key).toBe('K');
  });
});

describe('HistoryRepository & export', () => {
  it('enforces max 25 items, supports search, delete, clear, and TXT/MD/JSON export', async () => {
    const repo = new HistoryRepository(new MemoryStorageAreaAdapter());

    for (let i = 1; i <= 30; i++) {
      await repo.add(
        {
          text: `Invoice #${i} total $100`,
          confidence: 95,
          language: 'eng',
          sourceUrl: `https://example.com/${i}`,
          sourceTitle: `Page ${i}`,
          createdAt: 1000 + i,
        },
        25
      );
    }

    const list = await repo.list();
    expect(list).toHaveLength(25);
    expect(list[0]?.text).toContain('Invoice #30');

    const matches = await repo.search('Invoice #29');
    expect(matches).toHaveLength(1);

    const txt = formatHistoryExport(matches, 'txt');
    expect(txt).toContain('Invoice #29');

    const md = formatHistoryExport(matches, 'md');
    expect(md).toContain('# Snaptext Captures');
    expect(md).toContain('```text');

    const json = formatHistoryExport(matches, 'json');
    expect(JSON.parse(json).count).toBe(1);

    const targetId = list[0]?.id ?? '';
    const afterDelete = await repo.remove(targetId);
    expect(afterDelete).toHaveLength(24);

    await repo.clear();
    expect(await repo.list()).toHaveLength(0);
  });
});
