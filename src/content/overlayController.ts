import { sendRuntimeMessage, writeTextWithOffscreenFallback } from '@/services';
import type {
  OcrLanguageCode,
  OcrProgressEvent,
  OcrResult,
  SelectionRect,
  SerializedSnaptextError,
  SnaptextSettings,
  ViewportMetrics,
} from '@/types';
import { SUPPORTED_LANGUAGES } from '@/types';
import { clampRectToViewport, isSelectionValid, normalizeDragRect, serializeError } from '@/utils';
import { getOverlayCss } from './overlayStyles';

type DragMode = 'none' | 'draw' | 'move';

const HOST_ID = 'snaptext-shadow-host';

export class OverlayController {
  private host: HTMLElement | null = null;
  private shadow: ShadowRoot | null = null;
  private rootEl: HTMLDivElement | null = null;
  private overlayEl: HTMLDivElement | null = null;
  private backdropEl: HTMLDivElement | null = null;
  private selectionEl: HTMLDivElement | null = null;
  private liveRegionEl: HTMLDivElement | null = null;
  private toastHostEl: HTMLDivElement | null = null;

  private screenshotDataUrl = '';
  private settings: SnaptextSettings | null = null;
  private zoomFactor = 1;

  private pinMode = false;
  private batchMode = false;
  private activeLanguage: OcrLanguageCode = 'eng';
  private batchAccumulated: string[] = [];

  private dragMode: DragMode = 'none';
  private startX = 0;
  private startY = 0;
  private initialRect: SelectionRect = { x: 0, y: 0, width: 0, height: 0 };
  private currentRect: SelectionRect = { x: 0, y: 0, width: 0, height: 0 };
  private spaceHeld = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private rafPending = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;

  open(screenshotDataUrl: string, settings: SnaptextSettings, zoomFactor: number): void {
    this.screenshotDataUrl = screenshotDataUrl;
    this.settings = settings;
    this.zoomFactor = zoomFactor;
    this.pinMode = settings.pinOverlayByDefault;
    this.batchMode = settings.batchModeByDefault;
    this.activeLanguage = settings.ocrLanguage;
    this.batchAccumulated = [];
    this.currentRect = { x: 0, y: 0, width: 0, height: 0 };

    this.ensureMount();
    this.applyThemeAndA11y();
    this.renderOverlayChrome();
    this.attachEvents();
    this.announce('SnapText capture mode active. Drag a rectangle around text, or press Escape to cancel.');
  }

  handleProgress(event: OcrProgressEvent): void {
    if (!this.toastHostEl) {
      this.ensureToastMount();
    }
    this.renderLoadingToast(event);
  }

  closeOverlayOnly(): void {
    this.detachEvents();
    this.overlayEl?.remove();
    this.overlayEl = null;
    this.selectionEl = null;
    this.backdropEl = null;
  }

  destroyAll(): void {
    this.closeOverlayOnly();
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.host?.remove();
    this.host = null;
    this.shadow = null;
    this.rootEl = null;
    this.toastHostEl = null;
  }

  private ensureMount(): void {
    if (this.host && document.documentElement.contains(this.host)) {
      return;
    }
    const existing = document.getElementById(HOST_ID);
    existing?.remove();

    this.host = document.createElement('div');
    this.host.id = HOST_ID;
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = getOverlayCss();
    this.shadow.appendChild(style);

    this.rootEl = document.createElement('div');
    this.rootEl.className = 'st-root';
    this.shadow.appendChild(this.rootEl);

    this.liveRegionEl = document.createElement('div');
    this.liveRegionEl.className = 'st-sr-only';
    this.liveRegionEl.setAttribute('aria-live', 'polite');
    this.rootEl.appendChild(this.liveRegionEl);

    this.toastHostEl = document.createElement('div');
    this.rootEl.appendChild(this.toastHostEl);

    document.documentElement.appendChild(this.host);
  }

  private ensureToastMount(): void {
    this.ensureMount();
    this.applyThemeAndA11y();
  }

  private applyThemeAndA11y(): void {
    if (!this.rootEl || !this.settings) return;
    const prefersDark =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches;
    const resolvedTheme =
      this.settings.theme === 'auto' ? (prefersDark ? 'dark' : 'light') : this.settings.theme;

    this.rootEl.dataset['theme'] = resolvedTheme;
    this.rootEl.dataset['highContrast'] = String(this.settings.highContrastMode);
    this.rootEl.dataset['reducedMotion'] = String(this.settings.reducedMotion);
  }

  private renderOverlayChrome(): void {
    if (!this.rootEl || !this.settings) return;
    this.overlayEl?.remove();

    const overlay = document.createElement('div');
    overlay.className = 'st-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'SnapText screen capture overlay');
    overlay.dataset['testid'] = 'snaptext-overlay';
    overlay.dataset['largeCursor'] = String(this.settings.largeCursor);

    const backdrop = document.createElement('div');
    backdrop.className = 'st-backdrop-full';
    overlay.appendChild(backdrop);

    const selection = document.createElement('div');
    selection.className = 'st-selection';
    selection.dataset['testid'] = 'snaptext-selection';
    overlay.appendChild(selection);

    const toolbar = this.buildToolbar();
    overlay.appendChild(toolbar);

    const hint = document.createElement('div');
    hint.className = 'st-hint';
    hint.textContent = this.pinMode
      ? 'Pin mode: drag to reposition, press Enter to extract, Esc to cancel'
      : 'Drag around any text • Hold Space to reposition • Esc to cancel';
    overlay.appendChild(hint);

    this.rootEl.appendChild(overlay);

    this.overlayEl = overlay;
    this.backdropEl = backdrop;
    this.selectionEl = selection;
  }

  private buildToolbar(): HTMLDivElement {
    const toolbar = document.createElement('div');
    toolbar.className = 'st-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', 'Capture controls');
    toolbar.addEventListener('pointerdown', (e) => e.stopPropagation());

    const brand = document.createElement('span');
    brand.className = 'st-brand-pill';
    brand.textContent = 'SnapText';
    toolbar.appendChild(brand);

    const langSelect = document.createElement('select');
    langSelect.className = 'st-select';
    langSelect.setAttribute('aria-label', 'OCR Language');
    for (const lang of SUPPORTED_LANGUAGES) {
      const opt = document.createElement('option');
      opt.value = lang.code;
      opt.textContent = lang.bundledOffline ? lang.label : `${lang.label} (pack)`;
      opt.selected = lang.code === this.activeLanguage;
      langSelect.appendChild(opt);
    }
    langSelect.addEventListener('change', () => {
      this.activeLanguage = langSelect.value as OcrLanguageCode;
    });
    toolbar.appendChild(langSelect);

    const pinBtn = this.createToolbarToggle('Pin (P)', this.pinMode, () => {
      this.pinMode = !this.pinMode;
      pinBtn.setAttribute('aria-pressed', String(this.pinMode));
      extractBtn.style.display = this.pinMode ? 'inline-flex' : 'none';
    });
    toolbar.appendChild(pinBtn);

    const batchBtn = this.createToolbarToggle('Batch (B)', this.batchMode, () => {
      this.batchMode = !this.batchMode;
      batchBtn.setAttribute('aria-pressed', String(this.batchMode));
    });
    toolbar.appendChild(batchBtn);

    const extractBtn = document.createElement('button');
    extractBtn.type = 'button';
    extractBtn.className = 'st-btn is-primary';
    extractBtn.textContent = 'Extract (Enter)';
    extractBtn.style.display = this.pinMode ? 'inline-flex' : 'none';
    extractBtn.addEventListener('click', () => {
      void this.executeOcrOnCurrentRect();
    });
    toolbar.appendChild(extractBtn);

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'st-btn st-btn-danger';
    cancelBtn.textContent = 'Cancel (Esc)';
    cancelBtn.addEventListener('click', () => this.cancelCapture());
    toolbar.appendChild(cancelBtn);

    return toolbar;
  }

  private createToolbarToggle(
    label: string,
    initial: boolean,
    onToggle: () => void
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'st-btn';
    btn.textContent = label;
    btn.setAttribute('aria-pressed', String(initial));
    btn.addEventListener('click', onToggle);
    return btn;
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.overlayEl || e.button !== 0 || !e.isPrimary) return;
    e.preventDefault();
    this.overlayEl.setPointerCapture(e.pointerId);

    const target = e.target as HTMLElement | null;
    if (target === this.selectionEl) {
      this.dragMode = 'move';
      this.startX = e.clientX;
      this.startY = e.clientY;
      this.initialRect = { ...this.currentRect };
      return;
    }

    this.dragMode = 'draw';
    this.startX = e.clientX;
    this.startY = e.clientY;
    this.currentRect = { x: e.clientX, y: e.clientY, width: 0, height: 0 };
    this.scheduleRender();
  };

  private onPointerMove = (e: PointerEvent): void => {
    const prevX = this.lastPointerX;
    const prevY = this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.dragMode === 'draw') {
      if (this.spaceHeld && prevX !== 0) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        this.startX += dx;
        this.startY += dy;
      }
      this.currentRect = clampRectToViewport(
        normalizeDragRect(this.startX, this.startY, e.clientX, e.clientY),
        window.innerWidth,
        window.innerHeight
      );
    } else if (this.dragMode === 'move') {
      const dx = e.clientX - this.startX;
      const dy = e.clientY - this.startY;
      this.currentRect = clampRectToViewport(
        {
          x: Math.max(0, Math.min(window.innerWidth - this.initialRect.width, this.initialRect.x + dx)),
          y: Math.max(0, Math.min(window.innerHeight - this.initialRect.height, this.initialRect.y + dy)),
          width: this.initialRect.width,
          height: this.initialRect.height,
        },
        window.innerWidth,
        window.innerHeight
      );
    }

    this.scheduleRender();
  };

  private onPointerUp = (): void => {
    if (this.dragMode === 'none') return;
    const prevMode = this.dragMode;
    this.dragMode = 'none';

    if (!isSelectionValid(this.currentRect)) {
      if (prevMode === 'draw') {
        this.currentRect = { x: 0, y: 0, width: 0, height: 0 };
        this.scheduleRender();
      }
      return;
    }

    if (!this.pinMode && prevMode === 'draw') {
      void this.executeOcrOnCurrentRect();
    }
  };

  private onPointerCancel = (): void => {
    if (this.dragMode === 'none') return;
    if (this.dragMode !== 'draw') {
      this.currentRect = { ...this.initialRect };
    } else {
      this.currentRect = { x: 0, y: 0, width: 0, height: 0 };
    }
    this.dragMode = 'none';
    this.scheduleRender();
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      this.cancelCapture();
      return;
    }

    if (e.code === 'Space' && this.dragMode === 'draw') {
      e.preventDefault();
      this.spaceHeld = true;
      return;
    }

    if (e.key === 'Enter' && isSelectionValid(this.currentRect)) {
      e.preventDefault();
      void this.executeOcrOnCurrentRect();
      return;
    }

    // Keyboard nudging & resizing for accessibility
    if (isSelectionValid(this.currentRect) && e.key.startsWith('Arrow')) {
      e.preventDefault();
      const step = e.ctrlKey ? 10 : 2;
      const r = { ...this.currentRect };
      if (e.shiftKey) {
        if (e.key === 'ArrowRight') r.width += step;
        if (e.key === 'ArrowLeft') r.width = Math.max(8, r.width - step);
        if (e.key === 'ArrowDown') r.height += step;
        if (e.key === 'ArrowUp') r.height = Math.max(8, r.height - step);
      } else {
        if (e.key === 'ArrowRight') r.x += step;
        if (e.key === 'ArrowLeft') r.x -= step;
        if (e.key === 'ArrowDown') r.y += step;
        if (e.key === 'ArrowUp') r.y -= step;
      }
      this.currentRect = clampRectToViewport(r, window.innerWidth, window.innerHeight);
      this.scheduleRender();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    if (e.code === 'Space') {
      this.spaceHeld = false;
    }
  };

  private scheduleRender(): void {
    if (this.rafPending) return;
    this.rafPending = true;
    requestAnimationFrame(() => {
      this.rafPending = false;
      this.renderFrame();
    });
  }

  private renderFrame(): void {
    if (this.selectionEl && this.backdropEl) {
      const hasArea = this.currentRect.width > 1 && this.currentRect.height > 1;
      this.selectionEl.classList.toggle('is-active', hasArea);
      this.backdropEl.style.display = hasArea ? 'none' : 'block';

      if (hasArea) {
        this.selectionEl.style.left = `${this.currentRect.x}px`;
        this.selectionEl.style.top = `${this.currentRect.y}px`;
        this.selectionEl.style.width = `${this.currentRect.width}px`;
        this.selectionEl.style.height = `${this.currentRect.height}px`;
      }
    }
  }

  private async executeOcrOnCurrentRect(): Promise<void> {
    if (!isSelectionValid(this.currentRect)) {
      this.renderErrorToast({
        code: 'INVALID_SELECTION',
        message: 'Selected region is too small. Drag a larger rectangle around the text.',
        recoverable: true,
      });
      return;
    }

    const rectToCapture = { ...this.currentRect };
    const viewport: ViewportMetrics = {
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio || 1,
      zoomFactor: this.zoomFactor,
      screenLeft: window.screenX,
      screenTop: window.screenY,
    };

    if (!this.batchMode && !this.pinMode) {
      this.closeOverlayOnly();
    }

    this.renderLoadingToast({
      status: 'Starting local OCR…',
      progress: 0.15,
      stage: 'initializing',
    });

    try {
      const response = await sendRuntimeMessage<{ result: OcrResult }>({
        type: 'RUN_CAPTURE_OCR',
        rect: rectToCapture,
        viewport,
        language: this.activeLanguage,
        screenshotDataUrl: this.screenshotDataUrl,
      });

      const result = response.result;
      let textToCopy = result.text;

      if (this.batchMode) {
        this.batchAccumulated.push(result.text);
        textToCopy = this.batchAccumulated.join('\n\n');
      }

      if ((this.settings?.autoCopy ?? true) && !result.copiedToClipboard) {
        try {
          await writeTextWithOffscreenFallback(textToCopy);
          result.copiedToClipboard = true;
        } catch {
          if (!result.copiedToClipboard) {
            this.renderErrorToast(
              {
                code: 'CLIPBOARD_DENIED',
                message: 'Text extracted, but browser blocked automatic clipboard write.',
                recoverable: true,
              },
              textToCopy
            );
            return;
          }
        }
      }

      this.renderSuccessToast(result, textToCopy);
      this.announce(`Copied extracted text to clipboard. ${result.confidence}% confidence.`);
    } catch (err) {
      const serialized = serializeError(err);
      this.renderErrorToast(serialized);
      this.announce(`SnapText error: ${serialized.message}`);
    }
  }

  private cancelCapture(): void {
    this.closeOverlayOnly();
    this.announce('Capture cancelled.');
  }

  private renderLoadingToast(event: OcrProgressEvent): void {
    if (!this.toastHostEl) return;
    const pct = Math.round(event.progress * 100);
    this.toastHostEl.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = 'st-toast';
    toast.setAttribute('role', 'status');

    const header = document.createElement('div');
    header.className = 'st-toast-header';

    const title = document.createElement('div');
    title.className = 'st-toast-title';
    const dot = document.createElement('span');
    dot.className = 'st-status-dot is-loading';
    const label = document.createElement('span');
    label.textContent = event.status || 'Extracting text locally…';
    title.appendChild(dot);
    title.appendChild(label);

    const pctEl = document.createElement('span');
    pctEl.className = 'st-badge';
    pctEl.textContent = `${pct}%`;

    header.appendChild(title);
    header.appendChild(pctEl);
    toast.appendChild(header);

    const track = document.createElement('div');
    track.className = 'st-progress-track';
    const fill = document.createElement('div');
    fill.className = 'st-progress-fill';
    fill.style.width = `${pct}%`;
    track.appendChild(fill);
    toast.appendChild(track);

    this.toastHostEl.appendChild(toast);
  }

  private renderSuccessToast(result: OcrResult, finalCopiedText: string): void {
    if (!this.toastHostEl) return;
    if (this.settings && !this.settings.showCopyNotification) {
      this.toastHostEl.innerHTML = '';
      return;
    }

    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }

    this.toastHostEl.innerHTML = '';
    const toast = document.createElement('div');
    toast.className = 'st-toast';
    toast.dataset['testid'] = 'snaptext-toast-success';
    toast.setAttribute('role', 'status');

    const header = document.createElement('div');
    header.className = 'st-toast-header';

    const title = document.createElement('div');
    title.className = 'st-toast-title';
    const dot = document.createElement('span');
    dot.className = 'st-status-dot';
    const heading = document.createElement('span');
    heading.textContent = result.copiedToClipboard
      ? 'Copied ✓ — Text copied'
      : 'Text extracted';
    title.appendChild(dot);
    title.appendChild(heading);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'st-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.addEventListener('click', () => {
      if (this.toastHostEl) this.toastHostEl.innerHTML = '';
    });

    header.appendChild(title);
    header.appendChild(closeBtn);
    toast.appendChild(header);

    const badges = document.createElement('div');
    badges.className = 'st-meta-badges';
    badges.appendChild(this.makeBadge(`${result.confidence}% confidence`));
    badges.appendChild(this.makeBadge(result.detectedLanguage.toUpperCase()));
    badges.appendChild(this.makeBadge(`${result.durationMs} ms`));
    if (this.batchMode && this.batchAccumulated.length > 1) {
      badges.appendChild(this.makeBadge(`Batch #${this.batchAccumulated.length}`));
    }
    toast.appendChild(badges);

    const preview = document.createElement('div');
    preview.className = 'st-preview';
    preview.textContent = finalCopiedText;
    toast.appendChild(preview);

    const actions = document.createElement('div');
    actions.className = 'st-toast-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'st-btn is-primary';
    copyBtn.textContent = 'Copy Again';
    copyBtn.addEventListener('click', () => {
      void writeTextWithOffscreenFallback(finalCopiedText)
        .then(() => {
          copyBtn.textContent = 'Copied ✓';
          setTimeout(() => {
            copyBtn.textContent = 'Copy Again';
          }, 1200);
        })
        .catch((err: unknown) => this.renderErrorToast(serializeError(err), finalCopiedText));
    });

    const historyBtn = document.createElement('button');
    historyBtn.type = 'button';
    historyBtn.className = 'st-btn';
    historyBtn.textContent = 'Open History';
    historyBtn.addEventListener('click', () => {
      void sendRuntimeMessage({ type: 'OPEN_HISTORY' });
    });

    const againBtn = document.createElement('button');
    againBtn.type = 'button';
    againBtn.className = 'st-btn';
    againBtn.textContent = 'Capture Again';
    againBtn.addEventListener('click', () => {
      if (this.toastHostEl) this.toastHostEl.innerHTML = '';
      void sendRuntimeMessage({ type: 'START_CAPTURE', source: 'retry' });
    });

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'st-btn';
    settingsBtn.textContent = 'Settings';
    settingsBtn.addEventListener('click', () => {
      void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
    });

    actions.appendChild(copyBtn);
    actions.appendChild(historyBtn);
    actions.appendChild(againBtn);
    actions.appendChild(settingsBtn);
    toast.appendChild(actions);

    this.toastHostEl.appendChild(toast);

    const duration = this.settings?.toastDurationMs ?? 5000;
    if (duration > 0) {
      this.toastTimer = setTimeout(() => {
        if (this.toastHostEl) this.toastHostEl.innerHTML = '';
      }, duration);
    }
  }

  private renderErrorToast(error: SerializedSnaptextError, manualCopyText?: string): void {
    if (!this.toastHostEl) return;
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.toastHostEl.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = 'st-toast';
    toast.dataset['testid'] = 'snaptext-toast-error';
    toast.setAttribute('role', 'alert');

    const header = document.createElement('div');
    header.className = 'st-toast-header';

    const title = document.createElement('div');
    title.className = 'st-toast-title';
    const dot = document.createElement('span');
    dot.className = 'st-status-dot is-error';
    const heading = document.createElement('span');
    heading.textContent = error.code.replace(/_/g, ' ');
    title.appendChild(dot);
    title.appendChild(heading);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'st-btn';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Dismiss error');
    closeBtn.addEventListener('click', () => {
      if (this.toastHostEl) this.toastHostEl.innerHTML = '';
    });

    header.appendChild(title);
    header.appendChild(closeBtn);
    toast.appendChild(header);

    const msg = document.createElement('div');
    msg.className = 'st-preview';
    msg.textContent = error.message;
    toast.appendChild(msg);

    const actions = document.createElement('div');
    actions.className = 'st-toast-actions';

    if (manualCopyText) {
      const manualBtn = document.createElement('button');
      manualBtn.type = 'button';
      manualBtn.className = 'st-btn is-primary';
      manualBtn.textContent = 'Copy Manually';
      manualBtn.addEventListener('click', () => {
        void writeTextWithOffscreenFallback(manualCopyText)
          .then(() => {
            manualBtn.textContent = 'Copied ✓';
          })
          .catch((err: unknown) => this.renderErrorToast(serializeError(err), manualCopyText));
      });
      actions.appendChild(manualBtn);
    }

    if (error.recoverable) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'st-btn is-primary';
      retryBtn.textContent = 'Retry Capture';
      retryBtn.addEventListener('click', () => {
        if (this.toastHostEl) this.toastHostEl.innerHTML = '';
        void sendRuntimeMessage({ type: 'START_CAPTURE', source: 'retry' });
      });
      actions.appendChild(retryBtn);
    }

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'st-btn';
    settingsBtn.textContent = 'Settings';
    settingsBtn.addEventListener('click', () => {
      void sendRuntimeMessage({ type: 'OPEN_OPTIONS' });
    });
    actions.appendChild(settingsBtn);

    toast.appendChild(actions);
    this.toastHostEl.appendChild(toast);
  }

  private makeBadge(text: string): HTMLSpanElement {
    const span = document.createElement('span');
    span.className = 'st-badge';
    span.textContent = text;
    return span;
  }

  private announce(message: string): void {
    if (this.liveRegionEl) {
      this.liveRegionEl.textContent = message;
    }
  }

  private attachEvents(): void {
    this.overlayEl?.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: true });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('keydown', this.onKeyDown, true);
    window.addEventListener('keyup', this.onKeyUp, true);
  }

  private detachEvents(): void {
    this.overlayEl?.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('keydown', this.onKeyDown, true);
    window.removeEventListener('keyup', this.onKeyUp, true);
  }
}
