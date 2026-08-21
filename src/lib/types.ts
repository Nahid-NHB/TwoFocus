/**
 * Core domain types shared by every extension surface
 * (background, content script, popup, side panel, options).
 */

export type ThemeMode = 'system' | 'light' | 'dark';
export type PageTheme = 'none' | 'dark' | 'light';
export type ColorFilter = 'none' | 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia';
export type SummaryStyle = 'concise' | 'detailed' | 'bullets';
export type PresetId = 'none' | 'student' | 'adhd' | 'low-vision' | 'dyslexia' | 'senior';

export interface VisionSettings {
  /** Text scale in percent. 100 = page default. */
  textScale: number;
  dyslexicFont: boolean;
  readingGuide: boolean;
  /** Guide overlay opacity, 0.1–1. */
  readingGuideOpacity: number;
  /** Guide bar height in px. */
  readingGuideHeight: number;
  readingRuler: boolean;
  /** Visible reading window height in px for the ruler. */
  readingRulerHeight: number;
  highContrast: boolean;
  pageTheme: PageTheme;
  colorFilter: ColorFilter;
  hideImages: boolean;
  /** Page brightness in percent. 100 = normal. */
  brightness: number;
  bigCursor: boolean;
}

export interface CognitiveSettings {
  /** Show estimated reading time badge in Focus Mode. */
  readingTime: boolean;
  /** Show a reading progress bar at the top of pages. */
  progressBar: boolean;
}

export interface SeizureSettings {
  enabled: boolean;
  pauseAnimations: boolean;
  freezeGifs: boolean;
  blockAutoplay: boolean;
  showBanner: boolean;
}

export interface MotorSettings {
  /** Enforce ≥44×44 px targets and extra spacing (WCAG 2.5.8 AAA-ish). */
  largeTargets: boolean;
  /** Thick, always-visible focus outline. */
  stickyFocus: boolean;
  /** Enhanced keyboard navigation + tab indicator overlay. */
  keyboardNav: boolean;
  /** Inject a “Skip to main content” link. */
  skipLink: boolean;
}

export interface VoiceSettings {
  enabled: boolean;
  continuous: boolean;
  wakeWord: boolean;
  feedback: boolean;
  language: string;
}

export interface TtsSettings {
  rate: number;
  pitch: number;
  volume: number;
  /** Preferred SpeechSynthesisVoice.voiceURI; empty = system default. */
  voiceURI: string;
  /** Highlight the sentence currently being spoken. */
  highlight: boolean;
  /** Show the in-page mini-player while reading. */
  miniPlayer: boolean;
  /** Sleep timer in minutes (0 = off). Persisted between sessions. */
  sleepMinutes: number;
}

export interface AiSettings {
  enabled: boolean;
  summaryStyle: SummaryStyle;
  /** BCP-47 target language for translation. */
  targetLanguage: string;
}

export interface BlockerSettings {
  enabled: boolean;
  /** Hostname patterns always blocked, e.g. "twitter.com". */
  blacklist: string[];
  /** Hostname patterns never blocked. Wins over the blacklist. */
  whitelist: string[];
  /** Only enforce the blacklist while a focus (Pomodoro) session runs. */
  duringFocusOnly: boolean;
}

export interface TimerSettings {
  workMinutes: number;
  breakMinutes: number;
  longBreakMinutes: number;
  sessionsPerCycle: number;
}

export interface Settings {
  version: number;
  theme: ThemeMode;
  language: string;
  preset: PresetId;
  /** Floating in-page accessibility toolbar. */
  toolbar: boolean;
  vision: VisionSettings;
  cognitive: CognitiveSettings;
  seizure: SeizureSettings;
  motor: MotorSettings;
  voice: VoiceSettings;
  tts: TtsSettings;
  ai: AiSettings;
  blocker: BlockerSettings;
  timer: TimerSettings;
  prayer: PrayerSettings;
}

/** Recursive partial used for settings patches (presets, updates). */
export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends readonly unknown[]
    ? T[K]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

// ---------------------------------------------------------------------------
// Pomodoro / focus sessions
// ---------------------------------------------------------------------------

export type PomodoroPhase = 'idle' | 'work' | 'break' | 'long-break';

export interface PomodoroState {
  phase: PomodoroPhase;
  /** Epoch ms when the current phase ends; 0 when idle. */
  endsAt: number;
  /** Completed work sessions in the current cycle. */
  completedInCycle: number;
  /** Total completed work sessions today. */
  completedToday: number;
}

// ---------------------------------------------------------------------------
// Daily statistics
// ---------------------------------------------------------------------------

export interface DayStats {
  /** ISO date, e.g. "2026-07-15". */
  date: string;
  browsingSeconds: number;
  readingSeconds: number;
  /** Time spent with the read-aloud engine actively producing speech. */
  ttsSeconds: number;
  sessionsCompleted: number;
  pagesVisited: number;
}

// ---------------------------------------------------------------------------
// Reading assistant
// ---------------------------------------------------------------------------

export interface PageHighlight {
  id: string;
  text: string;
  note: string;
  color: string;
  createdAt: number;
}

export interface ReadingEntry {
  url: string;
  title: string;
  /** 0–1 scroll progress last seen. */
  progress: number;
  readingMinutes: number;
  lastVisited: number;
  bookmarked: boolean;
  highlights: PageHighlight[];
  /** Epoch ms when the user added this entry to the listen queue.
   *  0 / undefined = not queued. */
  queuedAt?: number;
  /** Epoch ms when read-aloud last finished for this entry. */
  listenedAt?: number;
}

// ---------------------------------------------------------------------------
// Page snapshot handed to the AI layer
// ---------------------------------------------------------------------------

export interface PageContent {
  url: string;
  title: string;
  /** Readability-extracted (or fallback) plain text. */
  text: string;
  selection: string;
  lang: string;
  wordCount: number;
}

export interface A11yReport {
  score: number;
  issues: { label: string; count: number }[];
}

// ---------------------------------------------------------------------------
// Prayer reminders
// ---------------------------------------------------------------------------

export type PrayerId = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
export type ReminderOffset = '10' | '5' | '0';

export interface PrayerTimes {
  fajr: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

export interface PrayerSettings {
  enabled: boolean;
  times: PrayerTimes;
  offsets: { '10': boolean; '5': boolean; '0': boolean };
}

export interface PrayerPromptState {
  lastFridayShown: string | null;
}
