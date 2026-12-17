/**
 * Derives a 2-character uppercase monogram from an application or process name.
 */
export function getWindowMonogram(processName: string): string {
  const cleaned = processName.replace(/\.(exe|app)$/i, '').trim();
  if (!cleaned) {
    return 'AP';
  }
  return cleaned.slice(0, 2).toUpperCase();
}
