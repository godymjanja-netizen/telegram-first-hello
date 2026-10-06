// Shared parser: ignore accompanying words, normalize card numbers, deduplicate.
export function parseBins(text: string): string[] {
  return [...new Set((text.match(/\d{6,}/g) ?? []).map((value) => value.slice(0, 6)))];
}