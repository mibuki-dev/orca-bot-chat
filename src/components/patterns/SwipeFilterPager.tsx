import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type TouchEvent as ReactTouchEvent,
} from 'react';
import {AnimatePresence, motion, useReducedMotion} from 'motion/react';

const SWIPE_MIN_PX = 48;
const SWIPE_DIRECTION_RATIO = 1.25;
const SWIPE_LOCK_PX = 10;
const TAB_SLIDE_EASE = [0.22, 1, 0.36, 1] as const;
const TAB_SLIDE_TRANSITION = {duration: 0.26, ease: TAB_SLIDE_EASE};

type SlideSpec = {
  dir: 1 | -1;
  travelPx: number;
};

const TAB_PANEL_VARIANTS = {
  enter: (spec: SlideSpec) => ({
    x: spec.dir * spec.travelPx,
  }),
  center: {
    x: 0,
  },
  exit: (spec: SlideSpec) => ({
    x: -spec.dir * spec.travelPx,
    transition: TAB_SLIDE_TRANSITION,
  }),
};

type SwipeTrack = {
  id: number | 'touch';
  x: number;
  y: number;
  axis: 'pending' | 'horizontal' | 'vertical';
};

type TabScrollerProps<T extends string> = ComponentPropsWithoutRef<'div'> & {
  tab: T;
  scrollTops: Map<T, number>;
  onScrollTop?: (top: number) => void;
};

function TabScroller<T extends string>({
  tab,
  scrollTops,
  onScrollTop,
  ...props
}: TabScrollerProps<T>) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onScrollTopRef = useRef(onScrollTop);
  onScrollTopRef.current = onScrollTop;
  useLayoutEffect(() => {
    const top = scrollTops.get(tab) ?? 0;
    if (ref.current) ref.current.scrollTop = top;
    onScrollTopRef.current?.(top);
  }, [scrollTops, tab]);
  return (
    <div
      {...props}
      ref={ref}
      onScroll={(event) => {
        const top = event.currentTarget.scrollTop;
        scrollTops.set(tab, top);
        onScrollTop?.(top);
      }}
    />
  );
}

type SwipeFilterPagerProps<T extends string> = {
  activeTab: T;
  tabOrder: readonly T[];
  onSelectTab: (next: T) => void;
  panelId: string;
  testId: string;
  lastSwipeAtRef?: MutableRefObject<number>;
  initialScrollTop?: number;
  onScrollTopChange?: (top: number) => void;
  renderContent: (tab: T, isPreview: boolean) => ReactNode;
};

export function SwipeFilterPager<T extends string>({
  activeTab,
  tabOrder,
  onSelectTab,
  panelId,
  testId,
  lastSwipeAtRef,
  initialScrollTop,
  onScrollTopChange,
  renderContent,
}: SwipeFilterPagerProps<T>) {
  const prefersReducedMotion = useReducedMotion();
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const swipeStartRef = useRef<SwipeTrack | null>(null);
  const prevTabRef = useRef<T>(activeTab);
  const [tabScrollTops] = useState(
    () =>
      new Map<T, number>(
        initialScrollTop !== undefined ? [[activeTab, initialScrollTop]] : [],
      ),
  );
  const [slideSpec, setSlideSpec] = useState<SlideSpec>({dir: 1, travelPx: 360});
  const [dragTrack, setDragTrack] = useState<{tab: T; offsetX: number; active: boolean}>({
    tab: activeTab,
    offsetX: 0,
    active: false,
  });

  if (prevTabRef.current !== activeTab) {
    const curIdx = tabOrder.indexOf(prevTabRef.current);
    const nxtIdx = tabOrder.indexOf(activeTab);
    const dir: 1 | -1 = curIdx !== -1 && nxtIdx !== -1 && nxtIdx < curIdx ? -1 : 1;
    const panelWidth = surfaceRef.current?.clientWidth || 360;
    prevTabRef.current = activeTab;
    if (slideSpec.dir !== dir || slideSpec.travelPx < 80) {
      setSlideSpec({dir, travelPx: panelWidth});
    }
  }

  const commitTab = useCallback(
    (next: T, explicitDir: 1 | -1, releaseOffsetX = 0) => {
      if (releaseOffsetX === 0) {
        setDragTrack({tab: next, offsetX: 0, active: false});
      } else {
        setDragTrack((prev) => ({...prev, active: false}));
      }
      if (next === activeTab) return;
      const panelWidth = surfaceRef.current?.clientWidth || 360;
      const travelPx = Math.max(80, Math.round(panelWidth + explicitDir * releaseOffsetX));
      prevTabRef.current = next;
      setSlideSpec({dir: explicitDir, travelPx});
      onSelectTab(next);
    },
    [activeTab, onSelectTab],
  );

  const updateSwipeDrag = useCallback(
    (clientX: number, clientY: number, captureTarget?: HTMLDivElement, pointerId?: number) => {
      const start = swipeStartRef.current;
      if (!start || start.axis === 'vertical') return;
      const dx = clientX - start.x;
      const dy = clientY - start.y;
      if (start.axis === 'pending') {
        if (Math.abs(dy) > SWIPE_LOCK_PX && Math.abs(dy) > Math.abs(dx)) {
          start.axis = 'vertical';
          return;
        }
        if (Math.abs(dx) > SWIPE_LOCK_PX && Math.abs(dx) > Math.abs(dy) * 1.15) {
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
      const curIdx = tabOrder.indexOf(activeTab);
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const hasNeighbor = curIdx !== -1 && Boolean(tabOrder[curIdx + dir]);
      const raw = hasNeighbor ? dx * 0.65 : dx * 0.22;
      const limit = hasNeighbor ? 140 : 40;
      const clamped = Math.max(-limit, Math.min(limit, Math.round(raw)));
      setDragTrack({tab: activeTab, offsetX: clamped, active: true});
    },
    [activeTab, prefersReducedMotion, tabOrder],
  );

  const cancelSwipeGesture = useCallback(() => {
    swipeStartRef.current = null;
    setDragTrack((prev) => ({...prev, offsetX: 0, active: false}));
  }, []);

  const finishSwipeGesture = useCallback(
    (endX: number, endY: number) => {
      const start = swipeStartRef.current;
      swipeStartRef.current = null;
      if (!start || start.axis === 'vertical') {
        setDragTrack((prev) => ({...prev, offsetX: 0, active: false}));
        return;
      }
      if (start.axis === 'horizontal' && lastSwipeAtRef) {
        lastSwipeAtRef.current = Date.now();
      }
      const dx = endX - start.x;
      const dy = endY - start.y;
      const curIdx = tabOrder.indexOf(activeTab);
      const dir: 1 | -1 = dx < 0 ? 1 : -1;
      const nextTab = curIdx !== -1 ? tabOrder[curIdx + dir] : undefined;
      if (
        Math.abs(dx) < SWIPE_MIN_PX ||
        Math.abs(dx) <= Math.abs(dy) * SWIPE_DIRECTION_RATIO ||
        !nextTab
      ) {
        setDragTrack({tab: activeTab, offsetX: 0, active: false});
        return;
      }
      if (lastSwipeAtRef) lastSwipeAtRef.current = Date.now();
      const releasedX = dragTrack.tab === activeTab ? dragTrack.offsetX : 0;
      commitTab(nextTab, dir, releasedX);
    },
    [activeTab, commitTab, dragTrack.offsetX, dragTrack.tab, lastSwipeAtRef, tabOrder],
  );

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    swipeStartRef.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      axis: 'pending',
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeStartRef.current?.id !== event.pointerId) return;
    updateSwipeDrag(event.clientX, event.clientY, event.currentTarget, event.pointerId);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (swipeStartRef.current?.id !== event.pointerId) return;
    finishSwipeGesture(event.clientX, event.clientY);
  };

  const handleTouchStart = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (swipeStartRef.current || event.touches.length !== 1) return;
    const t = event.touches[0];
    swipeStartRef.current = {id: 'touch', x: t.clientX, y: t.clientY, axis: 'pending'};
  };

  const handleTouchMove = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (swipeStartRef.current?.id !== 'touch' || event.touches.length !== 1) return;
    const t = event.touches[0];
    updateSwipeDrag(t.clientX, t.clientY);
  };

  const handleTouchEnd = (event: ReactTouchEvent<HTMLDivElement>) => {
    if (swipeStartRef.current?.id !== 'touch' || event.changedTouches.length === 0) return;
    const t = event.changedTouches[0];
    finishSwipeGesture(t.clientX, t.clientY);
  };

  const peekSpec = useMemo(() => {
    if (!dragTrack.active || dragTrack.tab !== activeTab || dragTrack.offsetX === 0) {
      return null;
    }
    const curIdx = tabOrder.indexOf(activeTab);
    if (curIdx === -1) return null;
    const dir: 1 | -1 = dragTrack.offsetX < 0 ? 1 : -1;
    const nextFilter = tabOrder[curIdx + dir];
    if (!nextFilter) return null;
    return {dir, filter: nextFilter, offsetX: dragTrack.offsetX};
  }, [activeTab, dragTrack, tabOrder]);

  return (
    <div
      ref={surfaceRef}
      id={panelId}
      role="tabpanel"
      data-testid={testId}
      className="list-swipe-surface"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={cancelSwipeGesture}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={cancelSwipeGesture}>
      {peekSpec && (
        <TabScroller
          key={peekSpec.filter}
          tab={peekSpec.filter}
          scrollTops={tabScrollTops}
          aria-hidden="true"
          className="list-tab-peek"
          style={{
            transform: `translate3d(calc(${peekSpec.dir * 100}% + ${peekSpec.offsetX}px), 0, 0)`,
          }}>
          {renderContent(peekSpec.filter, true)}
        </TabScroller>
      )}
      <AnimatePresence initial={false} custom={slideSpec}>
        <motion.div
          key={activeTab}
          custom={slideSpec}
          variants={TAB_PANEL_VARIANTS}
          initial="enter"
          animate="center"
          exit="exit"
          transition={TAB_SLIDE_TRANSITION}
          className="list-tab-slide">
          <TabScroller
            tab={activeTab}
            scrollTops={tabScrollTops}
            onScrollTop={onScrollTopChange}
            className="list-tab-panel"
            style={
              dragTrack.tab === activeTab && dragTrack.active
                ? {
                    transform: `translate3d(${dragTrack.offsetX}px, 0, 0)`,
                    transition: 'none',
                  }
                : dragTrack.tab === activeTab
                  ? {
                      transform: 'translate3d(0px, 0, 0)',
                      transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                    }
                  : undefined
            }>
            {renderContent(activeTab, false)}
          </TabScroller>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
