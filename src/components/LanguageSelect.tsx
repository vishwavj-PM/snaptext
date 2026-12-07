import React from 'react';
import { SUPPORTED_LANGUAGES, type OcrLanguageCode } from '@/types';

interface LanguageSelectProps {
  id?: string;
  value: OcrLanguageCode;
  onChange: (lang: OcrLanguageCode) => void;
  compact?: boolean;
  ariaLabel?: string;
}

export const LanguageSelect: React.FC<LanguageSelectProps> = ({
  id = 'ocr-language-select',
  value,
  onChange,
  compact = false,
  ariaLabel = 'OCR Language',
}) => {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      onChange={(e) => onChange(e.target.value as OcrLanguageCode)}
      className={`rounded-fluent border border-slate-300 bg-white text-slate-900 transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/30 dark:border-white/15 dark:bg-surface-dark dark:text-slate-100 ${
        compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-sm'
      }`}
    >
      {SUPPORTED_LANGUAGES.map((lang) => (
        <option key={lang.code} value={lang.code}>
          {lang.label} ({lang.nativeLabel}){lang.bundledOffline ? ' — Offline Ready' : ' — Pack Required'}
        </option>
      ))}
    </select>
  );
};
