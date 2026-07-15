import { BookOpenText, Clock3, Globe2, ShieldAlert, Settings2, BarChart3 } from 'lucide-react';
import { FeatureCard } from '@/components/feature-card';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { sendToActiveTab, sendToBackground } from '@/lib/messaging';
import type { DeepPartial, Settings } from '@/lib/types';

interface TabProps {
  settings: Settings;
  update: (patch: DeepPartial<Settings>) => void;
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

export function FocusTab({ settings, update }: TabProps) {
  return (
    <div className="space-y-2.5">
      <div className="rounded-2xl border bg-card p-3.5 shadow-soft">
        <div className="flex items-start gap-3">
          <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground [&_svg]:size-4.5">
            <BookOpenText aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">Focus Mode</p>
            <p className="mt-0.5 text-xs leading-snug text-muted-foreground">
              Reader view with just the article — no ads, sidebars or popups. Shows estimated
              reading time.
            </p>
          </div>
          <kbd className="rounded-md border bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
            Alt+⇧+F
          </kbd>
        </div>
        <Button
          className="mt-3 w-full"
          onClick={() => {
            void sendToActiveTab({ type: 'tf:toggle-focus-mode' });
            window.close();
          }}
        >
          Open reader on this page
        </Button>
      </div>

      <FeatureCard
        icon={<BarChart3 />}
        title="Reading Progress Bar"
        description="A slim progress bar shows how far through the page you are."
        checked={settings.cognitive.progressBar}
        onCheckedChange={(progressBar) => update({ cognitive: { progressBar } })}
      />

      <FeatureCard
        icon={<Clock3 />}
        title="Estimated Reading Time"
        description="Show reading time and word count in Focus Mode."
        checked={settings.cognitive.readingTime}
        onCheckedChange={(readingTime) => update({ cognitive: { readingTime } })}
      />

      <FeatureCard
        icon={<ShieldAlert />}
        title="Seizure Protection"
        description="Pauses GIFs, autoplay video and flashing animations automatically."
        checked={settings.seizure.enabled}
        onCheckedChange={(enabled) => update({ seizure: { enabled } })}
      >
        <div className="space-y-0.5">
          <SubToggle
            label="Pause CSS animations"
            checked={settings.seizure.pauseAnimations}
            onChange={(pauseAnimations) => update({ seizure: { pauseAnimations } })}
          />
          <SubToggle
            label="Freeze GIFs"
            checked={settings.seizure.freezeGifs}
            onChange={(freezeGifs) => update({ seizure: { freezeGifs } })}
          />
          <SubToggle
            label="Stop autoplay videos"
            checked={settings.seizure.blockAutoplay}
            onChange={(blockAutoplay) => update({ seizure: { blockAutoplay } })}
          />
          <SubToggle
            label="Show warning banner"
            checked={settings.seizure.showBanner}
            onChange={(showBanner) => update({ seizure: { showBanner } })}
          />
        </div>
      </FeatureCard>

      <FeatureCard
        icon={<Globe2 />}
        title="Website Blocker"
        description="Blocks distracting sites — always, or only during focus sessions."
        checked={settings.blocker.enabled}
        onCheckedChange={(enabled) => update({ blocker: { enabled } })}
      >
        <div className="space-y-2">
          <SubToggle
            label="Only during focus sessions"
            checked={settings.blocker.duringFocusOnly}
            onChange={(duringFocusOnly) => update({ blocker: { duringFocusOnly } })}
          />
          <p className="text-[11px] text-muted-foreground">
            {settings.blocker.blacklist.length} blocked · {settings.blocker.whitelist.length}{' '}
            allowed
          </p>
          <Button
            variant="outline"
            size="sm"
            className="w-full"
            onClick={() => void sendToBackground({ type: 'tf:open-options' })}
          >
            <Settings2 /> Edit block list
          </Button>
        </div>
      </FeatureCard>
    </div>
  );
}
