# TwoFocus

**AI-powered accessibility assistant for Chrome.** TwoFocus helps people with visual, cognitive, reading, and motor impairments browse the web comfortably — with on-device AI, natural read-aloud, seizure protection, hands-free voice control, and a distraction-free reader.

Built with Manifest V3 · TypeScript · React · Vite · Tailwind CSS v4 · Framer Motion · Zustand.

---

## Features

### 👁 Visual accessibility
- **Text size** slider (50–250 %), remembered across sites
- **OpenDyslexic font** injection (layout preserved)
- **Reading guide** — tinted bar that follows the cursor (opacity & height controls)
- **Reading ruler** — page dimmed except a clear reading window
- **High contrast**, forced **dark / light page themes**
- **Color-blindness filters** (protanopia, deuteranopia, tritanopia, achromatopsia) via SVG color matrices
- **Hide images**, **reduce brightness**, **large cursor**

### 🧠 Cognitive accessibility
- **Focus Mode** (`Alt+Shift+F`) — Mozilla Readability reader view that strips ads, sidebars, popups, comments and autoplay; shows estimated reading time and a progress bar
- Reading **progress bar** on regular pages
- **Pomodoro focus timer** with badge countdown and daily session stats
- **Website blocker** with blacklist + whitelist, optionally only during focus sessions

### ⚡ Seizure protection
Automatically pauses CSS animations, freezes GIFs (canvas snapshot), stops autoplaying videos, and shows a polite warning banner.

### 🖐 Motor accessibility
- **44×44 px minimum click targets** with extra spacing (WCAG 2.5.8)
- **Sticky focus outline**, **keyboard tab indicator** with element names
- Injected **“Skip to main content”** link

### 🎙 Voice control
Web Speech API with continuous listening, confidence-based noise filtering, spoken feedback, and a **“Hey TwoFocus”** wake word. Commands include: *scroll down/up, go back/forward, reload, open settings, open new tab, close popup, click ⟨button/link name⟩, find ⟨text⟩, read page, stop reading, pause, resume.*

### ✨ AI features (on-device)
Uses **Chrome built-in AI** (Summarizer, Prompt, Translator APIs / Gemini Nano) when available and **falls back to a fully offline extractive engine** when not — nothing ever leaves the device.
- Page summary (concise / detailed / bullets)
- Explain, simplify, translate selection
- Ask questions about the current page
- Right-click → **“Summarize with TwoFocus”** and friends

### 🔊 Text-to-speech
Speed, pitch, volume and voice selection; **sentence-level highlighting** via the CSS Custom Highlight API (no DOM mutation); pause / resume / stop; read page or selection.

### 📚 Reading assistant
Reading history with progress %, per-page reading time, bookmarks, and persistent **highlights** restored on revisit.

### 🕌 Spiritual accessibility
- **Daily prayer reminders** — configurable Fajr / Dhuhr / Asr / Maghrib / Isha notifications
  (10 min / 5 min / at-time); weekly Friday review prompt on the first browser session of the day.
- **Friday review** — every Friday, TwoFocus asks whether to keep current prayer times or update them.

### 🧰 Extras
- **Floating accessibility toolbar** on any page (`Alt+Shift+T`), draggable
- **Command palette** (`Ctrl+Shift+P`) — fuzzy-search every action
- **Accessibility score** for the current page (quick heuristic audit)
- **One-click profiles**: Student, ADHD, Low Vision, Dyslexia, Senior
- Daily statistics with a 7-day reading chart
- Onboarding tour, settings search, import / export / reset

---

## Installation

### From source
```bash
git clone <this-repo>
cd TwoFocus
npm install
npm run build
```

Then in Chrome:
1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select the `dist/` folder
4. Pin TwoFocus to the toolbar — the onboarding tour opens automatically

> Chrome built-in AI features need Chrome 127+ with the on-device model available; TwoFocus degrades gracefully to its offline engine otherwise.

### Keyboard shortcuts (customizable at `chrome://extensions/shortcuts`)
| Action | Shortcut |
|---|---|
| Command palette | `Ctrl+Shift+P` |
| Focus Mode | `Alt+Shift+F` |
| Read aloud / stop | `Alt+Shift+R` |
| Floating toolbar | `Alt+Shift+T` |

---

## Development

```bash
npm run dev        # Vite dev server for UI pages
npm run build      # icons + fonts → typecheck → UI build → content-script build
npm run typecheck  # strict TypeScript
npm run lint       # ESLint (typescript-eslint + react-hooks)
npm test           # Vitest unit tests
npm run test:e2e   # Playwright — loads dist/ into real Chromium (build first)
```

### Architecture

```
src/
├── background/      # MV3 service worker: commands, context menus, blocker,
│                    # Pomodoro alarms, stats, side-panel intents
├── content/         # Content script: feature modules, each a pure function
│                    # of the Settings object, re-applied on storage changes
├── accessibility/   # Vision CSS engine, SVG color filters, a11y audit
├── voice/           # TTS engine (Highlight API) + speech recognition
├── ai/              # Chrome built-in AI wrappers + offline extractive fallback
├── popup/           # Dashboard (React)
├── sidepanel/       # AI assistant, reader tools, stats (React)
├── options/         # Full settings with search, import/export (React)
├── onboarding/      # First-run tour (React)
├── blocked/         # Focus-block interstitial (React)
├── components/      # shadcn-style UI kit (Radix + Tailwind + Framer Motion)
├── hooks/           # useSettings, useTheme, usePomodoro
├── stores/          # Zustand settings store, storage-synced
├── storage/         # chrome.storage.sync (settings) / .local (stats, reading)
├── lib/             # Domain types, defaults/presets, typed messaging
└── utils/           # Pure helpers (deepMerge, hostMatches, debounce, …)
```

**Data flow:** settings live in `chrome.storage.sync` as the single source of truth. UI surfaces write patches; the content script watches `storage.onChanged` and re-applies every feature idempotently. Imperative one-shot actions (read aloud, open palette…) travel as typed runtime messages.

### Privacy & security
- Manifest V3, least-privilege permissions, strict extension-page CSP
- Injected article HTML sanitized with DOMPurify
- **No analytics, no tracking, no network calls** — AI runs on-device, stats stay in local storage

### Accessibility of TwoFocus itself
Keyboard-only operable, ARIA-labelled controls, `role="status"`/`aria-live` announcements, visible focus rings, and `prefers-reduced-motion` respected everywhere (UI and injected overlays).

---

## License

MIT
