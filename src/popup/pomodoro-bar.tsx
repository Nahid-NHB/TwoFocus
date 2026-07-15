import { Pause, Play, SkipForward, Timer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { usePomodoro } from '@/hooks/use-pomodoro';
import { formatClock } from '@/utils';

const PHASE_LABELS = {
  idle: 'Focus timer',
  work: 'Focusing',
  break: 'Short break',
  'long-break': 'Long break',
} as const;

/** Compact Pomodoro strip shown at the top of the popup. */
export function PomodoroBar() {
  const { state, remainingMs, start, stop, skip } = usePomodoro();
  const running = state.phase !== 'idle';
  return (
    <div className="glass flex items-center gap-2 rounded-2xl px-3 py-2">
      <Timer className="size-4 text-primary" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold">{PHASE_LABELS[state.phase]}</span>
          {running && (
            <span
              className="tabular-nums text-xs font-bold text-primary"
              role="timer"
              aria-label={`${PHASE_LABELS[state.phase]}, ${formatClock(remainingMs)} remaining`}
            >
              {formatClock(remainingMs)}
            </span>
          )}
        </div>
        <span className="text-[11px] text-muted-foreground">
          {state.completedToday} session{state.completedToday === 1 ? '' : 's'} today
        </span>
      </div>
      {running && (
        <Badge variant={state.phase === 'work' ? 'primary' : 'success'}>
          {state.phase === 'work' ? 'Work' : 'Break'}
        </Badge>
      )}
      {running ? (
        <>
          <Button size="icon" variant="ghost" onClick={skip} aria-label="Skip to next phase">
            <SkipForward />
          </Button>
          <Button size="icon" variant="secondary" onClick={stop} aria-label="Stop focus session">
            <Pause />
          </Button>
        </>
      ) : (
        <Button size="sm" onClick={start} aria-label="Start focus session">
          <Play /> Start
        </Button>
      )}
    </div>
  );
}
