import { useEffect, useState } from 'react';
import { Accessibility, Bell, Eye, Hand, PanelRight, Settings, Sparkles, Volume2 } from 'lucide-react';
import { Logo } from '@/components/logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePrayer } from '@/hooks/use-prayer';
import { useSettings } from '@/hooks/use-settings';
import { useTheme } from '@/hooks/use-theme';
import { PRESET_LABELS } from '@/lib/defaults';
import { sendToActiveTab, sendToBackground } from '@/lib/messaging';
import type { A11yReport, PresetId } from '@/lib/types';
import { PomodoroBar } from './pomodoro-bar';
import { FocusTab } from './tabs/focus-tab';
import { MotorTab } from './tabs/motor-tab';
import { SpeechTab } from './tabs/speech-tab';
import { VisionTab } from './tabs/vision-tab';

function useA11yScore() {
  const [report, setReport] = useState<A11yReport | null>(null);
  useEffect(() => {
    void sendToActiveTab({ type: 'tf:get-a11y-report' }).then((r) => r && setReport(r));
  }, []);
  return report;
}

export function App() {
  const { settings, loaded, update, applyPreset } = useSettings();
  useTheme(settings.theme);
  const report = useA11yScore();
  const { prayer, next } = usePrayer();

  useEffect(() => {
    void sendToBackground({ type: 'tf:prayer-status' }).then((res) => {
      const status = res as { shouldShowFridayPrompt?: boolean } | undefined;
      if (status?.shouldShowFridayPrompt) {
        void chrome.tabs.create({ url: chrome.runtime.getURL('prayer-friday.html') });
        window.close();
      }
    });
  }, []);

  if (!loaded) {
    return <div className="w-[380px] p-6 text-sm text-muted-foreground">Loading…</div>;
  }

  const scoreVariant =
    report && report.score >= 85 ? 'success' : report && report.score >= 60 ? 'default' : 'outline';

  return (
    <div className="flex max-h-[580px] w-[380px] flex-col bg-background">
      <header className="glass sticky top-0 z-10 flex items-center gap-2 rounded-b-2xl px-3.5 py-2.5">
        <Logo />
        {report && (
          <Badge
            variant={scoreVariant}
            title={
              report.issues.length
                ? report.issues.map((i) => `${i.label}: ${i.count}`).join('\n')
                : 'No common issues detected'
            }
          >
            <Accessibility className="size-3" aria-hidden="true" />
            {report.score}
          </Badge>
        )}
        <div className="flex-1" />
        <Button
          size="icon"
          variant="ghost"
          aria-label="Open AI assistant side panel"
          title="AI assistant (side panel)"
          onClick={() => {
            void sendToBackground({ type: 'tf:open-sidepanel' });
            window.close();
          }}
        >
          <PanelRight />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Open settings"
          title="Settings"
          onClick={() => void sendToBackground({ type: 'tf:open-options' })}
        >
          <Settings />
        </Button>
      </header>

      <div className="space-y-2.5 overflow-y-auto p-3 scrollbar-thin">
        {prayer && prayer.enabled && next && (
          <div className="flex items-center justify-between rounded-2xl border bg-card px-3.5 py-2.5 text-xs shadow-soft">
            <span className="flex items-center gap-2 font-semibold">
              <Bell className="size-3.5" aria-hidden="true" /> Next prayer
            </span>
            <span className="font-mono">
              {next.label} · {next.time} · in {next.minutesAway} min
            </span>
          </div>
        )}
        <PomodoroBar />

        <label className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-3.5 py-2.5 text-xs font-semibold shadow-soft">
          Profile preset
          <Select
            className="w-40"
            value={settings.preset}
            onChange={(e) => void applyPreset(e.target.value as PresetId)}
          >
            {Object.entries(PRESET_LABELS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </Select>
        </label>

        <Tabs defaultValue="vision">
          <TabsList aria-label="Feature categories">
            <TabsTrigger value="vision">
              <Eye aria-hidden="true" /> Vision
            </TabsTrigger>
            <TabsTrigger value="focus">
              <Sparkles aria-hidden="true" /> Focus
            </TabsTrigger>
            <TabsTrigger value="motor">
              <Hand aria-hidden="true" /> Motor
            </TabsTrigger>
            <TabsTrigger value="speech">
              <Volume2 aria-hidden="true" /> Speech
            </TabsTrigger>
          </TabsList>
          <TabsContent value="vision">
            <VisionTab settings={settings} update={(p) => void update(p)} />
          </TabsContent>
          <TabsContent value="focus">
            <FocusTab settings={settings} update={(p) => void update(p)} />
          </TabsContent>
          <TabsContent value="motor">
            <MotorTab settings={settings} update={(p) => void update(p)} />
          </TabsContent>
          <TabsContent value="speech">
            <SpeechTab settings={settings} update={(p) => void update(p)} />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
