import { useEffect, useRef, useCallback } from 'react';
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  List,
  ListOrdered,
  Heading1,
  Heading2,
  Heading3,
  Link2,
  Image as ImageIcon,
  Quote,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Undo,
  Redo,
  Eraser,
  Code,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
}

interface ToolButton {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  command: string;
  arg?: string;
  prompt?: 'url' | 'image';
}

const TOOLBAR: (ToolButton | 'divider')[] = [
  { icon: Undo, title: 'Undo', command: 'undo' },
  { icon: Redo, title: 'Redo', command: 'redo' },
  'divider',
  { icon: Heading1, title: 'Heading 1', command: 'formatBlock', arg: 'H1' },
  { icon: Heading2, title: 'Heading 2', command: 'formatBlock', arg: 'H2' },
  { icon: Heading3, title: 'Heading 3', command: 'formatBlock', arg: 'H3' },
  { icon: Quote, title: 'Quote', command: 'formatBlock', arg: 'BLOCKQUOTE' },
  'divider',
  { icon: Bold, title: 'Bold', command: 'bold' },
  { icon: Italic, title: 'Italic', command: 'italic' },
  { icon: Underline, title: 'Underline', command: 'underline' },
  { icon: Strikethrough, title: 'Strikethrough', command: 'strikeThrough' },
  'divider',
  { icon: List, title: 'Bullet list', command: 'insertUnorderedList' },
  { icon: ListOrdered, title: 'Numbered list', command: 'insertOrderedList' },
  'divider',
  { icon: AlignLeft, title: 'Align left', command: 'justifyLeft' },
  { icon: AlignCenter, title: 'Align center', command: 'justifyCenter' },
  { icon: AlignRight, title: 'Align right', command: 'justifyRight' },
  'divider',
  { icon: Link2, title: 'Insert link', command: 'createLink', prompt: 'url' },
  { icon: ImageIcon, title: 'Insert image', command: 'insertImage', prompt: 'image' },
  { icon: Eraser, title: 'Clear formatting', command: 'removeFormat' },
];

/**
 * Lightweight WYSIWYG editor built on contentEditable. Emits HTML on change.
 * Content is sanitized again on the server before storage/publishing.
 */
export function RichTextEditor({ value, onChange, placeholder, className }: RichTextEditorProps) {
  const ref = useRef<HTMLDivElement>(null);

  // Sync external value into the editor only when it differs (avoids caret jumps).
  useEffect(() => {
    const el = ref.current;
    if (el && el.innerHTML !== value) {
      el.innerHTML = value || '';
    }
  }, [value]);

  const emit = useCallback(() => {
    if (ref.current) onChange(ref.current.innerHTML);
  }, [onChange]);

  const exec = useCallback(
    (btn: ToolButton) => {
      ref.current?.focus();
      let arg: string | undefined = btn.arg;
      if (btn.prompt === 'url') {
        const url = window.prompt('Enter URL (https://...)');
        if (!url) return;
        arg = url;
      } else if (btn.prompt === 'image') {
        const url = window.prompt('Enter image URL (https://...)');
        if (!url) return;
        arg = url;
      }
      // eslint-disable-next-line deprecation/deprecation
      document.execCommand(btn.command, false, arg);
      emit();
    },
    [emit]
  );

  return (
    <div className={cn('rounded-md border bg-background', className)}>
      <div className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 p-1.5">
        {TOOLBAR.map((item, i) =>
          item === 'divider' ? (
            <span key={`d${i}`} className="mx-1 h-5 w-px bg-border" />
          ) : (
            <button
              key={item.title}
              type="button"
              title={item.title}
              onClick={() => exec(item)}
              className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <item.icon className="h-4 w-4" />
            </button>
          )
        )}
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        onInput={emit}
        onBlur={emit}
        data-placeholder={placeholder || 'Start writing…'}
        className="prose prose-sm dark:prose-invert max-w-none min-h-[260px] px-4 py-3 text-sm focus:outline-none [&:empty::before]:text-muted-foreground [&:empty::before]:content-[attr(data-placeholder)]"
      />
    </div>
  );
}

export default RichTextEditor;
