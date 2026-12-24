import { describe, expect, it } from 'vitest';
import { chipStack } from './ChipFace';

describe('chipStack', () => {
  it('uses the fewest chips, largest at the bottom', () => {
    expect(chipStack(30)).toEqual([25, 5]);
    expect(chipStack(25)).toEqual([25]);
    expect(chipStack(12)).toEqual([5, 5, 1, 1]);
    expect(chipStack(1250)).toEqual([1000, 100, 100, 25, 25]);
  });
  it('trims tall stacks to five and keeps every colour', () => {
    expect(chipStack(90)).toHaveLength(5);
    expect(new Set(chipStack(90))).toEqual(new Set([25, 5]));
    expect(new Set(chipStack(94))).toEqual(new Set([25, 5, 1]));
    expect(chipStack(25_000)).toEqual([1000, 1000, 1000, 1000, 1000]);
    expect(chipStack(1631)).toEqual([1000, 500, 100, 25, 5]); // six colours: the $1 is left out
  });
  it('always shows a chip', () => {
    expect(chipStack(0.5)).toEqual([1]);
    expect(chipStack(37.5)).toEqual([25, 5, 5, 1, 1]);
  });
});
