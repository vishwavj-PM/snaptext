import type { ShortcutBinding } from '@/types';

const MODIFIER_KEYS = new Set(['Alt', 'Control', 'Shift', 'Meta', 'OS']);

export function formatShortcut(binding: Pick<ShortcutBinding, 'altKey' | 'ctrlKey' | 'shiftKey' | 'metaKey' | 'key'>): string {
  const parts: string[] = [];
  if (binding.ctrlKey) parts.push('Ctrl');
  if (binding.altKey) parts.push('Alt');
  if (binding.shiftKey) parts.push('Shift');
  if (binding.metaKey) parts.push('Meta');
  if (binding.key) parts.push(binding.key.toUpperCase());
  return parts.join('+');
}

export function shortcutFromKeyboardEvent(event: KeyboardEvent): ShortcutBinding | null {
  if (MODIFIER_KEYS.has(event.key)) {
    return null;
  }

  // Require at least one modifier so normal typing does not trigger capture
  if (!event.altKey && !event.ctrlKey && !event.metaKey) {
    return null;
  }

  const normalizedKey = normalizeKeyName(event.key, event.code);
  if (!normalizedKey) {
    return null;
  }

  const binding: ShortcutBinding = {
    altKey: event.altKey,
    ctrlKey: event.ctrlKey,
    shiftKey: event.shiftKey,
    metaKey: event.metaKey,
    key: normalizedKey,
    display: '',
  };
  binding.display = formatShortcut(binding);
  return binding;
}

export function matchesShortcut(event: KeyboardEvent, binding: ShortcutBinding): boolean {
  const pressedKey = normalizeKeyName(event.key, event.code);
  return (
    event.altKey === binding.altKey &&
    event.ctrlKey === binding.ctrlKey &&
    event.shiftKey === binding.shiftKey &&
    event.metaKey === binding.metaKey &&
    pressedKey === binding.key.toUpperCase()
  );
}

function normalizeKeyName(key: string, code: string): string | null {
  if (code.startsWith('Key') && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith('Digit') && code.length === 6) {
    return code.slice(5);
  }
  if (key.length === 1 && /^[a-z0-9]$/i.test(key)) {
    return key.toUpperCase();
  }
  if (/^F([1-9]|1[0-2])$/i.test(key)) {
    return key.toUpperCase();
  }
  return null;
}
