# Task 11 Brief — Options page section

## Context

Tasks 9–10 built the Friday prompt page (a dedicated extension page). Task 11 builds the main editor that lives inside the existing options page (`src/options/App.tsx`) as a new section. After this task, the user can configure prayer times, master switch, and 3 offset toggles in the standard TwoFocus settings surface, plus send a test notification.

## Files

- Create: `src/options/prayer-section.tsx` — full editor card with master switch, 5 time rows, 3 offset toggles, Save/Reset/Send-test buttons.
- Modify: `src/options/App.tsx` — add a new section entry (id `prayer`, lucide `Bell` icon) and import `PrayerSection`.

## Step 1: Create `src/options/prayer-section.tsx`

Use the implementation in the plan verbatim:

```tsx
import { useState } from 'react';
import { Bell } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useSettings } from '@/hooks/use-settings';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerTimes, ReminderOffset } from '@/lib/types';
import { formatTime12h } from '@/prayer-friday/time';

const PRAYER_ROWS: Array<{ id: keyof PrayerTimes; label: string }> = [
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
  return {
    hour: String(((h + 11) % 12) + 1),
    minute: m[2] ?? '00',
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

export function PrayerSection() {
  const { settings, update } = useSettings();
  const initial = settings.prayer;
  const [enabled, setEnabled] = useState(initial.enabled);
  const [offsets, setOffsets] = useState(initial.offsets);
  const [rows, setRows] = useState<Record<keyof PrayerTimes, RowState>>(() => ({
    fajr: rowFromHHMM(initial.times.fajr),
    dhuhr: rowFromHHMM(initial.times.dhuhr),
    asr: rowFromHHMM(initial.times.asr),
    maghrib: rowFromHHMM(initial.times.maghrib),
    isha: rowFromHHMM(initial.times.isha),
  }));
  const [saved, setSaved] = useState(false);

  const errors = PRAYER_ROWS.map(({ id }) => rowToHHMM(rows[id]));
  const hasError = errors.some((e) => e === null);

  const setRow = (id: keyof PrayerTimes, patch: Partial<RowState>) => {
    setRows((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));
    setSaved(false);
  };

  const reset = () => {
    setEnabled(initial.enabled);
    setOffsets(initial.offsets);
    setRows({
      fajr: rowFromHHMM(initial.times.fajr),
      dhuhr: rowFromHHMM(initial.times.dhuhr),
      asr: rowFromHHMM(initial.times.asr),
      maghrib: rowFromHHMM(initial.times.maghrib),
      isha: rowFromHHMM(initial.times.isha),
    });
    setSaved(false);
  };

  const save = async () => {
    if (hasError) return;
    const times: PrayerTimes = {
      fajr: errors[0]!,
      dhuhr: errors[1]!,
      asr: errors[2]!,
      maghrib: errors[3]!,
      isha: errors[4]!,
    };
    await update({ prayer: { enabled, times, offsets } });
    setSaved(true);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-6">
        <div>
          <p className="text-sm font-medium">Enable prayer reminders</p>
          <p className="text-xs text-muted-foreground">
            Master switch. When off, no notifications or Friday prompts fire.
          </p>
        </div>
        <Switch
          checked={enabled}
          onCheckedChange={(v) => {
            setEnabled(v);
            setSaved(false);
          }}
          aria-label="Enable prayer reminders"
        />
      </div>

      <div className="space-y-2.5">
        {PRAYER_ROWS.map(({ id, label }) => {
          const hhmm = rowToHHMM(rows[id]);
          const ok = hhmm !== null;
          return (
            <div
              key={id}
              className="flex items-center justify-between gap-3 rounded-xl border bg-card px-3 py-2"
            >
              <span className="w-20 text-sm font-medium">{label}</span>
              <div className="flex items-center gap-1.5">
                <Input
                  type="number"
                  min={1}
                  max={12}
                  className="w-14 text-center"
                  aria-label={`${label} hour`}
                  value={rows[id].hour}
                  onChange={(e) => setRow(id, { hour: e.target.value })}
                  aria-invalid={!ok}
                />
                <span aria-hidden="true">:</span>
                <Input
                  type="number"
                  min={0}
                  max={59}
                  className="w-16 text-center"
                  aria-label={`${label} minute`}
                  value={rows[id].minute}
                  onChange={(e) => setRow(id, { minute: e.target.value })}
                  aria-invalid={!ok}
                />
                <Select
                  className="w-20"
                  aria-label={`${label} AM/PM`}
                  value={rows[id].ampm}
                  onChange={(e) => setRow(id, { ampm: e.target.value as 'AM' | 'PM' })}
                >
                  <option>AM</option>
                  <option>PM</option>
                </Select>
                <span className="sr-only">Currently {formatTime12h(hhmm ?? '00:00')}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="divide-y">
        {(['10', '5', '0'] as ReminderOffset[]).map((off) => (
          <div key={off} className="flex items-center justify-between gap-6 py-2.5">
            <div>
              <p className="text-sm font-medium">
                {off === '0' ? 'At prayer time' : `${off} minutes before`}
              </p>
              <p className="text-xs text-muted-foreground">
                {off === '0'
                  ? 'Notify at the exact prayer time.'
                  : `Notify ${off} minutes before each prayer.`}
              </p>
            </div>
            <Switch
              checked={offsets[off]}
              onCheckedChange={(v) => {
                setOffsets((prev) => ({ ...prev, [off]: v }));
                setSaved(false);
              }}
              aria-label={`${off} minutes before reminder`}
            />
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void save()} disabled={hasError}>
          Save
        </Button>
        <Button variant="outline" onClick={reset} disabled={hasError}>
          Reset
        </Button>
        <Button
          variant="outline"
          onClick={() => void sendToBackground({ type: 'tf:prayer-test' })}
        >
          <Bell aria-hidden="true" /> Send test notification
        </Button>
        {saved && (
          <span role="status" className="text-xs text-muted-foreground">
            Saved.
          </span>
        )}
      </div>
    </div>
  );
}
```

### Notes about strict mode (already applied above)

- Removed unused imports (`Card*`, `parse12h`) — the brief's note about "remove if you don't reference it" was applied preemptively.
- `m[2] ?? '00'` for `noUncheckedIndexedAccess`.
- `errors[N]!` for the save-time non-null assertions (safe because `hasError` is checked first).

## Step 2: Modify `src/options/App.tsx`

Two changes:

1. **Add the import** to the existing lucide-react import block (verify `Bell` isn't already imported). Add `Bell` to the destructure if missing; otherwise skip.

2. **Add the import** below the other `./` relative imports:

```tsx
import { PrayerSection } from './prayer-section';
```

3. **Add a section entry** to the `sections` array (place after the `pomodoro` or `voice` section, before `ai`):

```tsx
      {
        id: 'prayer',
        title: 'Prayer reminder',
        description: 'Daily prayer notifications and weekly time review.',
        icon: <Bell aria-hidden="true" />,
        keywords: 'prayer fajr dhuhr asr maghrib isha reminder friday',
        render: () => <PrayerSection />,
      },
```

Verify the placement matches the existing array's TS shape (each entry is a `SectionDef`). The render closure references `<PrayerSection />`.

## Step 3: Verify

- `npm run typecheck` → passes.
- `npx vitest run` → 67/67 still passing.
- `npm run build` → produces `dist/options.html` with the prayer section bundled.

## Step 4: Commit

```bash
git add src/options/prayer-section.tsx src/options/App.tsx
git commit -m "feat(prayer): options page section with editor and test notif"
```

## Done means

- New `src/options/prayer-section.tsx` with master switch, 5 time rows, 3 offset toggles, Save/Reset/Send-test buttons.
- New section in `src/options/App.tsx` `sections` array with id `prayer`, lucide `Bell` icon.
- Typecheck, tests, and vite build all green.
- One commit, message above.
- No other files touched.