import {useCallback, useEffect, useLayoutEffect, useRef, type RefObject, type UIEvent} from 'react';

const SCROLL_SAVE_DELAY_MS = 120;

export function useScrollSaver(write: (px: number) => void) {
  const writeRef = useRef(write);
  writeRef.current = write;
  const timerRef = useRef<number | null>(null);
  const pendingRef = useRef<number | null>(null);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const pending = pendingRef.current;
    pendingRef.current = null;
    if (pending !== null) writeRef.current(pending);
  }, []);

  const cancel = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    pendingRef.current = null;
  }, []);

  const schedule = useCallback(
    (px: number) => {
      pendingRef.current = Math.max(0, Math.round(px));
      if (timerRef.current !== null) return;
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        flush();
      }, SCROLL_SAVE_DELAY_MS);
    },
    [flush],
  );

  useEffect(() => {
    const flushOnHide = () => flush();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flushOnHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushOnHide);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [flush]);

  return {schedule, flush, cancel};
}

export function usePersistedScroll<T extends HTMLElement>(
  ref: RefObject<T | null>,
  options: {
    ready: boolean;
    read: () => number | null;
    write: (px: number) => void;
  },
): (event: UIEvent<T>) => void {
  const readRef = useRef(options.read);
  readRef.current = options.read;
  const writeRef = useRef(options.write);
  writeRef.current = options.write;
  const restoredRef = useRef(false);
  const {schedule} = useScrollSaver((px) => writeRef.current(px));

  useLayoutEffect(() => {
    if (!options.ready || restoredRef.current) return;
    const element = ref.current;
    if (!element) return;
    const saved = readRef.current();
    if (saved !== null) element.scrollTop = saved;
    restoredRef.current = true;
  }, [options.ready, ref]);

  return useCallback(
    (event: UIEvent<T>) => {
      if (!options.ready) return;
      schedule(event.currentTarget.scrollTop);
    },
    [options.ready, schedule],
  );
}
