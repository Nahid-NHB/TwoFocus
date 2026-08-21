# Task 10 Brief — Friday prompt edit view

## Context

Task 9 created a placeholder `src/prayer-friday/edit-view.tsx`. Task 10 replaces it with the real implementation: 5 rows of (hour, minute, AM/PM) inputs with validation, plus Save / Cancel buttons.

After this task, clicking "Update Times" on the Friday prompt page will reveal the editable form. Submitting valid changes calls `onSave(updatedTimes)` which App.tsx then forwards to `tf:friday-ack { action: 'update', times }`.

## Files

- Modify: `src/prayer-friday/edit-view.tsx` — replace the placeholder with the real implementation.

## Step 1: Replace `src/prayer-friday/edit-view.tsx`

Replace the entire file content with the brief's implementation:

```tsx
import { useState } from 'react';
import type { PrayerTimes } from '@/lib/types';
import { parse12h, formatTime12h } from './time';

const ROWS: Array<{ id: keyof PrayerTimes; label: string }> = [
  { id: 'fajr', label: 'Fajr' },
  { id: 'dhuhr', label: 'Dhuhr' },
  { id: 'asr', label: 'Asr' },
  { id: 'maghrib', label: 'Maghrib' },
  { id: 'isha', label: 'Isha' },
];

interface RowState {
  hour: string;
  minute: string;
  ampm: 'AM' | 'PM';
}

function rowFromHHMM(hhmm: string): RowState {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return { hour: '5', minute: '00', ampm: 'AM' };
  const h = Number(m[1]);
  const min = m[2];
  return {
    hour: String(((h + 11) % 12) + 1),
    minute: min,
    ampm: h < 12 ? 'AM' : 'PM',
  };
}

function rowToHHMM(row: RowState): string | null {
  const h = Number(row.hour);
  const min = Number(row.minute);
  if (!Number.isInteger(h) || h < 1 || h > 12) return null;
  if (!Number.isInteger(min) || min < 0 || min > 59) return null;
  const ampm = row.ampm;
  let hr24 = h % 12;
  if (ampm === 'PM') hr24 += 12;
  return `${String(hr24).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

export function EditView({
  initial,
  onCancel,
  onSave,
}: {
  initial: PrayerTimes;
  onCancel: () => void;
  onSave: (t: PrayerTimes) => void;
}) {
  const [rows, setRows] = useState<Record<keyof PrayerTimes, RowState>>(() => ({
    fajr: rowFromHHMM(initial.fajr),
    dhuhr: rowFromHHMM(initial.dhuhr),
    asr: rowFromHHMM(initial.asr),
    maghrib: rowFromHHMM(initial.maghrib),
    isha: rowFromHHMM(initial.isha),
  }));

  const setRow = (id: keyof PrayerTimes, patch: Partial<RowState>) =>
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const errors = ROWS.map(({ id }) => rowToHHMM(rows[id]));
  const hasError = errors.some((e) => e === null);

  const submit = () => {
    if (hasError) return;
    const next: PrayerTimes = {
      fajr: errors[0]!,
      dhuhr: errors[1]!,
      asr: errors[2]!,
      maghrib: errors[3]!,
      isha: errors[4]!,
    };
    onSave(next);
  };

  return (
    <>
      <h1 className="text-lg font-semibold">Update Prayer Times</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Edit any time below. Saved changes apply to next-day reminders.
      </p>
      <div className="mt-4 space-y-2.5">
        {ROWS.map(({ id, label }) => {
          const hhmm = rowToHHMM(rows[id]);
          const ok = hhmm !== null;
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-3 rounded-xl border bg-background px-3 py-2"
            >
              <span className="w-20 text-sm font-medium">{label}</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={1}
                  max={12}
                  className="h-9 w-14 rounded-xl border bg-card px-2 text-center text-sm"
                  aria-label={`${label} hour`}
                  value={rows[id].hour}
                  onChange={(e) => setRow(id, { hour: e.target.value })}
                  aria-invalid={!ok}
                />
                <span aria-hidden="true">:</span>
                <input
                  type="number"
                  min={0}
                  max={59}
                  className="h-9 w-16 rounded-xl border bg-card px-2 text-center text-sm"
                  aria-label={`${label} minute`}
                  value={rows[id].minute}
                  onChange={(e) => setRow(id, { minute: e.target.value })}
                  aria-invalid={!ok}
                />
                <select
                  className="h-9 rounded-xl border bg-card px-2 text-sm"
                  aria-label={`${label} AM/PM`}
                  value={rows[id].ampm}
                  onChange={(e) => setRow(id, { ampm: e.target.value as 'AM' | 'PM' })}
                >
                  <option>AM</option>
                  <option>PM</option>
                </select>
                <span className="sr-only">Currently {formatTime12h(hhmm ?? '00:00')}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl border bg-transparent px-4 text-sm font-medium hover:bg-muted"
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          className="inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground shadow-soft hover:opacity-90 disabled:opacity-50"
          onClick={submit}
          disabled={hasError}
        >
          Save changes
        </button>
      </div>
    </>
  );
}
```

### Note about strict mode

Project tsconfig has `strict: true` and `noUncheckedIndexedAccess: true`. The brief's `parse12h` and `formatTime12h` in `time.ts` already have a `m[3]` null-guard from Task 9. The current `EditView` snippet uses `errors[0]!` etc., which is type-safe (non-null assertion since `hasError` is false when we enter submit). No further type changes needed.

## Step 2: Verify

- `npm run typecheck` → passes.
- `npx vitest run` → 67/67 still passing.
- `npm run build` → still produces `dist/prayer-friday.html`.

## Step 3: Commit

```bash
git add src/prayer-friday/edit-view.tsx
git commit -m "feat(prayer): friday prompt edit view with validation"
```

## Done means

- Placeholder `edit-view.tsx` replaced with the real implementation.
- 5 rows, each with hour/minute/AM-PM inputs.
- Save disabled when any row is invalid.
- Typecheck and tests remain green; vite build still succeeds.
- One commit, message above.
- No other files touched.