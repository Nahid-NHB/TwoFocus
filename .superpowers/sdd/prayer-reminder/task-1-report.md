# Task 1 Report — Extend Chrome mock for tests

## Status
DONE

## Files changed
- `src/test/chrome-mock.ts`

## Test command run + result
`npm test` → 6 test files, 39 tests passed (39/39). `tsc` typecheck also passed (run by the pre-commit hook).

## Commit
```
2508847 test: extend chrome mock with alarms, notifications, action
309d913 docs(plan): prayer reminder implementation plan
4204b8b docs(spec): prayer reminder feature design
```

## Self-review
- Followed the plan's exact code verbatim; no extra APIs added.
- The `__fire(name)` helper is attached to `chromeAlarms` (so `chrome.alarms.__fire(name)` is callable from tests).
- Existing surface preserved: storage areas + onChanged, runtime.getURL/sendMessage/onMessage, tabs.query/sendMessage.
- No concerns — existing test count (39) is unchanged.

## Next task prerequisites
The new mock exposes the following APIs that later tasks depend on:
- `chrome.alarms` (`create`, `clear`, `get`, `getAll`, `onAlarm`, `__fire`)
- `chrome.notifications` (`create`, `clear`, `getAll`, `onClicked`, `onButtonClicked`)
- `chrome.action` (`setBadgeText`, `setBadgeBackgroundColor`, `openPopup`)
- `chrome.tabs.create` (resolves `{ id: 1 }`)
- `chrome.runtime.openOptionsPage`, `chrome.runtime.onStartup`, `chrome.runtime.onInstalled`