export function maskDisplayName(fullName: string | null | undefined): string {
  const name = (fullName ?? '').trim();
  if (!name) {
    return 'Anonymous';
  }
  const first = name[0].toUpperCase();
  return `${first}${'*'.repeat(Math.max(6, name.length - 1))}`;
}

export function responseTimeLabel(askedAt: Date, answeredAt: Date): string {
  const minutes = Math.max(
    0,
    Math.round((answeredAt.getTime() - askedAt.getTime()) / 60000),
  );
  if (minutes <= 5) {
    return 'Within 5 minutes';
  }
  if (minutes < 60) {
    return `Within ${minutes} minutes`;
  }
  const hours = Math.round(minutes / 60);
  if (hours < 24) {
    return `Within ${hours} hour${hours === 1 ? '' : 's'}`;
  }
  const days = Math.round(hours / 24);
  return `After ${days} day${days === 1 ? '' : 's'}`;
}
