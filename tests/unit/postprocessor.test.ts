import { describe, expect, it } from 'vitest';
import { detectLanguageFromText, postprocessOcrText } from '@/ocr';

describe('OCR postprocessing & script language detection', () => {
  it('preserves table/code indentation while trimming trailing noise', () => {
    const raw = '\n\n  const x = 42;   \r\n  const y = "ok";\u200B  \n\n\n\n  return x;\n\n';
    expect(postprocessOcrText(raw)).toBe('  const x = 42;\n  const y = "ok";\n\n  return x;');
  });

  it('cleans OCR spacing artifacts without altering indented code', () => {
    expect(postprocessOcrText('Hello\u00A0world !\n•   Product Manager\u00AD')).toBe(
      'Hello world!\n• Product Manager'
    );
    expect(postprocessOcrText('  const x = 1 ;')).toBe('  const x = 1 ;');
  });

  it('detects multiple scripts accurately', () => {
    expect(detectLanguageFromText('こんにちは世界')).toBe('jpn');
    expect(detectLanguageFromText('안녕하세요')).toBe('kor');
    expect(detectLanguageFromText('简体中文测试')).toBe('chi_sim');
    expect(detectLanguageFromText('Привет мир')).toBe('rus');
    expect(detectLanguageFromText('مرحبا بالعالم')).toBe('ara');
    expect(detectLanguageFromText('Übergröße Straße')).toBe('deu');
    expect(detectLanguageFromText('Hello world 123', 'eng')).toBe('eng');
  });
});
