/**
 * Shared display helpers for the Product Q&A + Ratings & Reviews feature.
 * Mirrors src/portal-business/business-profile/display-name.ts so the response
 * labels stay consistent with Portal Business listings.
 */

export function maskUserName(fullName: string | null | undefined): string {
  const name = (fullName ?? '').trim();
  if (!name) return 'Anonymous';
  const first = name[0].toUpperCase();
  return `${first}${'*'.repeat(Math.max(6, name.length - 1))}`;
}

/**
 * Human-readable time taken to answer a question, e.g. "Within 5 minutes",
 * "Within 3 hours", "After 2 days". Matches the marketplace Q&A widget label.
 */
export function responseTimeLabel(askedAt: Date | string, answeredAt: Date | string): string {
  const from = new Date(askedAt).getTime();
  const to = new Date(answeredAt).getTime();
  const minutes = Math.max(0, Math.round((to - from) / 60000));
  if (minutes <= 5) return 'Within 5 minutes';
  if (minutes < 60) return `Within ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Within ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `After ${days} day${days === 1 ? '' : 's'}`;
}

/** Computes the average response time (minutes) of the seller across answered questions. */
export function averageResponseMinutes(
  answered: Array<{ askedAt: Date | string; answeredAt: Date | string }>,
): number | null {
  if (!answered.length) return null;
  const total = answered.reduce((sum, row) => {
    const from = new Date(row.askedAt).getTime();
    const to = new Date(row.answeredAt).getTime();
    return sum + Math.max(0, Math.round((to - from) / 60000));
  }, 0);
  return Math.round(total / answered.length);
}

/**
 * Human-readable label for a pre-computed average response time in minutes,
 * e.g. "Within 5 minutes", "Within 3 hours", "After 2 days".
 */
export function minutesToResponseLabel(minutes: number): string {
  if (minutes <= 5) return 'Within 5 minutes';
  if (minutes < 60) return `Within ${minutes} minutes`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Within ${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.round(hours / 24);
  return `After ${days} day${days === 1 ? '' : 's'}`;
}