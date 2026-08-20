import { useEffect, useState } from 'react';
import { BookOpen, Clock, Flame, Globe, Headphones } from 'lucide-react';
import { usePomodoro } from '@/hooks/use-pomodoro';
import { Button } from '@/components/ui/button';
import type { DayStats } from '@/lib/types';
import { getStats } from '@/storage/local';
import { formatClock, formatDuration } from '@/utils';

function StatTile({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-2xl border bg-card p-3 shadow-soft">
      <div className="flex items-center gap-1.5 text-muted-foreground [&_svg]:size-3.5">
        {icon}
        <span className="text-[11px] font-medium">{label}</span>
      </div>
      <p className="mt-1 text-lg font-bold tabular-nums">{value}</p>
    </div>
  );
}

/** Weekly bars: reading time per day (the "reading heatmap"). */
function WeekChart({ stats }: { stats: DayStats[] }) {
  const max = Math.max(60, ...stats.map((d) => d.readingSeconds));
  return (
    <div
      className="rounded-2xl border bg-card p-3.5 shadow-soft"
      role="img"
      aria-label={`Reading time last 7 days: ${stats
        .map((d) => `${d.date}: ${formatDuration(d.readingSeconds)}`)
        .join(', ')}`}
    >
      <h3 className="text-xs font-semibold text-muted-foreground">Reading time · last 7 days</h3>
      <div className="mt-3 flex h-24 items-end gap-1.5">
        {stats.map((day) => {
          const h = Math.max(4, Math.round((day.readingSeconds / max) * 100));
          const weekday = new Date(`${day.date}T12:00:00`).toLocaleDateString(undefined, {
            weekday: 'narrow',
          });
          return (
            <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
              <div
                className="w-full rounded-md bg-primary/80 transition-all"
                style={{ height: `${h}%`, opacity: day.readingSeconds > 0 ? 1 : 0.25 }}
                title={`${day.date}: ${formatDuration(day.readingSeconds)}`}
              />
              <span className="text-[10px] text-muted-foreground">{weekday}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function StatsTab() {
  const [stats, setStats] = useState<DayStats[]>([]);
  const { state, remainingMs, start, stop, skip } = usePomodoro();

  useEffect(() => {
    void getStats(7).then(setStats);
    const timer = setInterval(() => void getStats(7).then(setStats), 30_000);
    return () => clearInterval(timer);
  }, []);

  const today = stats[stats.length - 1];
  const running = state.phase !== 'idle';

  return (
    <div className="space-y-3">
      <section
        aria-label="Focus timer"
        className="rounded-2xl border bg-gradient-to-br from-indigo-600 to-blue-600 p-4 text-white shadow-soft"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">
            {state.phase === 'idle'
              ? 'Pomodoro'
              : state.phase === 'work'
                ? 'Focusing'
                : 'On a break'}
          </h2>
          <span className="text-[11px] opacity-80">
            {state.completedToday} today · cycle {state.completedInCycle}
          </span>
        </div>
        <p
          className="mt-1 text-4xl font-bold tabular-nums"
          role="timer"
          aria-label={running ? `${formatClock(remainingMs)} remaining` : 'Timer idle'}
        >
          {running ? formatClock(remainingMs) : '--:--'}
        </p>
        <div className="mt-3 flex gap-2">
          {running ? (
            <>
              <Button variant="secondary" size="sm" className="flex-1" onClick={skip}>
                Skip phase
              </Button>
              <Button variant="secondary" size="sm" className="flex-1" onClick={stop}>
                Stop
              </Button>
            </>
          ) : (
            <Button variant="secondary" size="sm" className="flex-1" onClick={start}>
              Start focus session
            </Button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2">
        <StatTile
          icon={<Globe aria-hidden="true" />}
          label="Browsing today"
          value={formatDuration(today?.browsingSeconds ?? 0)}
        />
        <StatTile
          icon={<BookOpen aria-hidden="true" />}
          label="Reading today"
          value={formatDuration(today?.readingSeconds ?? 0)}
        />
        <StatTile
          icon={<Headphones aria-hidden="true" />}
          label="Listening today"
          value={formatDuration(today?.ttsSeconds ?? 0)}
        />
        <StatTile
          icon={<Flame aria-hidden="true" />}
          label="Focus sessions"
          value={String(today?.sessionsCompleted ?? 0)}
        />
        <StatTile
          icon={<Clock aria-hidden="true" />}
          label="Pages visited"
          value={String(today?.pagesVisited ?? 0)}
        />
      </div>

      {stats.length > 0 && <WeekChart stats={stats} />}
    </div>
  );
}
