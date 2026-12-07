import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect, test, type BrowserContext } from '@playwright/test';

const EXTENSION_PATH = path.resolve(process.cwd(), 'dist');
const FIXTURE_URL = pathToFileURL(
  path.resolve(process.cwd(), 'tests/e2e/fixtures/edge-cases.html')
).href;

async function launchWithExtension(deviceScaleFactor = 1): Promise<{
  context: BrowserContext;
  extensionId: string;
}> {
  const context = await chromium.launchPersistentContext('', {
    headless: false,
    deviceScaleFactor,
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--no-sandbox',
    ],
  });

  let [serviceWorker] = context.serviceWorkers();
  if (!serviceWorker) {
    serviceWorker = await context.waitForEvent('serviceworker');
  }
  const extensionId = serviceWorker.url().split('/')[2] ?? '';
  return { context, extensionId };
}

test.describe('Snaptext Chrome Extension E2E', () => {
  test('Popup & Options pages load, switch themes, and persist settings across reload', async () => {
    const { context, extensionId } = await launchWithExtension(1);
    try {
      const popup = await context.newPage();
      await popup.goto(`chrome-extension://${extensionId}/src/popup/index.html`);

      await expect(popup.getByRole('button', { name: /Capture Screen/i })).toBeVisible();
      await expect(popup.getByRole('button', { name: /History/i })).toBeVisible();
      await expect(popup.getByRole('button', { name: /Settings/i })).toBeVisible();
      await expect(popup.getByRole('button', { name: /About/i })).toBeVisible();

      const options = await context.newPage();
      await options.goto(`chrome-extension://${extensionId}/src/options/index.html`);

      await options.getByRole('button', { name: /^dark$/i }).click();
      await expect(options.locator('html')).toHaveClass(/dark/);

      await options.getByRole('combobox', { name: /Processing Mode/i }).selectOption('performance');
      await options.reload();

      await expect(options.locator('html')).toHaveClass(/dark/);
      await expect(options.getByRole('combobox', { name: /Processing Mode/i })).toHaveValue(
        'performance'
      );
    } finally {
      await context.close();
    }
  });

  for (const scale of [1, 1.25, 1.5, 2]) {
    test(`Captures edge-case page and extracts text cleanly at DPI scale ${scale}x`, async () => {
      const { context, extensionId } = await launchWithExtension(scale);
      try {
        const page = await context.newPage();
        await page.goto(FIXTURE_URL);
        await page.bringToFront();

        // Trigger capture via background START_CAPTURE for active tab
        const [sw] = context.serviceWorkers();
        await sw?.evaluate(async () => {
          const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
          if (tab?.id) {
            await chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: tab.id });
          }
        });

        // Wait for Shadow DOM overlay to mount
        const overlay = page.locator('#snaptext-shadow-host');
        await expect(overlay).toBeAttached({ timeout: 5000 });

        // Drag selection over Huge Font box
        const box = await page.locator('#box-huge').boundingBox();
        expect(box).not.toBeNull();
        if (box) {
          await page.mouse.move(box.x - 4, box.y - 4);
          await page.mouse.down();
          await page.mouse.move(box.x + box.width + 4, box.y + box.height + 4, { steps: 10 });
          await page.mouse.up();
        }

        // Verify success toast appears
        const toast = page.locator('#snaptext-shadow-host >> [data-testid="snaptext-toast-success"]');
        await expect(toast).toBeVisible({ timeout: 15_000 });
        await expect(toast).toContainText(/Copied/i);

        // Verify browser refresh cleans up overlay without errors
        await page.reload();
        await expect(page.locator('#snaptext-shadow-host')).toHaveCount(0);

        // Verify history recorded in popup
        const popup = await context.newPage();
        await popup.goto(`chrome-extension://${extensionId}/src/popup/index.html#history`);
        await expect(popup.locator('body')).toContainText(/SNAPTEXT/i);
      } finally {
        await context.close();
      }
    });
  }

  test('Cancels capture cleanly on Escape key', async () => {
    const { context } = await launchWithExtension(1);
    try {
      const page = await context.newPage();
      await page.goto(FIXTURE_URL);
      await page.bringToFront();

      const [sw] = context.serviceWorkers();
      await sw?.evaluate(async () => {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab?.id) {
          await chrome.runtime.sendMessage({ type: 'START_CAPTURE', tabId: tab.id });
        }
      });

      const host = page.locator('#snaptext-shadow-host');
      await expect(host).toBeAttached();
      await page.keyboard.press('Escape');

      // Overlay should be removed while shadow host stays clean
      const overlayCount = await page
        .locator('#snaptext-shadow-host >> [data-testid="snaptext-overlay"]')
        .count();
      expect(overlayCount).toBe(0);
    } finally {
      await context.close();
    }
  });
});
