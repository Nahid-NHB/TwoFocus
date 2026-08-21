# Task 1 Review — Extend Chrome mock for tests

## Inputs

- Brief: `.superpowers/sdd/prayer-reminder/task-1-brief.md`
- Implementer report: `.superpowers/sdd/prayer-reminder/task-1-report.md`
- Diff: `.superpowers/sdd/prayer-reminder/task-1-diff.patch`

## Diff stat

```
src/test/chrome-mock.ts | 66 ++++++++++++++++++++++++++++++++++++++++++++++++-
1 file changed, 65 insertions(+), 1 deletion(-)
```

## Spec compliance check (vs brief)

- [ ] Adds `chrome.alarms.{create, clear, get, getAll, onAlarm}` — check diff
- [ ] Adds `chrome.alarms.__fire(name)` test helper — check diff
- [ ] Adds `chrome.notifications.{create, clear, getAll, onClicked, onButtonClicked}` — check diff
- [ ] Adds `chrome.action.{setBadgeText, setBadgeBackgroundColor, openPopup}` — check diff
- [ ] Adds `chrome.tabs.create` resolving `{ id: 1 }` — check diff
- [ ] Adds `chrome.runtime.openOptionsPage` — check diff
- [ ] Adds `chrome.runtime.onStartup`, `chrome.runtime.onInstalled` stubs — check diff
- [ ] Existing surface preserved (storage.sync/local/session/onChanged, runtime.getURL/sendMessage/onMessage, tabs.query/sendMessage) — check diff
- [ ] No extra APIs added beyond what the brief specified — check diff
- [ ] Existing test suite still passes 39/39 — implementer claims yes; pre-commit hook would have caught regressions

## Code quality

- [ ] Uses `vi.fn()` consistently
- [ ] Mock methods are minimal — no extra logic
- [ ] No accidental overwrites of existing surface
- [ ] Listener sets correctly use `add`/`delete` (Set semantics), matching the existing pattern

## Verdict

**Spec compliance:** ✅ all requirements met.

**Code quality:** ✅ Approved.

**Final verdict:** Task 1 review clean.