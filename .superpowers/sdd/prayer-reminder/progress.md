# SDD ledger — plan: docs/superpowers/plans/2026-08-21-prayer-reminder.md

## Pre-flight plan scan

Cross-task interface & file-conflict table:

| Pair / task | What one produces | What other consumes | Finding |
|---|---|---|---|
| Task 2 → Task 3 | `PrayerSettings`, `PrayerTimes`, `ReminderOffset`, `PrayerPromptState` types; `DEFAULT_PRAYER_SETTINGS`; `SETTINGS_VERSION=2`; `Settings.prayer` | Task 3 imports those types; `getSettings()` deepMerge already fills new field | OK — same-name, same-shape |
| Task 1 → Tasks 3,4,5,6,7 | `chrome.alarms`, `chrome.notifications`, `chrome.action.openPopup`, `chrome.tabs.create`, `chrome.runtime.openOptionsPage` mocks with `__fire` helper | Tests use these for verification | OK |
| Task 3 → Task 4,7 | `getPrayer`, `savePrayer`, `getPrayerPromptState`, `markFridayPromptShown`, `clearFridayPromptState` | Background imports & uses them | OK |
| Task 4 → Task 5,6,7 | `prayerAlarmName`, `nextOccurrence`, `schedulePrayerAlarms`, `scheduleDayRollAlarm`, `getScheduledPrayerAlarms`, `clearPrayerAlarms`, `ALL_PRAYERS`, `ALL_OFFSETS` | Reconciliation + dispatch use these | OK |
| Task 5 → Task 6,7 | `reconcilePrayerAlarms`, `isFriday`, `shouldShowFridayPrompt`, `greetingFor`, `formatTime12h` | Dispatch + UI use these | OK |
| Task 6 → Task 7,9 | `handlePrayerAlarm`, `dispatchPrayerNotification`, `openPrayerNotification`, `registerPrayerAlarms`, `notificationIdFor` | Background wires them; Friday page reads storage not directly | OK |
| Task 7 → Task 12 | `handlePrayerStatusMessage`, `handleFridayAck`, `firePrayerTestNotification` | Popup & Friday page use message types | OK |
| Task 8 → Task 9,10 | `prayer-friday.html`, `dist/prayerFriday.html`, manifest `"notifications"` permission | Friday page uses Vite output | OK |
| Task 9,10 → Task 11 | `formatTime12h`, `parse12h`, row↔HHMM conversion shape | Options section imports the same helpers from `src/prayer-friday/time.ts` | Note: shared helper lives in `src/prayer-friday/time.ts` — Task 11 must import from there. Task 11 step already does this. OK |
| Task 12 → Task 11 | Next-prayer card UI; popup calls `tf:prayer-status` | Options page uses the same Settings type | OK |

Plan self-consistency: each task's "Interfaces" block matches the "Step 3 implementation" code in the same task. Two pre-existing issues fixed during plan authoring: (1) Task 4 `nextOccurrence` test had a same-day-at-noon fixture that would actually roll to tomorrow — corrected to use a 1 AM fixture; (2) Task 7 had a redundant `patchSettings` import — removed.

No contradictions. Scan clean. Proceeding with execution.

## Task ledger

Task 1: complete (commits 309d913..2508847, review clean)

Task 2: complete (commits 2508847..16093a2, review clean)
  - Plan said `SETTINGS_VERSION` lives in `src/storage/settings.ts`; canonical location is `src/lib/defaults.ts`. Implementer corrected the plan's path ambiguity in-flight. No code change needed.

Task 3: complete (commits 16093a2..6854ac0, review clean)
  - Brief's `src/storage/prayer.ts` imported `DEFAULT_PRAYER_SETTINGS` but didn't reference it; pre-commit tsc rejected with TS6133. Implementer removed the unused import. The deep-merge happens inside `getSettings()` so the direct import was vestigial.

Task 4: fix round 2/5 (BLOCKED → DONE — controller adjudication)
  - Round 1 finding was right; plan had three defects:
    1. Tests called `savePrayer({})` so `prayer.enabled` stayed `false`.
    2. The "rolls to tomorrow" test placed `now` at noon with a 12:50 reminder (in the future).
    3. `getScheduledPrayerAlarms` filtered only by `PRAYER_ALARM_PREFIX` (`tf-prayer-`) but the day-roll (`tf-prayer-day-roll`) starts with the same prefix, so it was returned with the prayer alarms.
  - Round 2 finding (the implementer's "insufficient" report) revealed defect #3 plus a fourth test fixture needing `enabled: true`.
  - Controller adjudication (load-bearing structural fix per skill rules): implementer is forbidden from changing the implementation in this task, but the spec §6.1 explicitly says "Names of currently-scheduled prayer alarms (excludes the day-roll)". The day-roll filtering must live in `getScheduledPrayerAlarms`. Added one extra `n !== PRAYER_DAY_ROLL_ALARM` guard. Cost-if-wrong: scheduler would think it has 16 alarms when it has 15; downstream reconciliation (Task 5) would clear a non-existent alarm — benign but ugly. Test fixture for the disabled-offsets test also updated to `enabled: true`.
  - Final: 8/8 pass; typecheck passes; pre-commit hook passed; commit `965e138`.