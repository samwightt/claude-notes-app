export const TRASH_RETENTION_DAYS = 14;
export const LOW_DAYS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export function trashCutoff(now: Date) {
  return new Date(now.getTime() - TRASH_RETENTION_DAYS * DAY_MS);
}

export function daysRemaining(deletedAt: Date, now: Date) {
  const left = Math.ceil(
    (deletedAt.getTime() + TRASH_RETENTION_DAYS * DAY_MS - now.getTime()) / DAY_MS,
  );
  return Math.min(TRASH_RETENTION_DAYS, Math.max(0, left));
}

export function remainingLabel(days: number) {
  if (days <= 0) return "Deleting soon";
  return days === 1 ? "1 day left" : `${days} days left`;
}
