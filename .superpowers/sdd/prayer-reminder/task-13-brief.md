# Task 13 Brief — Options deep-link via `#prayer` hash

## Context

Task 11 added the prayer section to the Options page (id `prayer`). Task 13 wires up a hash-based deep link so that opening `chrome-extension://<id>/options.html#prayer` (e.g., from the "off" state on the Friday page, or anywhere else) auto-scrolls the prayer section into view.

## Files

- Modify: `src/options/App.tsx` — add a `useEffect` that scrolls the prayer card into view when the URL hash is `#prayer`.

## Step 1: Add the scroll effect

Current imports at the top of `src/options/App.tsx`:
```tsx
import { useMemo, useRef, useState, type ReactNode } from 'react';
```

Extend the import to include `useEffect`:
```tsx
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
```

Inside the `App` component, immediately after `const report = useA11yScore();` (or after the `useTheme(settings.theme);` line — pick the top of the function body), add:

```tsx
  useEffect(() => {
    if (window.location.hash === '#prayer') {
      // Wait one paint so the section card exists in the DOM.
      requestAnimationFrame(() => {
        document.getElementById('prayer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);
```

### Note about how the section id is rendered

The `sections` array entries each render with `id={section.id}` (or equivalent). The prayer entry has `id: 'prayer'`, so `document.getElementById('prayer')` resolves to that section card. Verify by reading the current JSX in App.tsx — if the section wrapper element does NOT have `id={section.id}`, add it (this is the established pattern from prior sections).

If the existing JSX uses a wrapper like `<section id={section.id}>...</section>` or `<Card id={section.id}>...</Card>`, no further changes are needed.

## Step 2: Verify

- `npm run typecheck` → passes.
- `npx vitest run` → 67/67 still passing.
- `npm run build` → still succeeds.

## Step 3: Commit

```bash
git add src/options/App.tsx
git commit -m "feat(prayer): options deep-link via #prayer hash"
```

## Done means

- `useEffect` added that scrolls the prayer card into view when `#prayer` is in the URL hash.
- `useEffect` import added to the React imports.
- Typecheck, tests, and build all green.
- One commit, message above.
- No other files touched.