# Task 12 Brief — Popup redirect + next-prayer card

## Context

The Friday page is built (Tasks 9–10) and the Options section is in place (Task 11). Task 12 finishes the user-facing surface: when the popup opens on a Friday without an ack for today, redirect to `prayer-friday.html`. Also add a "next prayer" card showing the closest upcoming reminder in the popup.

## Files

- Create: `src/hooks/use-prayer.ts` — React hook returning `{ prayer, next }` with 30s refresh.
- Modify: `src/popup/App.tsx` — call hook, render next-prayer card, redirect on Friday prompt.

## Step 1: Create `src/hooks/use-prayer.ts`

```ts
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
        setPrayer(res.prayer);
        setNext(computeNext(res.prayer, new Date()));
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
```

### Notes

- Dropped the trailing `_internal = { isoDate }` re-export from the plan since it's unused. Plain export list only.
- `sendToBackground` returns `Promise<unknown>`; `res` is narrowed via the `cancelled || !res` early-return. No cast needed.

## Step 2: Modify `src/popup/App.tsx`

Three edits:

### Edit A — add imports at the top

The existing imports are:
```tsx
import { Accessibility, Eye, Hand, PanelRight, Settings, Sparkles, Volume2 } from 'lucide-react';
```

Add `Bell` to this destructure:
```tsx
import { Accessibility, Bell, Eye, Hand, PanelRight, Settings, Sparkles, Volume2 } from 'lucide-react';
```

After the existing imports block, add:
```tsx
import { usePrayer } from '@/hooks/use-prayer';
```

### Edit B — inside the `App` component body, after the `useA11yScore()` call

Current:
```tsx
  const { settings, loaded, update, applyPreset } = useSettings();
  useTheme(settings.theme);
  const report = useA11yScore();

  if (!loaded) {
```

After:
```tsx
  const { settings, loaded, update, applyPreset } = useSettings();
  useTheme(settings.theme);
  const report = useA11yScore();
  const { prayer, next } = usePrayer();

  useEffect(() => {
    void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
      if (res?.shouldShowFridayPrompt) {
        void chrome.tabs.create({ url: chrome.runtime.getURL('prayer-friday.html') });
        window.close();
      }
    });
  }, []);

  if (!loaded) {
```

### Edit C — add the next-prayer card just before `<PomodoroBar />` (line ~81)

```tsx
      {prayer && prayer.enabled && next && (
        <div className="flex items-center justify-between rounded-2xl border bg-card px-3.5 py-2.5 text-xs shadow-soft">
          <span className="flex items-center gap-2 font-semibold">
            <Bell className="size-3.5" aria-hidden="true" /> Next prayer
          </span>
          <span className="font-mono">
            {next.label} · {next.time} · in {next.minutesAway} min
          </span>
        </div>
      )}
```

## Step 3: Verify

- `npm run typecheck` → passes.
- `npx vitest run` → 67/67 still passing.
- `npm run build` → produces `dist/popup.html` containing the new code.

## Step 4: Commit

```bash
git add src/hooks/use-prayer.ts src/popup/App.tsx
git commit -m "feat(prayer): popup next-prayer card + friday redirect"
```

## Done means

- New `src/hooks/use-prayer.ts` with `usePrayer` hook (returns `{ prayer, next }`, refreshes every 30s).
- `src/popup/App.tsx`:
  - Imports `Bell` and `usePrayer`.
  - Calls `usePrayer()` and renders next-prayer card above PomodoroBar (only when `prayer.enabled`).
  - On mount: if `tf:prayer-status` returns `shouldShowFridayPrompt: true`, opens `prayer-friday.html` and closes the popup.
- Typecheck, tests, and vite build all green.
- One commit, message above.
- No other files touched.