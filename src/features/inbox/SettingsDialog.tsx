import {useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent} from 'react';
import {version as appVersion} from '../../../package.json';
import {Button} from '@astryxdesign/core/Button';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {Layout, LayoutContent} from '@astryxdesign/core/Layout';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {Switch} from '@astryxdesign/core/Switch';
import {ChevronDown, ChevronUp, GripVertical} from 'lucide-react';
import {AnimatedIcon} from '../../components/icons/AnimatedIcon';
import {BellIcon} from '../../components/icons/animated/bell';
import {useI18n, type Locale} from '../../i18n';
import {BotAvatar} from './BotAvatar';
import {moveBotOrder, resolveBotOrder, type ChatSortOrder} from './botOrder';
import {resolveBotProfile} from './bots';
import type {BotProfile, FontSize, OpenStyle, SubchatLimit} from './types';
import type {PushNotificationState} from './usePushNotifications';

type SettingsDialogProps = {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  colorMode: 'light' | 'dark';
  onColorModeChange: (mode: 'light' | 'dark') => void;
  fontSize: FontSize;
  onFontSizeChange: (size: FontSize) => void;
  subchatLimit: SubchatLimit;
  onSubchatLimitChange: (limit: SubchatLimit) => void;
  chatSort: ChatSortOrder;
  onChatSortChange: (order: ChatSortOrder) => void;
  botOrder: readonly string[];
  onBotOrderChange: (next: string[]) => void;
  botProfiles: Record<string, BotProfile>;
  openStyle: OpenStyle;
  onOpenStyleChange: (style: OpenStyle) => void;
  pushState: PushNotificationState;
  pushBusy: boolean;
  pushFeedback: string | null;
  onPushToggle: (enabled: boolean) => void;
  onPushTest: () => void;
  onOpenShortcuts?: () => void;
};

export function SettingsDialog({
  isOpen,
  onOpenChange,
  colorMode,
  onColorModeChange,
  fontSize,
  onFontSizeChange,
  subchatLimit,
  onSubchatLimitChange,
  chatSort,
  onChatSortChange,
  botOrder,
  onBotOrderChange,
  botProfiles,
  openStyle,
  onOpenStyleChange,
  pushState,
  pushBusy,
  pushFeedback,
  onPushToggle,
  onPushTest,
  onOpenShortcuts,
}: SettingsDialogProps) {
  const {locale, setLocale, t} = useI18n();
  const canTogglePush = pushState === 'on' || pushState === 'off';
  const orderedBotIds = useMemo(
    () => resolveBotOrder(botOrder, Object.keys(botProfiles)),
    [botOrder, botProfiles],
  );
  const orderListRef = useRef<HTMLUListElement | null>(null);
  const orderedBotIdsRef = useRef(orderedBotIds);
  orderedBotIdsRef.current = orderedBotIds;
  const onBotOrderChangeRef = useRef(onBotOrderChange);
  onBotOrderChangeRef.current = onBotOrderChange;
  const dragRef = useRef<{pointerId: number; botId: string} | null>(null);
  const [draggingBotId, setDraggingBotId] = useState<string | null>(null);

  const moveBotTo = (fromIndex: number, toIndex: number) => {
    if (fromIndex === toIndex) return;
    onBotOrderChange(moveBotOrder(orderedBotIds, fromIndex, toIndex));
  };

  const startDrag = (event: ReactPointerEvent<HTMLButtonElement>, botId: string) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    dragRef.current = {pointerId: event.pointerId, botId};
    setDraggingBotId(botId);
  };

  useEffect(() => {
    if (!draggingBotId) return;
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      const list = orderListRef.current;
      if (!list) return;
      const order = orderedBotIdsRef.current;
      const fromIndex = order.indexOf(drag.botId);
      if (fromIndex < 0) return;
      const rows = Array.from(list.querySelectorAll<HTMLElement>('[data-bot-order-row]'));
      if (rows.length === 0) return;
      let toIndex = fromIndex;
      const firstRect = rows[0]!.getBoundingClientRect();
      const lastRect = rows[rows.length - 1]!.getBoundingClientRect();
      if (event.clientY <= firstRect.top) {
        toIndex = 0;
      } else if (event.clientY >= lastRect.bottom) {
        toIndex = rows.length - 1;
      } else {
        const hit = rows.find((row) => {
          const rect = row.getBoundingClientRect();
          return event.clientY >= rect.top && event.clientY <= rect.bottom;
        });
        const hitId = hit?.getAttribute('data-bot-order-row');
        if (!hitId || hitId === drag.botId) return;
        toIndex = order.indexOf(hitId);
      }
      if (toIndex >= 0 && toIndex !== fromIndex) {
        onBotOrderChangeRef.current(moveBotOrder(order, fromIndex, toIndex));
      }
    };
    const handlePointerEnd = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      dragRef.current = null;
      setDraggingBotId(null);
    };
    const handleWindowBlur = () => {
      dragRef.current = null;
      setDraggingBotId(null);
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    window.addEventListener('blur', handleWindowBlur);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [draggingBotId]);

  const pushDescription = (() => {
    switch (pushState) {
      case 'on':
        return t('pushDescOn');
      case 'blocked':
        return t('pushDescBlocked');
      case 'ios-needs-install':
        return t('pushDescIos');
      case 'unsupported':
        return t('pushDescUnsupported');
      case 'checking':
        return t('pushDescChecking');
      case 'off':
      default:
        return t('pushDescOff');
    }
  })();

  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={440} maxHeight="90dvh">
      <Layout
        header={
          <DialogHeader
            title={t('settings')}
            subtitle={t('settingsSubtitle')}
            onOpenChange={onOpenChange}
            hasDivider
          />
        }
        content={
          <LayoutContent>
            <div className="settings-body">
              <div className="settings-group">
                <div className="settings-row" data-animate-icons>
                  <div className="settings-row-top">
                    <div className="settings-row-label">
                      <span className="settings-icon">
                        <AnimatedIcon icon={BellIcon} size={20} />
                      </span>
                      <div>
                        <p className="settings-title">{t('pushTitle')}</p>
                        <p className="settings-desc">{pushDescription}</p>
                      </div>
                    </div>
                    <Switch
                      label={t('pushTitle')}
                      isLabelHidden
                      value={pushState === 'on'}
                      isLoading={pushBusy || pushState === 'checking'}
                      isDisabled={!canTogglePush || pushBusy}
                      onChange={(checked) => onPushToggle(checked)}
                    />
                  </div>
                  {pushState === 'on' && (
                    <div className="settings-inline-actions">
                      <Button
                        label={t('pushTestBtn')}
                        variant="secondary"
                        size="sm"
                        isDisabled={pushBusy}
                        onClick={onPushTest}
                      />
                    </div>
                  )}
                  {pushFeedback && (
                    <p className="settings-feedback" role="status">
                      {pushFeedback}
                    </p>
                  )}
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:globe" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('langTitle')}</p>
                      <p className="settings-desc">{t('langDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent">
                    <SegmentedControl
                      label={t('langTitle')}
                      size="sm"
                      value={locale}
                      onChange={(val) => setLocale(val as Locale)}>
                      <SegmentedControlItem value="ja" label={t('langJapanese')} />
                      <SegmentedControlItem value="en" label={t('langEnglish')} />
                    </SegmentedControl>
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:smartphone" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('openStyleTitle')}</p>
                      <p className="settings-desc">{t('openStyleDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent">
                    <SegmentedControl
                      label={t('openStyleTitle')}
                      size="sm"
                      value={openStyle}
                      onChange={(val) => onOpenStyleChange(val as OpenStyle)}>
                      <SegmentedControlItem value="room" label={t('openStyleRoom')} />
                      <SegmentedControlItem value="sheet" label={t('openStyleSheet')} />
                    </SegmentedControl>
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:text-size" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('fontSizeTitle')}</p>
                      <p className="settings-desc">{t('fontSizeDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent">
                    <SegmentedControl
                      label={t('fontSizeTitle')}
                      size="sm"
                      value={fontSize}
                      onChange={(val) => onFontSizeChange(val as FontSize)}>
                      <SegmentedControlItem value="sm" label={t('fontSizeSmall')} />
                      <SegmentedControlItem value="md" label={t('fontSizeMedium')} />
                      <SegmentedControlItem value="lg" label={t('fontSizeLarge')} />
                    </SegmentedControl>
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:list-tree" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('subchatLimitTitle')}</p>
                      <p className="settings-desc">{t('subchatLimitDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent">
                    <SegmentedControl
                      label={t('subchatLimitTitle')}
                      size="sm"
                      value={subchatLimit}
                      onChange={(val) => onSubchatLimitChange(val as SubchatLimit)}>
                      <SegmentedControlItem value="1" label={t('subchatLimit1')} />
                      <SegmentedControlItem value="3" label={t('subchatLimit3')} />
                      <SegmentedControlItem value="5" label={t('subchatLimit5')} />
                      <SegmentedControlItem value="all" label={t('subchatLimitAll')} />
                    </SegmentedControl>
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:arrow-up-down" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('chatSortTitle')}</p>
                      <p className="settings-desc">{t('chatSortDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent">
                    <SegmentedControl
                      label={t('chatSortTitle')}
                      size="sm"
                      value={chatSort}
                      onChange={(val) => onChatSortChange(val as ChatSortOrder)}>
                      <SegmentedControlItem value="recent" label={t('chatSortRecent')} />
                      <SegmentedControlItem value="frequent" label={t('chatSortFrequent')} />
                      <SegmentedControlItem value="fixed" label={t('chatSortFixed')} />
                    </SegmentedControl>
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:list-tree" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('botOrderTitle')}</p>
                      <p className="settings-desc">{t('botOrderDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent bot-order-control">
                    <ul
                      ref={orderListRef}
                      className="bot-order-list"
                      aria-label={t('botOrderTitle')}>
                      {orderedBotIds.map((botId, index) => {
                        const profile = resolveBotProfile(botProfiles, botId);
                        const isDragging = botId === draggingBotId;
                        return (
                          <li
                            key={botId}
                            data-bot-order-row={botId}
                            className={
                              isDragging
                                ? 'bot-order-row bot-order-row-dragging'
                                : 'bot-order-row'
                            }>
                            <button
                              type="button"
                              className="bot-order-handle"
                              aria-label={t('botOrderHandleAria', {bot: profile.name})}
                              onPointerDown={(event) => startDrag(event, botId)}>
                              <GripVertical size={16} aria-hidden="true" />
                            </button>
                            <BotAvatar bot={profile} size="sm" />
                            <span className="bot-order-name">{profile.name}</span>
                            <div className="bot-order-actions">
                              <IconButton
                                label={t('botOrderMoveUpAria', {bot: profile.name})}
                                variant="ghost"
                                size="sm"
                                isDisabled={index === 0}
                                icon={<ChevronUp size={16} aria-hidden="true" />}
                                onClick={() => moveBotTo(index, index - 1)}
                              />
                              <IconButton
                                label={t('botOrderMoveDownAria', {bot: profile.name})}
                                variant="ghost"
                                size="sm"
                                isDisabled={index === orderedBotIds.length - 1}
                                icon={<ChevronDown size={16} aria-hidden="true" />}
                                onClick={() => moveBotTo(index, index + 1)}
                              />
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                </div>

                <div className="settings-row">
                  <div className="settings-row-label">
                    <span className="settings-icon">
                      <Icon icon="default:moon" size="md" />
                    </span>
                    <div>
                      <p className="settings-title">{t('themeTitle')}</p>
                      <p className="settings-desc">{t('themeDesc')}</p>
                    </div>
                  </div>
                  <div className="settings-control-indent">
                    <SegmentedControl
                      label={t('themeTitle')}
                      size="sm"
                      value={colorMode}
                      onChange={(val) => onColorModeChange(val as 'light' | 'dark')}>
                      <SegmentedControlItem value="light" label={t('themeLight')} />
                      <SegmentedControlItem value="dark" label={t('themeDark')} />
                    </SegmentedControl>
                  </div>
                </div>

                {onOpenShortcuts && (
                  <div className="settings-row">
                    <div className="settings-row-label">
                      <span className="settings-icon">
                        <Icon icon="default:keyboard" size="md" />
                      </span>
                      <div>
                        <p className="settings-title">{t('shortcutsTitle')}</p>
                        <p className="settings-desc">{t('shortcutsSubtitle')}</p>
                      </div>
                    </div>
                    <div className="settings-control-indent">
                      <Button
                        label={t('shortcutsOpenBtn')}
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          onOpenChange(false);
                          onOpenShortcuts();
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
              <p className="settings-version">
                {t('settingsVersion', {version: appVersion})}
              </p>
            </div>
          </LayoutContent>
        }
      />
    </Dialog>
  );
}
