import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  BookOpenText,
  Check,
  Eye,
  Keyboard,
  Mic,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Logo } from '@/components/logo';
import { Button } from '@/components/ui/button';
import { useSettings } from '@/hooks/use-settings';
import { useTheme } from '@/hooks/use-theme';
import { PRESET_LABELS } from '@/lib/defaults';
import type { PresetId } from '@/lib/types';
import { cn } from '@/utils';

const STEPS = [
  {
    icon: <Eye aria-hidden="true" />,
    title: 'See the web your way',
    body: 'Bigger text, dyslexia-friendly fonts, color-blindness filters, reading guides, dark mode — every page, instantly.',
  },
  {
    icon: <BookOpenText aria-hidden="true" />,
    title: 'Focus Mode',
    body: 'One shortcut (Alt+Shift+F) strips ads, sidebars and popups, leaving just the article with an estimated reading time.',
  },
  {
    icon: <Sparkles aria-hidden="true" />,
    title: 'AI that stays on your device',
    body: 'Summaries, explanations, simplification and translation run with Chrome’s built-in AI. Nothing is sent anywhere.',
  },
  {
    icon: <Mic aria-hidden="true" />,
    title: 'Speak to browse',
    body: '“Hey TwoFocus, scroll down.” Voice control, natural read-aloud with sentence highlighting, and full keyboard support.',
  },
  {
    icon: <ShieldAlert aria-hidden="true" />,
    title: 'Protection & focus',
    body: 'Seizure protection pauses flashing content automatically. Pomodoro timers and a site blocker keep you on track.',
  },
];

const PRESET_DESCRIPTIONS: Record<Exclude<PresetId, 'none'>, string> = {
  student: 'Pomodoro + site blocker + reading progress',
  adhd: 'Distraction blocking, reading ruler, calm pages',
  'low-vision': 'Large text, high contrast, big cursor',
  dyslexia: 'OpenDyslexic font, reading guide, slower TTS',
  senior: 'Bigger everything, simpler pages, steady motion',
};

export function App() {
  const { settings, applyPreset } = useSettings();
  useTheme(settings.theme);
  const [step, setStep] = useState(0);
  const [chosen, setChosen] = useState<PresetId | null>(null);
  const reduceMotion = useReducedMotion();
  const last = step === STEPS.length;

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-background to-blue-50 p-6 dark:from-indigo-950/40 dark:to-blue-950/30">
      <motion.main
        initial={reduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass w-full max-w-xl rounded-3xl p-8"
      >
        <Logo className="mb-8" />
        {!last ? (
          <motion.div
            key={step}
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <div className="grid size-14 place-items-center rounded-2xl bg-primary text-primary-foreground [&_svg]:size-7">
              {STEPS[step]!.icon}
            </div>
            <h1 className="mt-5 text-2xl font-bold tracking-tight">{STEPS[step]!.title}</h1>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted-foreground">
              {STEPS[step]!.body}
            </p>
          </motion.div>
        ) : (
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, x: 24 }}
            animate={{ opacity: 1, x: 0 }}
          >
            <h1 className="text-2xl font-bold tracking-tight">Pick a starting point</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              One click applies a sensible bundle. Change anything later.
            </p>
            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(Object.keys(PRESET_DESCRIPTIONS) as Exclude<PresetId, 'none'>[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    'cursor-pointer rounded-2xl border bg-card p-3.5 text-left transition-all hover:border-primary/50 hover:shadow-soft',
                    chosen === id && 'border-primary bg-accent/50 ring-2 ring-ring',
                  )}
                  aria-pressed={chosen === id}
                  onClick={() => {
                    setChosen(id);
                    void applyPreset(id);
                  }}
                >
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    {PRESET_LABELS[id]}
                    {chosen === id && <Check className="size-4 text-primary" aria-hidden="true" />}
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {PRESET_DESCRIPTIONS[id]}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}

        <div className="mt-8 flex items-center justify-between">
          <div className="flex gap-1.5" aria-label={`Step ${step + 1} of ${STEPS.length + 1}`}>
            {[...Array(STEPS.length + 1)].map((_, i) => (
              <span
                key={i}
                className={cn(
                  'h-1.5 rounded-full transition-all',
                  i === step ? 'w-6 bg-primary' : 'w-1.5 bg-border',
                )}
              />
            ))}
          </div>
          <div className="flex gap-2">
            {step > 0 && (
              <Button variant="ghost" onClick={() => setStep(step - 1)}>
                Back
              </Button>
            )}
            {!last ? (
              <Button onClick={() => setStep(step + 1)}>
                Next <ArrowRight />
              </Button>
            ) : (
              <Button onClick={() => window.close()}>
                <Keyboard /> Start browsing
              </Button>
            )}
          </div>
        </div>
        {last && (
          <p className="mt-5 text-center text-xs text-muted-foreground">
            Tip: press <kbd className="rounded border bg-muted px-1.5 py-0.5">Ctrl+Shift+P</kbd> on
            any page for the TwoFocus command palette.
          </p>
        )}
      </motion.main>
    </div>
  );
}
