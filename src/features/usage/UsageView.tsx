import {useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {Switch} from '@astryxdesign/core/Switch';
import {AnimatedIcon} from '../../components/icons/AnimatedIcon';
import {RefreshCWIcon} from '../../components/icons/animated/refresh-cw';
import {SettingsIcon} from '../../components/icons/animated/settings';
import {
  formatShortDate,
  localizeNoteLabel,
  localizePlanLabel,
  localizeWindowLabel,
  useI18n,
  withLocaleParam,
} from '../../i18n';
import {ConnectGuide} from '../connect/ConnectGuide';
import type {BoardCommands} from '../keyboard/boardCommands';
import {usePersistedScroll} from '../shared/useScrollMemory';
import {storageKey} from '../shared/storage';
import {readUsageScroll, writeUsageScroll} from '../shared/viewState';

export type ProviderWindow = {
  id: string;
  label: string;
  usedPercent: number | null;
  resetsAt: number | null;
  windowMinutes?: number | null;
  localCostUsd?: number | null;
};

export type ProviderUsageItem = {
  id: string;
  name: string;
  source?: 'orca' | 'external';
  hostName?: string;
  configured: boolean;
  error: 'login' | 'unavailable' | null;
  plan: string | null;
  note?: string;
  windows: ProviderWindow[];
  creditsRemainingUsd: number | null;
  creditsLimitUsd: number | null;
  todayUsd?: number;
  yesterdayUsd?: number;
  recentDaily?: Array<{date: string; usd: number}>;
  updatedAt?: number | null;
  pending?: boolean;
  memoryOnly?: boolean;
};

export type DailySpendDay = {
  date: string;
  totalUsd: number;
  byProvider: Record<string, number>;
};

export type DailyUsageSummary = {
  todayUsd: number;
  yesterdayUsd: number;
  total28dUsd: number;
  days: DailySpendDay[];
};

type UsageViewProps = {
  isActive: boolean;
  boardCommandsRef?: MutableRefObject<BoardCommands | null>;
  onOpenSettings: () => void;
};

const DISPLAY_MODE_KEY = storageKey('usage-mode');
const USAGE_CACHE_KEY = storageKey('usage-cache:v2');
const EXCLUDED_PROVIDERS_KEY = storageKey('usage-excluded-providers:v1');
const STALE_AGE_MS = 10 * 60_000;
const FAST_POLL_MS = 2_500;
const IDLE_POLL_MS = 30_000;
const MANUAL_INDICATOR_MS = 3_000;

type UsageCacheSnapshot = {
  providers: ProviderUsageItem[];
  dailyUsage: DailyUsageSummary | null;
};

function readUsageCache(): UsageCacheSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(USAGE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UsageCacheSnapshot>;
    if (!Array.isArray(parsed.providers)) return null;
    return {
      providers: parsed.providers.filter((p) => p && p.memoryOnly !== true),
      dailyUsage: parsed.dailyUsage ?? null,
    };
  } catch {
    return null;
  }
}

function writeUsageCache(snapshot: UsageCacheSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const memoryOnlyNames = new Set(
      snapshot.providers.filter((p) => p && p.memoryOnly === true).map((p) => p.name),
    );
    const dailyUsage =
      snapshot.dailyUsage &&
      memoryOnlyNames.size > 0 &&
      snapshot.dailyUsage.days.some((day) =>
        Object.keys(day.byProvider).some((name) => memoryOnlyNames.has(name)),
      )
        ? null
        : snapshot.dailyUsage;
    window.localStorage.setItem(
      USAGE_CACHE_KEY,
      JSON.stringify({
        providers: snapshot.providers.filter((p) => p && p.memoryOnly !== true),
        dailyUsage,
      }),
    );
  } catch {}
}

function readExcludedProviders(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(EXCLUDED_PROVIDERS_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((name): name is string => typeof name === 'string'));
  } catch {
    return new Set();
  }
}

function writeExcludedProviders(names: ReadonlySet<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(EXCLUDED_PROVIDERS_KEY, JSON.stringify([...names].sort()));
  } catch {}
}

function mergeProviders(
  previous: ProviderUsageItem[],
  next: ProviderUsageItem[],
): ProviderUsageItem[] {
  if (previous.length === 0) return next;
  const nextById = new Map(next.map((item) => [item.id, item]));
  const merged: ProviderUsageItem[] = [];
  for (const old of previous) {
    const updated = nextById.get(old.id);
    if (!updated) continue;
    nextById.delete(old.id);
    const oldAt = old.updatedAt ?? null;
    const newAt = updated.updatedAt ?? null;
    if (oldAt !== null && (newAt === null || newAt < oldAt)) {
      merged.push({
        ...updated,
        plan: old.plan ?? updated.plan,
        note: updated.note ?? old.note,
        windows: old.windows,
        creditsRemainingUsd: old.creditsRemainingUsd,
        creditsLimitUsd: old.creditsLimitUsd,
        todayUsd: old.todayUsd,
        yesterdayUsd: old.yesterdayUsd,
        recentDaily: old.recentDaily,
        updatedAt: old.updatedAt,
      });
    } else {
      merged.push(updated);
    }
  }
  for (const item of next) {
    if (nextById.has(item.id)) merged.push(item);
  }
  return merged;
}

function filterDailyUsage(
  summary: DailyUsageSummary,
  excludedProviders: ReadonlySet<string>,
): DailyUsageSummary {
  if (excludedProviders.size === 0) return summary;
  const days = summary.days.map((day) => {
    const byProvider: Record<string, number> = {};
    let totalUsd = 0;
    for (const [name, usd] of Object.entries(day.byProvider)) {
      if (excludedProviders.has(name)) continue;
      byProvider[name] = usd;
      totalUsd += usd;
    }
    return {date: day.date, totalUsd: Math.round(totalUsd * 100) / 100, byProvider};
  });
  return {
    todayUsd: days[days.length - 1]?.totalUsd ?? 0,
    yesterdayUsd: days[days.length - 2]?.totalUsd ?? 0,
    total28dUsd: Math.round(days.reduce((sum, day) => sum + day.totalUsd, 0) * 100) / 100,
    days,
  };
}

export type UsagePaceAlert = 'none' | 'warning' | 'critical';

export type UsagePace = {
  linePercent: number | null;
  elapsedPercent: number | null;
  fillPercent: number;
  splitPercent: number;
  alertPercent: number;
  alertLevel: UsagePaceAlert;
};

const roundPercent = (value: number) => Math.round(value * 100) / 100;

export function computeUsagePace(input: {
  usedPercent: number;
  windowMinutes: number | null | undefined;
  resetsAt: number | null | undefined;
  nowMs: number;
  showRemaining: boolean;
}): UsagePace {
  const used = Math.min(100, Math.max(0, input.usedPercent));
  const fillPercent = input.showRemaining ? Math.max(0, 100 - used) : used;
  const noLine: UsagePace = {
    linePercent: null,
    elapsedPercent: null,
    fillPercent,
    splitPercent: fillPercent,
    alertPercent: 0,
    alertLevel: 'none',
  };
  const {windowMinutes, resetsAt, nowMs} = input;
  if (
    typeof windowMinutes !== 'number' ||
    !Number.isFinite(windowMinutes) ||
    windowMinutes <= 0 ||
    typeof resetsAt !== 'number' ||
    !Number.isFinite(resetsAt)
  ) {
    return noLine;
  }
  const windowMs = windowMinutes * 60_000;
  const remainingMs = resetsAt - nowMs;
  // A reset later than the window length does not match the recorded window.
  if (remainingMs > windowMs) return noLine;
  const elapsedFraction = Math.min(1, Math.max(0, 1 - remainingMs / windowMs));
  const elapsedPercent = elapsedFraction * 100;
  const linePercent = input.showRemaining ? 100 - elapsedPercent : elapsedPercent;
  const overPace = used / 100 > elapsedFraction;
  if (!overPace) {
    return {
      linePercent: roundPercent(linePercent),
      elapsedPercent: roundPercent(elapsedPercent),
      fillPercent,
      splitPercent: fillPercent,
      alertPercent: 0,
      alertLevel: 'none',
    };
  }
  const alertLevel: UsagePaceAlert = used >= 90 ? 'critical' : 'warning';
  if (input.showRemaining) {
    return {
      linePercent: roundPercent(linePercent),
      elapsedPercent: roundPercent(elapsedPercent),
      fillPercent,
      splitPercent: 0,
      alertPercent: fillPercent,
      alertLevel,
    };
  }
  const splitPercent = Math.min(fillPercent, linePercent);
  return {
    linePercent: roundPercent(linePercent),
    elapsedPercent: roundPercent(elapsedPercent),
    fillPercent,
    splitPercent: roundPercent(splitPercent),
    alertPercent: roundPercent(Math.max(0, fillPercent - splitPercent)),
    alertLevel,
  };
}

function formatPercentValue(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

function grassLevel(usd: number, maxUsd: number): 0 | 1 | 2 | 3 | 4 {
  if (usd <= 0 || maxUsd <= 0) return 0;
  const ratio = usd / maxUsd;
  if (ratio < 0.2) return 1;
  if (ratio < 0.45) return 2;
  if (ratio < 0.75) return 3;
  return 4;
}

export function UsageView({isActive, boardCommandsRef, onOpenSettings}: UsageViewProps) {
  const {locale, t} = useI18n();
  const [initialCache] = useState<UsageCacheSnapshot | null>(readUsageCache);
  const [needsPairing, setNeedsPairing] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(() =>
    initialCache ? 'ready' : 'loading',
  );
  const [providers, setProviders] = useState<ProviderUsageItem[]>(
    () => initialCache?.providers ?? [],
  );
  const [dailyUsage, setDailyUsage] = useState<DailyUsageSummary | null>(
    () => initialCache?.dailyUsage ?? null,
  );
  const [excludedProviders, setExcludedProviders] = useState<Set<string>>(readExcludedProviders);
  const [selectedDate, setSelectedDate] = useState<string | null>(() => {
    const days = initialCache?.dailyUsage?.days;
    return days && days.length > 0 ? days[days.length - 1]!.date : null;
  });
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [kbIdx, setKbIdx] = useState<number>(0);
  const [manualRefreshing, setManualRefreshing] = useState(false);
  const [refreshSeq, setRefreshSeq] = useState(0);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const onScrollerScroll = usePersistedScroll(scrollerRef, {
    ready: loadState === 'ready' && !needsPairing,
    read: readUsageScroll,
    write: writeUsageScroll,
  });
  const [showRemaining, setShowRemaining] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(DISPLAY_MODE_KEY) === 'remaining';
  });
  const requestSeqRef = useRef(0);
  const appliedSeqRef = useRef(0);
  const appliedFreshSeqRef = useRef(0);
  const freshSeqRef = useRef(0);
  const freshInFlightRef = useRef(0);
  const manualTimerRef = useRef<number | null>(null);
  const manualTokenRef = useRef(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isActive) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, [isActive]);

  const formatResetLabel = useCallback(
    (resetsAt: number | null, now: number): string | null => {
      if (!resetsAt || !Number.isFinite(resetsAt)) return null;
      const diffMs = resetsAt - now;
      if (diffMs <= 0) return t('resetSoon');
      const mins = Math.ceil(diffMs / 60_000);
      if (mins < 60) return t('resetMins', {m: mins});
      const hours = Math.floor(mins / 60);
      const remMins = mins % 60;
      if (hours < 24) {
        return remMins > 0 ? t('resetHoursMins', {h: hours, m: remMins}) : t('resetHours', {h: hours});
      }
      const days = Math.floor(hours / 24);
      const remHours = hours % 24;
      return remHours > 0 ? t('resetDaysHours', {d: days, h: remHours}) : t('resetDays', {d: days});
    },
    [t],
  );

  const loadUsage = useCallback(
    async (fresh = false) => {
      const seq = ++requestSeqRef.current;
      let freshInFlightAtStart = false;
      let freshSeqAtStart = 0;
      if (fresh) {
        freshSeqRef.current = seq;
        freshInFlightRef.current += 1;
      } else {
        freshInFlightAtStart = freshInFlightRef.current > 0;
        freshSeqAtStart = freshSeqRef.current;
      }
      const isStale = () =>
        fresh
          ? seq < appliedFreshSeqRef.current
          : freshInFlightAtStart ||
            freshInFlightRef.current > 0 ||
            freshSeqRef.current !== freshSeqAtStart ||
            seq < appliedSeqRef.current;
      try {
        const resp = await window.fetch(
          withLocaleParam(fresh ? './api/usage?fresh=1' : './api/usage', locale),
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          indexing?: boolean;
          pending?: boolean;
          dailyUsage?: DailyUsageSummary | null;
          providers?: ProviderUsageItem[];
          needsPairing?: boolean;
        };
        if (!resp.ok || !data.ok) {
          throw new Error('usage load failed');
        }
        if (isStale()) return;
        if (fresh) appliedFreshSeqRef.current = seq;
        appliedSeqRef.current = Math.max(appliedSeqRef.current, seq);
        if (data.needsPairing) {
          setNeedsPairing(true);
          setProviders([]);
          setDailyUsage(null);
          setLoadState('ready');
          return;
        }
        setNeedsPairing(false);
        const nextProviders = Array.isArray(data.providers) ? data.providers : [];
        const nextDaily = data.dailyUsage ?? null;
        setProviders((prev) => mergeProviders(prev, nextProviders));
        setDailyUsage(nextDaily);
        writeUsageCache({providers: nextProviders, dailyUsage: nextDaily});
        if (data.dailyUsage?.days?.length) {
          const lastDay = data.dailyUsage.days[data.dailyUsage.days.length - 1]!.date;
          setSelectedDate((prev) => prev ?? lastDay);
        }
        setLoadState('ready');
      } catch {
        if (isStale()) return;
        setLoadState((prev) => (prev === 'ready' ? 'ready' : 'error'));
      } finally {
        if (fresh) freshInFlightRef.current = Math.max(0, freshInFlightRef.current - 1);
        if (seq === requestSeqRef.current) setRefreshSeq((value) => value + 1);
      }
    },
    [locale],
  );

  const refreshManually = useCallback(() => {
    const token = ++manualTokenRef.current;
    setManualRefreshing(true);
    if (manualTimerRef.current !== null) window.clearTimeout(manualTimerRef.current);
    manualTimerRef.current = window.setTimeout(() => {
      manualTimerRef.current = null;
      if (manualTokenRef.current === token) setManualRefreshing(false);
    }, MANUAL_INDICATOR_MS);
    void loadUsage(true).finally(() => {
      if (manualTokenRef.current !== token) return;
      if (manualTimerRef.current !== null) {
        window.clearTimeout(manualTimerRef.current);
        manualTimerRef.current = null;
      }
      setManualRefreshing(false);
    });
  }, [loadUsage]);

  useEffect(() => {
    return () => {
      if (manualTimerRef.current !== null) window.clearTimeout(manualTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isActive) return;
    void loadUsage(false);
  }, [isActive, loadUsage]);

  const hasMissingNumbers = providers.some(
    (prov) => prov.updatedAt == null && prov.error !== 'login',
  );

  useEffect(() => {
    if (!isActive || loadState !== 'ready' || manualRefreshing) return;
    const timer = window.setTimeout(
      () => {
        void loadUsage(false);
      },
      hasMissingNumbers ? FAST_POLL_MS : IDLE_POLL_MS,
    );
    return () => window.clearTimeout(timer);
  }, [hasMissingNumbers, isActive, loadState, manualRefreshing, refreshSeq, loadUsage]);

  const toggleMode = useCallback(() => {
    setShowRemaining((prev) => {
      const next = !prev;
      window.localStorage.setItem(DISPLAY_MODE_KEY, next ? 'remaining' : 'used');
      return next;
    });
  }, []);

  const setProviderIncluded = useCallback((providerName: string, included: boolean) => {
    setExcludedProviders((prev) => {
      if (prev.has(providerName) === !included) return prev;
      const next = new Set(prev);
      if (included) next.delete(providerName);
      else next.add(providerName);
      writeExcludedProviders(next);
      return next;
    });
  }, []);

  useEffect(() => {
    if (!isActive || !boardCommandsRef) return;
    const focusCardAt = (idx: number) => {
      const cards = scrollerRef.current?.querySelectorAll<HTMLElement>('.usage-card-tap-head');
      const target = cards?.[idx];
      target?.focus();
      target?.scrollIntoView?.({block: 'nearest'});
    };
    boardCommandsRef.current = {
      moveSelection: (delta) => {
        if (providers.length === 0) return;
        const next = Math.max(0, Math.min(providers.length - 1, kbIdx + delta));
        setKbIdx(next);
        focusCardAt(next);
      },
      moveEdge: (edge) => {
        if (providers.length === 0) return;
        const next = edge === 'first' ? 0 : providers.length - 1;
        setKbIdx(next);
        focusCardAt(next);
      },
      cycleFilter: () => {
        toggleMode();
      },
      focusInput: () => {
        const prov = providers[kbIdx] ?? providers[0];
        if (!prov) return;
        setExpandedCards((prev) => ({...prev, [prov.id]: !prev[prov.id]}));
      },
      activatePrimary: () => {
        const prov = providers[kbIdx] ?? providers[0];
        if (!prov) return;
        setExpandedCards((prev) => ({...prev, [prov.id]: !prev[prov.id]}));
      },
      scrollDetail: (ratio) => {
        const el = scrollerRef.current;
        if (el) el.scrollBy({top: el.clientHeight * ratio, behavior: 'smooth'});
      },
      refresh: () => {
        refreshManually();
      },
    };
    return () => {
      if (boardCommandsRef.current) boardCommandsRef.current = null;
    };
  }, [boardCommandsRef, isActive, kbIdx, providers, refreshManually, toggleMode]);

  const effectiveDailyUsage = useMemo(
    () => (dailyUsage ? filterDailyUsage(dailyUsage, excludedProviders) : null),
    [dailyUsage, excludedProviders],
  );
  const grassDays = effectiveDailyUsage?.days ?? [];
  const maxDayUsd = useMemo(
    () => Math.max(1, ...grassDays.map((d) => d.totalUsd)),
    [grassDays],
  );
  const activeDay = useMemo(() => {
    if (grassDays.length === 0) return null;
    if (selectedDate) {
      const found = grassDays.find((d) => d.date === selectedDate);
      if (found) return found;
    }
    return grassDays[grassDays.length - 1] ?? null;
  }, [grassDays, selectedDate]);

  const todayDate = grassDays[grassDays.length - 1]?.date ?? null;
  const yesterdayDate = grassDays[grassDays.length - 2]?.date ?? null;

  const activeDayProviders = useMemo(() => {
    if (!activeDay) return [];
    return Object.entries(activeDay.byProvider).sort((a, b) => b[1] - a[1]);
  }, [activeDay]);

  return (
    <div className="inbox-shell inbox-shell-split">
      <section className="usage-page" aria-label={t('usageTitle')}>
        <header className="top-bar">
          <div className="top-bar-title-group">
            <h1 className="app-title">{t('usageTitle')}</h1>
            {loadState === 'ready' && !needsPairing && (
              <span className="count-caption tabular">
                {t('usageProviderCount', {count: providers.length})}
              </span>
            )}
          </div>
          <div className="top-bar-actions">
            {loadState === 'ready' && manualRefreshing && (
              <span className="top-bar-updating" role="status" aria-live="polite">
                {t('updatingStatus')}
              </span>
            )}
            <button
              type="button"
              className="usage-mode-toggle"
              aria-label={
                showRemaining ? t('usageSwitchToUsedAria') : t('usageSwitchToRemAria')
              }
              onClick={toggleMode}>
              {showRemaining ? t('usageShowRemToggle') : t('usageShowUsedToggle')}
            </button>
            <IconButton
              label={t('usageRefresh')}
              variant="ghost"
              size="sm"
              icon={
                <span className={manualRefreshing ? 'icon-spin' : 'icon-wrap'}>
                  <AnimatedIcon icon={RefreshCWIcon} size={16} />
                </span>
              }
              onClick={refreshManually}
            />
            <IconButton
              label={t('settings')}
              variant="ghost"
              size="sm"
              tooltip={t('settingsTooltip')}
              icon={<AnimatedIcon icon={SettingsIcon} size={16} />}
              onClick={onOpenSettings}
            />
          </div>
        </header>

        <div ref={scrollerRef} className="usage-scroller" onScroll={onScrollerScroll}>
          {needsPairing ? (
            <ConnectGuide onRetry={refreshManually} busy={manualRefreshing} />
          ) : loadState === 'loading' ? (
            <div className="usage-grid" role="status" aria-label={t('loading')}>
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="usage-card">
                  <Skeleton width="46%" height={18} radius={4} index={idx} />
                  <Skeleton width="100%" height={10} radius={4} index={idx} />
                  <Skeleton width="72%" height={12} radius={4} index={idx} />
                </div>
              ))}
            </div>
          ) : loadState === 'error' ? (
            <div className="live-fatal-state" role="alert">
              <Icon icon="warning" size="lg" color="warning" />
              <p className="empty-title">{t('usageLoadFailed')}</p>
              <Button
                label={t('reload')}
                variant="primary"
                size="sm"
                onClick={refreshManually}
              />
            </div>
          ) : (
            <div className="usage-stack">
              {effectiveDailyUsage && grassDays.length > 0 && (
                <section className="usage-grass-card" aria-label={t('grassTitle')}>
                  <div className="grass-header">
                    <div>
                      <div className="grass-title-row">
                        <h2 className="grass-title">{t('grassTitle')}</h2>
                      </div>
                      <p className="grass-subtitle">{t('grassSubtitle')}</p>
                    </div>
                    <div className="grass-kpi-strip tabular">
                      <button
                        type="button"
                        className={
                          activeDay?.date === todayDate
                            ? 'grass-kpi-btn grass-kpi-btn-active'
                            : 'grass-kpi-btn'
                        }
                        onClick={() => todayDate && setSelectedDate(todayDate)}>
                        <span className="grass-kpi-label">{t('todayLabel')}</span>
                        <span className="grass-kpi-val">${effectiveDailyUsage.todayUsd.toFixed(2)}</span>
                      </button>
                      <button
                        type="button"
                        className={
                          activeDay?.date === yesterdayDate
                            ? 'grass-kpi-btn grass-kpi-btn-active'
                            : 'grass-kpi-btn'
                        }
                        onClick={() => yesterdayDate && setSelectedDate(yesterdayDate)}>
                        <span className="grass-kpi-label">{t('yesterdayLabel')}</span>
                        <span className="grass-kpi-val">${effectiveDailyUsage.yesterdayUsd.toFixed(2)}</span>
                      </button>
                      <div className="grass-kpi-static">
                        <span className="grass-kpi-label">{t('days28Label')}</span>
                        <span className="grass-kpi-val">${effectiveDailyUsage.total28dUsd.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="grass-cells-grid" role="group" aria-label={t('grassTitle')}>
                    {grassDays.map((day) => {
                      const lvl = grassLevel(day.totalUsd, maxDayUsd);
                      const isSel = activeDay?.date === day.date;
                      const short = day.date.slice(8);
                      return (
                        <button
                          key={day.date}
                          type="button"
                          aria-label={`${day.date} $${day.totalUsd.toFixed(2)}`}
                          aria-pressed={isSel}
                          className={[
                            'grass-cell',
                            `grass-lvl-${lvl}`,
                            isSel ? 'grass-cell-selected' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          onClick={() => setSelectedDate(day.date)}>
                          <span className="grass-cell-day tabular">{Number(short)}</span>
                        </button>
                      );
                    })}
                  </div>

                  {activeDay && (
                    <div className="grass-day-detail">
                      <div className="grass-day-detail-head">
                        <span className="grass-day-date">
                          {formatShortDate(activeDay.date, locale)}
                          {activeDay.date === todayDate
                            ? ` (${t('todayLabel')})`
                            : activeDay.date === yesterdayDate
                              ? ` (${t('yesterdayLabel')})`
                              : ''}
                        </span>
                        <span className="grass-day-total tabular">
                          ${activeDay.totalUsd.toFixed(2)}
                        </span>
                      </div>
                      {activeDayProviders.length === 0 ? (
                        <p className="grass-day-empty">{t('noSpendOnDay')}</p>
                      ) : (
                        <ul className="grass-breakdown-list">
                          {activeDayProviders.map(([provName, usd]) => (
                            <li key={provName} className="grass-breakdown-row">
                              <span className="grass-breakdown-name">
                                {provName === 'Unclassified'
                                  ? t('unclassifiedProvider')
                                  : provName === 'Other models'
                                    ? t('otherModelsProvider')
                                    : provName}
                              </span>
                              <span className="grass-breakdown-usd tabular">${usd.toFixed(2)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </section>
              )}

              {providers.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-title">{t('usageEmptyTitle')}</p>
                  <p className="empty-sub">{t('usageEmptySub')}</p>
                </div>
              ) : (
                <div className="usage-grid">
                  {providers.map((prov) => {
                    const isExpanded = Boolean(expandedCards[prov.id]);
                    const isExcluded = excludedProviders.has(prov.name);
                    const hasDaily =
                      (prov.todayUsd ?? 0) > 0 ||
                      (prov.yesterdayUsd ?? 0) > 0 ||
                      Boolean(prov.recentDaily?.some((d) => d.usd > 0));
                    const planText = localizePlanLabel(prov.plan, locale);
                    const noteText = localizeNoteLabel(prov.note, locale);
                    const errorMessage = prov.error === 'login' ? t('usageErrorLogin') : null;
                    const ageMs =
                      typeof prov.updatedAt === 'number' && Number.isFinite(prov.updatedAt)
                        ? nowMs - prov.updatedAt
                        : null;
                    const showAge = ageMs !== null && ageMs > STALE_AGE_MS;

                    return (
                      <article
                        key={prov.id}
                        className={isExcluded ? 'usage-card usage-card-excluded' : 'usage-card'}
                        aria-label={prov.name}>
                        <div className="usage-card-header-group">
                          <button
                            type="button"
                            className="usage-card-tap-head"
                            aria-expanded={isExpanded}
                            onClick={() =>
                              setExpandedCards((prev) => ({...prev, [prov.id]: !prev[prov.id]}))
                            }>
                            <div className="usage-card-head">
                              <div className="usage-title-wrap">
                                <span className="usage-provider-name">{prov.name}</span>
                                {planText && <span className="usage-plan-pill">{planText}</span>}
                                {prov.hostName && (
                                  <span className="usage-host-caption">{prov.hostName}</span>
                                )}
                                {showAge && (
                                  <span className="usage-host-caption tabular">
                                    {t('usageUpdatedMinsAgo', {m: Math.floor(ageMs / 60_000)})}
                                  </span>
                                )}
                              </div>
                              <div className="usage-head-right">
                                {prov.creditsRemainingUsd !== null && (
                                  <span className="usage-credits-badge tabular">
                                    {t('creditsRemaining', {
                                      rem: prov.creditsRemainingUsd.toFixed(2),
                                    })}
                                    {prov.creditsLimitUsd !== null ? ` / $${prov.creditsLimitUsd}` : ''}
                                  </span>
                                )}
                              </div>
                            </div>
                            {hasDaily && (
                              <p className="usage-daily-caption tabular">
                                {t('tapCardDailyHint', {
                                  today: (prov.todayUsd ?? 0).toFixed(2),
                                  yesterday: (prov.yesterdayUsd ?? 0).toFixed(2),
                                })}
                              </p>
                            )}
                          </button>
                          <div className="usage-card-include">
                            <Switch
                              size="sm"
                              label={t('usageIncludeInTotal')}
                              labelPosition="start"
                              value={!isExcluded}
                              onChange={(checked) => setProviderIncluded(prov.name, checked)}
                            />
                          </div>
                        </div>

                        {errorMessage && <p className="usage-error-line">{errorMessage}</p>}
                        {prov.windows.length === 0 ? (
                          errorMessage ? null : prov.updatedAt == null ? (
                            noteText ? (
                              <p className="usage-note-line">{noteText}</p>
                            ) : (
                              <Skeleton width="72%" height={12} radius={4} />
                            )
                          ) : noteText ? (
                            <p className="usage-note-line">{noteText}</p>
                          ) : (
                            <p className="usage-note-line">{t('noQuotaLimit')}</p>
                          )
                        ) : (
                          <div className="usage-windows">
                            {prov.windows.map((win) => {
                              const resetText = formatResetLabel(win.resetsAt, nowMs);
                              const winLabel = localizeWindowLabel(win.label, locale);
                              const rawUsed =
                                typeof win.usedPercent === 'number' &&
                                Number.isFinite(win.usedPercent)
                                  ? Math.min(100, Math.max(0, win.usedPercent))
                                  : null;
                              if (rawUsed === null) {
                                return (
                                  <div key={win.id} className="usage-window-row">
                                    <div className="usage-window-labels">
                                      <span className="usage-window-name">{winLabel}</span>
                                    </div>
                                  </div>
                                );
                              }
                              if (rawUsed >= 100) {
                                return (
                                  <div key={win.id} className="usage-window-row">
                                    <div className="usage-window-labels">
                                      <div className="usage-window-title">
                                        <span className="usage-window-name">{winLabel}</span>
                                        {typeof win.localCostUsd === 'number' && (
                                          <span className="usage-window-local tabular">
                                            {t('usageDeviceCost', {
                                              usd: win.localCostUsd.toFixed(2),
                                            })}
                                          </span>
                                        )}
                                      </div>
                                      <div className="usage-window-numbers tabular">
                                        <span className="usage-reset-text">
                                          {resetText ?? t('usageLimitReached')}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                );
                              }
                              const shownRaw = showRemaining ? Math.max(0, 100 - rawUsed) : rawUsed;
                              const shownPct = formatPercentValue(shownRaw);
                              const pace = computeUsagePace({
                                usedPercent: rawUsed,
                                windowMinutes: win.windowMinutes,
                                resetsAt: win.resetsAt,
                                nowMs,
                                showRemaining,
                              });
                              const pctClass =
                                pace.alertLevel === 'critical'
                                  ? 'usage-pct usage-pct-critical'
                                  : pace.alertLevel === 'warning'
                                    ? 'usage-pct usage-pct-warn'
                                    : 'usage-pct';
                              const ariaValueText =
                                pace.elapsedPercent === null
                                  ? `${shownPct}% ${showRemaining ? t('remSuffix') : t('usedSuffix')}`
                                  : showRemaining
                                    ? t('usageBarAriaRemaining', {
                                        pct: shownPct,
                                        time: 100 - Math.round(pace.elapsedPercent),
                                      })
                                    : t('usageBarAriaUsed', {
                                        pct: shownPct,
                                        elapsed: Math.round(pace.elapsedPercent),
                                      });
                              return (
                                <div key={win.id} className="usage-window-row">
                                  <div className="usage-window-labels">
                                    <div className="usage-window-title">
                                      <span className="usage-window-name">{winLabel}</span>
                                      {typeof win.localCostUsd === 'number' && (
                                        <span className="usage-window-local tabular">
                                          {t('usageDeviceCost', {
                                            usd: win.localCostUsd.toFixed(2),
                                          })}
                                        </span>
                                      )}
                                    </div>
                                    <div className="usage-window-numbers tabular">
                                      <span className={pctClass}>
                                        {shownPct}% {showRemaining ? t('remSuffix') : t('usedSuffix')}
                                      </span>
                                      {resetText && (
                                        <span className="usage-reset-text">{resetText}</span>
                                      )}
                                    </div>
                                  </div>
                                  <div
                                    className="usage-bar-wrap"
                                    role="progressbar"
                                    aria-label={`${prov.name} ${winLabel}`}
                                    aria-valuemin={0}
                                    aria-valuemax={100}
                                    aria-valuenow={shownRaw}
                                    aria-valuetext={ariaValueText}>
                                    <div className="usage-bar-track">
                                      {pace.splitPercent > 0 && (
                                        <span
                                          className={`usage-bar-fill${
                                            pace.alertPercent > 0 ? '' : ' usage-bar-fill-end'
                                          }`}
                                          style={{width: `${pace.splitPercent}%`}}
                                        />
                                      )}
                                      {pace.alertPercent > 0 && (
                                        <span
                                          className={`usage-bar-over${
                                            pace.alertLevel === 'critical' ? ' usage-bar-over-critical' : ''
                                          }${pace.splitPercent === 0 ? ' usage-bar-over-end' : ''}`}
                                          style={{
                                            left: `${pace.splitPercent}%`,
                                            width: `${pace.alertPercent}%`,
                                          }}
                                        />
                                      )}
                                    </div>
                                    {pace.linePercent !== null && (
                                      <span
                                        className="usage-bar-now"
                                        style={{left: `${pace.linePercent}%`}}
                                      />
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                            {prov.windows.some((win) => typeof win.localCostUsd === 'number') && (
                              <p className="usage-note-line">{t('usageDeviceCostNote')}</p>
                            )}
                            {noteText && <p className="usage-note-line">{noteText}</p>}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="usage-card-daily-drawer">
                            <p className="usage-drawer-title">{t('providerDaily7dTitle')}</p>
                            <div className="usage-drawer-days">
                              {(prov.recentDaily && prov.recentDaily.length > 0
                                ? prov.recentDaily
                                : [
                                    {
                                      date: yesterdayDate ?? t('yesterdayLabel'),
                                      usd: prov.yesterdayUsd ?? 0,
                                    },
                                    {
                                      date: todayDate ?? t('todayLabel'),
                                      usd: prov.todayUsd ?? 0,
                                    },
                                  ]
                              ).map((d) => (
                                <div key={d.date} className="usage-drawer-day-row tabular">
                                  <span className="usage-drawer-date">
                                    {d.date.includes('-') ? formatShortDate(d.date, locale) : d.date}
                                  </span>
                                  <span className="usage-drawer-usd">${d.usd.toFixed(2)}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
