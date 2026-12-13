import { addDays, dayOf, isDay, timeOf, weekdayOf, weekdayRanges, weekStart } from './dates';

describe('dates', () => {
  it('shows instants in shop time, whatever the visitor time zone is', () => {
    expect(dayOf('2030-01-15T22:30:00Z')).toBe('2030-01-16');
    expect(timeOf('2030-01-15T22:30:00Z')).toBe('00:30');
    expect(timeOf('2030-07-15T07:00:00Z')).toBe('10:00');
  });

  it('does calendar arithmetic across months and clock changes', () => {
    expect(addDays('2030-01-31', 1)).toBe('2030-02-01');
    expect(addDays('2030-03-30', 2)).toBe('2030-04-01');
    expect(weekdayOf('2030-05-05')).toBe(7);
    expect(weekStart('2030-05-05')).toBe('2030-04-29');
  });

  it('collapses weekdays into ranges', () => {
    expect(weekdayRanges([1, 2, 3, 4, 5])).toBe('Mon–Fri');
    expect(weekdayRanges([6, 1, 2])).toBe('Mon–Tue, Sat');
  });

  it('rejects malformed days from the URL', () => {
    expect(isDay('2030-01-15')).toBe(true);
    expect(isDay('2030-13-45')).toBe(false);
    expect(isDay('tomorrow')).toBe(false);
    expect(isDay(undefined)).toBe(false);
  });
});
