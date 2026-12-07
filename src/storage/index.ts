import { HistoryRepository } from './historyRepository';
import { SettingsRepository } from './settingsRepository';
import { createDefaultStorageAdapter } from './storageAdapter';

export * from './historyRepository';
export * from './settingsRepository';
export * from './storageAdapter';

export const settingsRepository = new SettingsRepository(createDefaultStorageAdapter('sync'));
export const historyRepository = new HistoryRepository(createDefaultStorageAdapter('local'));
