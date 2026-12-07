# SnapText – Copy Text from Screen

> **Microsoft PowerToys Text Extractor, built natively for Google Chrome (Manifest V3).**  
> Press `Alt+C` (or click the extension icon), drag a rectangle over any text on screen—images, videos, PDFs, code, tables, terminals, SVG, or Canvas—and immediately paste with `Ctrl+V`. **100% local WebAssembly OCR. Zero servers, zero API keys, zero telemetry.**

---

## Features and functions

- **Instant Workflow**: Click extension icon or press `Alt+C` → screen dims → crosshair cursor → drag selection → automatic OCR → `"Copied ✓"` toast → paste anywhere.
- **High-FPS Shadow DOM Overlay**: Isolated from host page CSS, 60 FPS `requestAnimationFrame` selection, corner-handle resize, drag-to-move, `Space` to reposition mid-drag, **Pin Overlay** mode, and **Batch Capture** mode.
- **Multi-DPI & Multi-Monitor Accuracy**: Computes exact physical image-to-viewport scale factors for Retina (2x), 2K, 4K, Ultrawide, and fractional DPI/zoom levels (`125%`, `150%`, `200%`).
- **Local OCR Preprocessing Pipeline**:
  - Automatic small-text upscaling (`2x`–`3x` bilinear)
  - ITU-R BT.601 grayscale conversion
  - Dark background auto-inversion (terminals, dark UI, video subtitles)
  - Percentile contrast stretching (2nd–98th percentile)
  - Preserves grayscale antialiasing by default; retries low-confidence recognition with an alternate thresholded/sharpened/denoised variant
  - O(W×H) Bradley-Roth integral-image adaptive thresholding for the alternate pass
  - Vertical text 90° orientation detection & rotation
- **Offline Tesseract.js WebAssembly Engine**: Runs the LSTM engine with locally bundled English `best_int` data in an isolated MV3 Offscreen Document (`workerBlobURL: false`). Low-confidence results are retried with sparse-text segmentation and the higher-confidence non-empty result is returned.
- **Popup & Options Console**: Capture Screen, Recent Captures, searchable local History (last 25 items), export as **TXT / Markdown / JSON**, Performance vs. Accuracy mode, custom shortcut recorder, Auto/Light/Dark themes, and full accessibility (keyboard nudging, screen reader live regions, high contrast, reduced motion, large cursor).

---

## Architecture Diagram

```mermaid
flowchart LR
  User["User (Alt+C or Icon)"] --> BG["Background Service Worker"]
  BG -->|"captureVisibleTab + getZoom"| ChromeTabs["Chrome Tabs & Scripting APIs"]
  BG -->|"Inject + INIT_OVERLAY"| Content["Content Script (Shadow DOM Overlay)"]
  BG -->|"OFFSCREEN_PREWARM"| Offscreen["Offscreen Document"]
  Content -->|"RUN_CAPTURE_OCR (rect, viewport)"| BG
  BG -->|"OFFSCREEN_RUN_OCR"| Offscreen
  Offscreen --> Pre["Image Preprocessor (Grayscale, Invert, Contrast, Denoise, Sharpen, Adaptive Threshold, Rotate)"]
  Pre --> Tess["Local Tesseract.js WASM Worker"]
  Tess --> Post["Postprocessor + Script Detection"]
  Post -->|"Auto-Copy + Result"| BG
  BG -->|"Save (max 25)"| Storage["Chrome Local/Sync Storage"]
  BG -->|"Toast + Confidence + Actions"| Content
  Popup["React Popup / Options UI"] <--> Storage
  Popup -->|"START_CAPTURE"| BG
```

---

## Folder Structure

```text
snaptext/
├── .github/workflows/       # CI (lint, typecheck, Vitest, Playwright) & Release ZIP workflows
├── .husky/                  # Pre-commit & commit-msg (commitlint) hooks
├── public/
│   ├── manifest.json        # Chrome Extension Manifest V3 definition
│   └── assets/icons/        # Generated extension icons (16, 32, 48, 128)
├── scripts/
│   └── build.mjs            # Multi-target Vite build + local Tesseract WASM & tessdata bundler
├── src/
│   ├── assets/styles/       # Tailwind CSS + Fluent Design & accessibility styles
│   ├── background/          # MV3 service worker, OffscreenManager, CaptureCoordinator
│   ├── components/          # Reusable React UI components (HistoryList, ToggleSwitch, etc.)
│   ├── content/             # Shadow DOM 60fps overlay and toast notifications
│   ├── hooks/               # Custom React hooks (useSettings, useHistory, useTheme)
│   ├── ocr/                 # Preprocessing pipeline, postprocessor, LocalTesseractEngine
│   ├── offscreen/           # MV3 Offscreen Document host for WASM OCR & clipboard fallback
│   ├── options/             # Full Settings & Accessibility React page
│   ├── popup/               # Extension Popup React app
│   ├── services/            # ClipboardService & typed runtime messaging
│   ├── storage/             # StorageAreaAdapter, SettingsRepository, HistoryRepository
│   ├── types/               # Strict TypeScript interfaces, errors, and runtime messages
│   └── utils/               # Multi-DPI coordinate math, errors, export, shortcuts, URL guard
└── tests/
    ├── unit/                # Coordinates, preprocessing, storage, clipboard, OCR engine tests
    ├── integration/         # CaptureCoordinator & React Popup/Options integration tests
    └── e2e/                 # Playwright Chromium extension E2E + edge-case HTML fixtures
```

---

## Permissions Explained (Least Privilege)

Snaptext requests only the minimum Manifest V3 permissions strictly required for local capture:

| Permission | Why It Is Needed |
| --- | --- |
| `activeTab` | Grants temporary access to capture a screenshot (`captureVisibleTab`) of the currently active tab **only** when you click Snaptext or press `Alt+C`. Avoids broad `<all_urls>` host permissions. |
| `scripting` | Injects the isolated Shadow DOM selection overlay into the active tab on demand after user activation. |
| `offscreen` | Creates a hidden local Offscreen Document to run Tesseract.js WebAssembly OCR safely inside MV3 CSP rules without freezing the page. |
| `storage` | Persists your settings (`chrome.storage.sync`) and optional last 25 capture history entries (`chrome.storage.local`). |
| `clipboardWrite` | Enables automatic clipboard copying even when a host webpage blocks or lacks focus for `navigator.clipboard`. |

**Privacy & Security Guarantee:** Snaptext makes **zero** network requests, loads **zero** remote scripts, uses **zero** analytics/telemetry/cookies, and processes all pixels and text 100% locally on your machine.

---

## Build Instructions

### Prerequisites
- **Node.js** `>= 20.0.0`
- **npm** `>= 10.0.0`
- **Google Chrome** `>= 116` (for MV3 Offscreen Document support)

### Build from Source

```bash
git clone https://github.com/your-org/snaptext.git
cd snaptext
npm install
npm run build
```

The production-ready unpacked extension is emitted to `dist/`, including:
- `manifest.json` and generated PNG icons
- Compiled `background.js`, `content.js`, `popup`, `options`, and `offscreen` bundles
- Local `assets/tesseract/` WebAssembly binaries & worker script
- Local `assets/tessdata/eng.traineddata.gz` offline language data

> **Adding extra offline language packs:** Place additional Tesseract 4.0 `.traineddata.gz` files (e.g., `deu.traineddata.gz`, `jpn.traineddata.gz`) into `src/assets/tessdata/` before running `npm run build`.

---

## Installation Guide (Load Unpacked in Chrome)

1. Run `npm install && npm run build`.
2. Open Chrome and navigate to `chrome://extensions/`.
3. Enable **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the `dist/` directory.
5. Pin **Snaptext** to your Chrome toolbar and press `Alt+C` on any webpage to capture text!

---

## Development Guide

```bash
# Typecheck strictly
npm run typecheck

# Lint & check formatting
npm run lint
npm run format:check

# Watch-rebuild HTML pages during UI development
npm run dev
```

Commits follow [Conventional Commits](https://www.conventionalcommits.org/) enforced by Husky + Commitlint (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).

---

## Testing Guide

```bash
# Run all Vitest unit & integration tests
npm test

# Run Vitest with coverage report
npm run test:coverage

# Install Chromium for Playwright (first time)
npx playwright install chromium

# Build extension & run Playwright E2E tests
npm run build
npm run test:e2e
```

---

## License

MIT © 2026 Snaptext Contributors — see [LICENSE](LICENSE).
"# Snaptext" 


