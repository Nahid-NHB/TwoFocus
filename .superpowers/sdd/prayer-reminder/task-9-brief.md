# Task 9 Brief — Friday prompt UI (read-only state)

## Context

Task 8 created `prayer-friday.html` at the repo root pointing at `/src/prayer-friday/main.tsx`. Task 9 builds the actual React surface — read-only view of the 5 prayer times plus the 2 buttons. Task 10 adds the edit view (overwriting the placeholder `edit-view.tsx`).

The page is opened when the popup redirects to it (Task 12 wires that), or directly via `chrome-extension://<id>/prayer-friday.html`.

## Files

- Create: `src/prayer-friday/main.tsx` — React mount.
- Create: `src/prayer-friday/App.tsx` — page-level orchestration; renders read-only or "off" or loading.
- Create: `src/prayer-friday/read-only-view.tsx` — 5 rows + 2 buttons.
- Create: `src/prayer-friday/time.ts` — shared `formatTime12h` and `parse12h` helpers (used by both read-only and edit views).
- Create: `src/prayer-friday/edit-view.tsx` — **placeholder** (real impl is Task 10); satisfies the App.tsx import.

## Step 1: Create `src/prayer-friday/main.tsx`

```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@/styles/globals.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

## Step 2: Create `src/prayer-friday/App.tsx`

```tsx
import { useEffect, useState } from 'react';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerSettings, PrayerTimes } from '@/lib/types';
import { ReadOnlyView } from './read-only-view';
import { EditView } from './edit-view';

type Mode = 'loading' | 'off' | 'readonly' | 'edit';

export function App() {
  const [prayer, setPrayer] = useState<PrayerSettings | null>(null);
  const [mode, setMode] = useState<Mode>('loading');

  useEffect(() => {
    void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
      if (!res) {
        setMode('off');
        return;
      }
      setPrayer(res.prayer);
      setMode(res.prayer.enabled ? 'readonly' : 'off');
    });
  }, []);

  if (mode === 'loading') {
    return <Centered>Loading…</Centered>;
  }

  if (mode === 'off' || !prayer) {
    return (
      <Centered>
        <Card>
          <h1 className="text-lg font-semibold">Prayer reminders are off</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn on Prayer Reminders in TwoFocus settings to receive daily notifications.
          </p>
          <button
            className="mt-4 inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
            onClick={() => {
              void chrome.runtime.openOptionsPage();
              window.close();
            }}
          >
            Open settings
          </button>
        </Card>
      </Centered>
    );
  }

  const onKeep = () => {
    void sendToBackground({ type: 'tf:friday-ack', action: 'keep' }).then(() => window.close());
  };

  const onSave = (times: PrayerTimes) => {
    void sendToBackground({ type: 'tf:friday-ack', action: 'update', times }).then(() =>
      window.close(),
    );
  };

  return (
    <Centered>
      <Card>
        {mode === 'readonly' ? (
          <ReadOnlyView prayer={prayer} onUpdate={() => setMode('edit')} onKeep={onKeep} />
        ) : (
          <EditView initial={prayer.times} onCancel={() => setMode('readonly')} onSave={onSave} />
        )}
      </Card>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">{children}</div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-card-foreground shadow-soft">
      {children}
    </div>
  );
}
```

## Step 3: Create `src/prayer-friday/read-only-view.tsx`

```tsx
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
```

## Step 4: Create `src/prayer-friday/time.ts`

```ts
/** Format "HH:MM" 24h to "h:MM AM/PM". */
export function formatTime12h(time: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return time;
  const h = Number(m[1]);
  const min = m[2];
  const h12 = ((h + 11) % 12) + 1;
  const ampm = h < 12 ? 'AM' : 'PM';
  return `${h12}:${min} ${ampm}`;
}

/** Parse "h:MM AM/PM" to "HH:MM". Returns null on invalid input. */
export function parse12h(input: string): string | null {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(input.trim());
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2];
  const ampm = m[3].toUpperCase();
  if (h < 1 || h > 12 || Number(min) > 59) return null;
  if (ampm === 'AM' && h === 12) h = 0;
  else if (ampm === 'PM' && h !== 12) h += 12;
  return `${String(h).padStart(2, '0')}:${min}`;
}
```

## Step 5: Create placeholder `src/prayer-friday/edit-view.tsx`

The full edit view is Task 10. For this task, the file must exist (App.tsx imports it) and must typecheck. Use the brief's exact placeholder:

```tsx
import type { PrayerTimes } from '@/lib/types';

export function EditView({
  initial,
  onCancel,
  onSave,
}: {
  initial: PrayerTimes;
  onCancel: () => void;
  onSave: (t: PrayerTimes) => void;
}) {
  return (
    <div>
      <h1 className="text-lg font-semibold">Edit Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">Coming in next task…</p>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
      <button className="sr-only" onClick={() => onSave(initial)}>
        save
      </button>
    </div>
  );
}
```

## Step 6: Verify

`npm run typecheck` → passes.
`npx vitest run` → 67/67 still passing (no test changes).
`npm run build` → should now succeed (the `src/prayer-friday/main.tsx` entry resolves, all imports satisfied).

## Step 7: Commit

```bash
git add src/prayer-friday/
git commit -m "feat(prayer): friday prompt page (read-only view + scaffold)"
```

## Done means

- 5 new files under `src/prayer-friday/`: `main.tsx`, `App.tsx`, `read-only-view.tsx`, `time.ts`, `edit-view.tsx` (placeholder).
- `npm run build` succeeds end-to-end.
- Typecheck and tests remain green.
- One commit, message above.
- No other files touched.