import type { DeepPartial, PresetId, PrayerSettings, Settings } from './types';

export const SETTINGS_VERSION = 2;

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  enabled: false,
  times: {
    fajr: '05:00',
    dhuhr: '13:00',
    asr: '16:30',
    maghrib: '18:30',
    isha: '20:00',
  },
  offsets: { '10': true, '5': true, '0': true },
};

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  theme: 'system',
  language: 'en',
  preset: 'none',
  toolbar: false,
  vision: {
    textScale: 100,
    dyslexicFont: false,
    readingGuide: false,
    readingGuideOpacity: 0.35,
    readingGuideHeight: 32,
    readingRuler: false,
    readingRulerHeight: 120,
    highContrast: false,
    pageTheme: 'none',
    colorFilter: 'none',
    hideImages: false,
    brightness: 100,
    bigCursor: false,
  },
  cognitive: {
    readingTime: true,
    progressBar: false,
  },
  seizure: {
    enabled: false,
    pauseAnimations: true,
    freezeGifs: true,
    blockAutoplay: true,
    showBanner: true,
  },
  motor: {
    largeTargets: false,
    stickyFocus: false,
    keyboardNav: false,
    skipLink: false,
  },
  voice: {
    enabled: false,
    continuous: true,
    wakeWord: false,
    feedback: true,
    language: 'en-US',
  },
  tts: {
    rate: 1,
    pitch: 1,
    volume: 1,
    voiceURI: '',
    highlight: true,
    miniPlayer: true,
    sleepMinutes: 0,
  },
  ai: {
    enabled: true,
    summaryStyle: 'concise',
    targetLanguage: 'en',
  },
  blocker: {
    enabled: false,
    blacklist: [],
    whitelist: [],
    duringFocusOnly: true,
  },
  timer: {
    workMinutes: 25,
    breakMinutes: 5,
    longBreakMinutes: 15,
    sessionsPerCycle: 4,
  },
  prayer: DEFAULT_PRAYER_SETTINGS,
};

/**
 * One-click profiles. Each preset is a patch applied on top of the
 * user's current settings (so unrelated preferences survive).
 */
export const PRESETS: Record<Exclude<PresetId, 'none'>, DeepPartial<Settings>> = {
  student: {
    cognitive: { progressBar: true, readingTime: true },
    blocker: { enabled: true, duringFocusOnly: true },
    timer: { workMinutes: 25, breakMinutes: 5 },
  },
  adhd: {
    cognitive: { progressBar: true },
    seizure: { enabled: true },
    blocker: { enabled: true, duringFocusOnly: false },
    vision: { readingRuler: true },
  },
  'low-vision': {
    vision: {
      textScale: 150,
      highContrast: true,
      bigCursor: true,
      readingGuide: true,
    },
    motor: { largeTargets: true, stickyFocus: true },
    tts: { highlight: true },
  },
  dyslexia: {
    vision: { dyslexicFont: true, textScale: 115, readingGuide: true },
    cognitive: { readingTime: true },
    tts: { rate: 0.95, highlight: true },
  },
  senior: {
    vision: { textScale: 135, bigCursor: true, brightness: 90 },
    motor: { largeTargets: true, stickyFocus: true, skipLink: true },
    seizure: { enabled: true },
  },
};

export const PRESET_LABELS: Record<PresetId, string> = {
  none: 'Custom',
  student: 'Student Mode',
  adhd: 'ADHD Mode',
  'low-vision': 'Low Vision Mode',
  dyslexia: 'Dyslexia Mode',
  senior: 'Senior Mode',
};
