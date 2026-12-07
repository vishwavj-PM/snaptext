import type { ExportFormat, HistoryItem } from '@/types';

export function formatHistoryExport(items: readonly HistoryItem[], format: ExportFormat): string {
  switch (format) {
    case 'txt':
      return items
        .map((item) => {
          const date = new Date(item.createdAt).toISOString();
          return `[${date}] (${item.language}, ${Math.round(item.confidence)}%)\n${item.sourceTitle || item.sourceUrl}\n${item.text}`;
        })
        .join('\n\n---\n\n');

    case 'md':
      return [
        '# Snaptext Captures',
        '',
        ...items.flatMap((item) => {
          const date = new Date(item.createdAt).toLocaleString();
          const title = item.sourceTitle || item.sourceUrl || 'Captured Screen';
          return [
            `## ${title}`,
            `- **Date:** ${date}`,
            `- **Language:** \`${item.language}\``,
            `- **Confidence:** ${Math.round(item.confidence)}%`,
            item.sourceUrl ? `- **Source:** ${item.sourceUrl}` : '',
            '',
            '```text',
            item.text,
            '```',
            '',
          ].filter(Boolean);
        }),
      ].join('\n');

    case 'json':
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          count: items.length,
          items: items.map(({ thumbnailDataUrl: _thumb, ...rest }) => rest),
        },
        null,
        2
      );
  }
}

export function getExportMimeType(format: ExportFormat): string {
  switch (format) {
    case 'txt':
      return 'text/plain;charset=utf-8';
    case 'md':
      return 'text/markdown;charset=utf-8';
    case 'json':
      return 'application/json;charset=utf-8';
  }
}

export function downloadExportFile(content: string, filename: string, format: ExportFormat): void {
  const blob = new Blob([content], { type: getExportMimeType(format) });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
