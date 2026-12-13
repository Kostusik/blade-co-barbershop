import { describe, expect, it } from 'vitest';
import { addDays, dayRange, shopDay, shopTime, toInstant, weekdayOf, weekStart } from '../../src/lib/time.js';

describe('shop time (Europe/Kyiv)', () => {
  it('converts wall-clock time to UTC in winter and summer', () => {
    expect(toInstant('2030-01-15', '10:00').toISOString()).toBe('2030-01-15T08:00:00.000Z');
    expect(toInstant('2030-07-15', '10:00').toISOString()).toBe('2030-07-15T07:00:00.000Z');
  });

  it('uses the shop calendar day, not the UTC one', () => {
    expect(shopDay(new Date('2030-01-15T22:30:00Z'))).toBe('2030-01-16');
    expect(shopTime(new Date('2030-01-15T22:30:00Z'))).toBe('00:30');
  });

  it('covers 23 hours on the day clocks go forward', () => {
    const { start, end } = dayRange('2030-03-31', 1);
    expect((+end - +start) / 3600_000).toBe(23);
  });

  it('handles weeks and month ends', () => {
    expect(addDays('2030-01-31', 1)).toBe('2030-02-01');
    expect(weekdayOf('2030-05-05')).toBe(7);
    expect(weekStart('2030-05-05')).toBe('2030-04-29');
  });
});
