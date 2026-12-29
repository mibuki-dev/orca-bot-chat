import {useMediaQuery} from '@astryxdesign/core/hooks';
import {CircleCheck, CircleDashed, CirclePause, CircleX, LoaderCircle} from 'lucide-react';
import {useI18n, type MessageKey} from '../../i18n';

export type TaskStatus = 'running' | 'queued' | 'paused' | 'done' | 'failed';

const STATUS_ICONS = {
  running: LoaderCircle,
  queued: CircleDashed,
  paused: CirclePause,
  done: CircleCheck,
  failed: CircleX,
} as const;

const STATUS_LABEL_KEYS: Record<TaskStatus, MessageKey> = {
  running: 'scheduleStatusRunning',
  queued: 'scheduleStatusQueued',
  paused: 'scheduleStatusPaused',
  done: 'scheduleStatusDone',
  failed: 'scheduleStatusFailed',
};

export function TaskStatusIndicator({status}: {status: TaskStatus}) {
  const {t} = useI18n();
  const reduceMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const label = t(STATUS_LABEL_KEYS[status]);
  const Glyph = STATUS_ICONS[status];
  const spinning = status === 'running' && !reduceMotion;

  return (
    <span
      className={`task-status task-status-${status}`}
      role="img"
      aria-label={label}
      title={label}>
      <Glyph
        size={15}
        className={spinning ? 'task-status-glyph task-status-glyph-spin' : 'task-status-glyph'}
        aria-hidden="true"
      />
    </span>
  );
}
