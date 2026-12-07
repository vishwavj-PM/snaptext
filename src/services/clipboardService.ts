import { SnaptextError } from '@/types';
import { sendRuntimeMessage } from './messagingService';

export interface ClipboardWriter {
  writeText(text: string): Promise<void>;
}

export class BrowserClipboardService implements ClipboardWriter {
  async writeText(text: string): Promise<void> {
    if (!text) {
      return;
    }

    const clipboard =
      typeof navigator !== 'undefined'
        ? (navigator as { clipboard?: Partial<Clipboard> }).clipboard
        : undefined;
    if (typeof clipboard?.writeText === 'function') {
      try {
        await clipboard.writeText(text);
        return;
      } catch {
        // Fall through to legacy textarea copy fallback when page lacks focus/permission
      }
    }

    if (typeof document !== 'undefined') {
      const copied = copyViaTextarea(text);
      if (copied) {
        return;
      }
    }

    throw new SnaptextError(
      'CLIPBOARD_DENIED',
      'Clipboard write permission was denied by the browser or page policy.',
      true
    );
  }
}

function copyViaTextarea(text: string): boolean {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '-9999px';
  textarea.style.left = '-9999px';
  textarea.style.opacity = '0';

  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let success = false;
  try {
    // Fallback required for unfocused/offscreen extension contexts where Clipboard API fails
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    success = document.execCommand('copy');
  } catch {
    success = false;
  } finally {
    document.body.removeChild(textarea);
  }
  return success;
}

export const clipboardService = new BrowserClipboardService();

export async function writeTextWithOffscreenFallback(text: string): Promise<void> {
  try {
    await clipboardService.writeText(text);
  } catch (clipboardError) {
    try {
      await sendRuntimeMessage({ type: 'OFFSCREEN_COPY_CLIPBOARD', text });
    } catch {
      throw clipboardError;
    }
  }
}
