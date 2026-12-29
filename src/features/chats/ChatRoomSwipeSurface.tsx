import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {useReducedMotion} from 'motion/react';
import {isSwipeExcluded} from '../../components/patterns/swipeExclusion';

const EDGE_ZONE_PX = 28;
const SWIPE_LOCK_PX = 10;
const HORIZONTAL_LOCK_RATIO = 1.15;
const SWIPE_DIRECTION_RATIO = 1.25;
const BACK_MIN_PX = 52;
const TAB_MIN_PX = 48;
const BACK_DRAG_SCALE = 0.78;
const BACK_MAX_DRAG_PX = 220;
const TAB_DRAG_SCALE = 0.65;
const TAB_MAX_DRAG_PX = 140;
const BOUNCE_DRAG_SCALE = 0.22;
const BOUNCE_MAX_DRAG_PX = 40;
const SLIDE_OUT_MS = 190;
const SLIDE_IN_MS = 220;
const SLIDE_SETTLE_MS = 220;
const SLIDE_EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const CLICK_SUPPRESS_MS = 220;

type SwipeMode =
  | {kind: 'back'}
  | {kind: 'tab'; dir: 1 | -1}
  | {kind: 'bounce'};

type SwipeAvailability = {
  hasMultipleTabs: boolean;
  hasPrevTab: boolean;
  hasNextTab: boolean;
};

type GestureTrack = {
  source: 'surface' | 'frame';
  id: number | 'touch' | string;
  startX: number;
  startY: number;
  axis: 'pending' | 'horizontal' | 'vertical';
  frame?: HTMLIFrameElement;
  baseScreenX?: number;
  baseScreenY?: number;
};

type SlideSpec = {
  phase: 'idle' | 'out' | 'prep' | 'in';
  dir: 1 | -1;
  distance: number;
};

const IDLE_SLIDE: SlideSpec = {phase: 'idle', dir: 1, distance: 360};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function classifySwipe(startX: number, dx: number, availability: SwipeAvailability): SwipeMode {
  if (dx > 0) {
    if (startX <= EDGE_ZONE_PX || !availability.hasMultipleTabs) return {kind: 'back'};
    if (availability.hasPrevTab) return {kind: 'tab', dir: -1};
    return {kind: 'bounce'};
  }
  if (availability.hasMultipleTabs) {
    if (availability.hasNextTab) return {kind: 'tab', dir: 1};
    return {kind: 'bounce'};
  }
  return {kind: 'bounce'};
}

function dragOffsetFor(mode: SwipeMode, dx: number): number {
  if (mode.kind === 'back') return clamp(dx * BACK_DRAG_SCALE, 0, BACK_MAX_DRAG_PX);
  if (mode.kind === 'tab') return clamp(dx * TAB_DRAG_SCALE, -TAB_MAX_DRAG_PX, TAB_MAX_DRAG_PX);
  return clamp(dx * BOUNCE_DRAG_SCALE, -BOUNCE_MAX_DRAG_PX, BOUNCE_MAX_DRAG_PX);
}

function findFrameByVisualId(root: HTMLElement | null, visualId: string): HTMLIFrameElement | null {
  if (!root) return null;
  for (const frame of root.querySelectorAll<HTMLIFrameElement>('iframe')) {
    const src = frame.getAttribute('src');
    if (!src) continue;
    try {
      if (new URL(src, window.location.href).searchParams.get('id') === visualId) return frame;
    } catch {}
  }
  return null;
}

type ChatRoomSwipeSurfaceProps = SwipeAvailability & {
  testId?: string;
  onClose: (dir: 1 | -1) => void;
  onSwitchTab: (dir: 1 | -1) => void;
  children: ReactNode;
};

export function ChatRoomSwipeSurface({
  hasMultipleTabs,
  hasPrevTab,
  hasNextTab,
  testId,
  onClose,
  onSwitchTab,
  children,
}: ChatRoomSwipeSurfaceProps) {
  const prefersReducedMotion = useReducedMotion();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const slideRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<GestureTrack | null>(null);
  const slideSpecRef = useRef<SlideSpec>(IDLE_SLIDE);
  const suppressClickUntilRef = useRef(0);
  const switchTimerRef = useRef<number | null>(null);
  const propsRef = useRef({hasMultipleTabs, hasPrevTab, hasNextTab, onClose, onSwitchTab});
  propsRef.current = {hasMultipleTabs, hasPrevTab, hasNextTab, onClose, onSwitchTab};
  const prefersReducedMotionRef = useRef(Boolean(prefersReducedMotion));
  prefersReducedMotionRef.current = Boolean(prefersReducedMotion);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [slideSpec, setSlideSpec] = useState<SlideSpec>(IDLE_SLIDE);

  const applySlideSpec = useCallback((next: SlideSpec) => {
    slideSpecRef.current = next;
    setSlideSpec(next);
  }, []);

  const clearSwitchTimer = useCallback(() => {
    if (switchTimerRef.current !== null) {
      window.clearTimeout(switchTimerRef.current);
      switchTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearSwitchTimer, [clearSwitchTimer]);

  useLayoutEffect(() => {
    if (slideSpec.phase !== 'prep') return;
    void slideRef.current?.offsetWidth;
    const timer = window.setTimeout(() => {
      const current = slideSpecRef.current;
      if (current.phase !== 'prep') return;
      applySlideSpec({phase: 'in', dir: current.dir, distance: current.distance});
    }, 30);
    return () => window.clearTimeout(timer);
  }, [applySlideSpec, slideSpec.phase]);

  useEffect(() => {
    if (slideSpec.phase !== 'in') return;
    const timer = window.setTimeout(() => {
      const current = slideSpecRef.current;
      if (current.phase !== 'in') return;
      applySlideSpec({phase: 'idle', dir: current.dir, distance: current.distance});
    }, SLIDE_IN_MS);
    return () => window.clearTimeout(timer);
  }, [applySlideSpec, slideSpec.phase]);

  const startSlideSwitch = useCallback(
    (dir: 1 | -1) => {
      clearSwitchTimer();
      const width = Math.max(80, rootRef.current?.clientWidth || window.innerWidth || 360);
      setDragging(false);
      setDragOffset(0);
      applySlideSpec({phase: 'out', dir, distance: width});
      switchTimerRef.current = window.setTimeout(() => {
        switchTimerRef.current = null;
        propsRef.current.onSwitchTab(dir);
        applySlideSpec({phase: 'prep', dir, distance: width});
      }, SLIDE_OUT_MS);
    },
    [applySlideSpec, clearSwitchTimer],
  );

  const updateTrack = useCallback(
    (
      track: GestureTrack,
      clientX: number,
      clientY: number,
      captureTarget?: HTMLDivElement,
      pointerId?: number,
    ) => {
      if (track.axis === 'vertical') return;
      const dx = clientX - track.startX;
      const dy = clientY - track.startY;
      if (track.axis === 'pending') {
        if (Math.abs(dy) > SWIPE_LOCK_PX && Math.abs(dy) > Math.abs(dx)) {
          track.axis = 'vertical';
          return;
        }
        if (Math.abs(dx) > SWIPE_LOCK_PX && Math.abs(dx) > Math.abs(dy) * HORIZONTAL_LOCK_RATIO) {
          track.axis = 'horizontal';
          setDragging(true);
          if (captureTarget && typeof pointerId === 'number') {
            try {
              captureTarget.setPointerCapture?.(pointerId);
            } catch {}
          }
        } else {
          return;
        }
      }
      if (prefersReducedMotionRef.current) return;
      const {hasMultipleTabs: multiple, hasPrevTab: prev, hasNextTab: next} = propsRef.current;
      const mode = classifySwipe(track.startX, dx, {
        hasMultipleTabs: multiple,
        hasPrevTab: prev,
        hasNextTab: next,
      });
      setDragOffset(dragOffsetFor(mode, dx));
    },
    [],
  );

  const finishTrack = useCallback(
    (endX: number, endY: number) => {
      const track = trackRef.current;
      trackRef.current = null;
      setDragging(false);
      if (!track || track.axis !== 'horizontal') {
        setDragOffset(0);
        return;
      }
      const dx = endX - track.startX;
      const dy = endY - track.startY;
      suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_MS;
      if (Math.abs(dx) <= Math.abs(dy) * SWIPE_DIRECTION_RATIO) {
        setDragOffset(0);
        return;
      }
      const {hasMultipleTabs: multiple, hasPrevTab: prev, hasNextTab: next} = propsRef.current;
      const mode = classifySwipe(track.startX, dx, {
        hasMultipleTabs: multiple,
        hasPrevTab: prev,
        hasNextTab: next,
      });
      const minPx = mode.kind === 'back' ? BACK_MIN_PX : TAB_MIN_PX;
      if (mode.kind === 'bounce' || Math.abs(dx) < minPx) {
        setDragOffset(0);
        return;
      }
      if (mode.kind === 'back') {
        setDragOffset(0);
        propsRef.current.onClose(1);
        return;
      }
      if (prefersReducedMotionRef.current) {
        setDragOffset(0);
        propsRef.current.onSwitchTab(mode.dir);
        return;
      }
      startSlideSwitch(mode.dir);
    },
    [startSlideSwitch],
  );

  const cancelTrack = useCallback(() => {
    trackRef.current = null;
    setDragging(false);
    setDragOffset(0);
  }, []);

  const beginTrack = useCallback(
    (track: GestureTrack) => {
      if (slideSpecRef.current.phase === 'out') return false;
      if (slideSpecRef.current.phase !== 'idle') {
        applySlideSpec({
          phase: 'idle',
          dir: slideSpecRef.current.dir,
          distance: slideSpecRef.current.distance,
        });
      }
      trackRef.current = track;
      setDragging(false);
      setDragOffset(0);
      return true;
    },
    [applySlideSpec],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (isSwipeExcluded(event.target, rootRef.current)) return;
    beginTrack({
      source: 'surface',
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      axis: 'pending',
    });
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track || track.source !== 'surface' || track.id !== event.pointerId) return;
    updateTrack(track, event.clientX, event.clientY, event.currentTarget, event.pointerId);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track || track.source !== 'surface' || track.id !== event.pointerId) return;
    finishTrack(event.clientX, event.clientY);
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (trackRef.current || event.touches.length !== 1) return;
    if (isSwipeExcluded(event.target, rootRef.current)) return;
    const touch = event.touches[0];
    if (!touch) return;
    beginTrack({
      source: 'surface',
      id: 'touch',
      startX: touch.clientX,
      startY: touch.clientY,
      axis: 'pending',
    });
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track || track.source !== 'surface' || track.id !== 'touch') return;
    if (event.touches.length !== 1) return;
    const touch = event.touches[0];
    if (!touch) return;
    updateTrack(track, touch.clientX, touch.clientY);
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    const track = trackRef.current;
    if (!track || track.source !== 'surface' || track.id !== 'touch') return;
    const touch = event.changedTouches[0];
    if (!touch) return;
    finishTrack(touch.clientX, touch.clientY);
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const raw: unknown = event.data;
      if (!raw || typeof raw !== 'object' || !('__orcaVisualPointer' in raw)) return;
      const payload = raw.__orcaVisualPointer;
      if (!payload || typeof payload !== 'object') return;
      if (!('phase' in payload) || typeof payload.phase !== 'string') return;
      const visualId =
        'id' in payload && typeof payload.id === 'string' ? payload.id : '';
      if (!visualId) return;
      const frame = findFrameByVisualId(rootRef.current, visualId);
      if (!frame) return;
      const pointerId =
        'pointerId' in payload && typeof payload.pointerId === 'number'
          ? payload.pointerId
          : 'touch';
      const trackId = `frame:${visualId}:${String(pointerId)}`;
      if (payload.phase === 'down') {
        if (trackRef.current?.source === 'surface') return;
        const localX = 'x' in payload && typeof payload.x === 'number' ? payload.x : 0;
        const localY = 'y' in payload && typeof payload.y === 'number' ? payload.y : 0;
        const screenX = 'sx' in payload && typeof payload.sx === 'number' ? payload.sx : undefined;
        const screenY = 'sy' in payload && typeof payload.sy === 'number' ? payload.sy : undefined;
        const rect = frame.getBoundingClientRect();
        beginTrack({
          source: 'frame',
          id: trackId,
          startX: rect.left + localX,
          startY: rect.top + localY,
          axis: 'pending',
          frame,
          baseScreenX: screenX,
          baseScreenY: screenY,
        });
        return;
      }
      const track = trackRef.current;
      if (!track || track.source !== 'frame' || track.id !== trackId) return;
      if (payload.phase === 'cancel') {
        cancelTrack();
        return;
      }
      const screenX = 'sx' in payload && typeof payload.sx === 'number' ? payload.sx : undefined;
      const screenY = 'sy' in payload && typeof payload.sy === 'number' ? payload.sy : undefined;
      let clientX: number;
      let clientY: number;
      if (
        typeof screenX === 'number' &&
        typeof screenY === 'number' &&
        typeof track.baseScreenX === 'number' &&
        typeof track.baseScreenY === 'number'
      ) {
        clientX = track.startX + (screenX - track.baseScreenX);
        clientY = track.startY + (screenY - track.baseScreenY);
      } else {
        const localX = 'x' in payload && typeof payload.x === 'number' ? payload.x : 0;
        const localY = 'y' in payload && typeof payload.y === 'number' ? payload.y : 0;
        const rect = track.frame?.getBoundingClientRect();
        clientX = (rect?.left ?? 0) + localX;
        clientY = (rect?.top ?? 0) + localY;
      }
      if (payload.phase === 'move') {
        updateTrack(track, clientX, clientY);
        return;
      }
      if (payload.phase === 'up') finishTrack(clientX, clientY);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [beginTrack, cancelTrack, finishTrack, updateTrack]);

  const handleClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (Date.now() < suppressClickUntilRef.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };

  let transform = 'translate3d(0px, 0, 0)';
  let transition = `transform ${SLIDE_SETTLE_MS}ms ${SLIDE_EASE}`;
  if (slideSpec.phase === 'out') {
    transform = `translate3d(${-slideSpec.dir * slideSpec.distance}px, 0, 0)`;
    transition = `transform ${SLIDE_OUT_MS}ms ${SLIDE_EASE}`;
  } else if (slideSpec.phase === 'prep') {
    transform = `translate3d(${slideSpec.dir * slideSpec.distance}px, 0, 0)`;
    transition = 'none';
  } else if (slideSpec.phase === 'in') {
    transform = 'translate3d(0px, 0, 0)';
    transition = `transform ${SLIDE_IN_MS}ms ${SLIDE_EASE}`;
  } else if (dragging) {
    transform = `translate3d(${dragOffset}px, 0, 0)`;
    transition = 'none';
  }
  const slideStyle: CSSProperties = {transform, transition};

  return (
    <div
      ref={rootRef}
      data-testid={testId}
      className="swipe-back-surface chat-room-swipe-surface"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={cancelTrack}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={cancelTrack}
      onClickCapture={handleClickCapture}>
      <div ref={slideRef} className="chat-room-swipe-slide" style={slideStyle}>
        {children}
      </div>
    </div>
  );
}
