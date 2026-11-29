/**
 * Benin (Africa/Porto-Novo) is UTC+1 all year (no DST), while Vercel runs in UTC.
 */
export const BENIN_TZ = "Africa/Porto-Novo";
const OFFSET_MS = 60 * 60 * 1000;

/** Instant of 00:00 Benin time for the Benin day containing `date`. */
export function startOfBeninDay(date: Date): Date {
  const shifted = new Date(date.getTime() + OFFSET_MS);
  shifted.setUTCHours(0, 0, 0, 0);
  return new Date(shifted.getTime() - OFFSET_MS);
}

/** YYYY-MM-DD of the Benin calendar day containing `date`. */
export function beninDayKey(date: Date): string {
  return new Date(date.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}
