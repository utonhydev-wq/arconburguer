export interface DaySchedule {
  dayIndex: number; // 0 = Domingo, 1 = Segunda, ..., 6 = Sábado
  dayName: string;
  shortName: string;
  openMinutes: number | null; // null means closed
  closeMinutes: number | null;
  displayRange: string;
}

export const WEEKLY_SCHEDULE: DaySchedule[] = [
  {
    dayIndex: 1,
    dayName: 'Segunda-feira',
    shortName: 'segunda',
    openMinutes: null,
    closeMinutes: null,
    displayRange: 'Fechado',
  },
  {
    dayIndex: 2,
    dayName: 'Terça-feira',
    shortName: 'terça',
    openMinutes: 18 * 60,
    closeMinutes: 22 * 60 + 30,
    displayRange: '18:00 às 22:30',
  },
  {
    dayIndex: 3,
    dayName: 'Quarta-feira',
    shortName: 'quarta',
    openMinutes: 18 * 60,
    closeMinutes: 22 * 60 + 30,
    displayRange: '18:00 às 22:30',
  },
  {
    dayIndex: 4,
    dayName: 'Quinta-feira',
    shortName: 'quinta',
    openMinutes: 18 * 60,
    closeMinutes: 22 * 60 + 30,
    displayRange: '18:00 às 22:30',
  },
  {
    dayIndex: 5,
    dayName: 'Sexta-feira',
    shortName: 'sexta',
    openMinutes: 18 * 60,
    closeMinutes: 22 * 60 + 30,
    displayRange: '18:00 às 22:30',
  },
  {
    dayIndex: 6,
    dayName: 'Sábado',
    shortName: 'sábado',
    openMinutes: 18 * 60,
    closeMinutes: 23 * 60,
    displayRange: '18:00 às 23:00',
  },
  {
    dayIndex: 0,
    dayName: 'Domingo',
    shortName: 'domingo',
    openMinutes: 18 * 60,
    closeMinutes: 22 * 60 + 30,
    displayRange: '18:00 às 22:30',
  },
];

const SCHEDULE_BY_DAY: Record<number, DaySchedule> = Object.fromEntries(
  WEEKLY_SCHEDULE.map((entry) => [entry.dayIndex, entry])
);

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface StoreStatus {
  isOpen: boolean;
  dayIndex: number;
  dayName: string;
  currentTimeFormatted: string;
  compactLabel: 'Aberto' | 'Fechado';
  detailedLabel: string;
  closesAt: string | null;
  nextOpenText: string | null;
}

function formatMinutes(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function getSaoPauloParts(date: Date = new Date()): {
  dayIndex: number;
  hours: number;
  minutes: number;
} {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Tue';
  const hourStr = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minuteStr = parts.find((p) => p.type === 'minute')?.value ?? '00';

  const hours = Number(hourStr) === 24 ? 0 : Number(hourStr);
  const minutes = Number(minuteStr);
  const dayIndex = WEEKDAY_MAP[weekday] ?? 2;

  return { dayIndex, hours, minutes };
}

export function getStoreStatus(date: Date = new Date()): StoreStatus {
  const { dayIndex, hours, minutes } = getSaoPauloParts(date);
  const nowMinutes = hours * 60 + minutes;
  const currentTimeFormatted = formatMinutes(nowMinutes);
  const today = SCHEDULE_BY_DAY[dayIndex];

  if (
    today.openMinutes !== null &&
    today.closeMinutes !== null &&
    nowMinutes >= today.openMinutes &&
    nowMinutes < today.closeMinutes
  ) {
    const closesAt = formatMinutes(today.closeMinutes);
    return {
      isOpen: true,
      dayIndex,
      dayName: today.dayName,
      currentTimeFormatted,
      compactLabel: 'Aberto',
      detailedLabel: `Aberto agora • Fecha às ${closesAt}`,
      closesAt,
      nextOpenText: null,
    };
  }

  // Closed: check if it opens later today
  if (today.openMinutes !== null && nowMinutes < today.openMinutes) {
    const opensAt = formatMinutes(today.openMinutes);
    const nextOpenText = `hoje às ${opensAt}`;
    return {
      isOpen: false,
      dayIndex,
      dayName: today.dayName,
      currentTimeFormatted,
      compactLabel: 'Fechado',
      detailedLabel: `Fechado agora • Abre ${nextOpenText}`,
      closesAt: null,
      nextOpenText,
    };
  }

  // Otherwise find next open day (1..7 days ahead)
  for (let offset = 1; offset <= 7; offset += 1) {
    const nextIdx = (dayIndex + offset) % 7;
    const candidate = SCHEDULE_BY_DAY[nextIdx];
    if (candidate.openMinutes !== null) {
      const opensAt = formatMinutes(candidate.openMinutes);
      const dayPhrase = offset === 1 ? 'amanhã' : candidate.shortName;
      const nextOpenText = `${dayPhrase} às ${opensAt}`;
      return {
        isOpen: false,
        dayIndex,
        dayName: today.dayName,
        currentTimeFormatted,
        compactLabel: 'Fechado',
        detailedLabel: `Fechado agora • Abre ${nextOpenText}`,
        closesAt: null,
        nextOpenText,
      };
    }
  }

  return {
    isOpen: false,
    dayIndex,
    dayName: today.dayName,
    currentTimeFormatted,
    compactLabel: 'Fechado',
    detailedLabel: 'Fechado agora • Abre terça às 18:00',
    closesAt: null,
    nextOpenText: 'terça às 18:00',
  };
}
