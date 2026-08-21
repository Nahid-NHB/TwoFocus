# Task 8 Brief — Manifest + Vite entry for Friday page

## Context

Task 7 finished background wiring. Task 8 adds the manifest permission, the Vite rollup entry, and the HTML stub for the Friday prompt page. The page itself (React UI) is built in Tasks 9 and 10.

After this task:
- `chrome.notifications` API is available in production (mocked in tests).
- `vite build` produces `dist/prayerFriday.html` and a corresponding JS asset.
- `prayer-friday.html` exists at the repo root and points at `/src/prayer-friday/main.tsx`.

## Files

- Modify: `public/manifest.json` — add `"notifications"` to `permissions` array.
- Modify: `vite.config.ts` — add `prayerFriday` rollup input.
- Create: `prayer-friday.html` — HTML entry stub.

## Step 1: Update `public/manifest.json`

In the `permissions` array, add `"notifications"` after `"alarms"`:

Current:
```json
  "permissions": [
    "storage",
    "activeTab",
    "scripting",
    "sidePanel",
    "contextMenus",
    "tabs",
    "alarms"
  ],
```

After:
```json
  "permissions": [
    "storage",
    "activeTab",
    "scripting",
    "sidePanel",
    "contextMenus",
    "tabs",
    "alarms",
    "notifications"
  ],
```

## Step 2: Update `vite.config.ts`

Add `prayerFriday` to the `rollupOptions.input` object (place after `blocked`):

Current snippet:
```ts
      input: {
        popup: resolve(__dirname, 'popup.html'),
        sidepanel: resolve(__dirname, 'sidepanel.html'),
        options: resolve(__dirname, 'options.html'),
        onboarding: resolve(__dirname, 'onboarding.html'),
        blocked: resolve(__dirname, 'blocked.html'),
        background: resolve(__dirname, 'src/background/index.ts'),
      },
```

After:
```ts
      input: {
        popup: resolve(__dirname, 'popup.html'),
        sidepanel: resolve(__dirname, 'sidepanel.html'),
        options: resolve(__dirname, 'options.html'),
        onboarding: resolve(__dirname, 'onboarding.html'),
        blocked: resolve(__dirname, 'blocked.html'),
        prayerFriday: resolve(__dirname, 'prayer-friday.html'),
        background: resolve(__dirname, 'src/background/index.ts'),
      },
```

## Step 3: Create `prayer-friday.html`

Create at the repo root (sibling to `popup.html`, `options.html`):

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>TwoFocus — Prayer Reminder</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/prayer-friday/main.tsx"></script>
  </body>
</html>
```

**Note:** The `<script>` path points at `/src/prayer-friday/main.tsx`. This file does not exist yet — Task 9 creates it. Do NOT create the directory or the file here. The HTML alone is enough; vite + the TS resolver will fail at the next task's build until `main.tsx` exists, but `npx vitest run` and `npm run typecheck` will still pass since they don't invoke vite.

## Step 4: Verify passing

- `npm run typecheck` → passes (no TS changes).
- `npx vitest run` → 67/67 still passing.
- `npm run build` → produces `dist/prayerFriday.html` (will fail until Task 9 adds main.tsx — expected; **do not run `npm run build` in this task**).

## Step 5: Commit

```bash
git add public/manifest.json vite.config.ts prayer-friday.html
git commit -m "feat(prayer): manifest permission + vite entry + prayer-friday html stub"
```

## Done means

- `"notifications"` in `public/manifest.json` permissions.
- `prayerFriday` entry in `vite.config.ts` rollup input.
- `prayer-friday.html` exists at repo root.
- One commit, message above.
- No other files touched.