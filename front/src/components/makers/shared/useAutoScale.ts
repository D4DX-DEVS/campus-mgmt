import { useEffect, useRef, useState } from 'react';

/**
 * Scale a fixed-pixel artwork canvas to fit its container. Extracted from the
 * ResizeObserver boilerplate previously copy-pasted into every maker.
 */
export function useAutoScale(width: number, height: number) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const s = Math.min(w / width, 1);
      setScale(s);
      el.style.height = `${height * s}px`;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, height]);

  return { containerRef, scale };
}
