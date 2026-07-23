import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  Eye,
  EyeOff,
  Minus,
  Pencil,
  Plus,
  Maximize,
  RotateCcw,
  ImageUp,
  RotateCw,
} from 'lucide-react';
import { FONT_CATALOG } from '@/lib/fontCatalog';
import type { ResolvedMakerTheme } from '@/lib/makerTheme';
import { overridesToCss, type EditableDef, type ThemeColorKey } from './editorTypes';
import type { EditorApi } from './useEditor';

/* ------------------------------ helpers -------------------------------- */

type Rect = { left: number; top: number; width: number; height: number };

const rectsEqual = (a: Rect | null, b: Rect | null) =>
  !!a && !!b &&
  Math.abs(a.left - b.left) < 0.5 &&
  Math.abs(a.top - b.top) < 0.5 &&
  Math.abs(a.width - b.width) < 0.5 &&
  Math.abs(a.height - b.height) < 0.5;

function rgbToHex(rgb: string): string {
  const m = /rgba?\((\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(rgb);
  if (!m) return '#000000';
  return (
    '#' + [m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('')
  );
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(String(fr.result));
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const isFormTarget = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
};

/* ----------------------------- component ------------------------------- */

export interface EditorCanvasProps {
  width: number;
  height: number;
  /** Design template stylesheet (same string previously fed to MakerCanvas). */
  css: string;
  themeVars?: Record<string, string>;
  editor: EditorApi;
  /** Resolved theme — powers the canvas-level colour controls. */
  theme: ResolvedMakerTheme;
  /** Design's default paper colour (shown when theme.bg unset). */
  bgDefault?: string;
  /** Write a theme colour (canvas toolbar / area colour picking). */
  onThemeColor?: (key: ThemeColorKey, value: string) => void;
  children: ReactNode;
}

/**
 * Canva-style workspace: the artwork sits centered on a neutral board; click
 * any tagged element to select it, drag to move, use the corner handles to
 * resize, the top handle to rotate, double-click text to edit it in place.
 * The floating toolbar exposes colour / size / font / visibility for the
 * selection; clicking the artwork background exposes the theme colours.
 */
export const EditorCanvas = forwardRef<HTMLDivElement, EditorCanvasProps>(function EditorCanvas(
  { width, height, css, themeVars, editor, theme, bgDefault, onThemeColor, children },
  exportRef
) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null); // unscaled artwork wrapper
  const [fitZoom, setFitZoom] = useState(0.6);
  const [manualZoom, setManualZoom] = useState<number | null>(null);
  const zoom = manualZoom ?? fitZoom;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;

  const [rect, setRect] = useState<Rect | null>(null);
  const [elColor, setElColor] = useState('#000000');
  const [gesture, setGesture] = useState<null | 'move' | 'resize' | 'rotate'>(null);

  const { selectedId, editingId } = editor;
  const selectedDef = selectedId ? editor.byId(selectedId) : undefined;

  /* ---------- fit-to-view ---------- */
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const z = Math.min((el.clientWidth - 72) / width, (el.clientHeight - 72) / height);
      setFitZoom(clamp(z, 0.08, 1.25));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  /* ---------- selection rect tracking ---------- */
  const queryEl = useCallback(
    (id: string) => {
      const root = innerRef.current;
      return root?.querySelector<HTMLElement>(`[data-edit="${CSS.escape(id)}"]`) ?? null;
    },
    []
  );

  useEffect(() => {
    if (!selectedId) {
      setRect(null);
      return;
    }
    let raf = 0;
    const tick = () => {
      const el = queryEl(selectedId);
      const rootBox = rootRef.current?.getBoundingClientRect();
      if (!el || !rootBox) {
        setRect((r) => (r === null ? r : null));
      } else {
        const b = el.getBoundingClientRect();
        const next: Rect = {
          left: b.left - rootBox.left,
          top: b.top - rootBox.top,
          width: b.width,
          height: b.height,
        };
        setRect((r) => (rectsEqual(r, next) ? r : next));
        const c = rgbToHex(getComputedStyle(el).color);
        setElColor((prev) => (prev === c ? prev : c));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [selectedId, queryEl]);

  /* ---------- gestures ---------- */

  const dragState = useRef<{ id: string; x0: number; y0: number; dx: number; dy: number } | null>(null);

  const startMove = useCallback(
    (id: string, e: React.PointerEvent) => {
      const def = editor.byId(id);
      if (!def || def.locked || def.kind === 'canvas') return;
      editor.begin();
      const o = editor.get(id);
      dragState.current = { id, x0: e.clientX, y0: e.clientY, dx: o.dx ?? 0, dy: o.dy ?? 0 };
      setGesture('move');
      let moved = false;
      const onMove = (ev: PointerEvent) => {
        const s = dragState.current;
        if (!s) return;
        if (Math.abs(ev.clientX - s.x0) + Math.abs(ev.clientY - s.y0) > 2) moved = true;
        if (!moved) return;
        const z = zoomRef.current;
        editor.patch(s.id, {
          dx: s.dx + (ev.clientX - s.x0) / z,
          dy: s.dy + (ev.clientY - s.y0) / z,
        });
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        dragState.current = null;
        setGesture(null);
        if (moved) editor.commit();
        else editor.cancel();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [editor]
  );

  const startResize = useCallback(
    (e: React.PointerEvent) => {
      if (!selectedId) return;
      e.stopPropagation();
      e.preventDefault();
      const el = queryEl(selectedId);
      if (!el) return;
      const b = el.getBoundingClientRect();
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      const d0 = Math.max(8, Math.hypot(e.clientX - cx, e.clientY - cy));
      const base = editor.get(selectedId).scale ?? 1;
      editor.begin();
      setGesture('resize');
      let moved = false;
      const onMove = (ev: PointerEvent) => {
        moved = true;
        const d = Math.hypot(ev.clientX - cx, ev.clientY - cy);
        editor.patch(selectedId, { scale: clamp(base * (d / d0), 0.2, 5) });
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setGesture(null);
        if (moved) editor.commit();
        else editor.cancel();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [selectedId, editor, queryEl]
  );

  const startRotate = useCallback(
    (e: React.PointerEvent) => {
      if (!selectedId) return;
      e.stopPropagation();
      e.preventDefault();
      const el = queryEl(selectedId);
      if (!el) return;
      const b = el.getBoundingClientRect();
      const cx = b.left + b.width / 2;
      const cy = b.top + b.height / 2;
      const a0 = Math.atan2(e.clientY - cy, e.clientX - cx);
      const base = editor.get(selectedId).rotate ?? 0;
      editor.begin();
      setGesture('rotate');
      let moved = false;
      const onMove = (ev: PointerEvent) => {
        moved = true;
        const a = Math.atan2(ev.clientY - cy, ev.clientX - cx);
        let deg = base + ((a - a0) * 180) / Math.PI;
        const snap = Math.round(deg / 45) * 45;
        if (Math.abs(deg - snap) < 4) deg = snap;
        editor.patch(selectedId, { rotate: ((deg % 360) + 360) % 360 });
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setGesture(null);
        if (moved) editor.commit();
        else editor.cancel();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    },
    [selectedId, editor, queryEl]
  );

  /* ---------- inline text editing ---------- */

  const startTextEdit = useCallback(
    (def: EditableDef) => {
      if (!def.text) return;
      const el = queryEl(def.id);
      if (!el) return;
      editor.select(def.id);
      editor.setEditingId(def.id);
      const initial = el.innerText;
      const binding = def.text;
      let done = false;

      const finish = (save: boolean) => {
        if (done) return;
        done = true;
        el.removeAttribute('contenteditable');
        el.removeEventListener('blur', onBlur);
        el.removeEventListener('keydown', onKey);
        editor.setEditingId(null);
        if (save) {
          const raw = el.innerText.replace(/ /g, ' ');
          const text = binding.multiline ? raw.replace(/\n+$/g, '') : raw.replace(/\s+/g, ' ').trim();
          if (el.innerText !== initial) binding.set(text);
        } else {
          el.innerText = initial;
        }
      };
      const onBlur = () => finish(true);
      const onKey = (ev: KeyboardEvent) => {
        ev.stopPropagation();
        if (ev.key === 'Escape') {
          ev.preventDefault();
          finish(false);
          el.blur();
        } else if (ev.key === 'Enter' && !binding.multiline) {
          ev.preventDefault();
          el.blur();
        }
      };

      try {
        el.setAttribute('contenteditable', 'plaintext-only');
        if (!el.isContentEditable) el.setAttribute('contenteditable', 'true');
      } catch {
        el.setAttribute('contenteditable', 'true');
      }
      el.addEventListener('blur', onBlur);
      el.addEventListener('keydown', onKey);
      el.focus();
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    },
    [editor, queryEl]
  );

  /* ---------- click delegation on the artwork ---------- */

  const onBoardPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      if (editingId) return; // let the contenteditable node handle it
      const hit = (e.target as HTMLElement).closest?.('[data-edit]') as HTMLElement | null;
      if (!hit || !innerRef.current?.contains(hit)) {
        editor.select(null);
        return;
      }
      const id = hit.getAttribute('data-edit')!;
      const def = editor.byId(id);
      if (!def) {
        editor.select(null);
        return;
      }
      editor.select(id);
      startMove(id, e);
    },
    [editor, editingId, startMove]
  );

  const onBoardDoubleClick = useCallback(
    (e: React.MouseEvent) => {
      const hit = (e.target as HTMLElement).closest?.('[data-edit]') as HTMLElement | null;
      if (!hit) return;
      const def = editor.byId(hit.getAttribute('data-edit')!);
      if (def?.text) startTextEdit(def);
    },
    [editor, startTextEdit]
  );

  /* ---------- keyboard ---------- */

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isFormTarget(e.target)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.shiftKey ? editor.redo() : editor.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        editor.redo();
        return;
      }
      if (!selectedId) return;
      const def = editor.byId(selectedId);
      if (e.key === 'Escape') {
        editor.select(null);
        return;
      }
      if (!def || def.kind === 'canvas' || def.locked) return;
      const step = e.shiftKey ? 10 : 1;
      const o = editor.get(selectedId);
      switch (e.key) {
        case 'ArrowLeft':
          e.preventDefault();
          editor.apply(selectedId, { dx: (o.dx ?? 0) - step });
          break;
        case 'ArrowRight':
          e.preventDefault();
          editor.apply(selectedId, { dx: (o.dx ?? 0) + step });
          break;
        case 'ArrowUp':
          e.preventDefault();
          editor.apply(selectedId, { dy: (o.dy ?? 0) - step });
          break;
        case 'ArrowDown':
          e.preventDefault();
          editor.apply(selectedId, { dy: (o.dy ?? 0) + step });
          break;
        case 'Delete':
        case 'Backspace':
          e.preventDefault();
          editor.apply(selectedId, { hidden: true });
          editor.select(null);
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [editor, selectedId]);

  /* ---------- ctrl+wheel zoom ---------- */
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setManualZoom((prev) => clamp((prev ?? zoomRef.current) * (e.deltaY > 0 ? 0.9 : 1.1), 0.1, 3));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const overrideCss = useMemo(() => overridesToCss(editor.overrides), [editor.overrides]);

  const hiddenEls = editor.elements.filter((d) => editor.get(d.id).hidden);

  const selectionColor = '#7c5cff';
  const handleCls =
    'pointer-events-auto absolute h-3 w-3 rounded-full border-2 bg-white shadow-[0_1px_4px_rgba(0,0,0,0.35)]';

  const showBox = rect && selectedId && !editingId && selectedDef?.kind !== 'canvas';
  const showCanvasBox = rect && selectedId && selectedDef?.kind === 'canvas';

  return (
    <div
      ref={rootRef}
      className={`mk-workspace relative h-full w-full overflow-hidden bg-[#eceef2] bg-[radial-gradient(circle,#d3d7e0_1px,transparent_1px)] [background-size:22px_22px] ${gesture ? 'select-none' : ''}`}
      style={gesture === 'move' ? { cursor: 'grabbing' } : undefined}
    >
      <style dangerouslySetInnerHTML={{ __html: css }} />
      <style dangerouslySetInnerHTML={{ __html: overrideCss }} />
      <style
        dangerouslySetInnerHTML={{
          __html: `
body:not(.mk-exporting) .mk-workspace [data-edit]:not([data-edit="canvas"]):hover { outline: 1.5px dashed rgba(124,92,255,.6); outline-offset: 2px; cursor: move; }
body:not(.mk-exporting) .mk-workspace [data-edit][contenteditable] { outline: 2px solid ${selectionColor}; outline-offset: 2px; cursor: text; }
.mk-workspace [data-edit] { -webkit-user-select: none; user-select: none; }
.mk-workspace [data-edit][contenteditable] { -webkit-user-select: text; user-select: text; }
`,
        }}
      />

      {/* scrollable board */}
      <div ref={scrollRef} className="absolute inset-0 overflow-auto">
        <div
          className="grid min-h-full min-w-full place-items-center p-9"
          onPointerDown={onBoardPointerDown}
          onDoubleClick={onBoardDoubleClick}
        >
          <div
            className="relative shrink-0 shadow-[0_10px_40px_rgba(15,20,40,0.18)]"
            style={{ width: width * zoom, height: height * zoom }}
          >
            <div
              style={{
                width,
                height,
                transform: `scale(${zoom})`,
                transformOrigin: 'top left',
              }}
            >
              <div ref={innerRef} className="h-full w-full">
                <div ref={exportRef} style={themeVars as CSSProperties}>
                  {children}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* selection box + handles (screen-space, tracks the element every frame) */}
      {showBox && (
        <div
          className="pointer-events-none absolute z-30"
          style={{ left: rect.left, top: rect.top, width: rect.width, height: rect.height }}
        >
          <div
            className="pointer-events-auto absolute inset-0"
            style={{ border: `2px solid ${selectionColor}`, cursor: 'move' }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              startMove(selectedId!, e);
            }}
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (selectedDef?.text) startTextEdit(selectedDef);
            }}
          />
          {!selectedDef?.locked && (
            <>
              <div className={handleCls} style={{ left: -7, top: -7, borderColor: selectionColor, cursor: 'nwse-resize' }} onPointerDown={startResize} />
              <div className={handleCls} style={{ right: -7, top: -7, borderColor: selectionColor, cursor: 'nesw-resize' }} onPointerDown={startResize} />
              <div className={handleCls} style={{ left: -7, bottom: -7, borderColor: selectionColor, cursor: 'nesw-resize' }} onPointerDown={startResize} />
              <div className={handleCls} style={{ right: -7, bottom: -7, borderColor: selectionColor, cursor: 'nwse-resize' }} onPointerDown={startResize} />
              <div
                className="pointer-events-auto absolute left-1/2 -top-8 flex h-6 w-6 -translate-x-1/2 cursor-grab items-center justify-center rounded-full border bg-white shadow"
                style={{ borderColor: selectionColor, color: selectionColor }}
                onPointerDown={startRotate}
                title="Rotate"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </div>
            </>
          )}
        </div>
      )}
      {showCanvasBox && (
        <div
          className="pointer-events-none absolute z-30"
          style={{
            left: rect.left,
            top: rect.top,
            width: rect.width,
            height: rect.height,
            border: `2px solid ${selectionColor}`,
          }}
        />
      )}

      {/* floating context toolbar */}
      {selectedDef && !editingId && (
        <SelectionToolbar
          def={selectedDef}
          editor={editor}
          elColor={elColor}
          theme={theme}
          bgDefault={bgDefault}
          onThemeColor={onThemeColor}
          onEditText={() => startTextEdit(selectedDef)}
        />
      )}

      {/* restore chips for hidden elements */}
      {hiddenEls.length > 0 && (
        <div className="absolute bottom-3 left-3 z-40 flex max-w-[70%] flex-wrap gap-1.5">
          {hiddenEls.map((d) => (
            <button
              key={d.id}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => editor.apply(d.id, { hidden: false })}
              className="flex items-center gap-1.5 rounded-full border border-black/10 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-ink/70 shadow-sm transition hover:text-ink"
              title={`Show ${d.label} again`}
            >
              <EyeOff className="h-3 w-3" />
              {d.label}
            </button>
          ))}
        </div>
      )}

      {/* zoom controls */}
      <div className="absolute bottom-4 right-4 z-40 flex items-center gap-1 rounded-full border border-black/[0.08] bg-white/95 px-1.5 py-1 shadow-[0_4px_16px_rgba(16,24,40,0.12)] backdrop-blur">
        <button
          type="button"
          className="grid h-7 w-7 place-items-center rounded-full text-ink/70 transition hover:bg-black/5"
          onClick={() => setManualZoom(clamp(zoom * 0.8, 0.1, 3))}
          title="Zoom out"
        >
          <Minus className="h-4 w-4" />
        </button>
        <span className="w-11 text-center text-xs font-semibold tabular-nums text-ink/80">
          {Math.round(zoom * 100)}%
        </span>
        <button
          type="button"
          className="grid h-7 w-7 place-items-center rounded-full text-ink/70 transition hover:bg-black/5"
          onClick={() => setManualZoom(clamp(zoom * 1.25, 0.1, 3))}
          title="Zoom in"
        >
          <Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          className={`grid h-7 w-7 place-items-center rounded-full transition hover:bg-black/5 ${manualZoom === null ? 'text-brand' : 'text-ink/70'}`}
          onClick={() => setManualZoom(null)}
          title="Fit to screen"
        >
          <Maximize className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
});

/* --------------------------- floating toolbar --------------------------- */

function ToolbarColor({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5" title={`${label} colour`}>
      <span
        className="h-6 w-6 rounded-full border border-black/15 shadow-inner"
        style={{ background: value }}
      />
      <input
        type="color"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sr-only"
      />
      <span className="text-[11px] font-medium text-ink/60">{label}</span>
    </label>
  );
}

function SelectionToolbar({
  def,
  editor,
  elColor,
  theme,
  bgDefault,
  onThemeColor,
  onEditText,
}: {
  def: EditableDef;
  editor: EditorApi;
  elColor: string;
  theme: ResolvedMakerTheme;
  bgDefault?: string;
  onThemeColor?: (key: ThemeColorKey, value: string) => void;
  onEditText: () => void;
}) {
  const o = editor.get(def.id);
  const isCanvas = def.kind === 'canvas';
  const fontValue = FONT_CATALOG.find((f) => f.family === o.fontFamily)?.id ?? '';

  const replaceImage = async (file: File) => {
    if (!def.image) return;
    def.image.set(await fileToDataUrl(file));
  };

  return (
    <div
      className="absolute left-1/2 top-3 z-40 flex max-w-[calc(100%-24px)] -translate-x-1/2 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-black/[0.08] bg-white/95 px-3.5 py-2 shadow-[0_6px_24px_rgba(16,24,40,0.14)] backdrop-blur"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span className="rounded-md bg-black/[0.04] px-2 py-1 text-xs font-semibold text-ink">{def.label}</span>
      <span className="h-5 w-px bg-black/10" />

      {isCanvas && onThemeColor ? (
        <>
          <ToolbarColor label="Primary" value={theme.brand} onChange={(v) => onThemeColor('brand', v)} />
          <ToolbarColor label="Accent" value={theme.accent} onChange={(v) => onThemeColor('accent', v)} />
          <ToolbarColor label="Text" value={theme.ink} onChange={(v) => onThemeColor('ink', v)} />
          <ToolbarColor
            label="Paper"
            value={theme.bg ?? bgDefault ?? '#ffffff'}
            onChange={(v) => onThemeColor('bg', v)}
          />
        </>
      ) : (
        <>
          {(def.kind === 'text' || def.kind === 'block') && (
            <ToolbarColor
              label="Colour"
              value={o.color ?? elColor}
              onChange={(v) => editor.apply(def.id, { color: v })}
            />
          )}

          {def.kind === 'text' && (
            <>
              <div className="flex items-center gap-0.5" title="Text size">
                <button
                  type="button"
                  className="grid h-7 w-7 place-items-center rounded-md text-ink/70 transition hover:bg-black/5"
                  onClick={() =>
                    editor.apply(def.id, { scale: clamp((o.scale ?? 1) - 0.1, 0.2, 5) })
                  }
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-10 text-center text-xs font-semibold tabular-nums text-ink/80">
                  {Math.round((o.scale ?? 1) * 100)}%
                </span>
                <button
                  type="button"
                  className="grid h-7 w-7 place-items-center rounded-md text-ink/70 transition hover:bg-black/5"
                  onClick={() =>
                    editor.apply(def.id, { scale: clamp((o.scale ?? 1) + 0.1, 0.2, 5) })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <select
                value={fontValue}
                onChange={(e) => {
                  const f = FONT_CATALOG.find((x) => x.id === e.target.value);
                  editor.apply(def.id, { fontFamily: f?.family });
                }}
                className="h-7 max-w-[130px] rounded-md border border-black/15 bg-white px-1.5 text-xs text-ink/80 outline-none focus:border-brand"
                title="Font"
              >
                <option value="">Default font</option>
                {FONT_CATALOG.map((f) => (
                  <option key={f.id} value={f.id} style={{ fontFamily: f.family }}>
                    {f.name}
                  </option>
                ))}
              </select>
              {def.text && (
                <button
                  type="button"
                  className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ink/70 transition hover:bg-black/5"
                  onClick={onEditText}
                  title="Edit text (or double-click it on the canvas)"
                >
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
              )}
            </>
          )}

          {def.kind === 'image' && def.image && (
            <label
              className="flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-ink/70 transition hover:bg-black/5"
              title="Replace image"
            >
              <ImageUp className="h-3.5 w-3.5" /> Replace
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) replaceImage(f);
                }}
              />
            </label>
          )}

          <span className="h-5 w-px bg-black/10" />
          <button
            type="button"
            className="grid h-7 w-7 place-items-center rounded-md text-ink/70 transition hover:bg-black/5"
            onClick={() => {
              editor.apply(def.id, { hidden: !o.hidden });
              if (!o.hidden) editor.select(null);
            }}
            title={o.hidden ? 'Show' : 'Hide'}
          >
            {o.hidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>
          <button
            type="button"
            className="grid h-7 w-7 place-items-center rounded-md text-ink/70 transition hover:bg-black/5"
            onClick={() => editor.resetElement(def.id)}
            title="Reset this element"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        </>
      )}
    </div>
  );
}
