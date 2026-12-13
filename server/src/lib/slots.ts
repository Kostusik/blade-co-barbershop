export interface Interval {
  start: Date;
  end: Date;
}

export interface SlotInput {
  /** The barber's shift for the day, or null on a day off. */
  shift: Interval | null;
  /** Appointments that already occupy the chair. */
  busy: Interval[];
  durationMin: number;
  stepMin: number;
  /** Slots must start strictly after this moment. */
  now: Date;
}

const MINUTE = 60_000;

/** Half-open intervals: a booking that ends at 11:00 does not clash with one that starts at 11:00. */
export const overlaps = (a: Interval, b: Interval) => a.start < b.end && b.start < a.end;

/**
 * Returns every start time at which a service of `durationMin` fits into the shift,
 * on a fixed grid counted from the start of the shift.
 */
export function freeSlots({ shift, busy, durationMin, stepMin, now }: SlotInput): Date[] {
  if (!shift) return [];
  const result: Date[] = [];
  const duration = durationMin * MINUTE;

  for (let t = shift.start.getTime(); t + duration <= shift.end.getTime(); t += stepMin * MINUTE) {
    const candidate = { start: new Date(t), end: new Date(t + duration) };
    if (candidate.start <= now) continue;
    if (busy.some((b) => overlaps(candidate, b))) continue;
    result.push(candidate.start);
  }
  return result;
}
