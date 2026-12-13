import { describe, expect, it } from 'vitest';
import { freeSlots, overlaps, type Interval } from '../../src/lib/slots.js';

const at = (time: string) => new Date(`2030-05-06T${time}:00Z`);
const span = (start: string, end: string): Interval => ({ start: at(start), end: at(end) });
const times = (slots: Date[]) => slots.map((s) => s.toISOString().slice(11, 16));

const base = {
  shift: span('10:00', '13:00'),
  busy: [] as Interval[],
  durationMin: 60,
  stepMin: 30,
  now: at('00:00'),
};

describe('freeSlots', () => {
  it('fills an empty shift and never runs past closing time', () => {
    expect(times(freeSlots(base))).toEqual(['10:00', '10:30', '11:00', '11:30', '12:00']);
  });

  it('returns nothing on a day off', () => {
    expect(freeSlots({ ...base, shift: null })).toEqual([]);
  });

  it('allows back-to-back bookings but no overlap on either side', () => {
    expect(times(freeSlots({ ...base, busy: [span('11:00', '12:00')] }))).toEqual(['10:00', '12:00']);
  });

  it('takes service duration into account', () => {
    const busy = [span('11:00', '11:30')];
    expect(times(freeSlots({ ...base, busy, durationMin: 30 }))).toEqual(['10:00', '10:30', '11:30', '12:00', '12:30']);
    expect(times(freeSlots({ ...base, busy, durationMin: 90 }))).toEqual(['11:30']);
  });

  it('blocks the grid slot that an off-grid booking runs into', () => {
    expect(times(freeSlots({ ...base, busy: [span('10:00', '10:45')], durationMin: 30 }))).toEqual([
      '11:00',
      '11:30',
      '12:00',
      '12:30',
    ]);
  });

  it('hides past slots, including the one starting right now', () => {
    expect(times(freeSlots({ ...base, now: at('11:00') }))).toEqual(['11:30', '12:00']);
    expect(times(freeSlots({ ...base, now: at('23:00') }))).toEqual([]);
  });

  it('offers a service exactly as long as the shift once', () => {
    expect(times(freeSlots({ ...base, durationMin: 180 }))).toEqual(['10:00']);
    expect(freeSlots({ ...base, durationMin: 181 })).toEqual([]);
  });

  it('handles several bookings in any order', () => {
    const busy = [span('12:00', '13:00'), span('10:00', '10:30')];
    expect(times(freeSlots({ ...base, busy }))).toEqual(['10:30', '11:00']);
  });
});

describe('overlaps', () => {
  it('treats intervals as half-open', () => {
    expect(overlaps(span('10:00', '11:00'), span('11:00', '12:00'))).toBe(false);
    expect(overlaps(span('10:00', '11:01'), span('11:00', '12:00'))).toBe(true);
    expect(overlaps(span('10:00', '13:00'), span('11:00', '12:00'))).toBe(true);
  });
});
