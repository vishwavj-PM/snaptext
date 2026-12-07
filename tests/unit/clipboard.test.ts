import { afterEach, describe, expect, it, vi } from 'vitest';
import { BrowserClipboardService, writeTextWithOffscreenFallback } from '@/services';
import type { SnaptextError } from '@/types';

const sendRuntimeMessageMock = vi.hoisted(() => vi.fn());
vi.mock('@/services/messagingService', () => ({
  sendRuntimeMessage: sendRuntimeMessageMock,
}));

describe('BrowserClipboardService', () => {
  const originalClipboard = navigator.clipboard;
  const originalExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');

  afterEach(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
    });
    if (originalExecCommand) {
      Object.defineProperty(document, 'execCommand', originalExecCommand);
    } else {
      delete (document as { execCommand?: unknown }).execCommand;
    }
    vi.restoreAllMocks();
    sendRuntimeMessageMock.mockReset();
  });

  it('writes via navigator.clipboard.writeText when permitted', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const service = new BrowserClipboardService();
    await service.writeText('Hello Snaptext');
    expect(writeText).toHaveBeenCalledWith('Hello Snaptext');
  });

  it('falls back to document.execCommand copy when navigator.clipboard rejects', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) },
      configurable: true,
    });
    const execCommandMock = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execCommandMock,
      configurable: true,
      writable: true,
    });

    const service = new BrowserClipboardService();
    await service.writeText('Fallback text');
    expect(execCommandMock).toHaveBeenCalledWith('copy');
  });

  it('throws SnaptextError CLIPBOARD_DENIED when both paths fail', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
      configurable: true,
    });
    const execCommandMock = vi.fn().mockReturnValue(false);
    Object.defineProperty(document, 'execCommand', {
      value: execCommandMock,
      configurable: true,
      writable: true,
    });

    const service = new BrowserClipboardService();
    await expect(service.writeText('Blocked')).rejects.toMatchObject({
      code: 'CLIPBOARD_DENIED',
    } satisfies Partial<SnaptextError>);
  });

  it('uses the offscreen extension clipboard when page clipboard methods fail', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('NotAllowedError')) },
      configurable: true,
    });
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn().mockReturnValue(false),
      configurable: true,
      writable: true,
    });
    sendRuntimeMessageMock.mockResolvedValue(undefined);

    await writeTextWithOffscreenFallback('Copied from Snaptext');

    expect(sendRuntimeMessageMock).toHaveBeenCalledWith({
      type: 'OFFSCREEN_COPY_CLIPBOARD',
      text: 'Copied from Snaptext',
    });
  });
});
