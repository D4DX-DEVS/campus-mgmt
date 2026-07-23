import { useCallback, useMemo, useRef, useState } from 'react';
import type { EditableDef, ElementOverride, OverrideMap } from './editorTypes';

export interface EditorApi {
  /** Elements registered by the maker for the current design. */
  elements: EditableDef[];
  byId: (id: string) => EditableDef | undefined;
  /** Overrides for the current design template. */
  overrides: OverrideMap;
  get: (id: string) => ElementOverride;
  /** Live patch (no history entry) — used mid-drag. */
  patch: (id: string, patch: Partial<ElementOverride>) => void;
  /** Snapshot current state before a gesture so commit() can diff it. */
  begin: () => void;
  /** Push the begin() snapshot to the undo stack. */
  commit: () => void;
  /** Discard the begin() snapshot (gesture ended without a change). */
  cancel: () => void;
  /** patch + begin/commit in one step (single-shot changes). */
  apply: (id: string, patch: Partial<ElementOverride>) => void;
  resetElement: (id: string) => void;
  resetAll: () => void;
  hasOverrides: boolean;
  /** Full per-design override map, for persisting a project. */
  serialize: () => Record<string, OverrideMap>;
  /** Replace all overrides (restoring a saved project) and clear history. */
  hydrate: (map: Record<string, OverrideMap>) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  selectedId: string | null;
  select: (id: string | null) => void;
  /** Id of the element currently in inline text-edit mode. */
  editingId: string | null;
  setEditingId: (id: string | null) => void;
}

/**
 * Editing state for one maker. Overrides are keyed per design template, so
 * switching templates never leaks positions between unrelated layouts, and
 * flipping back restores the user's tweaks.
 */
export function useEditor(designKey: string, elements: EditableDef[]): EditorApi {
  const [byDesign, setByDesign] = useState<Record<string, OverrideMap>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [past, setPast] = useState<OverrideMap[]>([]);
  const [future, setFuture] = useState<OverrideMap[]>([]);
  const snapshot = useRef<OverrideMap | null>(null);
  const designRef = useRef(designKey);

  // Design switch: keep that design's overrides but drop cross-design history.
  if (designRef.current !== designKey) {
    designRef.current = designKey;
    if (past.length) setPast([]);
    if (future.length) setFuture([]);
    if (selectedId) setSelectedId(null);
    if (editingId) setEditingId(null);
  }

  const overrides = byDesign[designKey] ?? {};

  const setOverrides = useCallback(
    (next: OverrideMap) => setByDesign((prev) => ({ ...prev, [designRef.current]: next })),
    []
  );

  const get = useCallback((id: string) => overrides[id] ?? {}, [overrides]);

  const patch = useCallback(
    (id: string, p: Partial<ElementOverride>) => {
      setByDesign((prev) => {
        const cur = prev[designRef.current] ?? {};
        return { ...prev, [designRef.current]: { ...cur, [id]: { ...cur[id], ...p } } };
      });
    },
    []
  );

  const begin = useCallback(() => {
    snapshot.current = byDesign[designRef.current] ?? {};
  }, [byDesign]);

  const commit = useCallback(() => {
    if (!snapshot.current) return;
    const before = snapshot.current;
    snapshot.current = null;
    setPast((p) => [...p.slice(-49), before]);
    setFuture([]);
  }, []);

  const cancel = useCallback(() => {
    snapshot.current = null;
  }, []);

  const apply = useCallback(
    (id: string, p: Partial<ElementOverride>) => {
      setPast((prev) => [...prev.slice(-49), byDesign[designRef.current] ?? {}]);
      setFuture([]);
      patch(id, p);
    },
    [byDesign, patch]
  );

  const resetElement = useCallback(
    (id: string) => {
      setPast((prev) => [...prev.slice(-49), byDesign[designRef.current] ?? {}]);
      setFuture([]);
      const next = { ...(byDesign[designRef.current] ?? {}) };
      delete next[id];
      setOverrides(next);
    },
    [byDesign, setOverrides]
  );

  const resetAll = useCallback(() => {
    setPast((prev) => [...prev.slice(-49), byDesign[designRef.current] ?? {}]);
    setFuture([]);
    setOverrides({});
  }, [byDesign, setOverrides]);

  const undo = useCallback(() => {
    setPast((p) => {
      if (!p.length) return p;
      const prev = p[p.length - 1];
      setFuture((f) => [byDesign[designRef.current] ?? {}, ...f]);
      setOverrides(prev);
      return p.slice(0, -1);
    });
  }, [byDesign, setOverrides]);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (!f.length) return f;
      const next = f[0];
      setPast((p) => [...p, byDesign[designRef.current] ?? {}]);
      setOverrides(next);
      return f.slice(1);
    });
  }, [byDesign, setOverrides]);

  const byId = useCallback((id: string) => elements.find((e) => e.id === id), [elements]);

  const serialize = useCallback(() => byDesign, [byDesign]);

  const hydrate = useCallback((map: Record<string, OverrideMap>) => {
    setPast([]);
    setFuture([]);
    setSelectedId(null);
    setEditingId(null);
    setByDesign(map && typeof map === 'object' ? map : {});
  }, []);

  return useMemo(
    () => ({
      elements,
      byId,
      overrides,
      get,
      patch,
      begin,
      commit,
      cancel,
      apply,
      resetElement,
      resetAll,
      hasOverrides: Object.keys(overrides).length > 0,
      serialize,
      hydrate,
      undo,
      redo,
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      selectedId,
      select: setSelectedId,
      editingId,
      setEditingId,
    }),
    [elements, byId, overrides, get, patch, begin, commit, cancel, apply, resetElement, resetAll, serialize, hydrate, undo, redo, past.length, future.length, selectedId, editingId]
  );
}
