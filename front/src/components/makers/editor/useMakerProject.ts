import { useCallback, useRef, useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import {
  useMakerProjects,
  useSaveMakerProject,
  useDeleteMakerProject,
  fetchMakerProject,
  type MakerProjectStatus,
  type MakerProjectSummary,
} from '@/hooks/useMakerProjects';
import type { MakerKind } from '@/hooks/useMakerThemes';

/** Serialized project state — an opaque per-maker snapshot blob. */
export type ProjectState = Record<string, unknown>;

export interface MakerProjectApi {
  projects: MakerProjectSummary[];
  projectsLoading: boolean;
  /** The open project's id, or null for an unsaved new document. */
  currentId: string | null;
  currentStatus: MakerProjectStatus | null;
  /** Editable project name (defaults to the maker's suggestion). */
  name: string;
  setName: (n: string) => void;
  suggestedName: string;
  saving: boolean;
  /** Flips true briefly after a successful save (for a "Saved ✓" flash). */
  justSaved: boolean;
  /** Create/update the current project with the given status. */
  save: (status: MakerProjectStatus) => Promise<void>;
  /** Re-open a saved project into the editor. */
  open: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  /** Detach from the current project (keeps canvas; next save creates new). */
  startNew: () => void;
}

/**
 * Ties a maker's serialize/restore callbacks to the maker-projects backend so
 * every Design Studio tool gets Save / Save-as-draft + a recent-projects
 * library with re-open & delete. `getSnapshot` returns the full editable state;
 * `applySnapshot` restores it; `deriveName` suggests a title; the optional
 * `captureThumbnail` yields a small preview for the grid.
 */
export function useMakerProject(
  maker: MakerKind,
  opts: {
    getSnapshot: () => ProjectState;
    applySnapshot: (state: ProjectState) => void;
    deriveName: () => string;
    captureThumbnail?: () => Promise<string | undefined>;
  }
): MakerProjectApi {
  const { toast } = useToast();
  const { data: projects = [], isLoading: projectsLoading } = useMakerProjects(maker);
  const saveMutation = useSaveMakerProject(maker);
  const deleteMutation = useDeleteMakerProject(maker);

  const [currentId, setCurrentId] = useState<string | null>(null);
  const [currentStatus, setCurrentStatus] = useState<MakerProjectStatus | null>(null);
  const [name, setNameRaw] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestedName = opts.deriveName() || 'Untitled';

  const setName = useCallback((n: string) => {
    setNameTouched(true);
    setNameRaw(n);
  }, []);

  const save = useCallback(
    async (status: MakerProjectStatus) => {
      const finalName = (nameTouched && name.trim()) || suggestedName;
      let thumbnail: string | undefined;
      if (opts.captureThumbnail) {
        try {
          thumbnail = await opts.captureThumbnail();
        } catch {
          thumbnail = undefined;
        }
      }
      try {
        const doc = await saveMutation.mutateAsync({
          id: currentId ?? undefined,
          name: finalName,
          status,
          state: opts.getSnapshot(),
          thumbnail,
        });
        setCurrentId(doc._id);
        setCurrentStatus(doc.status);
        setNameRaw(doc.name);
        setNameTouched(true);
        setJustSaved(true);
        if (flashTimer.current) clearTimeout(flashTimer.current);
        flashTimer.current = setTimeout(() => setJustSaved(false), 2000);
        toast({
          title: status === 'draft' ? 'Draft saved' : 'Project saved',
          description: `“${doc.name}” is in your recent projects.`,
        });
      } catch (err: any) {
        toast({
          title: 'Could not save',
          description: err?.response?.data?.message || err?.message || 'Please try again.',
          variant: 'destructive',
        });
      }
    },
    [currentId, name, nameTouched, suggestedName, opts, saveMutation, toast]
  );

  const open = useCallback(
    async (id: string) => {
      try {
        const doc = await fetchMakerProject(id);
        opts.applySnapshot(doc.state ?? {});
        setCurrentId(doc._id);
        setCurrentStatus(doc.status);
        setNameRaw(doc.name);
        setNameTouched(true);
        toast({ title: 'Project opened', description: `Editing “${doc.name}”.` });
      } catch (err: any) {
        toast({
          title: 'Could not open project',
          description: err?.response?.data?.message || err?.message || 'Please try again.',
          variant: 'destructive',
        });
      }
    },
    [opts, toast]
  );

  const remove = useCallback(
    async (id: string) => {
      try {
        await deleteMutation.mutateAsync(id);
        if (id === currentId) {
          setCurrentId(null);
          setCurrentStatus(null);
        }
        toast({ title: 'Project deleted' });
      } catch (err: any) {
        toast({
          title: 'Could not delete',
          description: err?.response?.data?.message || err?.message || 'Please try again.',
          variant: 'destructive',
        });
      }
    },
    [deleteMutation, currentId, toast]
  );

  const startNew = useCallback(() => {
    setCurrentId(null);
    setCurrentStatus(null);
    setNameRaw('');
    setNameTouched(false);
  }, []);

  return {
    projects,
    projectsLoading,
    currentId,
    currentStatus,
    name: nameTouched ? name : suggestedName,
    setName,
    suggestedName,
    saving: saveMutation.isPending,
    justSaved,
    save,
    open,
    remove,
    startNew,
  };
}
