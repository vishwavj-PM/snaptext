import type { RuntimeMessage, RuntimeResponse } from '@/types';
import { SnaptextError } from '@/types';
import { deserializeError } from '@/utils';

export async function sendRuntimeMessage<T = unknown>(
  message: RuntimeMessage,
  timeoutMs = 30_000
): Promise<T> {
  const runtimeApi =
    typeof chrome !== 'undefined'
      ? (chrome as { runtime?: Partial<typeof chrome.runtime> }).runtime
      : undefined;
  if (typeof runtimeApi?.sendMessage !== 'function') {
    throw new SnaptextError(
      'BROWSER_INCOMPATIBLE',
      'Chrome runtime messaging is unavailable in this environment.',
      false
    );
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const responsePromise = chrome.runtime.sendMessage<
      RuntimeMessage,
      RuntimeResponse<T> | undefined
    >(message);
    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(
          new SnaptextError(
            'OFFSCREEN_TIMEOUT',
            'Operation timed out waiting for extension response.',
            true
          )
        );
      }, timeoutMs);
    });

    const response = await Promise.race([responsePromise, timeoutPromise]);
    if (!response) {
      throw new SnaptextError('OCR_FAILED', 'No response received from background service.', true);
    }
    if (!response.ok) {
      throw deserializeError(response.error);
    }
    return response.data;
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

export async function sendTabMessage<T = unknown>(
  tabId: number,
  message: RuntimeMessage
): Promise<T> {
  const response = await chrome.tabs.sendMessage<
    RuntimeMessage,
    RuntimeResponse<T> | undefined
  >(tabId, message);
  if (!response) {
    throw new SnaptextError('OCR_FAILED', 'No response from active tab.', true);
  }
  if (!response.ok) {
    throw deserializeError(response.error);
  }
  return response.data;
}
