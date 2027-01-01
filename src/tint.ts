/** The button colours on offer, in Settings' rows of nine. The colours themselves are in tints.css. */
export const TINTS = [
  'sky', 'blue', 'purple', 'pink', 'red', 'orange', 'green', 'teal', 'graphite',
  'yellow', 'chartreuse', 'lime', 'apple', 'neon-green', 'mint', 'cyan', 'violet', 'magenta',
  'forest', 'pine', 'moss', 'olive', 'fern', 'emerald', 'jade', 'seafoam', 'sage',
] as const;
export type Tint = (typeof TINTS)[number];

const KEY = 'ahahh.tint';

export const savedTint = (): Tint => TINTS.find((t) => t === localStorage.getItem(KEY)) ?? 'sky';

export function applyTint(tint: Tint) {
  document.documentElement.dataset.tint = tint;
  localStorage.setItem(KEY, tint);
}
