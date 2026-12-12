export interface NormalizedHeader {
  original: string;
  name: string;
  normalizedName: string;
}

export function toSnakeCaseIdentifier(input: string): string {
  return input
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
}

export function normalizeHeaders(rawHeaders: string[]): NormalizedHeader[] {
  const seenDisplay = new Map<string, number>();
  const seenNormalized = new Map<string, number>();

  return rawHeaders.map((raw, idx) => {
    const trimmed = raw.replace(/^\uFEFF/, '').trim();
    const baseDisplay = trimmed || `column_${idx + 1}`;
    const displayCount = (seenDisplay.get(baseDisplay) ?? 0) + 1;
    seenDisplay.set(baseDisplay, displayCount);
    const uniqueDisplay = displayCount === 1 ? baseDisplay : `${baseDisplay}_${displayCount}`;

    const baseNorm = toSnakeCaseIdentifier(uniqueDisplay) || `column_${idx + 1}`;
    const normCount = (seenNormalized.get(baseNorm) ?? 0) + 1;
    seenNormalized.set(baseNorm, normCount);
    const uniqueNorm = normCount === 1 ? baseNorm : `${baseNorm}_${normCount}`;

    return {
      original: raw,
      name: uniqueDisplay,
      normalizedName: uniqueNorm,
    };
  });
}
