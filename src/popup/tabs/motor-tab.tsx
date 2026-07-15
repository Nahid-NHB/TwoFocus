import { Focus, Keyboard, MousePointerClick, SkipForward } from 'lucide-react';
import { FeatureCard } from '@/components/feature-card';
import type { DeepPartial, Settings } from '@/lib/types';

interface TabProps {
  settings: Settings;
  update: (patch: DeepPartial<Settings>) => void;
}

export function MotorTab({ settings, update }: TabProps) {
  const m = settings.motor;
  return (
    <div className="space-y-2.5">
      <FeatureCard
        icon={<MousePointerClick />}
        title="Large Click Targets"
        description="Enforces 44×44 px minimum target size with extra spacing (WCAG 2.5.8)."
        checked={m.largeTargets}
        onCheckedChange={(largeTargets) => update({ motor: { largeTargets } })}
      />
      <FeatureCard
        icon={<Focus />}
        title="Sticky Focus Outline"
        description="A thick, always-visible outline around the focused element."
        checked={m.stickyFocus}
        onCheckedChange={(stickyFocus) => update({ motor: { stickyFocus } })}
      />
      <FeatureCard
        icon={<Keyboard />}
        title="Keyboard Navigation"
        description="Highlights where Tab focus is, with the element's name."
        checked={m.keyboardNav}
        onCheckedChange={(keyboardNav) => update({ motor: { keyboardNav } })}
      />
      <FeatureCard
        icon={<SkipForward />}
        title="Skip Navigation"
        description="Adds a “Skip to main content” link on every page."
        checked={m.skipLink}
        onCheckedChange={(skipLink) => update({ motor: { skipLink } })}
      />
    </div>
  );
}
