# Task 15 Brief — Final verification + README

## Context

Tasks 1–14 are complete. Task 15 is the wrap-up: run the full verification suite (typecheck + tests + lint + build + e2e) and update the README to document the new feature.

## Files

- Modify: `README.md` — add a "Spiritual accessibility" subsection under Features.

## Step 1: Run the full suite

Run:
```bash
npm run typecheck
npm test
npm run lint
npm run build
npm run test:e2e
```

Expected: all green.

If any step fails, STOP and do not commit — fix the underlying issue first.

## Step 2: Update README

Open `README.md`. Locate the `### 🧰 Extras` section. **Before** that section (so the order matches the existing top-down category structure: visual → cognitive → seizure → motor → voice → AI → TTS → reading → spiritual → extras), insert:

```markdown
### 🕌 Spiritual accessibility
- **Daily prayer reminders** — configurable Fajr / Dhuhr / Asr / Maghrib / Isha notifications
  (10 min / 5 min / at-time); weekly Friday review prompt on the first browser session of the day.
- **Friday review** — every Friday, TwoFocus asks whether to keep current prayer times or update them.
```

Place the new `### 🕌 Spiritual accessibility` heading immediately after `### 📚 Reading assistant` and before `### 🧰 Extras`.

## Step 3: Commit

```bash
git add README.md
git commit -m "docs: prayer reminder feature in README"
```

## Done means

- Full suite green: typecheck, vitest (67/67), lint, build, e2e.
- New "Spiritual accessibility" subsection in README.
- One commit, message above.
- No source code changes.

---

## Final SDD ledger entry (do this in `progress.md`, NOT as a separate commit)

After the commit, append to `.superpowers/sdd/prayer-reminder/progress.md` (do not commit this — it's a controller artifact):

```markdown
Task 13: complete (commits cc14730, review clean, 67 tests total)
  - Added useEffect that scrolls `#prayer` card into view when URL hash is `#prayer`. Verified existing JSX already renders `<Card id={section.id}>`.

Task 14: complete (commits cd79aa6, review clean, 67 tests total + e2e green)
  - Created `e2e/prayer-friday.spec.ts`. Test passes (1/1).
  - Implementer noted two commits: initial commit had a Friday-environmental issue (today is Friday 2026-08-21, so the popup self-closes before storage can be set up). Fix commit switched storage setup to use the service worker directly and replaced post-click timeout with `page.close().catch(...)`.

Task 15: complete (docs commit, full suite green)
  - Full suite green: typecheck, 67/67 vitest, lint, build, e2e.
  - README updated with "Spiritual accessibility" subsection.

Plan fully executed. 15/15 tasks complete.
```