import { useCallback, useEffect, useRef, useState } from 'react';
import { pingPreviewBase } from '@/lib/previewAvailability';

export type PreviewStatus = 'checking' | 'available' | 'unavailable';

/**
 * Tracks whether the public-website server behind `base` is reachable.
 * While unavailable it re-pings every 15s so the preview self-heals once
 * the web dev server is started. `retry()` forces an immediate re-check.
 */
export function usePreviewAvailability(base: string | null): { status: PreviewStatus; retry: () => void } {
  const [status, setStatus] = useState<PreviewStatus>('checking');
  const [nonce, setNonce] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    if (!base) {
      setStatus('checking');
      return;
    }
    let cancelled = false;
    setStatus('checking');
    const check = async () => {
      const ok = await pingPreviewBase(base);
      if (cancelled) return;
      setStatus(ok ? 'available' : 'unavailable');
      if (!ok) timer.current = setTimeout(check, 15000);
    };
    check();
    return () => {
      cancelled = true;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [base, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  return { status, retry };
}
