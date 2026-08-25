export type BusinessHoursSlotInput = {
  openTime: string;
  closeTime: string;
};

export type BusinessHoursDayInput = {
  dayOfWeek: number;
  isOpen: boolean;
  is24Hours: boolean;
  slots: BusinessHoursSlotInput[];
};

const COLOMBO_TZ = 'Asia/Colombo';

export function colomboNow(): { dayOfWeek: number; minutes: number } {
  const colombo = new Date(
    new Date().toLocaleString('en-US', { timeZone: COLOMBO_TZ }),
  );
  const jsDay = colombo.getDay();
  const dayOfWeek = jsDay === 0 ? 7 : jsDay;
  const minutes = colombo.getHours() * 60 + colombo.getMinutes();
  return { dayOfWeek, minutes };
}

export function minutesFromHhmm(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) {
    return null;
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

export function formatTime12h(hhmm: string): string {
  const minutes = minutesFromHhmm(hhmm);
  if (minutes == null) {
    return hhmm;
  }
  const hours24 = Math.floor(minutes / 60);
  const mins = minutes % 60;
  const period = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${mins.toString().padStart(2, '0')} ${period}`;
}

function slotContains(
  slot: BusinessHoursSlotInput,
  minutes: number,
): boolean {
  const open = minutesFromHhmm(slot.openTime);
  const close = minutesFromHhmm(slot.closeTime);
  if (open == null || close == null) {
    return false;
  }
  if (close > open) {
    return minutes >= open && minutes < close;
  }
  return minutes >= open || minutes < close;
}

export function isOpenNow(
  hoursDays: BusinessHoursDayInput[],
): boolean | null {
  if (hoursDays.length === 0) {
    return null;
  }

  const { dayOfWeek, minutes } = colomboNow();
  const day = hoursDays.find((d) => d.dayOfWeek === dayOfWeek);
  if (!day || !day.isOpen) {
    return false;
  }
  if (day.is24Hours) {
    return true;
  }
  if (day.slots.length === 0) {
    return false;
  }
  return day.slots.some((slot) => slotContains(slot, minutes));
}

export function todayHoursSummary(
  hoursDays: BusinessHoursDayInput[],
): string | null {
  if (hoursDays.length === 0) {
    return null;
  }
  const { dayOfWeek } = colomboNow();
  const day = hoursDays.find((d) => d.dayOfWeek === dayOfWeek);
  if (!day || !day.isOpen) {
    return 'Closed';
  }
  if (day.is24Hours) {
    return 'Open 24 hours';
  }
  if (day.slots.length === 0) {
    return 'Closed';
  }
  const ranges = day.slots
    .map((slot) => `${formatTime12h(slot.openTime)} - ${formatTime12h(slot.closeTime)}`)
    .join(', ');
  return `Today ${ranges}`;
}

export function openStatusHint(
  hoursDays: BusinessHoursDayInput[],
  isOpen: boolean | null,
): string | null {
  if (isOpen == null || hoursDays.length === 0) {
    return null;
  }

  const { dayOfWeek, minutes } = colomboNow();
  const today = hoursDays.find((d) => d.dayOfWeek === dayOfWeek);

  if (isOpen) {
    if (today?.is24Hours) {
      return 'Open 24 hours';
    }
    const close = nextCloseTime(today, minutes);
    return close ? `Closes at ${formatTime12h(close)}` : null;
  }

  const nextOpen = nextOpenTime(hoursDays, dayOfWeek, minutes);
  return nextOpen ? `Opens at ${formatTime12h(nextOpen)}` : null;
}

function nextCloseTime(
  day: BusinessHoursDayInput | undefined,
  minutes: number,
): string | null {
  if (!day || !day.isOpen || day.is24Hours) {
    return null;
  }
  const active = day.slots.find((slot) => slotContains(slot, minutes));
  return active?.closeTime ?? null;
}

function nextOpenTime(
  hoursDays: BusinessHoursDayInput[],
  currentDay: number,
  minutes: number,
): string | null {
  const today = hoursDays.find((d) => d.dayOfWeek === currentDay);
  if (today?.isOpen && !today.is24Hours) {
    const laterToday = today.slots
      .map((slot) => ({ slot, open: minutesFromHhmm(slot.openTime) }))
      .filter((item) => item.open != null && item.open > minutes)
      .sort((a, b) => (a.open ?? 0) - (b.open ?? 0))[0];
    if (laterToday) {
      return laterToday.slot.openTime;
    }
  }

  for (let offset = 1; offset <= 7; offset += 1) {
    const nextDayOfWeek = ((currentDay - 1 + offset) % 7) + 1;
    const day = hoursDays.find((d) => d.dayOfWeek === nextDayOfWeek);
    if (!day || !day.isOpen) {
      continue;
    }
    if (day.is24Hours) {
      return '00:00';
    }
    const first = [...day.slots].sort((a, b) => {
      const aOpen = minutesFromHhmm(a.openTime) ?? 0;
      const bOpen = minutesFromHhmm(b.openTime) ?? 0;
      return aOpen - bOpen;
    })[0];
    if (first) {
      return first.openTime;
    }
  }
  return null;
}
