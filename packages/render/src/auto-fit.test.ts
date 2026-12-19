import { describe, expect, it } from 'vitest';
import { findFittingSize } from './auto-fit';

describe('findFittingSize', () => {
  it('keeps the maximum when it fits', () => {
    expect(findFittingSize(() => true, 40, 96)).toBe(96);
  });
  it('finds the largest size that fits', () => {
    expect(findFittingSize((size) => size <= 71, 40, 96)).toBe(71);
  });
  it('falls back to the minimum when nothing fits', () => {
    expect(findFittingSize(() => false, 40, 96)).toBe(40);
  });
  it('needs few measurements', () => {
    let calls = 0;
    findFittingSize(
      (size) => {
        calls++;
        return size < 50;
      },
      10,
      300,
    );
    expect(calls).toBeLessThanOrEqual(10);
  });
});
