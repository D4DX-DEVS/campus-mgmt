import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { CopilotPanel } from './CopilotPanel';

export const CopilotButton = () => {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-6 right-6 z-50 h-12 rounded-full bg-primary text-primary-foreground shadow-lg hover:shadow-xl hover:scale-105 transition-all flex items-center justify-center gap-2 px-4"
        aria-label="Ask Copilot"
      >
        <Sparkles className="w-5 h-5" />
        <span className="hidden sm:inline text-sm font-medium pr-0.5">Ask Copilot</span>
      </button>
      <CopilotPanel open={open} onOpenChange={setOpen} />
    </>
  );
};
