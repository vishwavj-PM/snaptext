import type { OcrLanguageCode } from '@/types';

/**
 * Cleans recognized OCR text while preserving intentional code/table indentation and line breaks.
 */
export function postprocessOcrText(rawText: string): string {
  if (!rawText) {
    return '';
  }

  const normalizedNewlines = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[\u00A0\u2007\u202F]/g, ' ')
    .replace(/\u00AD/g, '');
  // Strip invisible control characters except tabs and newlines
  const cleanedChars = normalizedNewlines.replace(/[\u200B-\u200D\uFEFF\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

  const lines = cleanedChars.split('\n').map((line) => {
    const trimmed = line
      .replace(/[ \t]+$/g, '')
      .replace(/^(\s*[•◦▪‣*-])\s{2,}/, '$1 ');
    if (/^\s/.test(line) || /(?:=>|[{};=<>])/.test(line)) {
      return trimmed;
    }
    return trimmed.replace(/[ \t]+([,.;:!?%])/g, '$1');
  });

  // Trim leading and trailing completely empty lines
  while (lines.length > 0 && lines[0]?.trim() === '') {
    lines.shift();
  }
  while (lines.length > 0 && lines[lines.length - 1]?.trim() === '') {
    lines.pop();
  }

  // Collapse runs of 3+ empty lines down to 2
  const collapsed: string[] = [];
  let emptyRun = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      emptyRun++;
      if (emptyRun <= 1) {
        collapsed.push('');
      }
    } else {
      emptyRun = 0;
      collapsed.push(line);
    }
  }

  return collapsed.join('\n');
}

/**
 * Detects likely language/script from extracted text for metadata & auto-detection hints.
 */
export function detectLanguageFromText(
  text: string,
  fallback: OcrLanguageCode = 'eng'
): OcrLanguageCode {
  if (!text.trim()) {
    return fallback;
  }

  if (/[\u3040-\u309F\u30A0-\u30FF]/.test(text)) return 'jpn';
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(text)) return 'kor';
  if (/[\u4E00-\u9FFF]/.test(text)) return 'chi_sim';
  if (/[\u0400-\u04FF]/.test(text)) return 'rus';
  if (/[\u0600-\u06FF]/.test(text)) return 'ara';

  // Latin language diacritic heuristics
  if (/[äöüßÄÖÜ]/.test(text)) return 'deu';
  if (/[ñ¿¡áéíóú]/i.test(text) && /\b(el|la|los|las|de|que|por|para)\b/i.test(text)) return 'spa';
  if (/[çãõêâ]/i.test(text) && /\b(não|para|com|uma|que)\b/i.test(text)) return 'por';
  if (/[àâçéèêëîïôùûüÿœ]/i.test(text) && /\b(le|la|les|des|est|pour|avec)\b/i.test(text)) return 'fra';
  if (/[àèéìòù]/i.test(text) && /\b(il|lo|la|che|per|con|della)\b/i.test(text)) return 'ita';

  return fallback;
}
