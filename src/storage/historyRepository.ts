import type { HistoryItem } from '@/types';
import type { StorageAreaAdapter } from './storageAdapter';

export const HISTORY_STORAGE_KEY = 'snaptext_history_v1';
export const DEFAULT_MAX_HISTORY = 25;

export class HistoryRepository {
  private readonly storage: StorageAreaAdapter;

  constructor(storage: StorageAreaAdapter) {
    this.storage = storage;
  }

  async list(): Promise<HistoryItem[]> {
    const raw = await this.storage.get<HistoryItem[]>([HISTORY_STORAGE_KEY]);
    const items = raw[HISTORY_STORAGE_KEY];
    if (!Array.isArray(items)) {
      return [];
    }
    return [...items].sort((a, b) => b.createdAt - a.createdAt);
  }

  async add(
    entry: Omit<HistoryItem, 'id' | 'createdAt' | 'charCount' | 'wordCount'> & {
      id?: string;
      createdAt?: number;
    },
    maxItems = DEFAULT_MAX_HISTORY
  ): Promise<HistoryItem> {
    const existing = await this.list();
    const trimmedText = entry.text.trim();
    const item: HistoryItem = {
      id: entry.id ?? createHistoryId(),
      text: entry.text,
      confidence: entry.confidence,
      language: entry.language,
      createdAt: entry.createdAt ?? Date.now(),
      sourceUrl: entry.sourceUrl,
      sourceTitle: entry.sourceTitle,
      charCount: trimmedText.length,
      wordCount: trimmedText.length === 0 ? 0 : trimmedText.split(/\s+/).length,
      ...(entry.thumbnailDataUrl !== undefined
        ? { thumbnailDataUrl: entry.thumbnailDataUrl }
        : {}),
    };

    const boundedLimit = Math.max(1, maxItems);
    const updated = [item, ...existing].slice(0, boundedLimit);
    await this.storage.set({ [HISTORY_STORAGE_KEY]: updated });
    return item;
  }

  async remove(id: string): Promise<HistoryItem[]> {
    const existing = await this.list();
    const updated = existing.filter((item) => item.id !== id);
    await this.storage.set({ [HISTORY_STORAGE_KEY]: updated });
    return updated;
  }

  async clear(): Promise<void> {
    await this.storage.set({ [HISTORY_STORAGE_KEY]: [] });
  }

  async search(query: string): Promise<HistoryItem[]> {
    const items = await this.list();
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      return items;
    }
    return items.filter(
      (item) =>
        item.text.toLowerCase().includes(normalized) ||
        item.sourceTitle.toLowerCase().includes(normalized) ||
        item.sourceUrl.toLowerCase().includes(normalized) ||
        item.language.toLowerCase().includes(normalized)
    );
  }

  subscribe(callback: (items: HistoryItem[]) => void): () => void {
    if (!this.storage.onChanged) {
      return () => {};
    }
    return this.storage.onChanged((changes) => {
      const change = changes[HISTORY_STORAGE_KEY];
      if (change) {
        const next = Array.isArray(change.newValue) ? (change.newValue as HistoryItem[]) : [];
        callback([...next].sort((a, b) => b.createdAt - a.createdAt));
      }
    });
  }
}

function createHistoryId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `snap-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
