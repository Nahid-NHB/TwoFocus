import { useEffect, useState } from 'react';
import { sendToBackground } from '@/lib/messaging';
import type { PrayerSettings, PrayerTimes } from '@/lib/types';
import { ReadOnlyView } from './read-only-view';
import { EditView } from './edit-view';

type Mode = 'loading' | 'off' | 'readonly' | 'edit';

export function App() {
  const [prayer, setPrayer] = useState<PrayerSettings | null>(null);
  const [mode, setMode] = useState<Mode>('loading');

  useEffect(() => {
    void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
      const status = res as { prayer: PrayerSettings } | undefined;
      if (!status) {
        setMode('off');
        return;
      }
      setPrayer(status.prayer);
      setMode(status.prayer.enabled ? 'readonly' : 'off');
    });
  }, []);

  if (mode === 'loading') {
    return <Centered>Loading…</Centered>;
  }

  if (mode === 'off' || !prayer) {
    return (
      <Centered>
        <Card>
          <h1 className="text-lg font-semibold">Prayer reminders are off</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Turn on Prayer Reminders in TwoFocus settings to receive daily notifications.
          </p>
          <button
            className="mt-4 inline-flex h-9 items-center justify-center rounded-xl bg-primary px-4 text-sm font-medium text-primary-foreground"
            onClick={() => {
              void chrome.runtime.openOptionsPage();
              window.close();
            }}
          >
            Open settings
          </button>
        </Card>
      </Centered>
    );
  }

  const onKeep = () => {
    void sendToBackground({ type: 'tf:friday-ack', action: 'keep' }).then(() => window.close());
  };

  const onSave = (times: PrayerTimes) => {
    void sendToBackground({ type: 'tf:friday-ack', action: 'update', times }).then(() =>
      window.close(),
    );
  };

  return (
    <Centered>
      <Card>
        {mode === 'readonly' ? (
          <ReadOnlyView prayer={prayer} onUpdate={() => setMode('edit')} onKeep={onKeep} />
        ) : (
          <EditView initial={prayer.times} onCancel={() => setMode('readonly')} onSave={onSave} />
        )}
      </Card>
    </Centered>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-screen place-items-center bg-background p-4">{children}</div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-md rounded-2xl border bg-card p-6 text-card-foreground shadow-soft">
      {children}
    </div>
  );
}
