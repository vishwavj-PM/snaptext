import { useCallback, useEffect, useMemo, useState } from 'react';
import { historyRepository, HistoryRepository } from '@/storage';
import type { HistoryItem } from '@/types';

export function useHistory(repo: HistoryRepository = historyRepository) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let mounted = true;
    void repo.list().then((loaded) => {
      if (mounted) {
        setItems(loaded);
        setLoading(false);
      }
    });

    const unsubscribe = repo.subscribe((next) => {
      if (mounted) {
        setItems(next);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [repo]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.text.toLowerCase().includes(q) ||
        item.sourceTitle.toLowerCase().includes(q) ||
        item.sourceUrl.toLowerCase().includes(q) ||
        item.language.toLowerCase().includes(q)
    );
  }, [items, searchQuery]);

  const deleteItem = useCallback(
    async (id: string) => {
      const remaining = await repo.remove(id);
      setItems(remaining);
    },
    [repo]
  );

  const clearAll = useCallback(async () => {
    await repo.clear();
    setItems([]);
  }, [repo]);

  return {
    items,
    filteredItems,
    loading,
    searchQuery,
    setSearchQuery,
    deleteItem,
    clearAll,
  };
}
