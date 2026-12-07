# Changelog

All notable changes to **Snaptext** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-03

### Added
- Complete Chrome Extension Manifest V3 architecture with local-only WebAssembly OCR (`tesseract.js`) inside a dedicated Offscreen Document.
- High-FPS Shadow DOM capture overlay with crosshair cursor, smooth drag-to-select, 8-handle resize, drag-to-move, pin overlay mode, batch capture mode, and live magnifier loupe.
- DPI, zoom, Retina, 2K/4K/Ultrawide, and multi-monitor coordinate normalization.
- Advanced image preprocessing pipeline: grayscale conversion, auto dark/light background inversion, linear contrast stretching, 3x3 median denoising, unsharp sharpening, small-text upscaling, Bradley-Roth adaptive thresholding, and orientation/deskew rotation.
- Automatic clipboard copy with offscreen fallback and interactive Fluent Design toast notification (`Copied ✓`, Copy Again, Open History, Capture Again, Settings).
- Popup dashboard with Capture Screen, Language selector, Recent Captures, searchable History (last 25 items), export (TXT, Markdown, JSON), Settings, and About views.
- Options page with OCR language, auto-detect language, theme (Auto/Light/Dark), accessibility (high contrast, reduced motion, large cursor), Performance vs Accuracy mode, custom shortcut recorder + Chrome shortcut link, and Reset Settings.
- Comprehensive Vitest unit/integration suite and Playwright E2E test suite.
- GitHub Actions CI/CD workflows, ESLint, Prettier, Husky, and Commitlint.
