import type { Settings } from '@/lib/types';
import { sendToBackground } from '@/lib/messaging';
import { showBanner } from '@/content/banner';
import { pauseReading, readPage, resumeReading, setSleepTimer, skipNext, skipPrev, speakFeedback, stopReading } from './tts';

/**
 * Hands-free voice control built on the Web Speech API.
 * Supports continuous listening, a "Hey TwoFocus" wake word, spoken
 * feedback, and simple noise filtering via confidence thresholds.
 */

type CommandHandler = (arg: string, settings: Settings) => string | null;

interface VoiceCommand {
  /** Phrases that trigger the command; longest match wins. */
  phrases: string[];
  /** Command takes the words after the phrase as an argument. */
  takesArgument?: boolean;
  run: CommandHandler;
}

const MIN_CONFIDENCE = 0.55;
const WAKE_WORDS = ['hey twofocus', 'hey two focus', 'twofocus', 'two focus'];

let recognition: SpeechRecognitionLike | null = null;
let running = false;
let awake = false; // relevant only in wake-word mode
let settingsRef: Settings | null = null;

function scrollBy(amount: number): void {
  window.scrollBy({ top: amount, behavior: 'smooth' });
}

function clickByName(name: string, roles: string[]): string | null {
  const needle = name.toLowerCase().trim();
  if (!needle) return null;
  const candidates = document.querySelectorAll<HTMLElement>(roles.join(','));
  let best: HTMLElement | null = null;
  let bestScore = 0;
  for (const el of candidates) {
    const label = (el.getAttribute('aria-label') ?? el.textContent ?? '').toLowerCase().trim();
    if (!label) continue;
    let score = 0;
    if (label === needle) score = 3;
    else if (label.startsWith(needle)) score = 2;
    else if (label.includes(needle)) score = 1;
    if (score > bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (!best) return `I couldn't find "${name}"`;
  best.scrollIntoView({ block: 'center' });
  best.click();
  return `Clicked ${name}`;
}

function findText(text: string): string | null {
  const needle = text.trim();
  if (!needle) return null;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const t = n as Text;
    const at = t.data.toLowerCase().indexOf(needle.toLowerCase());
    if (at >= 0 && t.parentElement && t.parentElement.offsetParent !== null) {
      const range = document.createRange();
      range.setStart(t, at);
      range.setEnd(t, at + needle.length);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      t.parentElement.scrollIntoView({ block: 'center' });
      return `Found ${needle}`;
    }
  }
  return `Couldn't find ${needle}`;
}

const COMMANDS: VoiceCommand[] = [
  {
    phrases: ['scroll down', 'go down'],
    run: () => (scrollBy(window.innerHeight * 0.8), 'Scrolling down'),
  },
  {
    phrases: ['scroll up', 'go up'],
    run: () => (scrollBy(-window.innerHeight * 0.8), 'Scrolling up'),
  },
  {
    phrases: ['scroll to top', 'go to top', 'top of page'],
    run: () => (window.scrollTo({ top: 0, behavior: 'smooth' }), 'Top of page'),
  },
  {
    phrases: ['scroll to bottom', 'go to bottom'],
    run: () => (
      window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }),
      'Bottom of page'
    ),
  },
  { phrases: ['go back', 'back'], run: () => (history.back(), 'Going back') },
  { phrases: ['go forward', 'forward'], run: () => (history.forward(), 'Going forward') },
  { phrases: ['reload', 'refresh', 'reload page'], run: () => (location.reload(), null) },
  {
    phrases: ['open settings', 'settings'],
    run: () => (void sendToBackground({ type: 'tf:open-options' }), 'Opening settings'),
  },
  {
    phrases: ['open new tab', 'new tab'],
    run: () => (void sendToBackground({ type: 'tf:new-tab' }), 'Opening a new tab'),
  },
  {
    phrases: ['close popup', 'close dialog', 'close overlay'],
    run: () => {
      const dialog = document.querySelector<HTMLElement>(
        'dialog[open], [role="dialog"], [aria-modal="true"]',
      );
      const closeBtn = dialog?.querySelector<HTMLElement>(
        '[aria-label*="close" i], button[class*="close" i]',
      );
      if (closeBtn) {
        closeBtn.click();
        return 'Closed';
      }
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return 'Closed';
    },
  },
  {
    phrases: ['click button'],
    takesArgument: true,
    run: (arg) => clickByName(arg, ['button', '[role="button"]', 'input[type="submit"]']),
  },
  {
    phrases: ['click link'],
    takesArgument: true,
    run: (arg) => clickByName(arg, ['a[href]', '[role="link"]']),
  },
  {
    phrases: ['click'],
    takesArgument: true,
    run: (arg) =>
      clickByName(arg, [
        'button',
        '[role="button"]',
        'a[href]',
        '[role="link"]',
        'input[type="submit"]',
      ]),
  },
  {
    phrases: ['search page', 'find text', 'find'],
    takesArgument: true,
    run: (arg) => findText(arg),
  },
  {
    phrases: ['read page', 'read this page', 'start reading'],
    run: (_a, s) => (readPage(s), 'Reading the page'),
  },
  { phrases: ['stop reading', 'stop'], run: () => (stopReading(), 'Stopped') },
  { phrases: ['pause'], run: () => (pauseReading(), 'Paused') },
  { phrases: ['resume', 'continue'], run: () => (resumeReading(), 'Resuming') },
  { phrases: ['next sentence', 'skip'], run: () => (skipNext(), 'Next sentence') },
  { phrases: ['previous sentence', 'back'], run: () => (skipPrev(), 'Previous sentence') },
  { phrases: ['sleep in 15 minutes', 'sleep timer 15'], run: () => (setSleepTimer(15), 'Sleeping in 15 minutes') },
  { phrases: ['sleep in 30 minutes', 'sleep timer 30'], run: () => (setSleepTimer(30), 'Sleeping in 30 minutes') },
  { phrases: ['cancel sleep timer', 'cancel sleep'], run: () => (setSleepTimer(0), 'Sleep timer cancelled') },
];

function matchCommand(transcript: string): { command: VoiceCommand; arg: string } | null {
  const said = transcript
    .toLowerCase()
    .replace(/[.,!?]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  let best: { command: VoiceCommand; arg: string; length: number } | null = null;
  for (const command of COMMANDS) {
    for (const phrase of command.phrases) {
      if (said === phrase || said.startsWith(`${phrase} `)) {
        const arg = command.takesArgument ? said.slice(phrase.length).trim() : '';
        if (!best || phrase.length > best.length) {
          best = { command, arg, length: phrase.length };
        }
      }
    }
  }
  return best ? { command: best.command, arg: best.arg } : null;
}

function stripWakeWord(transcript: string): { woke: boolean; rest: string } {
  const said = transcript.toLowerCase().trim();
  for (const wake of WAKE_WORDS) {
    if (said.startsWith(wake)) {
      return { woke: true, rest: said.slice(wake.length).trim() };
    }
  }
  return { woke: false, rest: transcript };
}

function feedback(message: string): void {
  if (!settingsRef) return;
  if (settingsRef.voice.feedback) speakFeedback(message, settingsRef);
  showBanner(message, 'mic', 2500);
}

function handleTranscript(transcript: string, confidence: number): void {
  if (!settingsRef) return;
  // Noise filtering: drop low-confidence and tiny fragments.
  if (confidence > 0 && confidence < MIN_CONFIDENCE) return;
  if (transcript.trim().length < 3) return;

  let text = transcript;
  if (settingsRef.voice.wakeWord) {
    const { woke, rest } = stripWakeWord(transcript);
    if (woke) {
      awake = true;
      if (!rest) {
        feedback('Listening');
        return;
      }
      text = rest;
    } else if (!awake) {
      return; // ignore speech until the wake word arrives
    }
    awake = false; // one command per wake
  }

  const match = matchCommand(text);
  if (!match) return;
  const result = match.command.run(match.arg, settingsRef);
  if (result) feedback(result);
}

export function isVoiceRunning(): boolean {
  return running;
}

export function startVoiceControl(settings: Settings): void {
  settingsRef = settings;
  if (running) return;
  const Ctor = window.SpeechRecognition ?? window.webkitSpeechRecognition;
  if (!Ctor) {
    showBanner('Voice control is not supported in this browser.', 'mic');
    return;
  }
  recognition = new Ctor();
  recognition.lang = settings.voice.language;
  recognition.continuous = settings.voice.continuous;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i];
      if (result?.isFinal && result[0]) {
        handleTranscript(result[0].transcript, result[0].confidence);
      }
    }
  };
  recognition.onend = () => {
    // Auto-restart in continuous mode (Chrome stops after silence).
    if (running && settingsRef?.voice.continuous) {
      try {
        recognition?.start();
      } catch {
        running = false;
      }
    } else {
      running = false;
    }
  };
  recognition.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      running = false;
      showBanner('Microphone access was denied. Allow it to use voice control.', 'mic');
    }
  };
  try {
    recognition.start();
    running = true;
    awake = false;
    feedback(
      settings.voice.wakeWord ? 'Voice control on. Say “Hey TwoFocus”.' : 'Voice control on',
    );
  } catch {
    running = false;
  }
}

export function stopVoiceControl(): void {
  if (!running && !recognition) return;
  running = false;
  recognition?.abort();
  recognition = null;
  showBanner('Voice control off', 'mic', 2000);
}

export function updateVoiceSettings(settings: Settings): void {
  settingsRef = settings;
}

export function toggleVoiceControl(settings: Settings): void {
  if (running) stopVoiceControl();
  else startVoiceControl(settings);
}
