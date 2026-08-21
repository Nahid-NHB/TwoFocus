# Task 4 Report — Alarm scheduling primitives

## Status: BLOCKED

## Files changed

- `src/background/prayer.test.ts` (created, exact code from brief)
- `src/background/prayer.ts` (created, exact code from brief)

No commit was created because the pre-commit test hook failed on the
exact code supplied by the brief.

## Test command + result

`npx vitest run src/background/prayer.test.ts`

→ 4 failed, 4 passed (8 total):

1. `nextOccurrence rolls to tomorrow when the offset moment is in the past`
   - Got `next.getDate() = 21`, expected `22`.
   - With `now = at(12, 0)` (Aug 21, 12:00 PM) and reminder at 12:50 PM,
     12:50 is 50 min *after* noon, so the function correctly returns the
     same day. The brief's test comment says "already past noon" but the
     arithmetic doesn't match.
2. `schedulePrayerAlarms creates up to 15 prayer alarms when all enabled`
   - Got 1 alarm (`tf-prayer-day-roll`), expected 15.
   - `savePrayer({})` does not set `prayer.enabled`; the default
     `enabled: false` from `DEFAULT_PRAYER_SETTINGS` causes
     `schedulePrayerAlarms` to clear every prayer alarm and schedule only
     the day-roll.
3. `schedulePrayerAlarms respects disabled offsets`
   - Same root cause: `prayer.enabled === false`, so no prayer alarms are
     scheduled at all (only the day-roll).
4. `schedulePrayerAlarms is idempotent (no duplicates on re-run)`
   - Same root cause as above.

## `git log --oneline -3`

```
6854ac0 feat(prayer): storage helpers + tests
16093a2 feat(prayer): domain types, defaults, settings v2
2508847 test: extend chrome mock with alarms, notifications, action
```

No new commit. The pre-commit husky hook ran the full suite and aborted
the commit; changes were left unstaged.

## Self-review

The brief states "Use the exact code from the brief" and "Only the two
new files. No other edits", but the supplied code + tests are mutually
inconsistent:

- The brief's `schedulePrayerAlarms` guards on `prayer.enabled`, but the
  test fixtures never enable prayer.
- The brief's "rolls to tomorrow" test places `now` at 12:00 PM while
  the candidate reminder is at 12:50 PM (still in the future), so the
  function — correctly — does not roll to tomorrow.

To pass all 8 tests with the brief's structure, one of the following
single-line edits would be needed (out of scope for this task):

- In `prayer.test.ts`, change `savePrayer({})` to
  `savePrayer({ enabled: true })` in the two affected tests.
- In the "rolls to tomorrow" test, change `at(12, 0)` to `at(13, 0)`
  (so 12:50 is actually in the past).

I did not make any of those edits because the brief explicitly forbids
modifying the test code and demands the exact code shown. The files are
created on disk in their exact form; the commit step is blocked until
the brief author reconciles the inconsistency.

## Fix round 1 results

### Status: BLOCKED

Applied the two-line fix as instructed:

1. `savePrayer({})` → `savePrayer({ enabled: true })` in three tests:
   - `schedulePrayerAlarms creates up to 15 prayer alarms when all enabled`
   - `schedulePrayerAlarms is idempotent (no duplicates on re-run)`
   - `clearPrayerAlarms removes every tf-prayer-* alarm`
2. `at(12, 0)` → `at(13, 0)` in the `nextOccurrence rolls to tomorrow` test.

### Final test counts: 5 passed, 3 failed (8 total)

`npx vitest run src/background/prayer.test.ts` → 3 failures remain:

1. `schedulePrayerAlarms creates up to 15 prayer alarms when all enabled`
   - **Expected 15, got 16.** After fix, schedulePrayerAlarms creates 15
     prayer alarms AND the day-roll. `getScheduledPrayerAlarms` filters by
     `PRAYER_ALARM_PREFIX` (`tf-prayer-`) which also matches the day-roll
     (`tf-prayer-day-roll`), so the count is 16.
2. `schedulePrayerAlarms respects disabled offsets`
   - **Expected 10, got 1.** `savePrayer({ offsets: { '10': false } })`
     leaves `enabled` at its default (`false`), so no prayer alarms are
     scheduled and only the day-roll is returned (1 alarm).
3. `schedulePrayerAlarms is idempotent (no duplicates on re-run)`
   - Same root cause as #1: 15 prayer alarms + 1 day-roll = 16.

### Commit hash: none (no commit created)

Per the task constraints, no commit was made because the tests do not
all pass. The untracked files remain in the working tree:
- `src/background/prayer.ts`
- `src/background/prayer.test.ts`

`npm run typecheck` passes.

### One-paragraph note

Two distinct one-line kinds of changes were applied: `savePrayer({})` was
replaced with `savePrayer({ enabled: true })` in three tests (the
schedule-15, is-idempotent, and clearPrayerAlarms tests), and `at(12, 0)`
was replaced with `at(13, 0)` in the nextOccurrence roll-to-tomorrow
test. The two lines changed were the `savePrayer` call shape and the
`now = at(...)` argument. After these changes, 5 of 8 tests pass. The
remaining 3 failures cannot be resolved without violating the
constraints of this task: failures #1 and #3 require either modifying
the implementation (forbidden) to exclude the day-roll from
`getScheduledPrayerAlarms`, or relaxing the test expectations to 16;
failure #2 requires adding `enabled: true` to the
`schedulePrayerAlarms respects disabled offsets` test (a fourth fixture
change, beyond the two specified). The brief's code is internally
inconsistent in three places, not two, so the round 1 fix list is
incomplete. Returning to the user without committing.
