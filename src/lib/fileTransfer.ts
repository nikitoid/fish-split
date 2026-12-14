/** Triggers a browser download for the given Blob under the specified filename. */
export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') {
    throw new Error('Скачивание файлов недоступно в текущей среде');
  }

  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';

  document.body.appendChild(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 1000);
  }
}

/** Triggers a browser download for a UTF-8 JSON string. */
export function downloadJsonFile(json: string, filename: string): void {
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  downloadBlob(blob, filename);
}

/** Shares a file via Web Share API when supported, falling back to browser download. */
export async function shareFileOrDownload(
  file: File,
  options?: { title?: string; text?: string },
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const canShareFiles =
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    (() => {
      try {
        return navigator.canShare({ files: [file] });
      } catch {
        return false;
      }
    })();

  if (canShareFiles) {
    try {
      await navigator.share({
        files: [file],
        title: options?.title,
        text: options?.text,
      });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  downloadBlob(file, file.name);
  return 'downloaded';
}
