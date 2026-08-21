# Task 1 Brief — Extend Chrome mock for tests

## Context

TwoFocus is a Manifest V3 Chrome extension. Its Vitest unit tests use a hand-rolled chrome.* mock at `src/test/chrome-mock.ts`. We're adding a prayer-reminder feature that needs `chrome.alarms`, `chrome.notifications`, `chrome.action.openPopup`, `chrome.tabs.create`, and `chrome.runtime.openOptionsPage` mocks. This task extends the existing mock to provide those APIs.

## Files

- Modify: `src/test/chrome-mock.ts`
- (No test file changes — the existing 39 tests must continue to pass.)

## Interfaces

After this task, `installChromeMock()` returns an object whose `chrome` global now exposes:

- `chrome.alarms.create/clear/get/getAll/onAlarm` — plus a `__fire(name)` helper for tests that need to invoke the alarm listener synchronously.
- `chrome.notifications.create/clear/getAll/onClicked/onButtonClicked`.
- `chrome.action.setBadgeText/setBadgeBackgroundColor/openPopup` (mock-friendly: all resolve `undefined`).
- `chrome.tabs.create` resolving `{ id: 1 }`.
- `chrome.runtime.openOptionsPage` resolving `undefined`.
- `chrome.runtime.onStartup`, `chrome.runtime.onInstalled` (already half-present in some files; if missing, add stubs).

Existing surface must remain: `storage.sync`, `storage.local`, `storage.session`, `storage.onChanged`, `runtime.getURL`, `runtime.sendMessage`, `runtime.onMessage`, `tabs.query`, `tabs.sendMessage`.

## Step 1: Read existing mock and surrounding tests

- Read `src/test/chrome-mock.ts` end-to-end.
- Read `src/storage/local.test.ts` to understand the calling convention.

## Step 2: Replace `src/test/chrome-mock.ts`

Write the file exactly as specified in the plan. Use `vi.fn()` where the plan uses it. Do not invent additional APIs.

## Step 3: Run the existing test suite

- `npm test`
- Expected: 6 files, 39 tests, all passing — same count as before this task.
- If anything fails, fix it before committing.

## Step 4: Commit

```bash
git add src/test/chrome-mock.ts
git commit -m "test: extend chrome mock with alarms, notifications, action"
```

## Done means

- Existing test suite still passes (39/39).
- The new APIs exist exactly as specified; no extra ones.
- Commit made with the message above.
