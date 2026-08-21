import { useEffect, useState } from 'react';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerId, PrayerSettings, ReminderOffset } from '@/lib/types';

const PRAYER_ORDER: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
const PRAYER_LABEL: Record<PrayerId, string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export interface NextPrayer {
  prayer: PrayerId;
  label: string;
  /** "HH:MM" 24h */
  time: string;
  minutesAway: number;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

export function usePrayer(): { prayer: PrayerSettings | null; next: NextPrayer | null } {
  const [prayer, setPrayer] = useState<PrayerSettings | null>(null);
  const [next, setNext] = useState<NextPrayer | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
        if (cancelled || !res) return;
        const status = res as { prayer: PrayerSettings };
        setPrayer(status.prayer);
        setNext(computeNext(status.prayer, new Date()));
      });
    };
    refresh();
    const handle = setInterval(refresh, 30_000);
    return () => {
      cancelled = true;
      clearInterval(handle);
    };
  }, []);

  return { prayer, next };
}

function computeNext(prayer: PrayerSettings, now: Date): NextPrayer | null {
  if (!prayer.enabled) return null;
  const enabledOffsets: number[] = (['10', '5', '0'] as ReminderOffset[])
    .filter((o) => prayer.offsets[o])
    .map((o) => (o === '0' ? 0 : Number(o)));
  if (enabledOffsets.length === 0) return null;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  let best: NextPrayer | null = null;
  for (const id of PRAYER_ORDER) {
    const t = timeToMinutes(prayer.times[id]);
    for (const off of enabledOffsets) {
      const fire = t - off;
      const delta = fire > nowMinutes ? fire - nowMinutes : fire + 24 * 60 - nowMinutes;
      if (delta <= 0) continue;
      if (!best || delta < best.minutesAway) {
        best = { prayer: id, label: PRAYER_LABEL[id], time: prayer.times[id], minutesAway: delta };
      }
    }
  }
  return best;
}
