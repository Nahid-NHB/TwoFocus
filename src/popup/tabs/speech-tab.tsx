import { useEffect, useState } from 'react';
import { Mic, Square, Volume2 } from 'lucide-react';
import { FeatureCard } from '@/components/feature-card';
import { LabeledSlider } from '@/components/labeled-slider';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { sendToActiveTab } from '@/lib/messaging';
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

export function SpeechTab({ settings, update }: TabProps) {
  const voices = useVoices();
  const t = settings.tts;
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
        <div className="mt-3 grid grid-cols-3 gap-2">
          <Button
            size="sm"
            onClick={() => {
              void sendToActiveTab({ type: 'tf:tts', action: 'read-page' });
              window.close();
            }}
          >
            Read page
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
          <SubToggle
            label="Highlight spoken sentence"
            checked={t.highlight}
            onChange={(highlight) => update({ tts: { highlight } })}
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
