import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {useMediaQuery} from '@astryxdesign/core/hooks';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Skeleton} from '@astryxdesign/core/Skeleton';
import {HStack, VStack} from '@astryxdesign/core/Stack';
import {Tab, TabList} from '@astryxdesign/core/TabList';
import {Text} from '@astryxdesign/core/Text';
import {ChevronDown, ChevronRight, Folder} from 'lucide-react';
import {AnimatedIcon} from '../../components/icons/AnimatedIcon';
import {ArrowLeftIcon} from '../../components/icons/animated/arrow-left';
import {RefreshCWIcon} from '../../components/icons/animated/refresh-cw';
import {SettingsIcon} from '../../components/icons/animated/settings';
import {useHistoryOverlay} from '../../components/patterns/historyOverlay';
import {SwipeFilterPager} from '../../components/patterns/SwipeFilterPager';
import {useI18n, withLocaleParam, type MessageKey} from '../../i18n';
import {BotAvatar} from '../inbox/BotAvatar';
import {createBotProfile, resolveBotProfile} from '../inbox/bots';
import type {BotProfile} from '../inbox/types';
import {ConnectGuide} from '../connect/ConnectGuide';
import type {BoardCommands} from '../keyboard/boardCommands';
import {useScrollSaver} from '../shared/useScrollMemory';
import {
  readScheduleOpen,
  readScheduleScroll,
  scheduleMarker,
  writeScheduleOpen,
  writeScheduleScroll,
} from '../shared/viewState';
import {TaskStatusIndicator, type TaskStatus} from './TaskStatusIndicator';

type ScheduleRunningTask = {
  id: string;
  title: string;
  repo: string | null;
  bot: string | null;
  hostId: string;
  hostName?: string;
  startedAt: number | null;
};

type ScheduleTaskOutcome = 'success' | 'failure';

type ScheduleFinishedTask = {
  id: string;
  kind: 'worktree' | 'run';
  title: string;
  repo: string | null;
  bot: string | null;
  hostId: string;
  hostName?: string;
  outcome: ScheduleTaskOutcome;
  endedAt: number | null;
};

type ScheduleTaskListItem = {
  id: string;
  title: string;
  repo: string | null;
  bot: string | null;
  hostId: string;
  hostName?: string;
  startedAt?: number | null;
  endedAt?: number | null;
  outcome?: ScheduleTaskOutcome;
};

export type ScheduleTaskConversation = {
  hostId?: string;
  hostName?: string;
  sessionId: string;
  bot: string;
  orcaBotId?: string | null;
  title?: string;
};

type ScheduleTaskDetail = {
  id: string;
  kind: 'worktree' | 'run';
  state: 'running' | 'finished';
  outcome: ScheduleTaskOutcome | null;
  title: string;
  repo: string | null;
  bot: string | null;
  hostId: string;
  hostName?: string;
  startedAt: number | null;
  endedAt: number | null;
  lastReport: string;
  prompt: string;
  pr: {number: number; url: string} | null;
  conversation: ScheduleTaskConversation | null;
};

type ScheduleReservation = {
  id: string;
  title: string;
  prompt: string;
  repo: string | null;
  bot: string | null;
  hostId: string;
  hostName?: string;
  dueAt: number | null;
  nextRunAt: number | null;
  enabled: boolean;
  timezone?: string | null;
};

type ScheduleViewProps = {
  isActive: boolean;
  keepDetailOverlay?: boolean;
  boardCommandsRef?: MutableRefObject<BoardCommands | null>;
  onOpenSettings: () => void;
  botOrder?: readonly string[];
  botProfiles?: Record<string, BotProfile>;
  onBotProfilesChange?: (profiles: Record<string, BotProfile>) => void;
  onOpenConversation?: (conversation: ScheduleTaskConversation) => void;
  resetViewTick?: number;
};

type LoadState = 'loading' | 'ready' | 'error';
type ScheduleResponse = {
  ok?: boolean;
  error?: string;
  needsPairing?: boolean;
  running?: ScheduleRunningTask[];
  once?: ScheduleReservation[];
  recurring?: ScheduleReservation[];
  finished?: ScheduleFinishedTask[];
  bots?: Record<string, Partial<BotProfile>>;
  offlineHosts?: string[];
};

const ALL_FILTER = 'all';
const PROJECT_FILTER = 'project';
const BOT_FILTER_PREFIX = 'bot:';
const POLL_MS = 30_000;

type ScheduleAction = 'time' | 'pause' | 'memo' | 'run' | 'delete';

function toLocalDateTimeInput(ms: number): string {
  const date = new Date(ms);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

function formatScheduleTime(ms: number | null | undefined, locale: 'ja' | 'en'): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return '—';
  const date = new Date(ms);
  const now = new Date();
  const time = new Intl.DateTimeFormat(locale === 'ja' ? 'ja-JP' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  if (date.toDateString() === now.toDateString()) return time;
  const day = new Intl.DateTimeFormat(locale === 'ja' ? 'ja-JP' : 'en-US', {
    month: 'numeric',
    day: 'numeric',
  }).format(date);
  return `${day} ${time}`;
}

function sortFinishedTasks(rows: ScheduleFinishedTask[]): ScheduleFinishedTask[] {
  return [...rows].sort((a, b) => (b.endedAt ?? 0) - (a.endedAt ?? 0));
}

function formatDuration(
  ms: number,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  if (minutes < 60) return t('scheduleDurationMinutes', {minutes});
  const hours = Math.floor(minutes / 60);
  const restMinutes = minutes % 60;
  if (hours < 24) {
    return restMinutes
      ? t('scheduleDurationHoursMinutes', {hours, minutes: restMinutes})
      : t('scheduleDurationHours', {hours});
  }
  const days = Math.floor(hours / 24);
  const restHours = hours % 24;
  return restHours
    ? t('scheduleDurationDaysHours', {days, hours: restHours})
    : t('scheduleDurationDays', {days});
}

function ScheduleActions({
  reservation,
  loadSchedule,
  onDeleted,
}: {
  reservation: ScheduleReservation;
  loadSchedule: (fresh?: boolean, background?: boolean) => Promise<void>;
  onDeleted: () => void;
}) {
  const {locale, t} = useI18n();
  const [busyAction, setBusyAction] = useState<ScheduleAction | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [memoDraft, setMemoDraft] = useState('');
  const [timeDraft, setTimeDraft] = useState(() =>
    reservation.dueAt !== null ? toLocalDateTimeInput(reservation.dueAt) : '',
  );
  const [deleteTarget, setDeleteTarget] = useState<ScheduleReservation | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setTimeDraft(reservation.dueAt !== null ? toLocalDateTimeInput(reservation.dueAt) : '');
  }, [reservation.dueAt]);

  const parsedTime = timeDraft ? new Date(timeDraft).getTime() : Number.NaN;
  const canApplyTime =
    Number.isFinite(parsedTime) && parsedTime > Date.now() && busyAction === null;

  const runAction = useCallback(
    async (
      kind: ScheduleAction,
      path: string,
      body: Record<string, unknown>,
      fallbackError: string,
    ): Promise<boolean> => {
      if (busyAction) return false;
      setBusyAction(kind);
      setActionError(null);
      try {
        const resp = await window.fetch(withLocaleParam(path, locale), {
          method: 'POST',
          headers: {'Content-Type': 'application/json'},
          body: JSON.stringify(body),
        });
        const data = (await resp.json().catch(() => ({}))) as {ok?: boolean; error?: string};
        if (!resp.ok || !data.ok) throw new Error(data.error || fallbackError);
        await loadSchedule(true, true);
        return true;
      } catch (err) {
        setActionError(err instanceof Error ? err.message : fallbackError);
        return false;
      } finally {
        setBusyAction(null);
      }
    },
    [busyAction, loadSchedule, locale],
  );

  const shiftTime = (minutes: number) => {
    if (!reservation || busyAction) return;
    const base = Math.max(reservation.dueAt ?? 0, Date.now());
    void runAction(
      'time',
      './api/schedule/update',
      {hostId: reservation.hostId, id: reservation.id, dueAt: base + minutes * 60_000},
      t('scheduleActionFailed'),
    );
  };

  const submitMemo = () => {
    const memo = memoDraft.trim();
    if (!memo || busyAction) return;
    void runAction(
      'memo',
      './api/schedule/update',
      {hostId: reservation.hostId, id: reservation.id, memo},
      t('scheduleActionFailed'),
    ).then((ok) => {
      if (ok) setMemoDraft('');
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || busyAction) return;
    setBusyAction('delete');
    setDeleteError(null);
    try {
      const resp = await window.fetch(withLocaleParam('./api/schedule/remove', locale), {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({hostId: deleteTarget.hostId, id: deleteTarget.id}),
      });
      const data = (await resp.json().catch(() => ({}))) as {ok?: boolean; error?: string};
      if (!resp.ok || !data.ok) throw new Error(data.error || t('scheduleRemoveFailed'));
      setDeleteTarget(null);
      onDeleted();
      await loadSchedule(true, true);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : t('scheduleDeleteFailedBody'));
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="schedule-actions">
      {reservation.dueAt !== null && (
        <div className="schedule-action-row">
          <Button
            label="+30m"
            size="sm"
            variant="secondary"
            isDisabled={busyAction !== null}
            isLoading={busyAction === 'time'}
            onClick={() => shiftTime(30)}
          />
          <Button
            label="+90m"
            size="sm"
            variant="secondary"
            isDisabled={busyAction !== null}
            isLoading={busyAction === 'time'}
            onClick={() => shiftTime(90)}
          />
          <span className="schedule-time-group">
            <input
              type="datetime-local"
              className="schedule-field schedule-time-field"
              aria-label={t('scheduleTimeAria')}
              value={timeDraft}
              onChange={(event) => setTimeDraft(event.target.value)}
            />
            <Button
              label={t('scheduleApplyTime')}
              size="sm"
              variant="secondary"
              isDisabled={!canApplyTime}
              onClick={() =>
                void runAction(
                  'time',
                  './api/schedule/update',
                  {hostId: reservation.hostId, id: reservation.id, dueAt: parsedTime},
                  t('scheduleActionFailed'),
                )
              }
            />
          </span>
        </div>
      )}
      <div className="schedule-action-row">
        <Button
          label={reservation.enabled ? t('schedulePause') : t('scheduleResume')}
          size="sm"
          variant="secondary"
          isDisabled={busyAction !== null}
          isLoading={busyAction === 'pause'}
          onClick={() =>
            void runAction(
              'pause',
              './api/schedule/update',
              {hostId: reservation.hostId, id: reservation.id, enabled: !reservation.enabled},
              t('scheduleActionFailed'),
            )
          }
        />
        <Button
          label={t('scheduleRunNow')}
          size="sm"
          variant="secondary"
          isDisabled={busyAction !== null}
          isLoading={busyAction === 'run'}
          onClick={() =>
            void runAction(
              'run',
              './api/schedule/run',
              {hostId: reservation.hostId, id: reservation.id},
              t('scheduleRunFailed'),
            )
          }
        />
        <Button
          label={t('scheduleDelete')}
          size="sm"
          variant="destructive"
          isDisabled={busyAction !== null}
          onClick={() => {
            setDeleteError(null);
            setDeleteTarget(reservation);
          }}
        />
      </div>
      <div className="schedule-action-row">
        <input
          type="text"
          className="schedule-field schedule-memo-input"
          aria-label={t('scheduleMemoPlaceholder')}
          placeholder={t('scheduleMemoPlaceholder')}
          value={memoDraft}
          maxLength={4000}
          onChange={(event) => setMemoDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              submitMemo();
            }
          }}
        />
        <Button
          label={t('scheduleMemoAdd')}
          size="sm"
          variant="secondary"
          isDisabled={busyAction !== null || !memoDraft.trim()}
          isLoading={busyAction === 'memo'}
          onClick={submitMemo}
        />
      </div>
      {actionError && (
        <p className="submit-error-bar schedule-action-error" role="alert">
          {actionError}
        </p>
      )}
      {deleteTarget && (
        <Dialog
          isOpen
          onOpenChange={(open) => {
            if (!open && busyAction !== 'delete') setDeleteTarget(null);
          }}
          purpose={busyAction === 'delete' ? 'required' : 'info'}>
          <VStack gap={4}>
            <DialogHeader title={t('scheduleDeleteTitle', {title: deleteTarget.title})} />
            <Text>{t('scheduleDeleteBody')}</Text>
            {deleteError && (
              <div role="alert">
                <Banner
                  status="error"
                  title={t('scheduleDeleteFailed')}
                  description={deleteError || t('scheduleDeleteFailedBody')}
                />
              </div>
            )}
            <HStack justify="end" gap={3} wrap="wrap">
              <Button
                label={t('cancelBtn')}
                isDisabled={busyAction === 'delete'}
                onClick={() => setDeleteTarget(null)}
              />
              <Button
                label={t('scheduleDelete')}
                variant="destructive"
                icon={<Icon icon="default:delete" />}
                isLoading={busyAction === 'delete'}
                onClick={() => void confirmDelete()}
              />
            </HStack>
          </VStack>
        </Dialog>
      )}
    </div>
  );
}

function ProjectAvatar({small = false}: {small?: boolean}) {
  return (
    <span
      className={
        small ? 'bot-avatar bot-avatar-xs-header bot-tone-stone' : 'bot-avatar bot-tone-stone'
      }
      aria-hidden="true">
      <Folder size={small ? 15 : 18} aria-hidden="true" />
    </span>
  );
}

function splitScheduleTitle(title: string): {ref: string; text: string} | null {
  const bracketed = /^\[(#\d+(?:\u30fb#\d+)*)\][ \t\u3000]*(.*)$/.exec(title);
  if (bracketed) {
    const text = bracketed[2].trimStart();
    if (text) return {ref: bracketed[1], text};
  }
  const bare = /^(#\d+(?:\u30fb#\d+)*)[ \t\u3000]+(.+)$/.exec(title);
  if (bare) {
    const text = bare[2].trimStart();
    if (text) return {ref: bare[1], text};
  }
  return null;
}

function ScheduleRow({
  kind,
  title,
  repo,
  bot,
  botProfile,
  status,
  timeLabel,
  nextLabel = null,
  isPreview,
  selected,
  onClick,
}: {
  kind: 'running' | 'finished' | 'reservation';
  title: string;
  repo: string | null;
  bot: string | null;
  botProfile: BotProfile | null;
  status: TaskStatus;
  timeLabel: string;
  nextLabel?: string | null;
  isPreview: boolean;
  selected: boolean;
  onClick?: () => void;
}) {
  const split = splitScheduleTitle(title);
  const className = [
    'talk-row',
    'schedule-row',
    `schedule-row-${kind}`,
    kind === 'reservation' ? '' : 'schedule-row-task',
    selected ? 'talk-row-selected' : '',
  ]
    .filter(Boolean)
    .join(' ');
  return (
    <li className="talk-list-item">
      <button
        type="button"
        className={className}
        tabIndex={isPreview ? -1 : undefined}
        aria-current={selected ? 'true' : undefined}
        onClick={isPreview ? undefined : onClick}>
        {botProfile ? <BotAvatar bot={botProfile} size="row" /> : <ProjectAvatar />}
        <div className="talk-body">
          <div className="talk-line-top schedule-row-line-top">
            <div className="talk-sender-wrap schedule-row-title-wrap">
              <span className="talk-bot-name schedule-row-title">
                {split ? (
                  <>
                    <span className="visually-hidden">{title}</span>
                    <span className="schedule-row-title-text" aria-hidden="true">
                      {split.text}
                    </span>
                  </>
                ) : (
                  <span className="schedule-row-title-text">{title}</span>
                )}
              </span>
              {bot && <span className="visually-hidden">{bot}</span>}
            </div>
          </div>
          <div className="talk-line-bottom schedule-row-meta">
            <div className="talk-sender-wrap schedule-row-meta-start">
              <TaskStatusIndicator status={status} />
              {repo && <span className="talk-project">{repo}</span>}
              {split && (
                <span className="talk-project schedule-row-ref" aria-hidden="true">
                  {split.ref}
                </span>
              )}
            </div>
            <span className="talk-time tabular schedule-row-time">
              {nextLabel && <span className="schedule-row-next">{nextLabel}</span>}
              {timeLabel}
            </span>
          </div>
        </div>
      </button>
    </li>
  );
}

function ScheduleDetailFrame({
  title,
  repo,
  botProfile,
  status,
  showBack,
  onBack,
  meta,
  children,
}: {
  title: string;
  repo: string | null;
  botProfile: BotProfile | null;
  status: TaskStatus;
  showBack: boolean;
  onBack: () => void;
  meta: ReactNode;
  children: ReactNode;
}) {
  const {t} = useI18n();
  return (
    <div className="schedule-detail">
      <header className="thread-header">
        <div className="thread-header-start">
          {showBack && (
            <button
              type="button"
              className="back-pill-btn"
              aria-label={t('backToList')}
              onClick={onBack}>
              <AnimatedIcon icon={ArrowLeftIcon} size={16} />
            </button>
          )}
          {botProfile ? <BotAvatar bot={botProfile} size="xs-header" /> : <ProjectAvatar small />}
          <div className="thread-header-titles">
            <div className="thread-header-top">
              <span className="thread-bot-name">
                {botProfile ? botProfile.name : t('scheduleProject')}
              </span>
              {repo && <span className="thread-project">{repo}</span>}
            </div>
            <p className="thread-item-title">{title}</p>
          </div>
        </div>
        <div className="thread-header-end">
          <TaskStatusIndicator status={status} />
        </div>
      </header>
      <div className="schedule-detail-meta">{meta}</div>
      {children}
    </div>
  );
}

function ScheduleDetail({
  reservation,
  botProfile,
  onBack,
  showBack,
  loadSchedule,
  onDeleted,
}: {
  reservation: ScheduleReservation;
  botProfile: BotProfile | null;
  onBack: () => void;
  showBack: boolean;
  loadSchedule: (fresh?: boolean, background?: boolean) => Promise<void>;
  onDeleted: () => void;
}) {
  const {locale, t} = useI18n();
  const time = reservation.dueAt ?? reservation.nextRunAt;
  return (
    <ScheduleDetailFrame
      title={reservation.title}
      repo={reservation.repo}
      botProfile={botProfile}
      status={reservation.enabled ? 'queued' : 'paused'}
      showBack={showBack}
      onBack={onBack}
      meta={
        <span className="schedule-detail-time tabular">
          <span className="schedule-detail-time-label">
            {reservation.dueAt !== null ? t('scheduleDue') : t('scheduleNextRun')}
          </span>
          {formatScheduleTime(time, locale)}
        </span>
      }>
      <ScheduleActions
        key={scheduleMarker(reservation.hostId, reservation.id)}
        reservation={reservation}
        loadSchedule={loadSchedule}
        onDeleted={onDeleted}
      />
      <div className="schedule-detail-body">
        <pre className="schedule-prompt">{reservation.prompt || t('scheduleNoPrompt')}</pre>
      </div>
    </ScheduleDetailFrame>
  );
}

function ScheduleTaskDetail({
  row,
  detail,
  loading,
  error,
  botProfile,
  showBack,
  onBack,
  onOpenConversation,
}: {
  row: ScheduleTaskListItem;
  detail: ScheduleTaskDetail | null;
  loading: boolean;
  error: string | null;
  botProfile: BotProfile | null;
  showBack: boolean;
  onBack: () => void;
  onOpenConversation?: (conversation: ScheduleTaskConversation) => void;
}) {
  const {locale, t} = useI18n();
  const [requestOpen, setRequestOpen] = useState(false);
  useEffect(() => {
    setRequestOpen(false);
  }, [detail?.id, detail?.state]);

  const finished = detail ? detail.state === 'finished' : row.outcome !== undefined;
  const outcome = detail?.outcome ?? row.outcome ?? null;
  const status: TaskStatus = finished ? (outcome === 'failure' ? 'failed' : 'done') : 'running';
  const title = detail?.title ?? row.title;
  const repo = detail?.repo ?? row.repo ?? null;
  const startedAt = detail?.startedAt ?? row.startedAt ?? null;
  const endedAt = detail?.endedAt ?? row.endedAt ?? null;
  const durationEnd = finished ? endedAt : Date.now();
  const elapsed =
    startedAt !== null && durationEnd !== null ? Math.max(0, durationEnd - startedAt) : null;

  return (
    <ScheduleDetailFrame
      title={title}
      repo={repo}
      botProfile={botProfile}
      status={status}
      showBack={showBack}
      onBack={onBack}
      meta={
        <div className="schedule-task-meta">
          <span className="schedule-detail-time tabular">
            <span className="schedule-detail-time-label">{t('scheduleStarted')}</span>
            {formatScheduleTime(startedAt, locale)}
          </span>
          <span className="schedule-detail-time tabular">
            <span className="schedule-detail-time-label">
              {finished ? t('scheduleDuration') : t('scheduleElapsed')}
            </span>
            {elapsed === null ? '—' : formatDuration(elapsed, t)}
          </span>
          {finished && (
            <span className="schedule-detail-time tabular">
              <span className="schedule-detail-time-label">{t('scheduleEnded')}</span>
              {formatScheduleTime(endedAt, locale)}
            </span>
          )}
        </div>
      }>
      <div className="schedule-detail-body schedule-task-body">
        {!detail && loading && (
          <div className="schedule-detail-loading" role="status">
            {t('loading')}
          </div>
        )}
        {error && (
          <div className="schedule-detail-error" role="alert">
            <p className="submit-error-bar">{t('scheduleDetailLoadFailed')}</p>
            <p className="schedule-detail-error-body">{error}</p>
          </div>
        )}
        {detail && (
          <>
            <section className="schedule-detail-section">
              <h2 className="schedule-detail-section-title">
                {finished ? t('scheduleResult') : t('scheduleLastReport')}
              </h2>
              <p className="schedule-report">{detail.lastReport || t('scheduleNoReport')}</p>
            </section>
            <section className="schedule-detail-section">
              <button
                type="button"
                className="schedule-disclosure"
                aria-expanded={requestOpen}
                onClick={() => setRequestOpen((value) => !value)}>
                {requestOpen ? (
                  <ChevronDown size={15} aria-hidden="true" />
                ) : (
                  <ChevronRight size={15} aria-hidden="true" />
                )}
                <span>{t('scheduleRequested')}</span>
              </button>
              {requestOpen && (
                <pre className="schedule-prompt schedule-task-prompt">
                  {detail.prompt || t('scheduleNoPrompt')}
                </pre>
              )}
            </section>
            {detail.pr?.url && (
              <a
                className="schedule-pr-link"
                href={detail.pr.url}
                target="_blank"
                rel="noopener noreferrer">
                {t('schedulePrLink', {number: detail.pr.number})}
              </a>
            )}
            {detail.conversation && onOpenConversation && (
              <Button
                label={t('scheduleOpenConversation')}
                size="sm"
                variant="secondary"
                onClick={() => onOpenConversation({...detail.conversation!, title})}
              />
            )}
          </>
        )}
      </div>
    </ScheduleDetailFrame>
  );
}

export function ScheduleView({
  isActive,
  keepDetailOverlay = false,
  boardCommandsRef,
  onOpenSettings,
  botOrder = [],
  botProfiles = {},
  onBotProfilesChange,
  onOpenConversation,
  resetViewTick = 0,
}: ScheduleViewProps) {
  const {locale, t} = useI18n();
  const isSplitView = useMediaQuery('(min-width: 768px) and (min-height: 480px)');
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [errorText, setErrorText] = useState<string | null>(null);
  const [needsPairing, setNeedsPairing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [running, setRunning] = useState<ScheduleRunningTask[]>([]);
  const [once, setOnce] = useState<ScheduleReservation[]>([]);
  const [recurring, setRecurring] = useState<ScheduleReservation[]>([]);
  const [finishedPreview, setFinishedPreview] = useState<ScheduleFinishedTask[]>([]);
  const [finishedRows, setFinishedRows] = useState<ScheduleFinishedTask[] | null>(null);
  const [finishedOpen, setFinishedOpen] = useState(false);
  const [finishedLoading, setFinishedLoading] = useState(false);
  const [finishedError, setFinishedError] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<ScheduleTaskDetail | null>(null);
  const [taskDetailLoading, setTaskDetailLoading] = useState(false);
  const [taskDetailError, setTaskDetailError] = useState<string | null>(null);
  const [scheduleRevision, setScheduleRevision] = useState(0);
  const [offlineHosts, setOfflineHosts] = useState<string[]>([]);
  const [showRecurring, setShowRecurring] = useState(false);
  const [botFilter, setBotFilter] = useState<string>(ALL_FILTER);
  const [initialOpenMarker] = useState(() => readScheduleOpen());
  const [selectedMarker, setSelectedMarker] = useState<string | null>(initialOpenMarker);
  const [restoreResolved, setRestoreResolved] = useState(initialOpenMarker === null);
  const [adoptRestored, setAdoptRestored] = useState(initialOpenMarker !== null);
  const [initialScroll] = useState(() => readScheduleScroll() ?? 0);
  const scheduleScrollSaver = useScrollSaver(writeScheduleScroll);
  const requestSeqRef = useRef(0);
  const hasLoadedRef = useRef(false);
  const autoSelectedRef = useRef(false);
  const prevResetTickRef = useRef(resetViewTick);
  const lastSwipeAtRef = useRef(0);
  const finishedOpenRef = useRef(false);
  const restoreLookupRef = useRef(false);

  const allReservations = useMemo(() => [...once, ...recurring], [once, recurring]);
  const selectedReservation = useMemo(() => {
    if (!selectedMarker) return null;
    return (
      allReservations.find((row) => scheduleMarker(row.hostId, row.id) === selectedMarker) ?? null
    );
  }, [allReservations, selectedMarker]);
  const selectedTaskRow = useMemo<ScheduleTaskListItem | null>(() => {
    if (!selectedMarker || selectedReservation) return null;
    const match = (rows: ScheduleTaskListItem[]) =>
      rows.find((row) => scheduleMarker(row.hostId, row.id) === selectedMarker) ?? null;
    return match(running) ?? match(finishedPreview) ?? match(finishedRows ?? []);
  }, [finishedPreview, finishedRows, running, selectedMarker, selectedReservation]);
  const selectedTask = useMemo<ScheduleTaskListItem | null>(() => {
    if (selectedReservation) return null;
    if (selectedTaskRow) return selectedTaskRow;
    if (taskDetail && selectedMarker === scheduleMarker(taskDetail.hostId, taskDetail.id)) {
      return {
        id: taskDetail.id,
        title: taskDetail.title,
        repo: taskDetail.repo,
        bot: taskDetail.bot,
        hostId: taskDetail.hostId,
        hostName: taskDetail.hostName,
        startedAt: taskDetail.startedAt,
        endedAt: taskDetail.endedAt,
        outcome: taskDetail.outcome ?? undefined,
      };
    }
    return null;
  }, [selectedMarker, selectedReservation, selectedTaskRow, taskDetail]);
  const selectedBotProfile = useMemo(() => {
    const source = selectedReservation ?? selectedTask;
    if (!source?.bot) return null;
    return resolveBotProfile(botProfiles, source.bot, {
      ...(source.hostId ? {hostId: source.hostId} : {}),
      ...(source.hostName ? {hostName: source.hostName} : {}),
    });
  }, [botProfiles, selectedReservation, selectedTask]);
  const selectedDetailMarker = selectedReservation
    ? scheduleMarker(selectedReservation.hostId, selectedReservation.id)
    : selectedTask
      ? scheduleMarker(selectedTask.hostId, selectedTask.id)
      : undefined;
  const taskDetailForSelected =
    taskDetail && selectedDetailMarker === scheduleMarker(taskDetail.hostId, taskDetail.id)
      ? taskDetail
      : null;

  const loadSchedule = useCallback(
    async (fresh = false, background = false) => {
      const seq = ++requestSeqRef.current;
      if (!background) setIsRefreshing(true);
      try {
        const resp = await window.fetch(
          withLocaleParam(fresh ? './api/schedule?fresh=1' : './api/schedule', locale),
        );
        const data = (await resp.json().catch(() => ({}))) as ScheduleResponse;
        if (seq !== requestSeqRef.current) return;
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || `${t('scheduleLoadFailed')} (HTTP ${resp.status})`);
        }
        if (data.needsPairing) {
          setNeedsPairing(true);
          setRunning([]);
          setOnce([]);
          setRecurring([]);
          setFinishedPreview([]);
          setOfflineHosts([]);
          setErrorText(null);
          setLoadState('ready');
          return;
        }
        setNeedsPairing(false);
        setRunning(Array.isArray(data.running) ? data.running : []);
        setOnce(Array.isArray(data.once) ? data.once : []);
        setRecurring(Array.isArray(data.recurring) ? data.recurring : []);
        setFinishedPreview(
          sortFinishedTasks(Array.isArray(data.finished) ? data.finished : []),
        );
        setOfflineHosts(Array.isArray(data.offlineHosts) ? data.offlineHosts : []);
        if (data.bots && typeof data.bots === 'object') {
          const profiles: Record<string, BotProfile> = {};
          for (const [name, profile] of Object.entries(data.bots)) {
            profiles[name] = createBotProfile(name, profile ?? {});
          }
          onBotProfilesChange?.(profiles);
        }
        setErrorText(null);
        setLoadState('ready');
        setScheduleRevision((value) => value + 1);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (!background) {
          setErrorText(err instanceof Error ? err.message : t('scheduleLoadFailed'));
          setLoadState((prev) => (prev === 'ready' ? 'ready' : 'error'));
        }
      } finally {
        if (seq === requestSeqRef.current) setIsRefreshing(false);
      }
    },
    [locale, onBotProfilesChange, t],
  );

  const loadFinished = useCallback(async (): Promise<ScheduleFinishedTask[] | null> => {
    setFinishedLoading(true);
    setFinishedError(null);
    try {
      const resp = await window.fetch(withLocaleParam('./api/schedule/finished', locale));
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        finished?: ScheduleFinishedTask[];
        offlineHosts?: string[];
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || t('scheduleDetailLoadFailed'));
      }
      const rows = sortFinishedTasks(Array.isArray(data.finished) ? data.finished : []);
      setFinishedRows(rows);
      if (Array.isArray(data.offlineHosts) && data.offlineHosts.length > 0) {
        setOfflineHosts((prev) => Array.from(new Set([...prev, ...data.offlineHosts!])));
      }
      return rows;
    } catch (err) {
      setFinishedError(err instanceof Error ? err.message : t('scheduleDetailLoadFailed'));
      return null;
    } finally {
      setFinishedLoading(false);
    }
  }, [locale, t]);

  useEffect(() => {
    if (!finishedOpenRef.current) return;
    void loadFinished();
  }, [scheduleRevision, loadFinished]);

  useEffect(() => {
    if (!isActive || !selectedTaskRow) return;
    const marker = scheduleMarker(selectedTaskRow.hostId, selectedTaskRow.id);
    let cancelled = false;
    setTaskDetail((prev) =>
      prev && scheduleMarker(prev.hostId, prev.id) === marker ? prev : null,
    );
    setTaskDetailLoading(true);
    setTaskDetailError(null);
    void (async () => {
      try {
        const params = new URLSearchParams({
          hostId: selectedTaskRow.hostId,
          id: selectedTaskRow.id,
        });
        const resp = await window.fetch(
          withLocaleParam(`./api/schedule/item?${params.toString()}`, locale),
        );
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          item?: ScheduleTaskDetail;
        };
        if (cancelled) return;
        if (!resp.ok || !data.ok || !data.item) {
          throw new Error(data.error || t('scheduleDetailLoadFailed'));
        }
        setTaskDetail(data.item);
      } catch (err) {
        if (!cancelled) {
          setTaskDetailError(
            err instanceof Error ? err.message : t('scheduleDetailLoadFailed'),
          );
        }
      } finally {
        if (!cancelled) setTaskDetailLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isActive, locale, selectedTaskRow, t]);

  useEffect(() => {
    if (!isActive) return;
    if (!hasLoadedRef.current) {
      hasLoadedRef.current = true;
      void loadSchedule(false);
    } else {
      void loadSchedule(false, true);
    }
  }, [isActive, loadSchedule]);

  useEffect(() => {
    if (!isActive) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void loadSchedule(false, true);
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [isActive, loadSchedule]);

  useEffect(() => {
    if (prevResetTickRef.current === resetViewTick) return;
    prevResetTickRef.current = resetViewTick;
    scheduleScrollSaver.cancel();
    autoSelectedRef.current = false;
    finishedOpenRef.current = false;
    setFinishedOpen(false);
    setFinishedRows(null);
    setFinishedError(null);
    setTaskDetail(null);
    setTaskDetailError(null);
    setTaskDetailLoading(false);
    setBotFilter(ALL_FILTER);
    setShowRecurring(false);
    setSelectedMarker(null);
    setAdoptRestored(false);
    writeScheduleOpen(null);
  }, [resetViewTick, scheduleScrollSaver]);

  useEffect(() => {
    if (loadState !== 'ready' || restoreResolved) return;
    if (!selectedMarker) {
      setRestoreResolved(true);
      return;
    }
    const known =
      allReservations.some((row) => scheduleMarker(row.hostId, row.id) === selectedMarker) ||
      running.some((row) => scheduleMarker(row.hostId, row.id) === selectedMarker) ||
      finishedPreview.some((row) => scheduleMarker(row.hostId, row.id) === selectedMarker);
    if (known) {
      setRestoreResolved(true);
      return;
    }
    if (restoreLookupRef.current) return;
    restoreLookupRef.current = true;
    let cancelled = false;
    void (async () => {
      const rows = await loadFinished();
      if (cancelled) {
        restoreLookupRef.current = false;
        return;
      }
      restoreLookupRef.current = false;
      const found = rows?.some((row) => scheduleMarker(row.hostId, row.id) === selectedMarker);
      if (!found) {
        setSelectedMarker(null);
        setAdoptRestored(false);
        writeScheduleOpen(null);
      }
      setRestoreResolved(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [
    allReservations,
    finishedPreview,
    loadFinished,
    loadState,
    restoreResolved,
    running,
    selectedMarker,
  ]);

  useEffect(() => {
    if (loadState !== 'ready' || !restoreResolved || !selectedMarker) return;
    if (selectedReservation || selectedTask) return;
    setSelectedMarker(null);
    setAdoptRestored(false);
    writeScheduleOpen(null);
  }, [loadState, restoreResolved, selectedMarker, selectedReservation, selectedTask]);

  useEffect(() => {
    if (!isSplitView || loadState !== 'ready' || !restoreResolved || autoSelectedRef.current) return;
    if (selectedReservation || selectedTask) {
      autoSelectedRef.current = true;
      return;
    }
    const first = once[0] ?? (showRecurring ? recurring[0] : undefined);
    if (!first) return;
    autoSelectedRef.current = true;
    const marker = scheduleMarker(first.hostId, first.id);
    setSelectedMarker(marker);
    setAdoptRestored(false);
    writeScheduleOpen(marker);
  }, [
    isSplitView,
    loadState,
    once,
    recurring,
    restoreResolved,
    selectedReservation,
    selectedTask,
    showRecurring,
  ]);

  const finishedFilterRows = useMemo(
    () => (finishedOpen && finishedRows !== null ? finishedRows : []),
    [finishedOpen, finishedRows],
  );

  const botNames = useMemo(() => {
    const names = new Set<string>();
    for (const row of [...running, ...once, ...recurring, ...finishedFilterRows]) {
      if (row.bot) names.add(row.bot);
    }
    const order = new Map((botOrder ?? []).map((name, index) => [name, index]));
    return Array.from(names).sort((a, b) => {
      const aOrder = order.get(a);
      const bOrder = order.get(b);
      if (aOrder !== undefined || bOrder !== undefined) {
        return (aOrder ?? Number.MAX_SAFE_INTEGER) - (bOrder ?? Number.MAX_SAFE_INTEGER);
      }
      return a.localeCompare(b);
    });
  }, [botOrder, finishedFilterRows, once, recurring, running]);

  const filterTabs = useMemo(() => {
    const hasProject = [...running, ...once, ...recurring, ...finishedFilterRows].some(
      (row) => !row.bot,
    );
    return [
      ALL_FILTER,
      ...(hasProject ? [PROJECT_FILTER] : []),
      ...botNames.map((name) => `${BOT_FILTER_PREFIX}${name}`),
    ];
  }, [botNames, finishedFilterRows, once, recurring, running]);

  const filterCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    const rows = [
      ...running,
      ...once,
      ...(showRecurring ? recurring : []),
      ...finishedFilterRows,
    ];
    for (const row of rows) {
      counts[ALL_FILTER] = (counts[ALL_FILTER] ?? 0) + 1;
      const key = row.bot ? `${BOT_FILTER_PREFIX}${row.bot}` : PROJECT_FILTER;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    return counts;
  }, [finishedFilterRows, once, recurring, running, showRecurring]);

  useEffect(() => {
    if (!filterTabs.includes(botFilter)) setBotFilter(ALL_FILTER);
  }, [botFilter, filterTabs]);

  const openReservation = useCallback((reservation: ScheduleReservation) => {
    const marker = scheduleMarker(reservation.hostId, reservation.id);
    setSelectedMarker(marker);
    setAdoptRestored(false);
    setTaskDetail(null);
    setTaskDetailError(null);
    writeScheduleOpen(marker);
  }, []);

  const openTask = useCallback((row: ScheduleTaskListItem) => {
    const marker = scheduleMarker(row.hostId, row.id);
    setSelectedMarker(marker);
    setAdoptRestored(false);
    writeScheduleOpen(marker);
  }, []);

  const closeDetail = useCallback(() => {
    setSelectedMarker(null);
    setAdoptRestored(false);
    setTaskDetail(null);
    setTaskDetailError(null);
    setTaskDetailLoading(false);
    writeScheduleOpen(null);
  }, []);

  const handleDeleted = useCallback(() => {
    autoSelectedRef.current = true;
    closeDetail();
  }, [closeDetail]);

  const handleToggleFinished = () => {
    const next = !finishedOpen;
    finishedOpenRef.current = next;
    setFinishedOpen(next);
    if (next) void loadFinished();
  };

  const isMobileDetailOpen = !isSplitView && (selectedReservation !== null || selectedTask !== null);
  useHistoryOverlay(
    (isActive || keepDetailOverlay) && isMobileDetailOpen,
    closeDetail,
    selectedDetailMarker,
    adoptRestored && isMobileDetailOpen,
  );

  useEffect(() => {
    if (!isActive || !boardCommandsRef) return;
    const rowButtons = () =>
      Array.from(
        document.querySelectorAll<HTMLButtonElement>(
          '.app-tab-pane:not(.app-tab-pane-hidden) .list-tab-panel .schedule-row-reservation',
        ),
      );
    const scrollPanel = (deltaPx: number) => {
      const panel = document.querySelector<HTMLElement>(
        '.app-tab-pane:not(.app-tab-pane-hidden) .list-tab-panel',
      );
      if (panel) {
        panel.scrollTop += deltaPx;
        return true;
      }
      return false;
    };
    const scrollDetail = (deltaPx: number) => {
      const body = document.querySelector<HTMLElement>(
        '.app-tab-pane:not(.app-tab-pane-hidden) .schedule-detail-body',
      );
      if (!body) return;
      body.scrollTop += deltaPx;
    };
    const focusRow = (button: HTMLButtonElement | undefined) => {
      if (!button) return;
      button.focus();
      button.scrollIntoView?.({block: 'nearest'});
    };
    const commands: BoardCommands = {
      moveSelection: (delta) => {
        const buttons = rowButtons();
        if (buttons.length === 0) {
          if (!scrollPanel(delta * 96)) scrollDetail(delta * 96);
          return;
        }
        const idx = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const next =
          idx === -1
            ? delta > 0
              ? 0
              : buttons.length - 1
            : Math.max(0, Math.min(buttons.length - 1, idx + delta));
        focusRow(buttons[next]);
      },
      moveEdge: (edge) => {
        const buttons = rowButtons();
        if (buttons.length === 0) {
          const panel = document.querySelector<HTMLElement>(
            '.app-tab-pane:not(.app-tab-pane-hidden) .list-tab-panel',
          );
          if (panel) panel.scrollTop = edge === 'first' ? 0 : panel.scrollHeight;
          else scrollDetail(edge === 'first' ? -1e6 : 1e6);
          return;
        }
        focusRow(edge === 'first' ? buttons[0] : buttons[buttons.length - 1]);
      },
      cycleFilter: (delta) => {
        const idx = filterTabs.indexOf(botFilter);
        if (idx === -1 || filterTabs.length === 0) return;
        const next = (idx + delta + filterTabs.length) % filterTabs.length;
        setBotFilter(filterTabs[next]!);
      },
      focusInput: () => {},
      activatePrimary: () => {
        const active = document.activeElement;
        if (
          active instanceof HTMLButtonElement &&
          active.isConnected &&
          (active.classList.contains('schedule-row-reservation') ||
            active.classList.contains('schedule-row-task'))
        ) {
          active.click();
          return;
        }
        const visibleOnce = once.filter((row) => matchesFilter(row, botFilter));
        const visibleRecurring = showRecurring
          ? recurring.filter((row) => matchesFilter(row, botFilter))
          : [];
        const first = visibleOnce[0] ?? visibleRecurring[0];
        if (first) openReservation(first);
      },
      scrollDetail: (deltaRatio) => {
        const body = document.querySelector<HTMLElement>(
          '.app-tab-pane:not(.app-tab-pane-hidden) .schedule-detail-body',
        );
        if (body) body.scrollTop += Math.round(body.clientHeight * deltaRatio);
      },
      closeSelected: () => {
        if (isMobileDetailOpen) closeDetail();
      },
      backToList: () => {
        if (!isMobileDetailOpen) return false;
        closeDetail();
        return true;
      },
      refresh: () => void loadSchedule(true),
    };
    boardCommandsRef.current = commands;
    return () => {
      if (boardCommandsRef.current === commands) boardCommandsRef.current = null;
    };
  }, [
    boardCommandsRef,
    botFilter,
    closeDetail,
    filterTabs,
    isActive,
    isMobileDetailOpen,
    loadSchedule,
    once,
    openReservation,
    recurring,
    showRecurring,
  ]);

  const matchesFilter = (row: {bot: string | null}, tab: string) => {
    if (tab === ALL_FILTER) return true;
    if (tab === PROJECT_FILTER) return !row.bot;
    return row.bot === tab.slice(BOT_FILTER_PREFIX.length);
  };

  const renderReservationRow = (
    reservation: ScheduleReservation,
    isPreview: boolean,
    isNext = false,
  ) => {
    const marker = scheduleMarker(reservation.hostId, reservation.id);
    const time = reservation.dueAt ?? reservation.nextRunAt;
    return (
      <ScheduleRow
        key={marker}
        kind="reservation"
        title={reservation.title}
        repo={reservation.repo}
        bot={reservation.bot}
        botProfile={
          reservation.bot
            ? resolveBotProfile(botProfiles, reservation.bot, {
                hostId: reservation.hostId,
                ...(reservation.hostName ? {hostName: reservation.hostName} : {}),
              })
            : null
        }
        status={reservation.enabled ? 'queued' : 'paused'}
        timeLabel={formatScheduleTime(time, locale)}
        nextLabel={isNext ? t('scheduleNext') : null}
        isPreview={isPreview}
        selected={selectedMarker === marker}
        onClick={() => openReservation(reservation)}
      />
    );
  };

  const renderFilterList = (tab: string, isPreview: boolean) => {
    const visibleRunning = running.filter((row) => matchesFilter(row, tab));
    const visibleFinished = (finishedRows ?? []).filter((row) => matchesFilter(row, tab));
    const finishedCountRows = (finishedRows ?? finishedPreview).filter((row) =>
      matchesFilter(row, tab),
    );
    const visibleOnce = once.filter((row) => matchesFilter(row, tab));
    const visibleRecurring = recurring.filter((row) => matchesFilter(row, tab));
    const nextRow = visibleOnce.find((row) => row.enabled && row.dueAt !== null);
    const nextMarker = nextRow ? scheduleMarker(nextRow.hostId, nextRow.id) : null;
    return (
      <div className="schedule-list-content">
        <section className="schedule-section" aria-label={t('scheduleRunning')}>
          <div className="schedule-section-head">
            <h2 className="schedule-section-title">{t('scheduleRunning')}</h2>
          </div>
          {visibleRunning.length === 0 ? (
            <div className="empty-state">
              <p className="empty-title">{t('scheduleEmptyRunning')}</p>
            </div>
          ) : (
            <ul className="talk-list">
              {visibleRunning.map((row) => {
                const marker = scheduleMarker(row.hostId, row.id);
                return (
                  <ScheduleRow
                    key={`${row.hostId}:${row.id}`}
                    kind="running"
                    title={row.title}
                    repo={row.repo}
                    bot={row.bot}
                    botProfile={
                      row.bot
                        ? resolveBotProfile(botProfiles, row.bot, {
                            hostId: row.hostId,
                            ...(row.hostName ? {hostName: row.hostName} : {}),
                          })
                        : null
                    }
                    status="running"
                    timeLabel={formatScheduleTime(row.startedAt, locale)}
                    isPreview={isPreview}
                    selected={selectedMarker === marker}
                    onClick={() => openTask(row)}
                  />
                );
              })}
            </ul>
          )}
        </section>

        <section className="schedule-section" aria-label={t('scheduleFinished')}>
          <div className="schedule-section-head">
            <button
              type="button"
              className="schedule-finished-toggle"
              aria-expanded={finishedOpen}
              aria-controls="schedule-finished-list"
              tabIndex={isPreview ? -1 : undefined}
              onClick={isPreview ? undefined : handleToggleFinished}>
              <span className="schedule-section-title">{t('scheduleFinished')}</span>
              <span className="schedule-finished-count tabular">{finishedCountRows.length}</span>
              {finishedOpen ? (
                <ChevronDown size={15} aria-hidden="true" />
              ) : (
                <ChevronRight size={15} aria-hidden="true" />
              )}
            </button>
          </div>
          {finishedOpen && (
            <div id="schedule-finished-list">
              {finishedLoading && finishedRows === null ? (
                <div className="schedule-finished-state" role="status">
                  {t('loading')}
                </div>
              ) : finishedError ? (
                <div className="schedule-finished-state" role="alert">
                  {finishedError}
                </div>
              ) : visibleFinished.length === 0 ? (
                <div className="empty-state">
                  <p className="empty-title">{t('scheduleEmptyFinished')}</p>
                </div>
              ) : (
                <ul className="talk-list">
                  {visibleFinished.map((row) => {
                    const marker = scheduleMarker(row.hostId, row.id);
                    return (
                      <ScheduleRow
                        key={`${row.hostId}:${row.id}`}
                        kind="finished"
                        title={row.title}
                        repo={row.repo}
                        bot={row.bot}
                        botProfile={
                          row.bot
                            ? resolveBotProfile(botProfiles, row.bot, {
                                hostId: row.hostId,
                                ...(row.hostName ? {hostName: row.hostName} : {}),
                              })
                            : null
                        }
                        status={row.outcome === 'failure' ? 'failed' : 'done'}
                        timeLabel={formatScheduleTime(row.endedAt, locale)}
                        isPreview={isPreview}
                        selected={selectedMarker === marker}
                        onClick={() => openTask(row)}
                      />
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>

        <section className="schedule-section" aria-label={t('scheduleUpcoming')}>
          <div className="schedule-section-head">
            <h2 className="schedule-section-title">{t('scheduleUpcoming')}</h2>
            <Button
              label={t('scheduleRecurringChip')}
              size="sm"
              variant={showRecurring ? 'primary' : 'secondary'}
              aria-pressed={showRecurring}
              tabIndex={isPreview ? -1 : undefined}
              onClick={isPreview ? undefined : () => setShowRecurring((value) => !value)}
            />
          </div>
          {visibleOnce.length === 0 ? (
            <div className="empty-state">
              <p className="empty-title">{t('scheduleEmptyUpcoming')}</p>
            </div>
          ) : (
            <ul className="talk-list">
              {visibleOnce.map((row) =>
                renderReservationRow(
                  row,
                  isPreview,
                  scheduleMarker(row.hostId, row.id) === nextMarker,
                ),
              )}
            </ul>
          )}
        </section>

        {showRecurring && (
          <section className="schedule-section" aria-label={t('scheduleRecurring')}>
            <div className="schedule-section-head">
              <h2 className="schedule-section-title">{t('scheduleRecurring')}</h2>
            </div>
            {visibleRecurring.length === 0 ? (
              <div className="empty-state">
                <p className="empty-title">{t('scheduleEmptyRecurring')}</p>
              </div>
            ) : (
              <ul className="talk-list">
                {visibleRecurring.map((row) => renderReservationRow(row, isPreview))}
              </ul>
            )}
          </section>
        )}
      </div>
    );
  };

  return (
    <div className={isSplitView ? 'inbox-shell inbox-shell-split' : 'inbox-shell'}>
      <div className={isSplitView ? 'inbox-workspace inbox-workspace-split' : 'inbox-workspace'}>
        {!isMobileDetailOpen && (
          <section className="list-column" aria-label={t('scheduleTitle')}>
            <header className="top-bar">
              <div className="top-bar-title-group">
                <h1 className="app-title">{t('scheduleTitle')}</h1>
              </div>
              <div className="top-bar-actions">
                {loadState === 'ready' && isRefreshing && (
                  <span className="top-bar-updating" role="status" aria-live="polite">
                    {t('updatingStatus')}
                  </span>
                )}
                <IconButton
                  label={t('scheduleRefresh')}
                  variant="ghost"
                  size="sm"
                  tooltip={t('scheduleRefresh')}
                  isDisabled={isRefreshing}
                  icon={
                    <span className={isRefreshing ? 'icon-spin' : 'icon-wrap'}>
                      <AnimatedIcon icon={RefreshCWIcon} size={16} />
                    </span>
                  }
                  onClick={() => void loadSchedule(true)}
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

            {loadState === 'ready' && filterTabs.length > 1 && !needsPairing && (
              <div className="bot-filter-bar schedule-filter-bar">
                <TabList
                  role="tablist"
                  aria-label={t('scheduleFilterAria')}
                  size="sm"
                  value={botFilter}
                  onChange={(value) => setBotFilter(String(value))}>
                  {filterTabs.map((tab) => {
                    const count = filterCounts[tab] ?? 0;
                    const endContent = <span className="tab-count tabular">{count}</span>;
                    if (tab === ALL_FILTER) {
                      return (
                        <Tab
                          key={tab}
                          value={tab}
                          label={t('filterAll')}
                          panelId="schedule-tab-panel"
                          endContent={endContent}
                        />
                      );
                    }
                    if (tab === PROJECT_FILTER) {
                      return (
                        <Tab
                          key={tab}
                          value={tab}
                          label={t('scheduleProject')}
                          isLabelHidden
                          panelId="schedule-tab-panel"
                          icon={<Folder size={16} aria-hidden="true" />}
                          endContent={endContent}
                        />
                      );
                    }
                    const bot = resolveBotProfile(botProfiles, tab.slice(BOT_FILTER_PREFIX.length));
                    return (
                      <Tab
                        key={tab}
                        value={tab}
                        label={bot.name}
                        panelId="schedule-tab-panel"
                        icon={<BotAvatar bot={bot} size="chip" />}
                        endContent={endContent}
                      />
                    );
                  })}
                </TabList>
              </div>
            )}

            {loadState === 'ready' && offlineHosts.length > 0 && (
              <div className="offline-host-strip" role="status">
                <span className="offline-host-text">
                  {t('offlineHosts', {hosts: offlineHosts.join(t('listSeparator'))})}
                </span>
                <button
                  type="button"
                  className="partial-retry-btn"
                  disabled={isRefreshing}
                  onClick={() => void loadSchedule(true)}>
                  {t('retryShort')}
                </button>
              </div>
            )}

            {needsPairing ? (
              <div className="list-swipe-surface">
                <ConnectGuide onRetry={() => void loadSchedule(true)} busy={isRefreshing} />
              </div>
            ) : loadState === 'loading' ? (
              <div className="list-swipe-surface">
                <div className="skeleton-list" aria-label={t('loading')} role="status">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="skeleton-row">
                      <Skeleton width={40} height={40} radius="rounded" index={idx} />
                      <div className="skeleton-lines">
                        <Skeleton width="42%" height={14} radius={2} index={idx} />
                        <Skeleton width="90%" height={16} radius={2} index={idx} />
                        <Skeleton width="64%" height={12} radius={2} index={idx} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : loadState === 'error' ? (
              <div className="list-swipe-surface">
                <div className="live-fatal-state" role="alert">
                  <Icon icon="warning" size="lg" color="warning" />
                  <p className="empty-title">{t('scheduleLoadFailed')}</p>
                  <p className="empty-sub">{errorText}</p>
                  <Button
                    label={t('reload')}
                    variant="primary"
                    size="sm"
                    isLoading={isRefreshing}
                    onClick={() => void loadSchedule(false)}
                  />
                </div>
              </div>
            ) : (
              <SwipeFilterPager
                activeTab={botFilter}
                tabOrder={filterTabs}
                onSelectTab={setBotFilter}
                panelId="schedule-tab-panel"
                testId="schedule-swipe-surface"
                lastSwipeAtRef={lastSwipeAtRef}
                initialScrollTop={initialScroll}
                onScrollTopChange={(top) => {
                  if (botFilter === ALL_FILTER) scheduleScrollSaver.schedule(top);
                }}
                renderContent={(tab, isPreview) => renderFilterList(tab, isPreview)}
              />
            )}
          </section>
        )}

        {isSplitView && (
          <section
            className="detail-column"
            aria-label={
              !selectedReservation && selectedTask
                ? t('scheduleTaskDetailAria')
                : t('scheduleDetailAria')
            }>
            {selectedReservation ? (
              <ScheduleDetail
                reservation={selectedReservation}
                botProfile={selectedBotProfile}
                onBack={closeDetail}
                showBack={false}
                loadSchedule={loadSchedule}
                onDeleted={handleDeleted}
              />
            ) : selectedTask ? (
              <ScheduleTaskDetail
                row={selectedTask}
                detail={taskDetailForSelected}
                loading={taskDetailLoading}
                error={taskDetailError}
                botProfile={selectedBotProfile}
                showBack={false}
                onBack={closeDetail}
                onOpenConversation={onOpenConversation}
              />
            ) : (
              <div className="detail-placeholder" />
            )}
          </section>
        )}

        {isMobileDetailOpen && selectedReservation && (
          <section className="detail-column" aria-label={t('scheduleDetailAria')}>
            <ScheduleDetail
              reservation={selectedReservation}
              botProfile={selectedBotProfile}
              onBack={closeDetail}
              showBack
              loadSchedule={loadSchedule}
              onDeleted={handleDeleted}
            />
          </section>
        )}

        {isMobileDetailOpen && !selectedReservation && selectedTask && (
          <section className="detail-column" aria-label={t('scheduleTaskDetailAria')}>
            <ScheduleTaskDetail
              row={selectedTask}
              detail={taskDetailForSelected}
              loading={taskDetailLoading}
              error={taskDetailError}
              botProfile={selectedBotProfile}
              showBack
              onBack={closeDetail}
              onOpenConversation={onOpenConversation}
            />
          </section>
        )}
      </div>
    </div>
  );
}
