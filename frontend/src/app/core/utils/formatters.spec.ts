import { describe, expect, it } from 'vitest';
import { formatSeconds } from './formatters';

describe('formatSeconds (the single duration format of the UI)', () => {
  it('shows seconds with one decimal, whole ms under one second, and "—" when missing', () => {
    expect(formatSeconds(0)).toBe('0 ms');
    expect(formatSeconds(862)).toBe('862 ms');
    expect(formatSeconds(999.6)).toBe('1.0 s');
    expect(formatSeconds(2000)).toBe('2.0 s');
    expect(formatSeconds(19051)).toBe('19.1 s');
    expect(formatSeconds(261800)).toBe('261.8 s');
    expect(formatSeconds(null)).toBe('—');
  });
});
