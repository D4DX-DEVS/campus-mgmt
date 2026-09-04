import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/contexts/AuthContext';
import { userHasAccess } from '@/utils/accessControl';
import aiService, { CopilotAction, CopilotMessage } from '@/services/aiService';
import {
  Sparkles, Send, Mic, MicOff, Loader2, RotateCcw, ArrowRight,
  Volume2, Square, CircleHelp, AlertCircle,
} from 'lucide-react';

interface CopilotPanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface ChatItem extends CopilotMessage {
  actions?: CopilotAction[];
}

// Survives page navigations (AppLayout remounts per route)
let chatCache: ChatItem[] = [];

const SUGGESTIONS: { text: string; access?: { module?: string; action?: 'create' | 'read' | 'update' | 'delete' } }[] = [
  { text: 'What can you help me with?' },
  { text: "Today's attendance summary", access: { module: 'attendance' } },
  { text: 'Fee collection by month', access: { module: 'reports' } },
  { text: 'How do I mark attendance?' },
  { text: 'Draft an announcement about tomorrow being a holiday', access: { module: 'communication', action: 'create' } },
  { text: 'Find a student by name', access: { module: 'students' } },
];

function stripMarkdown(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#>`~|]/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export const CopilotPanel = ({ open, onOpenChange }: CopilotPanelProps) => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [messages, setMessages] = useState<ChatItem[]>(chatCache);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [listening, setListening] = useState(false);
  const [speakingIdx, setSpeakingIdx] = useState<number | null>(null);
  const recognitionRef = useRef<any>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { chatCache = messages; }, [messages]);

  useEffect(() => {
    if (open && aiEnabled === null) {
      aiService.getStatus().then((r) => setAiEnabled(r.data.enabled)).catch(() => setAiEnabled(false));
    }
    if (open) setTimeout(() => inputRef.current?.focus(), 150);
  }, [open, aiEnabled]);

  // Auto-scroll on new messages
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, loading, open]);

  // Stop voice/speech when panel closes
  useEffect(() => {
    if (!open) {
      recognitionRef.current?.stop?.();
      window.speechSynthesis?.cancel();
      setSpeakingIdx(null);
      setListening(false);
    }
  }, [open]);

  const suggestions = useMemo(
    () => SUGGESTIONS.filter((s) => !s.access || userHasAccess(user, s.access)).slice(0, 5),
    [user]
  );

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    setInput('');
    const next: ChatItem[] = [...messages, { role: 'user', content }];
    setMessages(next);
    setLoading(true);
    try {
      const res = await aiService.copilotChat({
        messages: next.map(({ role, content: c }) => ({ role, content: c })).slice(-12),
        route: location.pathname,
      });
      setMessages([...next, { role: 'assistant', content: res.data.reply, actions: res.data.actions }]);
    } catch (e: any) {
      const msg = e?.response?.data?.message || 'Something went wrong. Please try again.';
      setMessages([...next, { role: 'assistant', content: `Error: ${msg}` }]);
    } finally {
      setLoading(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  };

  // ── Voice input (Web Speech API) ──
  const voiceSupported = typeof window !== 'undefined' &&
    !!((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);

  const toggleVoice = () => {
    if (listening) {
      recognitionRef.current?.stop?.();
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    recognitionRef.current = rec;
    rec.lang = navigator.language || 'en-IN';
    rec.interimResults = true;
    rec.continuous = false;
    let finalText = '';
    rec.onresult = (ev: any) => {
      let interim = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const t = ev.results[i][0].transcript;
        if (ev.results[i].isFinal) finalText += t;
        else interim += t;
      }
      setInput(finalText || interim);
    };
    rec.onend = () => {
      setListening(false);
      if (finalText.trim()) send(finalText.trim());
    };
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  };

  // ── Text-to-speech for replies ──
  const toggleSpeak = (idx: number, text: string) => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (speakingIdx === idx) {
      synth.cancel();
      setSpeakingIdx(null);
      return;
    }
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(stripMarkdown(text));
    utter.lang = navigator.language || 'en-IN';
    utter.onend = () => setSpeakingIdx(null);
    utter.onerror = () => setSpeakingIdx(null);
    setSpeakingIdx(idx);
    synth.speak(utter);
  };

  const reset = () => {
    setMessages([]);
    chatCache = [];
    window.speechSynthesis?.cancel();
    setSpeakingIdx(null);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md p-0 flex flex-col">
        <SheetHeader className="px-4 pt-4 pb-3 border-b">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <SheetTitle className="text-base leading-tight">Copilot</SheetTitle>
                <p className="text-[11px] text-muted-foreground truncate">Ask anything about your school or this app</p>
              </div>
            </div>
            {messages.length > 0 && (
              <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={reset} aria-label="New conversation">
                <RotateCcw className="w-3.5 h-3.5" />
              </Button>
            )}
          </div>
          <SheetDescription className="sr-only">Chat with the CampusWise AI copilot</SheetDescription>
        </SheetHeader>

        {/* Messages */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {messages.length === 0 && (
            <div className="pt-6 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-semibold">Hi {user?.name?.split(' ')[0] || 'there'}!</p>
                <p className="text-xs text-muted-foreground mt-1 px-6">
                  I can answer questions about your school data, guide you through the app, draft messages and open pages for you.
                </p>
              </div>
              <div className="flex flex-col gap-1.5 items-stretch px-2">
                {suggestions.map((s) => (
                  <button
                    key={s.text}
                    onClick={() => send(s.text)}
                    className="text-left text-xs rounded-lg border bg-card px-3 py-2 hover:border-primary/40 hover:text-primary transition-colors"
                  >
                    {s.text}
                  </button>
                ))}
              </div>
              {aiEnabled === false && (
                <p className="text-[11px] text-destructive px-6">
                  AI is not configured on this server — ask your administrator to enable it.
                </p>
              )}
            </div>
          )}

          {messages.map((m, i) => (
            <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              {m.role === 'user' ? (
                <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary text-primary-foreground px-3.5 py-2 text-sm whitespace-pre-wrap">
                  {m.content}
                </div>
              ) : (
                <div className="max-w-[90%] space-y-2">
                  <div className="rounded-2xl rounded-bl-sm border bg-card px-3.5 py-2.5">
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-p:text-[13px] prose-p:leading-relaxed prose-p:my-1 prose-li:text-[13px] prose-li:my-0 prose-ul:my-1 prose-ol:my-1 prose-headings:text-sm prose-headings:my-1.5 prose-table:text-xs prose-strong:font-semibold">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown>
                    </div>
                    <div className="flex justify-end -mb-1 -mr-1.5">
                      <Button
                        variant="ghost" size="icon" className="h-6 w-6 text-muted-foreground"
                        onClick={() => toggleSpeak(i, m.content)}
                        aria-label={speakingIdx === i ? 'Stop reading' : 'Read aloud'}
                      >
                        {speakingIdx === i ? <Square className="w-3 h-3" /> : <Volume2 className="w-3 h-3" />}
                      </Button>
                    </div>
                  </div>
                  {m.actions && m.actions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {m.actions.map((a) => (
                        <Button
                          key={a.path}
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs rounded-full border-primary/40 text-primary hover:bg-primary/5"
                          onClick={() => { onOpenChange(false); navigate(a.path); }}
                        >
                          {a.label}
                          <ArrowRight className="w-3 h-3 ml-1" />
                        </Button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}

          {loading && (
            <div className="flex items-center gap-2 text-muted-foreground text-xs">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Thinking…
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t px-3 py-3 space-y-2">
          <div className="flex items-center gap-1.5">
            {voiceSupported && (
              <Button
                variant={listening ? 'destructive' : 'outline'}
                size="icon"
                className="h-10 w-10 shrink-0 rounded-full"
                onClick={toggleVoice}
                disabled={loading || aiEnabled === false}
                aria-label={listening ? 'Stop listening' : 'Speak your question'}
              >
                {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </Button>
            )}
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder={listening ? 'Listening…' : 'Ask Copilot…'}
              disabled={loading || aiEnabled === false}
              className="h-10 rounded-full"
            />
            <Button
              size="icon"
              className="h-10 w-10 shrink-0 rounded-full"
              onClick={() => send()}
              disabled={loading || !input.trim() || aiEnabled === false}
              aria-label="Send"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </Button>
          </div>
          <button
            onClick={() => { onOpenChange(false); navigate('/help'); }}
            className="w-full flex items-center justify-center gap-1 text-[11px] text-muted-foreground hover:text-foreground transition-colors"
          >
            <CircleHelp className="w-3 h-3" />
            Browse the Help Center instead
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
};
