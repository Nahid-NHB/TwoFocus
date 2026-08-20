import { useEffect, useState } from 'react';
import { Headphones, Mic, Pause, Play, SkipBack, SkipForward, Square, Volume2 } from 'lucide-react';
import { FeatureCard } from '@/components/feature-card';
import { LabeledSlider } from '@/components/labeled-slider';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { sendToActiveTab } from '@/lib/messaging';
import { addToQueue } from '@/storage/local';
import type { DeepPartial, Settings } from '@/lib/types';

interface TabProps {
  settings: Settings;
  update: (patch: DeepPartial<Settings>) => void;
}

function useVoices() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const load = () => setVoices(speechSynthesis.getVoices());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => speechSynthesis.removeEventListener('voiceschanged', load);
  }, []);
  return voices;
}

function SubToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-1 text-xs font-medium">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} aria-label={label} />
    </label>
  );
}

const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const SLEEP_OPTIONS: { label: string; value: number }[] = [
  { label: 'Off', value: 0 },
  { label: '5 min', value: 5 },
  { label: '15 min', value: 15 },
  { label: '30 min', value: 30 },
  { label: '60 min', value: 60 },
];

export function SpeechTab({ settings, update }: TabProps) {
  const voices = useVoices();
  const t = settings.tts;
  const [savedToQueue, setSavedToQueue] = useState(false);

  const saveCurrentToQueue = async () => {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url || !tab.url.startsWith('http')) return;
    await addToQueue(tab.url, tab.title ?? '');
    setSavedToQueue(true);
    setTimeout(() => setSavedToQueue(false), 2000);
  };
  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl border bg-card p-3.5 shadow-soft">
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground [&_svg]:size-4.5">
            <Volume2 aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">Read Aloud</p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              Natural text-to-speech with sentence highlighting.
            </p>
          </div>
          <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            Alt+⇧+R
          </kbd>
        </div>

        {/* Transport */}
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button
            size="sm"
            onClick={() => {
              void sendToActiveTab({ type: 'tf:tts', action: 'read-page' });
              window.close();
            }}
          >
            <Play /> Read
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              void sendToActiveTab({ type: 'tf:tts', action: 'read-selection' });
              window.close();
            }}
          >
            Selection
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'stop' })}
          >
            <Square /> Stop
          </Button>
        </div>

        {/* Sentence skip / playback */}
        <div className="mt-2 grid grid-cols-3 gap-2">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'prev' })}
            aria-label="Previous sentence"
          >
            <SkipBack /> Prev
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void sendToActiveTab({ type: 'tf:tts', action: 'pause' })
            }
            aria-label="Pause reading"
          >
            <Pause /> Pause
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              void sendToActiveTab({ type: 'tf:tts', action: 'resume' })
            }
            aria-label="Resume reading"
          >
            <Play /> Resume
          </Button>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="mt-1 w-full"
          onClick={() => void sendToActiveTab({ type: 'tf:tts', action: 'next' })}
        >
          <SkipForward /> Next sentence
        </Button>

        {/* Quick speed presets */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">Quick speed</span>
          {SPEED_PRESETS.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => update({ tts: { rate: r } })}
              aria-pressed={Math.abs(t.rate - r) < 0.01}
              className={
                'rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors ' +
                (Math.abs(t.rate - r) < 0.01
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'bg-transparent hover:bg-muted')
              }
            >
              {r}×
            </button>
          ))}
        </div>

        <Button
          variant="outline"
          size="sm"
          className="mt-2 w-full"
          onClick={() => void saveCurrentToQueue()}
          title="Save the current tab to your listen queue"
        >
          <Headphones /> {savedToQueue ? 'Saved!' : 'Save to listen queue'}
        </Button>

        <div className="mt-4 space-y-3">
          <LabeledSlider
            label="Speed"
            value={t.rate}
            min={0.5}
            max={2}
            step={0.05}
            format={(n) => `${n.toFixed(2)}×`}
            onChange={(rate) => update({ tts: { rate } })}
          />
          <LabeledSlider
            label="Pitch"
            value={t.pitch}
            min={0.5}
            max={1.5}
            step={0.05}
            format={(n) => n.toFixed(2)}
            onChange={(pitch) => update({ tts: { pitch } })}
          />
          <LabeledSlider
            label="Volume"
            value={Math.round(t.volume * 100)}
            min={10}
            max={100}
            step={5}
            format={(n) => `${n}%`}
            onChange={(n) => update({ tts: { volume: n / 100 } })}
          />
          <label className="flex items-center justify-between gap-3 text-xs font-medium">
            Voice
            <Select
              className="w-44"
              value={t.voiceURI}
              onChange={(e) => update({ tts: { voiceURI: e.target.value } })}
            >
              <option value="">System default</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.voiceURI}>
                  {v.name} ({v.lang})
                </option>
              ))}
            </Select>
          </label>
          <label className="flex items-center justify-between gap-3 text-xs font-medium">
            Sleep timer
            <Select
              className="w-32"
              value={String(t.sleepMinutes)}
              onChange={(e) => update({ tts: { sleepMinutes: Number(e.target.value) } })}
            >
              {SLEEP_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </label>
          <SubToggle
            label="Highlight spoken sentence"
            checked={t.highlight}
            onChange={(highlight) => update({ tts: { highlight } })}
          />
          <SubToggle
            label="Show in-page mini-player"
            checked={t.miniPlayer}
            onChange={(miniPlayer) => update({ tts: { miniPlayer } })}
          />
        </div>
      </div>

      <FeatureCard
        icon={<Mic />}
        title="Voice Control"
        description="Hands-free browsing: “scroll down”, “go back”, “read page”, “click …” and more."
        checked={settings.voice.enabled}
        onCheckedChange={(enabled) => {
          update({ voice: { enabled } });
          void sendToActiveTab({ type: 'tf:voice', action: enabled ? 'start' : 'stop' });
        }}
      >
        <div className="space-y-0.5">
          <SubToggle
            label="Continuous listening"
            checked={settings.voice.continuous}
            onChange={(continuous) => update({ voice: { continuous } })}
          />
          <SubToggle
            label="Wake word (“Hey TwoFocus”)"
            checked={settings.voice.wakeWord}
            onChange={(wakeWord) => update({ voice: { wakeWord } })}
          />
          <SubToggle
            label="Spoken feedback"
            checked={settings.voice.feedback}
            onChange={(feedback) => update({ voice: { feedback } })}
          />
        </div>
      </FeatureCard>
    </div>
  );
}
