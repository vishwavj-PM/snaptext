export type OcrLanguageCode =
  | 'eng'
  | 'spa'
  | 'fra'
  | 'deu'
  | 'ita'
  | 'por'
  | 'jpn'
  | 'kor'
  | 'chi_sim'
  | 'rus'
  | 'ara';

export interface LanguageOption {
  code: OcrLanguageCode;
  label: string;
  nativeLabel: string;
  bundledOffline: boolean;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  { code: 'eng', label: 'English', nativeLabel: 'English', bundledOffline: true },
  { code: 'spa', label: 'Spanish', nativeLabel: 'Español', bundledOffline: false },
  { code: 'fra', label: 'French', nativeLabel: 'Français', bundledOffline: false },
  { code: 'deu', label: 'German', nativeLabel: 'Deutsch', bundledOffline: false },
  { code: 'ita', label: 'Italian', nativeLabel: 'Italiano', bundledOffline: false },
  { code: 'por', label: 'Portuguese', nativeLabel: 'Português', bundledOffline: false },
  { code: 'jpn', label: 'Japanese', nativeLabel: '日本語', bundledOffline: false },
  { code: 'kor', label: 'Korean', nativeLabel: '한국어', bundledOffline: false },
  { code: 'chi_sim', label: 'Chinese (Simplified)', nativeLabel: '简体中文', bundledOffline: false },
  { code: 'rus', label: 'Russian', nativeLabel: 'Русский', bundledOffline: false },
  { code: 'ara', label: 'Arabic', nativeLabel: 'العربية', bundledOffline: false },
] as const;

export type ThemeMode = 'auto' | 'light' | 'dark';
export type OcrMode = 'performance' | 'accuracy';
export type IconClickBehavior = 'popup' | 'capture';

export interface PreprocessingOptions {
  grayscale: boolean;
  enhanceContrast: boolean;
  sharpen: boolean;
  denoise: boolean;
  upscaleSmallText: boolean;
  adaptiveThreshold: boolean;
  autoInvertDarkBg: boolean;
  autoRotate: boolean;
}

export interface ShortcutBinding {
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  key: string;
  display: string;
}

export interface SnaptextSettings {
  ocrLanguage: OcrLanguageCode;
  autoDetectLanguage: boolean;
  theme: ThemeMode;
  ocrMode: OcrMode;
  iconClickBehavior: IconClickBehavior;
  autoCopy: boolean;
  autoClosePopup: boolean;
  showCopyNotification: boolean;
  toastDurationMs: number;
  historyEnabled: boolean;
  maxHistoryItems: number;
  pinOverlayByDefault: boolean;
  batchModeByDefault: boolean;
  highContrastMode: boolean;
  reducedMotion: boolean;
  largeCursor: boolean;
  customShortcut: ShortcutBinding;
  preprocessing: PreprocessingOptions;
}

export const PERFORMANCE_PREPROCESSING: PreprocessingOptions = {
  grayscale: true,
  enhanceContrast: true,
  sharpen: false,
  denoise: false,
  upscaleSmallText: true,
  adaptiveThreshold: false,
  autoInvertDarkBg: true,
  autoRotate: false,
};

export const ACCURACY_PREPROCESSING: PreprocessingOptions = {
  grayscale: true,
  enhanceContrast: true,
  sharpen: false,
  denoise: false,
  upscaleSmallText: true,
  adaptiveThreshold: false,
  autoInvertDarkBg: true,
  autoRotate: true,
};

export const DEFAULT_SHORTCUT: ShortcutBinding = {
  altKey: true,
  ctrlKey: false,
  shiftKey: false,
  metaKey: false,
  key: 'C',
  display: 'Alt+C',
};

export const DEFAULT_SETTINGS: SnaptextSettings = {
  ocrLanguage: 'eng',
  autoDetectLanguage: false,
  theme: 'auto',
  ocrMode: 'accuracy',
  iconClickBehavior: 'popup',
  autoCopy: true,
  autoClosePopup: true,
  showCopyNotification: true,
  toastDurationMs: 5000,
  historyEnabled: true,
  maxHistoryItems: 25,
  pinOverlayByDefault: false,
  batchModeByDefault: false,
  highContrastMode: false,
  reducedMotion: false,
  largeCursor: false,
  customShortcut: DEFAULT_SHORTCUT,
  preprocessing: ACCURACY_PREPROCESSING,
};
