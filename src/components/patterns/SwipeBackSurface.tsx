import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {useReducedMotion} from 'motion/react';
import {isSwipeExcluded} from './swipeExclusion';

const SWIPE_LOCK_PX = 10;
const SWIPE_MIN_PX = 52;
const SWIPE_DIRECTION_RATIO = 1.25;
const MAX_DRAG_OFFSET_PX = 220;

type SwipeTrack = {
  id: number | 'touch';
  x: number;
  y: number;
  axis: 'pending' | 'horizontal' | 'vertical';
};

type DragPhase =
  | {phase: 'idle'}
  | {phase: 'dragging'; offsetX: number}
  | {phase: 'settling'};

type SwipeBackSurfaceProps = {
  onBack: (dir: 1 | -1) => void;
  testId?: string;
  children: ReactNode;
};

export function SwipeBackSurface({onBack, testId, children}: SwipeBackSurfaceProps) {
  const prefersReducedMotion = useReducedMotion();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const swipeRef = useRef<SwipeTrack | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const [drag, setDrag] = useState<DragPhase>({phase: 'idle'});

  useEffect(() => {
    if (drag.phase !== 'settling') return;
    const timer = window.setTimeout(() => {
      setDrag({phase: 'idle'});
    }, 210);
    return () => window.clearTimeout(timer);
  }, [drag.phase]);

  const springBackToOrigin = useCallback(() => {
    setDrag((prev) => (prev.phase === 'dragging' ? {phase: 'settling'} : prev));
  }, []);

  const updateDrag = useCallback(
    (
      clientX: number,
      clientY: number,
      captureTarget?: HTMLDivElement,
      pointerId?: number,
    ) => {
      const start = swipeRef.current;
      if (!start || start.axis === 'vertical') return;
      const dx = clientX - start.x;
      const dy = clientY - start.y;
      if (start.axis === 'pending') {
        if (Math.abs(dy) > SWIPE_LOCK_PX && Math.abs(dy) > Math.abs(dx)) {
          start.axis = 'vertical';
          return;
        }
        if (Math.abs(dx) > SWIPE_LOCK_PX && Math.abs(dx) > Math.abs(dy) * 1.18) {
          start.axis = 'horizontal';
          if (captureTarget && typeof pointerId === 'number') {
            try {
              captureTarget.setPointerCapture?.(pointerId);
            } catch {}
          }
        } else {
          return;
        }
      }
      if (prefersReducedMotion) return;
      const clamped = Math.max(
        -MAX_DRAG_OFFSET_PX,
        Math.min(MAX_DRAG_OFFSET_PX, Math.round(dx * 0.78)),
      );
      setDrag({phase: 'dragging', offsetX: clamped});
    },
    [prefersReducedMotion],
  );

  const cancelGesture = useCallback(() => {
    swipeRef.current = null;
    springBackToOrigin();
  }, [springBackToOrigin]);

  const finishGesture = useCallback(
    (endX: number, endY: number) => {
      const start = swipeRef.current;
      swipeRef.current = null;
      if (!start || start.axis !== 'horizontal') {
        springBackToOrigin();
        return;
      }
      suppressClickUntilRef.current = Date.now() + 220;
      const dx = endX - start.x;
      const dy = endY - start.y;
      if (
        Math.abs(dx) >= SWIPE_MIN_PX &&
        Math.abs(dx) > Math.abs(dy) * SWIPE_DIRECTION_RATIO
      ) {
        const dir: 1 | -1 = dx < 0 ? -1 : 1;
        setDrag({phase: 'idle'});
        onBack(dir);
        return;
      }
      springBackToOrigin();
    },
    [onBack, springBackToOrigin],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isSwipeExcluded(event.target, surfaceRef.current)) return;
    swipeRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      axis: 'pending',
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeRef.current?.id !== event.pointerId) return;
    updateDrag(event.clientX, event.clientY, event.currentTarget, event.pointerId);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeRef.current?.id !== event.pointerId) return;
    finishGesture(event.clientX, event.clientY);
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (swipeRef.current || event.touches.length !== 1) return;
    if (isSwipeExcluded(event.target, surfaceRef.current)) return;
    const touch = event.touches[0];
    if (!touch) return;
    swipeRef.current = {id: 'touch', x: touch.clientX, y: touch.clientY, axis: 'pending'};
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (swipeRef.current?.id !== 'touch' || event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (!touch) return;
    updateDrag(touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (swipeRef.current?.id !== 'touch' || event.changedTouches.length === 0) return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    finishGesture(touch.clientX, touch.clientY);
  };

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  return (
    <div
      ref={surfaceRef}
      data-testid={testId}
      className="swipe-back-surface"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={cancelGesture}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={cancelGesture}
      onClickCapture={handleClickCapture}
      style={
        drag.phase === 'dragging'
          ? {
              transform: `translate3d(${drag.offsetX}px, 0, 0)`,
              transition: 'none',
            }
          : drag.phase === 'settling'
            ? {
                transform: 'translate3d(0px, 0, 0)',
                transition: 'transform 0.2s cubic-bezier(0.22, 1, 0.36, 1)',
              }
            : undefined
      }>
      {children}
    </div>
  );
}
