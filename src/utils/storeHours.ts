import { useEffect, useState } from 'react';
import type { StoreConfig } from '../types';

export const DEFAULT_OPEN_TIME = '18:00';
export const DEFAULT_CLOSE_TIME = '23:30';

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeHHMM(value: string | undefined): value is string {
  return typeof value === 'string' && TIME_REGEX.test(value.trim());
}

export function parseTimeToMinutes(hhmm: string): number | null {
  const match = TIME_REGEX.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  return hours * 60 + minutes;
}

function normalizeParsedHourMinute(hourStr: string, minStr?: string): string | null {
  const h = Number(hourStr);
  const m = minStr ? Number(minStr) : 0;
  if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null;
  }
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function inferScheduleFromText(
  openingHours: string
): { openTime: string; closeTime: string } | null {
  if (!openingHours) return null;
  const rangeRegex =
    /(\d{1,2})\s*(?::|h)\s*(\d{2})?\s*(?:às|as|a|-|–|até)\s*(\d{1,2})\s*(?::|h)\s*(\d{2})?/i;
  const match = rangeRegex.exec(openingHours);
  if (!match) return null;
  const openTime = normalizeParsedHourMinute(match[1], match[2]);
  const closeTime = normalizeParsedHourMinute(match[3], match[4]);
  if (!openTime || !closeTime) return null;
  return { openTime, closeTime };
}

export function getEffectiveOperatingHours(store: StoreConfig): {
  openTime: string;
  closeTime: string;
} {
  if (isValidTimeHHMM(store.openTime) && isValidTimeHHMM(store.closeTime)) {
    return { openTime: store.openTime.trim(), closeTime: store.closeTime.trim() };
  }
  const inferred = inferScheduleFromText(store.openingHours);
  if (inferred) return inferred;
  return { openTime: DEFAULT_OPEN_TIME, closeTime: DEFAULT_CLOSE_TIME };
}

export function isWithinOperatingHours(
  openTime: string,
  closeTime: string,
  now: Date = new Date()
): boolean {
  const openMin = parseTimeToMinutes(openTime);
  const closeMin = parseTimeToMinutes(closeTime);
  if (openMin === null || closeMin === null) return true;
  if (openMin === closeMin) return true;

  const currentMin = now.getHours() * 60 + now.getMinutes();
  if (openMin < closeMin) {
    return currentMin >= openMin && currentMin < closeMin;
  }
  // Overnight operating window (e.g. 18:00 às 02:00)
  return currentMin >= openMin || currentMin < closeMin;
}

export interface StoreHoursStatus {
  isOpenNow: boolean;
  isWithinSchedule: boolean;
  isManualClosed: boolean;
  openTime: string;
  closeTime: string;
  scheduleLabel: string;
  closedMessage: string | null;
}

export function getStoreHoursStatus(
  store: StoreConfig,
  now: Date = new Date()
): StoreHoursStatus {
  const { openTime, closeTime } = getEffectiveOperatingHours(store);
  const isWithinSchedule = isWithinOperatingHours(openTime, closeTime, now);
  const isManualClosed = !store.isOpen;
  const isOpenNow = store.isOpen && isWithinSchedule;
  const scheduleLabel = `${openTime} às ${closeTime}`;

  let closedMessage: string | null = null;
  if (isManualClosed) {
    closedMessage = `Fechado no momento. Horário de funcionamento: ${scheduleLabel}.`;
  } else if (!isWithinSchedule) {
    closedMessage = `Fechado agora — pedidos aceitos apenas das ${scheduleLabel}.`;
  }

  return {
    isOpenNow,
    isWithinSchedule,
    isManualClosed,
    openTime,
    closeTime,
    scheduleLabel,
    closedMessage,
  };
}

export function useStoreStatus(store: StoreConfig): StoreHoursStatus {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => window.clearInterval(id);
  }, []);

  return getStoreHoursStatus(store, now);
}
