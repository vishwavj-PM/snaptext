import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { OptionsApp } from '@/options/OptionsApp';
import { PopupApp } from '@/popup/PopupApp';
import { HistoryRepository, MemoryStorageAreaAdapter, SettingsRepository } from '@/storage';

describe('PopupApp & OptionsApp UI integration', () => {
  it('renders PopupApp with Capture Screen, switches language, searches & deletes history', async () => {
    const user = userEvent.setup();
    const settingsRepo = new SettingsRepository(new MemoryStorageAreaAdapter());
    const historyRepo = new HistoryRepository(new MemoryStorageAreaAdapter());

    await historyRepo.add({
      text: 'const apiVersion = "v3";',
      confidence: 98,
      language: 'eng',
      sourceUrl: 'https://developer.chrome.com',
      sourceTitle: 'Chrome Docs',
    });

    render(<PopupApp settingsRepo={settingsRepo} historyRepo={historyRepo} />);

    expect(await screen.findByRole('button', { name: /Capture Screen/i })).toBeInTheDocument();
    expect(await screen.findByText(/const apiVersion/)).toBeInTheDocument();

    // Language switching persists
    const langSelect = screen.getByLabelText(/OCR Language/i);
    await user.selectOptions(langSelect, 'deu');
    await waitFor(async () => {
      expect((await settingsRepo.get()).ocrLanguage).toBe('deu');
    });

    const popupMode = screen.getByRole('combobox', { name: /Processing Mode/i });
    await user.selectOptions(popupMode, 'performance');
    await waitFor(async () => {
      expect((await settingsRepo.get()).ocrMode).toBe('performance');
    });

    // Switch to History tab, search, and clear
    await user.click(screen.getByRole('button', { name: /History \(1\)/i }));
    const search = screen.getByLabelText(/Search capture history/i);
    await user.type(search, 'nonexistent');
    expect(screen.getByText(/No captures match your search/i)).toBeInTheDocument();

    await user.clear(search);
    expect(screen.getByText(/Chrome Docs/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Delete capture from history/i }));
    await waitFor(async () => {
      expect(await historyRepo.list()).toHaveLength(0);
    });
  });

  it('handles error & retry flow when Capture Screen fails outside extension runtime', async () => {
    const user = userEvent.setup();
    const settingsRepo = new SettingsRepository(new MemoryStorageAreaAdapter());
    const historyRepo = new HistoryRepository(new MemoryStorageAreaAdapter());

    render(<PopupApp settingsRepo={settingsRepo} historyRepo={historyRepo} />);
    await user.click(await screen.findByRole('button', { name: /Capture Screen/i }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });

  it('persists theme, dark mode, processing mode dropdown, and resets settings in OptionsApp', async () => {
    const user = userEvent.setup();
    const settingsRepo = new SettingsRepository(new MemoryStorageAreaAdapter());
    const historyRepo = new HistoryRepository(new MemoryStorageAreaAdapter());

    render(<OptionsApp settingsRepo={settingsRepo} historyRepo={historyRepo} />);

    // Dark mode switch
    const darkBtn = await screen.findByRole('button', { name: /^dark$/i });
    await user.click(darkBtn);
    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
    });

    // Processing mode dropdown
    const modeSelect = screen.getByRole('combobox', { name: /Processing Mode/i });
    await user.selectOptions(modeSelect, 'performance');
    await waitFor(async () => {
      expect((await settingsRepo.get()).ocrMode).toBe('performance');
    });

    // Reset Settings flow
    await user.click(screen.getByRole('button', { name: /Reset Settings/i }));
    await user.click(screen.getByRole('button', { name: /Confirm Reset/i }));
    await waitFor(async () => {
      const reset = await settingsRepo.get();
      expect(reset.theme).toBe('auto');
      expect(reset.ocrMode).toBe('accuracy');
    });
  });
});
