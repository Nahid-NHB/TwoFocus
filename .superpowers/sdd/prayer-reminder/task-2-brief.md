# Task 2 Brief — Domain types and defaults

## Context

Task 1 extended the chrome mock. Task 2 introduces the prayer domain — types and defaults. Every other prayer task imports these. SETTINGS_VERSION bumps from 1 to 2 to record the schema addition (existing users are protected by `deepMerge(DEFAULT_SETTINGS, stored)`).

## Files

- Modify: `src/lib/types.ts` — add types and a `prayer` field on `Settings`.
- Modify: `src/lib/defaults.ts` — add `DEFAULT_PRAYER_SETTINGS` and merge into `DEFAULT_SETTINGS`.
- Modify: `src/storage/settings.ts` — bump `SETTINGS_VERSION` from 1 to 2.

## Interfaces to produce

```ts
export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ReminderOffset = '10' | '5' | '0';

export interface PrayerTimes {
  fajr: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface PrayerSettings {
  enabled: boolean;
  times: PrayerTimes;
  offsets: { '10': boolean; '5': boolean; '0': boolean };
}

export interface PrayerPromptState {
  lastFridayShown: string | null;
}
```

`Settings.prayer: PrayerSettings` is added to the existing `Settings` interface immediately after `timer: TimerSettings`.

`DEFAULT_PRAYER_SETTINGS` = `{ enabled: false, times: { fajr: '05:00', dhuhr: '13:00', asr: '16:30', maghrib: '18:30', isha: '20:00' }, offsets: { '10': true, '5': true, '0': true } }`. It is added to `DEFAULT_SETTINGS` under the `prayer` key.

`SETTINGS_VERSION` becomes 2 (was 1).

## Step 1: Edit `src/lib/types.ts`

Append the prayer types at the end of the file, after the `A11yReport` interface. Add `prayer: PrayerSettings;` to the `Settings` interface immediately after `timer: TimerSettings;`. Do not reorganize any other part of the file.

## Step 2: Bump version + add defaults

In `src/storage/settings.ts`, change `SETTINGS_VERSION = 1` to `SETTINGS_VERSION = 2`.

In `src/lib/defaults.ts`:
- Add `import type { PrayerSettings } from './types';` at the top (place it where it fits the existing import order; do not duplicate imports).
- Add the `DEFAULT_PRAYER_SETTINGS` constant before `DEFAULT_SETTINGS` (so it can be referenced).
- Merge `prayer: DEFAULT_PRAYER_SETTINGS,` into the existing `DEFAULT_SETTINGS` object — after the `timer:` field.

## Step 3: Run typecheck

`npm run typecheck` → PASS.

## Step 4: Run existing tests

`npm test` → same 39 passing, no test count change.

## Step 5: Commit

```bash
git add src/lib/types.ts src/lib/defaults.ts src/storage/settings.ts
git commit -m "feat(prayer): domain types, defaults, settings v2"
```

## Done means

- All five types added; new field on Settings; defaults added; version bumped to 2.
- `npm run typecheck` passes.
- `npm test` passes 39/39 (same count).
- One commit, message above.