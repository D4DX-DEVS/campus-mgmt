import { useState, type ReactNode } from 'react';
import {
  ChevronLeft,
  Download,
  Eraser,
  Redo2,
  Undo2,
  MousePointerClick,
  Save,
  FileClock,
  FilePlus2,
  Trash2,
  Check,
  Clock,
  FolderClock,
  Loader2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { EditorApi } from './useEditor';
import type { MakerProjectApi } from './useMakerProject';
import type { MakerProjectSummary } from '@/hooks/useMakerProjects';

export interface EditorPanel {
  id: string;
  label: string;
  icon: LucideIcon;
  content: ReactNode;
}

function relTime(iso: string): string {
  const d = new Date(iso).getTime();
  const s = Math.max(1, Math.round((Date.now() - d) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.round(h / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

/** Recent-projects grid shown as a built-in rail panel. */
function ProjectsPanel({ project }: { project: MakerProjectApi }) {
  const { projects, projectsLoading, currentId } = project;
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={project.startNew}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-brand/40 bg-brand/[0.03] px-3 py-2.5 text-[13px] font-semibold text-brand transition hover:bg-brand/[0.07]"
      >
        <FilePlus2 className="h-4 w-4" />
        New blank project
      </button>

      {projectsLoading ? (
        <div className="flex items-center justify-center py-10 text-ink/40">
          <Loader2 className="h-5 w-5 animate-spin" />
        </div>
      ) : projects.length === 0 ? (
        <div className="rounded-xl border border-dashed border-black/10 px-4 py-10 text-center">
          <FolderClock className="mx-auto h-8 w-8 text-ink/25" />
          <p className="mt-2 text-sm font-medium text-ink/60">No projects yet</p>
          <p className="mt-1 text-xs text-ink/40">Save or draft your work to see it here — ready to re-open and edit anytime.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {projects.map((p: MakerProjectSummary) => {
            const active = p._id === currentId;
            return (
              <li
                key={p._id}
                className={`group flex gap-3 rounded-xl border p-2 transition ${
                  active ? 'border-brand bg-brand/[0.05] ring-1 ring-brand/20' : 'border-black/[0.07] bg-white hover:border-brand/30 hover:shadow-sm'
                }`}
              >
                <button
                  type="button"
                  onClick={() => project.open(p._id)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <span className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-black/[0.07] bg-[#f3f4f6]">
                    {p.thumbnail ? (
                      <img src={p.thumbnail} alt="" className="h-full w-full object-contain" />
                    ) : (
                      <FileClock className="h-5 w-5 text-ink/30" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-ink">{p.name}</span>
                    <span className="mt-1 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                          p.status === 'draft' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {p.status === 'draft' ? 'Draft' : 'Saved'}
                      </span>
                      <span className="flex items-center gap-0.5 text-[10px] text-ink/40">
                        <Clock className="h-2.5 w-2.5" />
                        {relTime(p.updatedAt)}
                      </span>
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => project.remove(p._id)}
                  className="grid h-7 w-7 shrink-0 place-items-center self-center rounded-lg text-ink/30 opacity-0 transition hover:bg-red-50 hover:text-red-500 group-hover:opacity-100"
                  title="Delete project"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Canva-style studio chrome: slim icon rail on the left, a collapsible panel
 * drawer, a top action bar (project name, save / draft, undo / redo, download)
 * and the canvas workspace filling the rest. When a `project` is supplied it
 * also gets a built-in "Projects" rail panel for re-opening past work.
 */
export function EditorShell({
  title,
  panels,
  editor,
  project,
  onDownload,
  downloadLabel = 'Download PNG',
  busy,
  headerExtra,
  children,
}: {
  title: string;
  panels: EditorPanel[];
  editor: EditorApi;
  project?: MakerProjectApi;
  onDownload: () => void;
  downloadLabel?: string;
  busy?: boolean;
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  const allPanels: EditorPanel[] = project
    ? [{ id: '__projects', label: 'Projects', icon: FolderClock, content: <ProjectsPanel project={project} /> }, ...panels]
    : panels;

  const [activePanel, setActivePanel] = useState<string | null>(panels[0]?.id ?? null);
  const panel = allPanels.find((p) => p.id === activePanel);

  const historyBtn =
    'grid h-8 w-8 place-items-center text-ink/60 transition hover:bg-black/[0.05] hover:text-ink disabled:pointer-events-none disabled:opacity-25';

  return (
    <div className="flex h-[calc(100vh-3.5rem)] min-h-[420px] flex-col overflow-hidden bg-white font-inter">
      {/* top bar */}
      <header className="relative z-30 flex h-14 shrink-0 items-center gap-3 border-b border-black/[0.07] bg-white/95 px-4 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <h1 className="shrink-0 truncate font-display text-lg text-brand">{title}</h1>

        {project ? (
          <div className="flex min-w-0 items-center gap-2">
            <span className="hidden h-5 w-px bg-black/10 sm:block" />
            <input
              value={project.name}
              onChange={(e) => project.setName(e.target.value)}
              placeholder={project.suggestedName}
              aria-label="Project name"
              className="min-w-0 max-w-[220px] rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-medium text-ink outline-none transition hover:bg-black/[0.03] focus:border-black/10 focus:bg-white focus:ring-2 focus:ring-brand/15"
            />
            {project.currentStatus && (
              <span
                className={`hidden shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${
                  project.currentStatus === 'draft' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {project.currentStatus === 'draft' ? 'Draft' : 'Saved'}
              </span>
            )}
            {project.justSaved && (
              <span className="hidden shrink-0 items-center gap-1 text-[11px] font-medium text-emerald-600 lg:inline-flex">
                <Check className="h-3 w-3" /> Saved
              </span>
            )}
          </div>
        ) : (
          <span className="hidden items-center gap-1.5 rounded-full bg-black/[0.04] px-3 py-1.5 text-[11px] text-ink/50 xl:flex">
            <MousePointerClick className="h-3.5 w-3.5 text-brand/70" />
            Click anything on the canvas — drag to move, double-click text to type
          </span>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2.5">
          {headerExtra}

          {/* history group */}
          <div className="flex items-center overflow-hidden rounded-lg border border-black/10 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.05)]">
            <button type="button" onClick={editor.undo} disabled={!editor.canUndo} className={historyBtn} title="Undo (Ctrl+Z)">
              <Undo2 className="h-4 w-4" />
            </button>
            <span className="h-5 w-px bg-black/[0.07]" />
            <button type="button" onClick={editor.redo} disabled={!editor.canRedo} className={historyBtn} title="Redo (Ctrl+Shift+Z)">
              <Redo2 className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={editor.resetAll}
            disabled={!editor.hasOverrides}
            className="hidden h-8 items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 text-xs font-medium text-ink/65 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition hover:bg-black/[0.03] hover:text-ink disabled:pointer-events-none disabled:opacity-25 2xl:flex"
            title="Remove every on-canvas tweak for this design"
          >
            <Eraser className="h-3.5 w-3.5" />
            Reset layout
          </button>

          {project && (
            <>
              <button
                type="button"
                onClick={() => project.save('draft')}
                disabled={project.saving}
                className="flex h-8 items-center gap-1.5 rounded-lg border border-black/10 bg-white px-3 text-xs font-semibold text-ink/70 shadow-[0_1px_2px_rgba(16,24,40,0.05)] transition hover:bg-black/[0.03] hover:text-ink disabled:opacity-50"
                title="Save as an editable draft"
              >
                <FileClock className="h-3.5 w-3.5" />
                Draft
              </button>
              <button
                type="button"
                onClick={() => project.save('saved')}
                disabled={project.saving}
                className="flex h-8 items-center gap-1.5 rounded-lg bg-ink px-3.5 text-xs font-semibold text-white shadow-[0_1px_2px_rgba(16,24,40,0.15)] transition hover:bg-ink/90 disabled:opacity-60"
                title="Save this project"
              >
                {project.saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                Save
              </button>
            </>
          )}

          <button
            type="button"
            onClick={onDownload}
            disabled={busy}
            className="flex h-9 items-center gap-2 rounded-full bg-brand px-5 text-[13px] font-semibold text-white shadow-[0_2px_8px_rgba(0,0,0,0.18)] transition hover:bg-brand-700 hover:shadow-[0_3px_12px_rgba(0,0,0,0.22)] active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60"
          >
            <Download className="h-4 w-4" />
            {busy ? 'Generating…' : downloadLabel}
          </button>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        {/* icon rail */}
        <nav className="z-20 flex w-[76px] shrink-0 flex-col items-stretch gap-1.5 overflow-y-auto border-r border-black/[0.07] bg-white px-2 py-3">
          {allPanels.map((p) => {
            const active = p.id === activePanel;
            const Icon = p.icon;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActivePanel(active ? null : p.id)}
                aria-pressed={active}
                className={`group relative flex flex-col items-center gap-1.5 rounded-xl px-1 py-3 transition-all ${
                  active ? 'bg-brand/[0.09] text-brand' : 'text-ink/55 hover:bg-black/[0.04] hover:text-ink'
                }`}
              >
                {active && <span className="absolute left-0 top-1/2 h-7 w-[3px] -translate-y-1/2 rounded-r-full bg-brand" />}
                <span
                  className={`grid h-8 w-8 place-items-center rounded-lg transition ${
                    active ? 'bg-brand text-white shadow-[0_2px_6px_rgba(0,0,0,0.2)]' : 'bg-transparent group-hover:scale-105'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                </span>
                <span className="text-[10px] font-semibold leading-none">{p.label}</span>
              </button>
            );
          })}
        </nav>

        {/* panel drawer */}
        {panel && (
          <aside className="absolute inset-y-0 left-[76px] z-10 flex w-[min(340px,calc(100vw-76px))] shrink-0 flex-col border-r border-black/[0.07] bg-[#f6f7f9] shadow-xl lg:static lg:shadow-none">
            <div className="flex h-12 shrink-0 items-center justify-between border-b border-black/[0.05] bg-white/60 px-4 backdrop-blur">
              <span className="text-sm font-semibold text-ink">{panel.label}</span>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                className="grid h-7 w-7 place-items-center rounded-lg text-ink/45 transition hover:bg-black/[0.05] hover:text-ink"
                title="Collapse panel"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 [scrollbar-width:thin]">{panel.content}</div>
          </aside>
        )}

        {/* canvas workspace */}
        <main className="relative min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
