import type { PrayerSettings } from '@/lib/types';
import { formatTime12h } from './time';

const PRAYER_NAMES: Record<keyof PrayerSettings['times'], string> = {
  fajr: 'Fajr',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export function ReadOnlyView({
  prayer,
  onUpdate,
  onKeep,
}: {
  prayer: PrayerSettings;
  onUpdate: () => void;
  onKeep: () => void;
}) {
  return (
    <>
      <h1 className="text-lg font-semibold">Update Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        It's Friday. Please review your prayer times for the upcoming week.
      </p>
      <ul className="mt-4 divide-y rounded-xl border bg-background">
        {(Object.keys(prayer.times) as (keyof PrayerSettings['times'])[]).map((id) => (
          <li key={id} className="flex items-center justify-between px-3 py-2 text-sm">
            <span className="font-medium">{PRAYER_NAMES[id]}</span>
            <span className="font-mono">{formatTime12h(prayer.times[id])}</span>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onKeep}
        >
          Keep Current Times
        </button>
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-soft hover:opacity-90"
          onClick={onUpdate}
        >
          Update Times
        </button>
      </div>
    </>
  );
}
