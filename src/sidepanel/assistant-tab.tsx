import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Languages,
  Loader2,
  MessageCircleQuestion,
  Send,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import {
  askPage,
  explain,
  simplify,
  summarize,
  translate,
  aiAvailability,
  type AiResult,
} from '@/ai';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import type { SidepanelIntent } from '@/lib/messaging';
import { sendToActiveTab } from '@/lib/messaging';
import type { Settings, SummaryStyle } from '@/lib/types';

interface AssistantTabProps {
  settings: Settings;
}

const SUGGESTIONS = [
  'What is this article about?',
  'What are the key points?',
  'Summarize for a child.',
];

export function AssistantTab({ settings }: AssistantTabProps) {
  const [busy, setBusy] = useState<string | null>(null);
  const [result, setResult] = useState<AiResult | null>(null);
  const [resultTitle, setResultTitle] = useState('');
  const [question, setQuestion] = useState('');
  const [style, setStyle] = useState<SummaryStyle>(settings.ai.summaryStyle);
  const [targetLang, setTargetLang] = useState(settings.ai.targetLanguage);
  const [available, setAvailable] = useState<boolean | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void aiAvailability().then((a) => setAvailable(a.summarizer || a.prompt));
  }, []);

  const getText = useCallback(async (preferSelection: boolean): Promise<string> => {
    const page = await sendToActiveTab({ type: 'tf:get-page-content' });
    if (!page) return '';
    return preferSelection && page.selection ? page.selection : page.text;
  }, []);

  const run = useCallback(async (title: string, job: () => Promise<AiResult>) => {
    setBusy(title);
    setResultTitle(title);
    setResult(null);
    try {
      const r = await job();
      setResult(r);
    } catch {
      setResult({ text: 'Something went wrong. Try again.', engine: 'fallback' });
    } finally {
      setBusy(null);
      resultRef.current?.focus();
    }
  }, []);

  const doSummarize = () =>
    void run('Summary', async () => {
      const text = await getText(true);
      if (!text) return { text: 'Could not read this page.', engine: 'fallback' as const };
      return summarize(text, style);
    });

  const doAsk = () => {
    const q = question.trim();
    if (!q) return;
    void run(`Q: ${q}`, async () => {
      const text = await getText(false);
      if (!text) return { text: 'Could not read this page.', engine: 'fallback' as const };
      return askPage(text, q);
    });
  };

  const doSelectionAction = (kind: 'explain' | 'simplify' | 'translate') =>
    void run(
      kind === 'explain' ? 'Explanation' : kind === 'simplify' ? 'Simplified' : 'Translation',
      async () => {
        const text = await getText(true);
        if (!text)
          return { text: 'Select some text on the page first.', engine: 'fallback' as const };
        if (kind === 'explain') return explain(text);
        if (kind === 'simplify') return simplify(text);
        return translate(text, targetLang);
      },
    );

  // Handle intents from the context menu / command palette.
  useEffect(() => {
    const handleIntent = (intent: SidepanelIntent) => {
      const withText = async (job: (text: string) => Promise<AiResult>, title: string) =>
        run(title, async () => {
          const text = intent.text || (await getText(true));
          if (!text) return { text: 'Could not read this page.', engine: 'fallback' as const };
          return job(text);
        });
      switch (intent.action) {
        case 'summarize':
          void withText((t) => summarize(t, style), 'Summary');
          break;
        case 'explain':
          void withText((t) => explain(t), 'Explanation');
          break;
        case 'simplify':
          void withText((t) => simplify(t), 'Simplified');
          break;
        case 'translate': {
          // Honor a target-language override carried by the intent (e.g. toolbar
          // button → English) without waiting for state to flush.
          const lang = intent.targetLanguage ?? targetLang;
          if (intent.targetLanguage) setTargetLang(intent.targetLanguage);
          void withText((t) => translate(t, lang), 'Translation');
          break;
        }
        case 'ask':
          break;
      }
    };

    void chrome.storage.session.get('tf-sidepanel-intent').then((raw) => {
      const intent = raw['tf-sidepanel-intent'] as SidepanelIntent | undefined;
      if (intent) {
        void chrome.storage.session.remove('tf-sidepanel-intent');
        handleIntent(intent);
      }
    });
    const listener = (message: { type?: string; intent?: SidepanelIntent }) => {
      if (message.type === 'tf:sidepanel-intent' && message.intent) {
        void chrome.storage.session.remove('tf-sidepanel-intent');
        handleIntent(message.intent);
      }
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [style, targetLang]);

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Badge variant={available ? 'success' : 'outline'}>
          <Sparkles className="size-3" aria-hidden="true" />
          {available === null
            ? 'Checking AI…'
            : available
              ? 'On-device AI ready'
              : 'Offline fallback'}
        </Badge>
      </div>

      <section aria-label="Summarize" className="rounded-2xl border bg-card p-3.5 shadow-soft">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Page summary</h2>
          <Select
            className="w-28"
            value={style}
            aria-label="Summary style"
            onChange={(e) => setStyle(e.target.value as SummaryStyle)}
          >
            <option value="concise">Concise</option>
            <option value="detailed">Detailed</option>
            <option value="bullets">Bullets</option>
          </Select>
        </div>
        <Button className="mt-2.5 w-full" onClick={doSummarize} disabled={busy !== null}>
          {busy === 'Summary' ? <Loader2 className="animate-spin" /> : <Sparkles />}
          Summarize page or selection
        </Button>
      </section>

      <section
        aria-label="Selection tools"
        className="rounded-2xl border bg-card p-3.5 shadow-soft"
      >
        <h2 className="text-sm font-semibold">Selected text</h2>
        <div className="mt-2.5 grid grid-cols-3 gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => doSelectionAction('explain')}
            disabled={busy !== null}
          >
            <MessageCircleQuestion /> Explain
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => doSelectionAction('simplify')}
            disabled={busy !== null}
          >
            <WandSparkles /> Simplify
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => doSelectionAction('translate')}
            disabled={busy !== null}
          >
            <Languages /> Translate
          </Button>
        </div>
        <label className="mt-2.5 flex items-center justify-between gap-3 text-xs font-medium">
          Translate to
          <Select
            className="w-36"
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
          >
            <option value="en">English</option>
            <option value="es">Spanish</option>
            <option value="fr">French</option>
            <option value="de">German</option>
            <option value="pt">Portuguese</option>
            <option value="hi">Hindi</option>
            <option value="bn">Bangla</option>
            <option value="ar">Arabic</option>
            <option value="zh">Chinese</option>
            <option value="ja">Japanese</option>
          </Select>
        </label>
      </section>

      <section
        aria-label="Ask about this page"
        className="rounded-2xl border bg-card p-3.5 shadow-soft"
      >
        <h2 className="text-sm font-semibold">Ask about this page</h2>
        <form
          className="mt-2.5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            doAsk();
          }}
        >
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. What are the key points?"
            aria-label="Question about the current page"
          />
          <Button
            size="icon"
            type="submit"
            aria-label="Ask"
            disabled={busy !== null || !question.trim()}
          >
            <Send />
          </Button>
        </form>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SUGGESTIONS.map((s) => (
            <button
              key={s}
              type="button"
              className="cursor-pointer rounded-full border bg-muted px-2.5 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              onClick={() => setQuestion(s)}
            >
              {s}
            </button>
          ))}
        </div>
      </section>

      {(busy || result) && (
        <section
          ref={resultRef}
          tabIndex={-1}
          aria-label="AI result"
          aria-live="polite"
          className="rounded-2xl border border-primary/30 bg-accent/40 p-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">{resultTitle}</h2>
            {result && (
              <Badge variant={result.engine === 'chrome-ai' ? 'success' : 'outline'}>
                {result.engine === 'chrome-ai' ? 'Gemini Nano' : 'Offline'}
              </Badge>
            )}
          </div>
          {busy ? (
            <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" /> Working…
            </p>
          ) : (
            <>
              <p className="mt-2 whitespace-pre-wrap text-[13px] leading-relaxed">{result?.text}</p>
              {result?.note && (
                <p className="mt-2 text-[11px] text-muted-foreground">{result.note}</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
