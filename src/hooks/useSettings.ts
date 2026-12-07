import { useCallback, useEffect, useState } from 'react';
import { settingsRepository, SettingsRepository } from '@/storage';
import { DEFAULT_SETTINGS, type SnaptextSettings } from '@/types';

export function useSettings(repo: SettingsRepository = settingsRepository) {
  const [settings, setSettings] = useState<SnaptextSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void repo
      .get()
      .then((loaded) => {
        if (mounted) {
          setSettings(loaded);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Failed to load settings');
          setLoading(false);
        }
      });

    const unsubscribe = repo.subscribe((next) => {
      if (mounted) {
        setSettings(next);
      }
    });

    return () => {
      mounted = false;
      unsubscribe();
    };
  }, [repo]);

  const updateSettings = useCallback(
    async (patch: Partial<SnaptextSettings>) => {
      const updated = await repo.update(patch);
      setSettings(updated);
      return updated;
    },
    [repo]
  );

  const resetSettings = useCallback(async () => {
    const fresh = await repo.reset();
    setSettings(fresh);
    return fresh;
  }, [repo]);

  return {
    settings,
    loading,
    error,
    updateSettings,
    resetSettings,
  };
}
