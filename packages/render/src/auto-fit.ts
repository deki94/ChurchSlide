/**
 * Largest whole font size in [min, max] for which `fits(size)` is true (binary search;
 * assumes bigger text never fits better). Returns `min` when even that does not fit:
 * the text is then cut off, and the editor warns about it (R-SONG-4).
 */
export function findFittingSize(fits: (size: number) => boolean, min: number, max: number): number {
  let low = Math.ceil(Math.min(min, max));
  let high = Math.floor(max);
  if (fits(high)) return high;
  let best = low;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2);
    if (fits(middle)) {
      best = middle;
      low = middle + 1;
    } else {
      high = middle - 1;
    }
  }
  return best;
}
