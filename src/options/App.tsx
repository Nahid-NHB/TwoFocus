import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  Bot,
  Download,
  Globe2,
  Keyboard,
  Mic,
  Paintbrush,
  RotateCcw,
  Search,
  Timer,
  Upload,
} from 'lucide-react';
import { Logo } from '@/components/logo';
import { LabeledSlider } from '@/components/labeled-slider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useSettings } from '@/hooks/use-settings';
import { useTheme } from '@/hooks/use-theme';
import { PRESET_LABELS } from '@/lib/defaults';
import type { PresetId, SummaryStyle, ThemeMode } from '@/lib/types';
import { exportSettingsJson } from '@/stores/settings-store';
import { SiteList } from './site-list';
import { PrayerSection } from './prayer-section';

interface SectionDef {
  id: string;
  title: string;
  description: string;
  icon: ReactNode;
  keywords: string;
  render: () => ReactNode;
}

function Row({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="flex items-center justify-between gap-6 py-2.5">
      <div>
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

export function App() {
  const { settings, loaded, update, applyPreset, reset, importSettings } = useSettings();
  useTheme(settings.theme);
  useEffect(() => {
    if (window.location.hash === '#prayer') {
      // Wait one paint so the section card exists in the DOM.
      requestAnimationFrame(() => {
        document.getElementById('prayer')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }, []);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const sections: SectionDef[] = useMemo(
    () => [
      {
        id: 'general',
        title: 'Appearance & language',
        description: 'Theme and language for TwoFocus surfaces.',
        icon: <Paintbrush aria-hidden="true" />,
        keywords: 'theme dark light language preset profile font',
        render: () => (
          <div className="divide-y">
            <Row label="Theme">
              <Select
                className="w-40"
                value={settings.theme}
                aria-label="Theme"
                onChange={(e) => void update({ theme: e.target.value as ThemeMode })}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </Select>
            </Row>
            <Row label="Profile preset" hint="One-click configuration bundles.">
              <Select
                className="w-44"
                value={settings.preset}
                aria-label="Profile preset"
                onChange={(e) => void applyPreset(e.target.value as PresetId)}
              >
                {Object.entries(PRESET_LABELS).map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </Select>
            </Row>
            <Row label="Voice control language">
              <Select
                className="w-44"
                value={settings.voice.language}
                aria-label="Voice control language"
                onChange={(e) => void update({ voice: { language: e.target.value } })}
              >
                <option value="en-US">English (US)</option>
                <option value="en-GB">English (UK)</option>
                <option value="es-ES">Español</option>
                <option value="fr-FR">Français</option>
                <option value="de-DE">Deutsch</option>
                <option value="hi-IN">हिन्दी</option>
                <option value="bn-BD">বাংলা</option>
              </Select>
            </Row>
            <Row label="Floating toolbar" hint="Quick-access toolbar on every page (Alt+Shift+T).">
              <Switch
                checked={settings.toolbar}
                onCheckedChange={(toolbar) => void update({ toolbar })}
                aria-label="Floating toolbar"
              />
            </Row>
          </div>
        ),
      },
      {
        id: 'blocker',
        title: 'Website blocker',
        description: 'Choose which sites are blocked and when.',
        icon: <Globe2 aria-hidden="true" />,
        keywords: 'block distraction blacklist whitelist site allow',
        render: () => (
          <div className="space-y-5">
            <Row label="Enable blocker">
              <Switch
                checked={settings.blocker.enabled}
                onCheckedChange={(enabled) => void update({ blocker: { enabled } })}
                aria-label="Enable website blocker"
              />
            </Row>
            <Row
              label="Only during focus sessions"
              hint="Blocked sites stay reachable outside Pomodoro work phases."
            >
              <Switch
                checked={settings.blocker.duringFocusOnly}
                onCheckedChange={(duringFocusOnly) => void update({ blocker: { duringFocusOnly } })}
                aria-label="Block only during focus sessions"
              />
            </Row>
            <SiteList
              label="Blocklist"
              description="Sites on this list are blocked."
              sites={settings.blocker.blacklist}
              onChange={(blacklist) => void update({ blocker: { blacklist } })}
            />
            <SiteList
              label="Whitelist"
              description="Sites on this list are never blocked (wins over the blocklist)."
              sites={settings.blocker.whitelist}
              onChange={(whitelist) => void update({ blocker: { whitelist } })}
            />
          </div>
        ),
      },
      {
        id: 'timer',
        title: 'Focus timer',
        description: 'Pomodoro durations.',
        icon: <Timer aria-hidden="true" />,
        keywords: 'pomodoro timer break session work minutes',
        render: () => (
          <div className="max-w-md space-y-4">
            <LabeledSlider
              label="Work session"
              value={settings.timer.workMinutes}
              min={10}
              max={90}
              step={5}
              format={(n) => `${n} min`}
              onChange={(workMinutes) => void update({ timer: { workMinutes } })}
            />
            <LabeledSlider
              label="Short break"
              value={settings.timer.breakMinutes}
              min={3}
              max={30}
              format={(n) => `${n} min`}
              onChange={(breakMinutes) => void update({ timer: { breakMinutes } })}
            />
            <LabeledSlider
              label="Long break"
              value={settings.timer.longBreakMinutes}
              min={10}
              max={60}
              step={5}
              format={(n) => `${n} min`}
              onChange={(longBreakMinutes) => void update({ timer: { longBreakMinutes } })}
            />
            <LabeledSlider
              label="Sessions per cycle"
              value={settings.timer.sessionsPerCycle}
              min={2}
              max={8}
              onChange={(sessionsPerCycle) => void update({ timer: { sessionsPerCycle } })}
            />
          </div>
        ),
      },
      {
        id: 'voice',
        title: 'Voice & speech',
        description: 'Voice control behavior and speech defaults.',
        icon: <Mic aria-hidden="true" />,
        keywords: 'voice wake word microphone speech tts feedback continuous',
        render: () => (
          <div className="divide-y">
            <Row label="Continuous listening" hint="Keep listening after each command.">
              <Switch
                checked={settings.voice.continuous}
                onCheckedChange={(continuous) => void update({ voice: { continuous } })}
                aria-label="Continuous listening"
              />
            </Row>
            <Row label="Wake word" hint="Require “Hey TwoFocus” before each command.">
              <Switch
                checked={settings.voice.wakeWord}
                onCheckedChange={(wakeWord) => void update({ voice: { wakeWord } })}
                aria-label="Wake word"
              />
            </Row>
            <Row label="Spoken feedback" hint="Confirm commands out loud.">
              <Switch
                checked={settings.voice.feedback}
                onCheckedChange={(feedback) => void update({ voice: { feedback } })}
                aria-label="Spoken feedback"
              />
            </Row>
            <Row label="Highlight spoken sentence">
              <Switch
                checked={settings.tts.highlight}
                onCheckedChange={(highlight) => void update({ tts: { highlight } })}
                aria-label="Highlight spoken sentence"
              />
            </Row>
          </div>
        ),
      },
      {
        id: 'prayer',
        title: 'Prayer reminder',
        description: 'Daily prayer notifications and weekly time review.',
        icon: <Bell aria-hidden="true" />,
        keywords: 'prayer fajr dhuhr asr maghrib isha reminder friday',
        render: () => <PrayerSection />,
      },
      {
        id: 'ai',
        title: 'AI preferences',
        description: 'On-device AI behavior. Nothing leaves your device.',
        icon: <Bot aria-hidden="true" />,
        keywords: 'ai summary translate gemini nano model privacy',
        render: () => (
          <div className="divide-y">
            <Row label="Enable AI features">
              <Switch
                checked={settings.ai.enabled}
                onCheckedChange={(enabled) => void update({ ai: { enabled } })}
                aria-label="Enable AI features"
              />
            </Row>
            <Row label="Default summary style">
              <Select
                className="w-40"
                value={settings.ai.summaryStyle}
                aria-label="Default summary style"
                onChange={(e) =>
                  void update({ ai: { summaryStyle: e.target.value as SummaryStyle } })
                }
              >
                <option value="concise">Concise</option>
                <option value="detailed">Detailed</option>
                <option value="bullets">Bullets</option>
              </Select>
            </Row>
            <Row label="Default translation language">
              <Select
                className="w-40"
                value={settings.ai.targetLanguage}
                aria-label="Default translation language"
                onChange={(e) => void update({ ai: { targetLanguage: e.target.value } })}
              >
                <option value="en">English</option>
                <option value="es">Spanish</option>
                <option value="fr">French</option>
                <option value="de">German</option>
                <option value="bn">Bangla</option>
                <option value="hi">Hindi</option>
                <option value="zh">Chinese</option>
              </Select>
            </Row>
          </div>
        ),
      },
      {
        id: 'shortcuts',
        title: 'Keyboard shortcuts',
        description: 'Customize every TwoFocus shortcut in Chrome.',
        icon: <Keyboard aria-hidden="true" />,
        keywords: 'keyboard shortcut hotkey command palette customize',
        render: () => (
          <div className="space-y-3">
            <ul className="space-y-1.5 text-sm">
              {[
                ['Command palette', 'Ctrl+Shift+P'],
                ['Focus Mode', 'Alt+Shift+F'],
                ['Read aloud / stop', 'Alt+Shift+R'],
                ['Floating toolbar', 'Alt+Shift+T'],
              ].map(([label, key]) => (
                <li key={label} className="flex items-center justify-between">
                  {label}
                  <kbd className="rounded-md border bg-muted px-2 py-0.5 text-xs">{key}</kbd>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">
              Change any shortcut at{' '}
              <code className="rounded bg-muted px-1">chrome://extensions/shortcuts</code> — Chrome
              only allows that page to edit extension shortcuts.
            </p>
          </div>
        ),
      },
    ],
    [settings, update, applyPreset],
  );

  if (!loaded) return <div className="p-10 text-muted-foreground">Loading…</div>;

  const q = query.trim().toLowerCase();
  const visible = q
    ? sections.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.keywords.includes(q),
      )
    : sections;

  const doExport = () => {
    const blob = new Blob([exportSettingsJson(settings)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'twofocus-settings.json';
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Settings exported.');
  };

  const doImport = async (file: File) => {
    const ok = await importSettings(await file.text());
    setStatus(ok ? 'Settings imported.' : 'Import failed — not a valid settings file.');
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="glass sticky top-0 z-10 border-b">
        <div className="mx-auto flex max-w-3xl items-center gap-4 px-6 py-4">
          <Logo />
          <h1 className="sr-only">TwoFocus Settings</h1>
          <div className="relative ml-auto w-64">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              className="pl-9"
              placeholder="Search settings…"
              aria-label="Search settings"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-6 py-6">
        {status && (
          <p
            role="status"
            className="rounded-xl bg-accent px-4 py-2 text-sm text-accent-foreground"
          >
            {status}
          </p>
        )}

        {visible.map((section) => (
          <Card key={section.id} id={section.id}>
            <CardHeader className="flex-row items-center gap-3 space-y-0">
              <div className="grid size-9 place-items-center rounded-xl bg-accent text-accent-foreground [&_svg]:size-4.5">
                {section.icon}
              </div>
              <div>
                <CardTitle className="text-base">{section.title}</CardTitle>
                <CardDescription>{section.description}</CardDescription>
              </div>
            </CardHeader>
            <CardContent>{section.render()}</CardContent>
          </Card>
        ))}

        {visible.length === 0 && (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No settings match “{query}”.
          </p>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Backup & reset</CardTitle>
            <CardDescription>
              Settings sync with your Chrome profile. Export a copy or start fresh.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={doExport}>
              <Download /> Export settings
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload /> Import settings
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              aria-label="Import settings file"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void doImport(file);
                e.target.value = '';
              }}
            />
            <Button
              variant="destructive"
              onClick={() => {
                if (confirm('Reset all TwoFocus settings to defaults?')) {
                  void reset().then(() => setStatus('Settings reset to defaults.'));
                }
              }}
            >
              <RotateCcw /> Reset defaults
            </Button>
          </CardContent>
        </Card>

        <p className="pb-8 text-center text-xs text-muted-foreground">
          TwoFocus v1.0.0 · No analytics, no tracking — everything stays on your device.
        </p>
      </main>
    </div>
  );
}
