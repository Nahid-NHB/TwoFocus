# Prayer Reminder — Design Spec

**Date:** 2026-08-21
**Status:** Awaiting user review of written spec
**Scope:** Add a five-daily-prayer reminder feature to the TwoFocus Chrome extension.

---

## 1. Goal

Extend TwoFocus with a **Prayer Reminder** feature that:

1. Lets the user configure the time of each of the five daily prayers (Fajr, Dhuhr, Asr, Maghrib, Isha).
2. Posts a Chrome notification 10 minutes before, 5 minutes before, and at each prayer time, with each offset independently togglable.
3. Once per Friday, on the user's first browser session of the day, prompts them to review and update the times for the upcoming week.

Prayer times must **not** be hardcoded. Editing is always available manually. The Friday prompt is a *gentle weekly reminder*, not a forcing function.

## 2. User-visible behavior

### 2.1 Configuration surface (Options page)

New section "Prayer Reminder" added to `src/options/App.tsx`:

- Master switch: enable/disable the whole feature.
- Five rows for Fajr / Dhuhr / Asr / Maghrib / Isha. Each row has:
  - Two `Input type="number"` controls: hour (1–12) and minute (0–59).
  - One `Select`: AM / PM.
  - Time is shown to the user as 12-hour; stored as 24-hour `HH:MM`.
- Three switches: "10 minutes before", "5 minutes before", "At prayer time".
- A "Save" button. Until pressed, edits are local to the form.
- A "Send a test notification" button (Fajr-10-min shape) for user confidence.

### 2.2 Friday prompt

When the user opens the extension popup (or another extension page) on a Friday and the Friday prompt has **not** been shown yet that local-date:

- The popup redirects to a new tab `prayer-friday.html`.
- The Friday page shows the five currently configured times, read-only, with two buttons:
  - **Update Times** — converts the rows to editable inputs (same shape as the Options section), "Save" button writes back to storage, then closes the tab.
  - **Keep Current Times** — dismisses without changes.
- Whichever path is taken, the page posts an `tf:friday-ack` to the background; the background stamps `tf-prayer-state.lastFridayShown = today` and the prompt will not re-surface until next Friday (local time).
- If the master switch is disabled, the Friday page renders a note explaining that prayer reminders are off, with one button "Turn on Prayer Reminders" → opens options page.

### 2.3 Daily notifications

For each (prayer, enabled offset), at the appropriate time the background calls `chrome.notifications.create` with:

| Trigger | Title | Message |
|---|---|---|
| 10 min before | `Fajr in 10 minutes` | `Fajr prayer will begin at 4:30 AM.` |
| 5 min before  | `Fajr in 5 minutes`  | `Fajr prayer will begin at 4:30 AM.` |
| At time        | `Fajr Prayer`        | `It's time for Fajr prayer.` |

Clicking a notification opens the extension popup. If `chrome.action.openPopup()` is unavailable, falls back to opening the options page.

## 3. Architecture overview

The feature integrates with existing TwoFocus architecture (no parallel systems).

```
                       Settings UI (Options, Friday page)
                                       │
                       patchSettings( {prayer} )   ───────────┐
                       chrome.storage.sync 'tf-settings'      │
                                       │                       │
                                       ▼                       │
                              watchSettings() ──── reconcilePrayerAlarms()
                                       │
                                       ▼
                       src/background/prayer.ts
                              │                       │
                  chrome.alarms.create(...)           chrome.notifications.create(...)
                              │                       │
                              ▼                       ▼
       chrome.alarms.onAlarm → fire notification
```

Storage:
- `chrome.storage.sync` key `tf-settings` — gains a `prayer: PrayerSettings` field. Single source of truth (matches existing pattern).
- `chrome.storage.local` key `tf-prayer-state` — `{ lastFridayShown: 'YYYY-MM-DD' | null }`. Device-local, high-churn (matches Pomodoro precedent in `src/storage/local.ts`).

Background scheduling lives in a new module `src/background/prayer.ts`, modeled after `src/background/pomodoro.ts`: alarm name constants, pure functions over storage, and an `onAlarm` handler added in `src/background/index.ts`.

## 4. File changes

### New files

| Path | Purpose |
|---|---|
| `src/background/prayer.ts` | Prayer alarm scheduling, notifications, Friday detection. |
| `src/storage/prayer.ts` | Get/set prayer settings + prompt state. |
| `src/hooks/use-prayer.ts` | React hook: live prayer settings + next-prayer meta. |
| `src/options/prayer-section.tsx` | The Options section card. |
| `prayer-friday.html` | Entry for the Friday prompt page. |
| `src/prayer-friday/main.tsx` | Mounts the Friday page root. |
| `src/prayer-friday/App.tsx` | Friday prompt UI. |
| `src/background/prayer.test.ts` | Unit tests for scheduling + Friday logic. |
| `src/storage/prayer.test.ts` | Unit tests for storage helpers. |

### Modified files

| Path | Change |
|---|---|
| `public/manifest.json` | Add `"notifications"` permission; add `prayer-friday.html` entry if needed (Vite already rolls every listed HTML input). |
| `vite.config.ts` | Add `prayer-friday: resolve(__dirname, 'prayer-friday.html')` to rollup `input`. |
| `src/lib/types.ts` | Add `PrayerId`, `PrayerSettings`, `PrayerTimes`, `ReminderOffset`, `PrayerPromptState`. Add a `prayer` field to `Settings`. |
| `src/lib/defaults.ts` | Add `DEFAULT_PRAYER_SETTINGS`. |
| `src/storage/settings.ts` | `SETTINGS_VERSION` bumps to **2**, with a one-time merge of the new `prayer` field on read (same `deepMerge` pattern already in place). |
| `src/lib/messaging.ts` | Extend `BackgroundMessage` with prayer cases. |
| `src/background/index.ts` | Register prayer alarms in `chrome.alarms.onAlarm`; call `reconcilePrayerAlarms()` on `onInstalled` and `onStartup`; add `maybeShowFridayPrompt()` on `onStartup`; handle new message cases. |
| `src/options/App.tsx` | Add a "Prayer reminder" section entry. |
| `src/popup/App.tsx` | If local Friday and `lastFridayShown !== today` after fetching, redirect to `prayer-friday.html` (new tab). Render a small "next prayer" status card. |

`src/test/chrome-mock.ts` extended to mock `chrome.alarms`, `chrome.notifications`, and `chrome.action.openPopup`. This is required for the new unit tests.

## 5. Data model

```ts
// src/lib/types.ts (additions)
export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ReminderOffset = '10' | '5' | '0';

export interface PrayerTimes {              // 24h "HH:MM"
  fajr: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface PrayerSettings {
  enabled: boolean;
  times: PrayerTimes;
  /** Each offset is independently enabled. */
  offsets: { '10': boolean; '5': boolean; '0': boolean };
}

// Settings.prayer: PrayerSettings

// chrome.storage.local: 'tf-prayer-state'
export interface PrayerPromptState {
  /** ISO date 'YYYY-MM-DD' of the most recent Friday the prompt was shown. */
  lastFridayShown: string | null;
}
```

Defaults (chosen so the feature works out-of-the-box but is explicitly tied to a weekly review):

```ts
// src/lib/defaults.ts
export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  enabled: false,                     // off until the user reviews for the first time
  times: { fajr: '05:00', dhuhr: '13:00', asr: '16:30', maghrib: '18:30', isha: '20:00' },
  offsets: { '10': true, '5': true, '0': true },
};
```

Storage-version migration: `SETTINGS_VERSION` increments to **2**; existing on-disk payloads without a `prayer` field are still loadable because `getSettings()` always `deepMerge`s the defaults — same pattern that has protected every prior settings addition.

## 6. Background behavior

### 6.1 Alarm naming & lifetime

```ts
export const PRAYER_ALARM_PREFIX = 'tf-prayer-';
export const PRAYER_DAY_ROLL_ALARM = 'tf-prayer-day-roll';

function alarmName(prayer: PrayerId, offset: ReminderOffset): string {
  return `${PRAYER_ALARM_PREFIX}${prayer}-${offset}`;
}
```

Matches `POMODORO_ALARM`/`BADGE_ALARM` style.

### 6.2 `schedulePrayerAlarms()`

1. Read current `PrayerSettings`.
2. For each enabled (prayer, offset) pair, compute the **next fire wall-clock time** in user's local time:
   - Build today's date at (prayer hour, prayer minute - offset).
   - If that moment is in the past (≤ now), use **tomorrow** at the same wall time.
   - Convert to absolute `Date` → epoch ms.
3. `chrome.alarms.clear(name)` then `chrome.alarms.create(name, { when })`.
4. Schedule one `PRAYER_DAY_ROLL` alarm at next local midnight **+ 30 seconds** (handled in a dedicated `scheduleDayRollAlarm()` helper so it can be re-armed).
5. The function is **idempotent** — safe to call from `onInstalled`, `onStartup`, and as the storage-change listener callback.

### 6.3 `reconcilePrayerAlarms()`

1. Call `chrome.alarms.getAll()`.
2. Delete any alarm whose name starts with `PRAYER_ALARM_PREFIX` (i.e. our prayer alarms) that isn't in the current desired schedule.
3. Call `schedulePrayerAlarms()`.

Used by:
- `chrome.runtime.onInstalled` listener.
- `chrome.runtime.onStartup` listener.
- The `chrome.storage.onChanged` listener for `'tf-settings'` (via `watchSettings`).

### 6.4 `chrome.alarms.onAlarm` dispatch

In `src/background/index.ts`, register the new listener inside a new `registerPrayerAlarms()` function. The handler:

- If `alarm.name === PRAYER_DAY_ROLL_ALARM`:
  - `scheduleDayRollAlarm()` (re-arm for tomorrow's midnight).
  - `schedulePrayerAlarms()` so tomorrow's reminders exist immediately on slow systems.
- Else if `alarm.name` matches `tf-prayer-{prayer}-{offset}`:
  - Verify the corresponding `(prayer, offset)` is still enabled in current storage (defensive: user could have just turned it off).
  - Call `dispatchPrayerNotification(prayer, offset)`:
    - Build title/message from `prayer` and the configured time-of-prayer.
    - `chrome.notifications.create(notificationId, { type: 'basic', title, message, iconUrl: '/icons/icon-128.png' })`.
  - **Do not** reschedule within this handler. Tomorrow's reminder is created by the day-roll (or the next reconcile).

### 6.5 `chrome.notifications.onClicked`

Open the popup via `chrome.action.openPopup()` if available, otherwise `chrome.runtime.openOptionsPage()`. Notification `id` includes the prayer + offset + date so duplicate clicks are idempotent.

### 6.6 Friday prompt — `maybeShowFridayPrompt()`

Behavior:

```ts
async function maybeShowFridayPrompt(): Promise<'shown' | 'skipped'> {
  const prompt = await getPrayerPromptState();
  const today = isoDate();                  // 'YYYY-MM-DD' (local)
  const dayOfWeek = new Date().getDay();    // 0..6, 5 = Friday
  if (dayOfWeek !== 5) return 'skipped';
  if (prompt.lastFridayShown === today) return 'skipped';
  // We *do not* auto-open the page (avoids hijacking the user's tab).
  // Instead, we mark the prompt as eligible. The popup decides what to do.
  return 'shown';
}
```

The actual "redirect to the Friday page" decision happens in the **popup**:

```ts
// src/popup/App.tsx (sketch)
useEffect(() => {
  void sendToBackground({ type: 'tf:prayer-status' }).then((status) => {
    if (status?.shouldShowFridayPrompt) {
      void chrome.tabs.create({ url: chrome.runtime.getURL('prayer-friday.html') });
      window.close();
    }
  });
}, []);
```

The popup will (a) detect Friday, (b) compare today's ISO date against `lastFridayShown`, and (c) if both pass, open the Friday page in a new tab and close the popup. **This satisfies "first browser session/opening of the extension"**: the popup is what opens first; the prompt appears the first time the user invokes the extension that Friday.

If the user opens the popup twice on the same Friday without ack, the popup will keep opening the Friday page because `lastFridayShown` only updates **after** the Friday page posts `tf:friday-ack`. The Friday page itself renders idempotently — once the user makes a choice (Update or Keep), it posts ack and closes, and the popup will not re-trigger after that.

### 6.7 Edge cases handled

- **System sleep/wake**: Chrome's `chrome.alarms` guarantees the next-fire semantics once the device wakes. We lean on that.
- **Browser restart / service-worker restart**: `onStartup` and the storage-change listener both call `reconcilePrayerAlarms()`. On any storage change (because the popup, the options page, or the Friday page might have written), we re-reconcile.
- **Past prayer times within the day**: rolled to tomorrow (see §6.2).
- **DST shift**: times are wall-clock in the user's local zone. As the user crosses DST boundaries, the *next* reconcile will reflect the new offset. We do **not** try to track "which prayer falls on which day across DST".
- **User disables the master switch**: alarms are cleared by `reconcilePrayerAlarms()` (no enabled offsets → no alarms).
- **User edits an individual prayer**: all alarms for that prayer are re-rolled to the next occurrence of the new time; other prayers' alarms are re-confirmed (idempotent clear-then-create).
- **Storage corruption**: every read is `deepMerge`-protected; if `tf-prayer-state` is missing or invalid, treated as `lastFridayShown = null`.

## 7. UI surfaces

### 7.1 Options page — `src/options/prayer-section.tsx`

A standard section card with:
- `Row`: Master switch (`Switch` + label).
- Five `Row`s: each prayer name (label) + hour input + ":" + minute input + AM/PM `Select`.
- A `Row` for each of the three reminder offsets.
- A primary `Button` "Save" plus a secondary `Button` "Send test notification" (which posts `tf:prayer-test` to background).

Matches existing section cards (`blocker`, `timer`, `voice`, `ai`) in look and feel.

In `src/options/App.tsx`:

```ts
{
  id: 'prayer',
  title: 'Prayer reminder',
  description: 'Daily prayer notifications and weekly time review.',
  icon: <Bell aria-hidden="true" />,
  keywords: 'prayer fajr dhuhr asr maghrib isha reminder friday',
  render: () => <PrayerSection />,
}
```

Icons: existing lucide-react set (`Bell`, `Sun`, `Moon` etc.).

### 7.2 Popup

The popup renders normally with one addition: a small status card showing the next prayer (label + time + minutes-from-now). On mount, it asks `tf:prayer-status`; if the response says `shouldShowFridayPrompt`, the popup opens `prayer-friday.html` in a new tab and closes itself.

### 7.3 Friday prompt — `prayer-friday.html`

A self-contained minimal UI:

- 400px max-width card, centered.
- Title + subtitle.
- Five read-only rows showing each prayer name + formatted `HH:MM` (12-hour).
- "Update Times" → rows become editable (hour/minute/AM-PM inputs).
- "Save changes" submits via `tf:friday-ack` (action: `'update'`) + payload, then closes.
- "Keep Current Times" → submits `tf:friday-ack` (action: `'keep'`) then closes.
- **No "Cancel / remind me later" button in v1.** Closing the tab without choosing leaves `lastFridayShown` unset, so the popup will keep redirecting on subsequent opens the same Friday. This is intentional — it matches the user's instruction "show once per Friday": once they make a choice, the prompt is acknowledged for the day; until then, it keeps presenting itself.

When `prayer.enabled === false`, render a "Prayer reminders are off" state with a single button "Open settings" → opens `options.html#prayer` (the options page with hash navigation).

## 8. Data flow — three scenarios

### 8.1 Normal day

```
Prayer settings (sync) ─► schedulePrayerAlarms() ─► chrome.alarms.create (×N)
                                                              │
                                                              ▼ (wake)
                                                   chrome.alarms.onAlarm
                                                              │
                                                              ▼
                                                  chrome.notifications.create
                                                              │
                                                              ▼ (click)
                                                chrome.action.openPopup()
```

### 8.2 Friday, first popup open

```
popup mounts
   │
   ▼
chrome.runtime.sendMessage('tf:prayer-status')
   │
   ▼  background: today is Friday, lastFridayShown != today
{ shouldShowFridayPrompt: true }
   │
   ▼
chrome.tabs.create({ url: 'prayer-friday.html' })
   │
   ▼  user picks Update / Keep
chrome.runtime.sendMessage('tf:friday-ack', { action })
   │
   ▼  background: markShown(today)
Friday page closes; popup will not redirect again today.
```

### 8.3 Manual edit

```
Options page Save → patchSettings({ prayer: { times: {...} } })
                                       │
                                       ▼
                       chrome.storage.sync 'tf-settings' change
                                       │
                                       ▼   watchSettings() callback
                              reconcilePrayerAlarms()
                                       │
                                       ▼
                        clear stale, create new alarms
```

## 9. Testing

Unit tests added (Vitest + `installChromeMock` extended with `alarms`, `notifications`, `runtime`, `tabs`):

### `src/storage/prayer.test.ts`

- `getPrayer` returns defaults when key is empty.
- `savePrayer` followed by `getPrayer` round-trips.
- `getPrayerPromptState` defaults to `{ lastFridayShown: null }`.
- `markFridayPromptShown('2026-08-21')` persists; subsequent reads match.

### `src/background/prayer.test.ts`

- `schedulePrayerAlarms()` produces up to 15 alarms named `tf-prayer-{prayer}-{offset}`.
- Past-time-of-day rolls to tomorrow.
- Disabling the master switch removes every prayer alarm.
- Toggling an offset flips the alarm presence for that offset.
- `reconcilePrayerAlarms()` removes alarms whose (prayer, offset) is no longer enabled.
- `maybeShowFridayPrompt()` returns `'skipped'` when not Friday.
- `maybeShowFridayPrompt()` returns `'skipped'` when `lastFridayShown === today`.
- `maybeShowFridayPrompt()` returns `'shown'` on a Friday without prior show.
- `chrome.alarms.onAlarm` handler for `tf-prayer-fajr-10` calls `chrome.notifications.create` with the expected title/message.
- Day-roll handler reschedules next-day alarms.

## 10. Out of scope for v1

1. **Geographic / calculation prayer-time lookup.** The user said prayer times are not hardcoded. We don't auto-compute from location — the user always enters them. Out of v1.
2. **Hijri / month-based changeover.** Out of v1.

## 11. Risks

| Risk | Mitigation |
|---|---|
| Service-worker suspension kills alarms | Use `chrome.alarms` (the MV3-supported primitive) — survives. |
| DST jump shifts user input | We re-reconcile on storage change and on day-roll; user can edit anytime. |
| `chrome.action.openPopup()` unsupported | Feature-detect; fall back to `openOptionsPage()`. |
| 15 alarms feels high | Within Chrome's alarm limit per extension; documented elsewhere — acceptable. |
| Storage migration on existing installs | `deepMerge(DEFAULT_SETTINGS, stored)` already handles absent fields. Bumping `SETTINGS_VERSION` to 2 documents the schema change. |
| Notification spam | Three offsets max per prayer × 5 prayers = 15/day maximum; user-controlled. |
| First-run surprise | Master switch defaults to `enabled: false`, so nothing fires until the user opts in (settings page, or Friday prompt turning it on). |
