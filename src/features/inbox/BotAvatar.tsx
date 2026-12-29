import {useImageRetry} from '../shared/useImageRetry';
import type {BotProfile} from './types';

type BotAvatarSize = 'row' | 'sm' | 'xs' | 'xs-header' | 'chip';

type BotAvatarProps = {
  bot: Pick<BotProfile, 'name' | 'monogram' | 'toneClass' | 'avatarUrl'>;
  size?: BotAvatarSize;
};

const SIZE_CLASS: Record<BotAvatarSize, string> = {
  row: 'bot-avatar',
  sm: 'bot-avatar bot-avatar-sm',
  xs: 'bot-avatar bot-avatar-xs',
  'xs-header': 'bot-avatar bot-avatar-xs-header',
  chip: 'bot-avatar bot-avatar-chip',
};

export function BotAvatar({bot, size = 'row'}: BotAvatarProps) {
  const {src, waiting, exhausted, onError} = useImageRetry(bot.avatarUrl ?? '');
  const showImage = Boolean(bot.avatarUrl && !waiting && !exhausted);

  return (
    <span className={`${SIZE_CLASS[size]} ${bot.toneClass}`} aria-hidden="true">
      {showImage ? (
        <img
          src={src}
          alt=""
          className="bot-avatar-img"
          decoding="async"
          onError={onError}
        />
      ) : (
        bot.monogram
      )}
    </span>
  );
}
