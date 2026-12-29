import {Button} from '@astryxdesign/core/Button';
import {useI18n} from '../../i18n';

type ConnectGuideProps = {
  onRetry: () => void;
  busy?: boolean;
};

// Pre-connect screen: show only the single command to run next.
export function ConnectGuide({onRetry, busy = false}: ConnectGuideProps) {
  const {t} = useI18n();
  return (
    <div className="live-fatal-state connect-guide" data-testid="connect-guide">
      <p className="empty-title">{t('connectTitle')}</p>
      <p className="empty-sub">{t('connectDesc')}</p>
      <code className="connect-command">{t('connectCommand')}</code>
      <Button label={t('reload')} variant="primary" size="sm" isLoading={busy} onClick={onRetry} />
    </div>
  );
}
