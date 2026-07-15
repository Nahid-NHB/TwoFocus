import { BarChart3, BookOpen, Sparkles } from 'lucide-react';
import { Logo } from '@/components/logo';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useSettings } from '@/hooks/use-settings';
import { useTheme } from '@/hooks/use-theme';
import { AssistantTab } from './assistant-tab';
import { ReaderTab } from './reader-tab';
import { StatsTab } from './stats-tab';

export function App() {
  const { settings, loaded } = useSettings();
  useTheme(settings.theme);

  if (!loaded) {
    return <div className="p-6 text-sm text-muted-foreground">Loading…</div>;
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="glass sticky top-0 z-10 flex items-center justify-between rounded-b-2xl px-4 py-3">
        <Logo />
        <span className="text-[11px] font-medium text-muted-foreground">Assistant</span>
      </header>
      <div className="flex-1 p-3">
        <Tabs defaultValue="assistant">
          <TabsList aria-label="Assistant sections">
            <TabsTrigger value="assistant">
              <Sparkles aria-hidden="true" /> AI
            </TabsTrigger>
            <TabsTrigger value="reader">
              <BookOpen aria-hidden="true" /> Reader
            </TabsTrigger>
            <TabsTrigger value="stats">
              <BarChart3 aria-hidden="true" /> Stats
            </TabsTrigger>
          </TabsList>
          <TabsContent value="assistant">
            <AssistantTab settings={settings} />
          </TabsContent>
          <TabsContent value="reader">
            <ReaderTab />
          </TabsContent>
          <TabsContent value="stats">
            <StatsTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
