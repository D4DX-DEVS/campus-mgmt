import { useState, useCallback } from 'react';

/**
 * Standard multi-select state for list/table pages. Tracks selected row keys
 * and provides toggle / select-all / clear helpers so every listing gets the
 * same bulk-selection behaviour (mirrors the built-in DataTable `selection`).
 */
export function useRowSelection<T>(getKey: (row: T) => string) {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  const isSelected = useCallback(
    (row: T) => selectedKeys.includes(getKey(row)),
    [selectedKeys, getKey]
  );

  const toggle = useCallback(
    (row: T) => {
      const key = getKey(row);
      setSelectedKeys((prev) =>
        prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
      );
    },
    [getKey]
  );

  const toggleAll = useCallback(
    (rows: T[]) => {
      const keys = rows.map(getKey);
      setSelectedKeys((prev) => {
        const allSelected = keys.length > 0 && keys.every((k) => prev.includes(k));
        return allSelected
          ? prev.filter((k) => !keys.includes(k))
          : Array.from(new Set([...prev, ...keys]));
      });
    },
    [getKey]
  );

  const allSelected = useCallback(
    (rows: T[]) => rows.length > 0 && rows.every((r) => selectedKeys.includes(getKey(r))),
    [selectedKeys, getKey]
  );

  const clear = useCallback(() => setSelectedKeys([]), []);

  return { selectedKeys, isSelected, toggle, toggleAll, allSelected, clear, count: selectedKeys.length };
}
