import { useEffect, useState } from 'react';
import { ShieldCheck, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/logo';
import { useSettings } from '@/hooks/use-settings';
import { useTheme } from '@/hooks/use-theme';
import { usePomodoro } from '@/hooks/use-pomodoro';
import { formatClock } from '@/utils';

const QUOTES = [
  'The successful warrior is the average person, with laser-like focus. — Bruce Lee',
  'You will never reach your destination if you stop and throw stones at every dog that barks. — Winston Churchill',
  'Concentrate all your thoughts upon the work in hand. — Alexander Graham Bell',
  'It is during our darkest moments that we must focus to see the light. — Aristotle',
];

export function App() {
  const { settings } = useSettings();
  useTheme(settings.theme);
  const { state, remainingMs } = usePomodoro();
  const [from, setFrom] = useState('');
  // Rotate the quote daily; computed once per mount.
  const [quote] = useState(() => QUOTES[Math.floor(Date.now() / 86_400_000) % QUOTES.length]);

  useEffect(() => {
    const url = new URLSearchParams(location.search).get('from');
    if (url) {
      try {
        setFrom(new URL(url).hostname);
      } catch {
        setFrom(url);
      }
    }
  }, []);

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-indigo-50 via-background to-blue-50 p-6 dark:from-indigo-950/40 dark:to-blue-950/30">
      <main className="glass w-full max-w-md rounded-3xl p-8 text-center">
        <Logo className="justify-center" />
        <div className="mx-auto mt-8 grid size-16 place-items-center rounded-full bg-primary/10">
          <ShieldCheck className="size-8 text-primary" aria-hidden="true" />
        </div>
        <h1 className="mt-5 text-xl font-bold tracking-tight">
          {from ? <>{from} is blocked</> : 'This site is blocked'}
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          You asked TwoFocus to keep you away from here
          {state.phase === 'work' ? ' during focus sessions' : ''}.
        </p>
        {state.phase === 'work' && (
          <p
            className="mt-4 flex items-center justify-center gap-2 text-2xl font-bold tabular-nums text-primary"
            role="timer"
          >
            <Timer className="size-5" aria-hidden="true" />
            {formatClock(remainingMs)}
          </p>
        )}
        <blockquote className="mt-6 rounded-2xl bg-muted px-4 py-3 text-xs italic leading-relaxed text-muted-foreground">
          {quote}
        </blockquote>
        <div className="mt-6 flex justify-center gap-2">
          <Button onClick={() => history.go(-2)}>Take me back</Button>
          <Button variant="outline" onClick={() => chrome.runtime.openOptionsPage()}>
            Edit block list
          </Button>
        </div>
      </main>
    </div>
  );
}
