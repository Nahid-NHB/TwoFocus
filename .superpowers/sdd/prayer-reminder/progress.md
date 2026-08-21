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

Task 5: complete (commits 61d0de7..f016d9a, review clean, 58 tests total)
  - Brief preemptively corrected the `savePrayer({})` → `savePrayer({ enabled: true })` fixture issue from Task 4.

Task 6: complete (commits 36f50f1, review clean, 64 tests total)
  - All 6 tests passed first time. Brief preemptively corrected `savePrayer({})` → `savePrayer({ enabled: true })` to avoid Task 4's trap.

Task 7: complete (commits 9315b13, review clean, 67 tests total)
  - 4 BackgroundMessage cases added; PrayerStatusResponse interface exported; 3 handlers (`handlePrayerStatusMessage`, `handleFridayAck`, `firePrayerTestNotification`) appended to prayer.ts; index.ts wires prayer into onInstalled/onStartup + settings watcher + 3 message cases.
  - Implementer noted brief's import line for new test block conflicted with existing `markFridayPromptShown` import — implementer dropped the duplicate and added `getPrayer` (needed by the third test). Pure fixture fix.

Task 8: complete (commits 18ff46e, review clean, 67 tests total)
  - Added `"notifications"` to manifest permissions; added `prayerFriday` rollup entry; created `prayer-friday.html` at repo root pointing at `/src/prayer-friday/main.tsx`. Config-only changes.

Task 9: complete (commits 641e5d9, review clean, 67 tests total)
  - Created `src/prayer-friday/{main,App,read-only-view,time,edit-view-placeholder}.{tsx,ts}`. Vite build succeeded; `dist/prayer-friday.html` produced.
  - Implementer noted two minor deviations under `strict + noUncheckedIndexedAccess`: (a) `App.tsx` cast `res` to `{ prayer } | undefined` since `sendToBackground` returns `Promise<unknown>`; (b) `time.ts` added optional-chain null guard for `m[3]`. Behavior identical; pure type-narrowing to satisfy strict mode.

Task 10: complete (commits c9bd074, review clean, 67 tests total)
  - Replaced placeholder `edit-view.tsx` with real implementation: 5 rows (hour/minute/AM-PM), Save disabled on invalid input.
  - Implementer noted two trivial deviations: (a) removed unused `parse12h` import (TS6133); (b) `m[2] ?? '00'` narrowing for `noUncheckedIndexedAccess`.

Task 11: complete (commits 81c57d3, review clean, 67 tests total)
  - Created `src/options/prayer-section.tsx` (master switch + 5 time rows + 3 offset toggles + Save/Reset/Send-test); added `prayer` section to `App.tsx` `sections` array between `voice` and `ai`. Build verified — prayer section present in `dist/assets/options-*.js`.

Task 12: complete (commits fb49303, review clean, 67 tests total)
  - Created `src/hooks/use-prayer.ts` (usePrayer hook polls tf:prayer-status every 30s; computes smallest positive delta across all enabled prayer/offset pairs).
  - Modified `src/popup/App.tsx` to render next-prayer card above PomodoroBar and redirect to prayer-friday.html on Friday prompt.
  - Implementer noted brief's `res?.shouldShowFridayPrompt` access was rejected by strict TS; applied established codebase pattern from `src/prayer-friday/App.tsx` (`res as { shouldShowFridayPrompt?: boolean } | undefined`).

Task 13: complete (commits cc14730, review clean, 67 tests total)
  - Added useEffect that scrolls `#prayer` card into view when URL hash is `#prayer`. Verified existing JSX already renders `<Card id={section.id}>`.

Task 14: complete (commits cd79aa6, review clean, 67 tests total + e2e green)
  - Created `e2e/prayer-friday.spec.ts`. Test passes (1/1).
  - Implementer noted two commits: initial commit had a Friday-environmental issue (today is Friday 2026-08-21, so the popup self-closes before storage can be set up). Fix commit switched storage setup to use the service worker directly and replaced post-click timeout with `page.close().catch(...)`.

Task 15: complete (commits 4274ef8 + 08e6689, full suite green, all 15 tasks done)
  - **4274ef8** (test fix): `e2e/extension.spec.ts` was broken because the popup self-redirects on Fridays (today is Friday 2026-08-21). Added a `beforeAll` step that pre-stamps `tf-prayer-state.lastFridayShown` via the service worker so the popup stays open. All 4 e2e tests now green.
  - **08e6689** (docs): Added "Spiritual accessibility" subsection to README.md, placed between "Reading assistant" and "Extras" to match the existing top-down category structure.
  - Final verification: `npm run typecheck` clean; `npm test` 67/67 across 8 files; `npm run lint` clean; `npm run build` succeeds; `npm run test:e2e` 4/4 pass.

Plan fully executed. 15/15 tasks complete. All commits land clean via husky pre-commit (tsc + vitest).

Total commit chain: 309d913 → 2508847 → 16093a2 → 6854ac0 → 965e138 → f016d9a → 36f50f1 → 9315b13 → 18ff46e → 641e5d9 → c9bd074 → 81c57d3 → fb49303 → cc14730 → cd79aa6 → 4274ef8 → 08e6689.