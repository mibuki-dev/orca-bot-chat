import {useEffect, useRef} from 'react';

const activeDrafts = new Set<object>();

export function hasActiveDraft(): boolean {
  return activeDrafts.size > 0;
}

export function useDraftPresence(active: boolean): void {
  const tokenRef = useRef<object | null>(null);
  if (!tokenRef.current) tokenRef.current = {};
  const token = tokenRef.current;
  useEffect(() => {
    if (active) activeDrafts.add(token);
    else activeDrafts.delete(token);
    return () => {
      activeDrafts.delete(token);
    };
  }, [active, token]);
}
