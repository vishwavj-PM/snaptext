export interface StorageAreaAdapter {
  get<T>(keys: string[]): Promise<Record<string, T | undefined>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(keys: string[]): Promise<void>;
  onChanged?(listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void): () => void;
}

export class ChromeStorageAreaAdapter implements StorageAreaAdapter {
  private readonly area: chrome.storage.StorageArea;
  private readonly areaName: 'local' | 'sync';

  constructor(areaName: 'local' | 'sync' = 'local') {
    this.areaName = areaName;
    this.area = chrome.storage[areaName];
  }

  async get<T>(keys: string[]): Promise<Record<string, T | undefined>> {
    const result = await this.area.get(keys);
    return result as Record<string, T | undefined>;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    await this.area.set(items);
  }

  async remove(keys: string[]): Promise<void> {
    await this.area.remove(keys);
  }

  onChanged(
    listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void
  ): () => void {
    const handler = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => {
      if (areaName === this.areaName) {
        listener(changes);
      }
    };
    chrome.storage.onChanged.addListener(handler);
    return () => {
      chrome.storage.onChanged.removeListener(handler);
    };
  }
}

export class MemoryStorageAreaAdapter implements StorageAreaAdapter {
  private store = new Map<string, unknown>();
  private listeners = new Set<
    (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void
  >();

  async get<T>(keys: string[]): Promise<Record<string, T | undefined>> {
    const out: Record<string, T | undefined> = {};
    for (const key of keys) {
      out[key] = this.store.get(key) as T | undefined;
    }
    return out;
  }

  async set(items: Record<string, unknown>): Promise<void> {
    const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
    for (const [key, value] of Object.entries(items)) {
      changes[key] = { oldValue: this.store.get(key), newValue: value };
      this.store.set(key, structuredClone(value));
    }
    for (const listener of this.listeners) {
      listener(changes);
    }
  }

  async remove(keys: string[]): Promise<void> {
    const changes: Record<string, { oldValue?: unknown; newValue?: unknown }> = {};
    for (const key of keys) {
      if (this.store.has(key)) {
        changes[key] = { oldValue: this.store.get(key), newValue: undefined };
        this.store.delete(key);
      }
    }
    for (const listener of this.listeners) {
      listener(changes);
    }
  }

  onChanged(
    listener: (changes: Record<string, { oldValue?: unknown; newValue?: unknown }>) => void
  ): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export function createDefaultStorageAdapter(area: 'local' | 'sync' = 'local'): StorageAreaAdapter {
  if (typeof chrome !== 'undefined' && chrome.storage?.[area]) {
    return new ChromeStorageAreaAdapter(area);
  }
  return new MemoryStorageAreaAdapter();
}
