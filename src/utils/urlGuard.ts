const RESTRICTED_PREFIXES = [
  'chrome://',
  'chrome-extension://',
  'edge://',
  'about:',
  'devtools://',
  'view-source:',
  'https://chrome.google.com/webstore',
  'https://chromewebstore.google.com',
];

export function isCapturableUrl(url: string | undefined): boolean {
  if (!url || url.trim().length === 0) {
    return false;
  }
  const lower = url.toLowerCase();
  return !RESTRICTED_PREFIXES.some((prefix) => lower.startsWith(prefix));
}
