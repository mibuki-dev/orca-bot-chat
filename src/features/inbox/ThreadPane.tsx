import {useMemo, useRef, useState, type DragEvent} from 'react';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {useAnimatedLayout} from '@astryxdesign/core/hooks';
import {Icon} from '@astryxdesign/core/Icon';
import {IconButton} from '@astryxdesign/core/IconButton';
import {FileText, LoaderCircle, Mic, Square} from 'lucide-react';
import {useHistoryOverlay} from '../../components/patterns/historyOverlay';
import {AnimatedIcon} from '../../components/icons/AnimatedIcon';
import {ArrowLeftIcon} from '../../components/icons/animated/arrow-left';
import {ClockIcon} from '../../components/icons/animated/clock';
import {MailCheckIcon} from '../../components/icons/animated/mail-check';
import {RotateCCWIcon} from '../../components/icons/animated/rotate-ccw';
import {SendIcon} from '../../components/icons/animated/send';
import {localizeAgeLabel, useI18n} from '../../i18n';
import {renderInlineMarkdown, renderOrcaMarkdown} from '../chats/OrcaMarkdown';
import {RichComposerInput} from '../chats/RichComposerInput';
import {
  AttachmentPickerButton,
  PendingAttachmentsStrip,
  useAttachmentStaging,
  type PendingAttachment,
} from '../chats/attachments';
import {handleExternalLinkClick} from '../links/externalLink';
import {useDraftPresence} from '../shared/draftPresence';
import {usePersistedScroll} from '../shared/useScrollMemory';
import {
  itemMarker,
  readInboxThreadScroll,
  writeInboxThreadScroll,
} from '../shared/viewState';
import {LinkSiteIcon} from '../links/LinkSiteIcon';
import {RetryableImage} from '../shared/RetryableImage';
import {displayLinkLabel} from '../links/linkSite';
import {useVoiceInput} from '../voice/useVoiceInput';
import {BotAvatar} from './BotAvatar';
import {resolveBotProfile} from './bots';
import type {BotProfile, DecisionQuestion, InboxItem, ItemAttachmentImage, QuickOption} from './types';

type ThreadPaneProps = {
  item: InboxItem;
  botProfiles: Record<string, BotProfile>;
  isSubmitting: boolean;
  submitError: string | null;
  remainingUnreadCount: number;
  showBackButton: boolean;
  onBack: () => void;
  onMarkUnread: (item: InboxItem) => void;
  onToggleLater: (item: InboxItem, nextDeferred: boolean) => void;
  onAnswer: (
    item: InboxItem,
    answerText: string,
    displayAnswer?: string,
    attachments?: readonly PendingAttachment[],
  ) => Promise<boolean>;
  compact?: boolean;
};

// Ignore second taps right after opening so they do not hit reply choices by mistake.
const IGNORE_TAPS_AFTER_OPEN_MS = 400;

function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb >= 10 ? Math.round(kb) : Math.round(kb * 10) / 10} KB`;
  const mb = kb / 1024;
  return `${mb >= 10 ? Math.round(mb) : Math.round(mb * 10) / 10} MB`;
}

function composeMultiDecisionComment(
  decisions: readonly DecisionQuestion[],
  picks: readonly string[],
  freeNote: string,
  acknowledgeText: string,
): string {
  const note = freeNote.trim();
  if (decisions.length === 0) {
    return note || acknowledgeText;
  }
  if (decisions.length === 1) {
    const picked = (picks[0] ?? '').trim();
    return picked && note ? `${picked}\n${note}` : picked || note;
  }
  const lines = decisions.flatMap((d, idx) => {
    const ans = (picks[idx] ?? '').replace(/\s+/g, ' ').trim();
    if (!ans) return [];
    const qHead = d.question.replace(/\s+/g, ' ').trim();
    return [`${qHead} → ${ans}`];
  });
  if (note) {
    const safeNote = note
      .split('\n')
      .map((line) => (line.includes('→') ? `> ${line}` : line))
      .join('\n');
    lines.push(safeNote);
  }
  return lines.join('\n');
}

export function ThreadPane({
  item,
  botProfiles,
  isSubmitting,
  submitError,
  remainingUnreadCount,
  showBackButton,
  onBack,
  onMarkUnread,
  onToggleLater,
  onAnswer,
  compact = false,
}: ThreadPaneProps) {
  const {locale, t} = useI18n();
  const [note, setNote] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const {pendingAttachments, setPendingAttachments, stageFiles} = useAttachmentStaging({
    imagesOnly: true,
    setError: setAttachmentError,
  });
  useDraftPresence(note.trim().length > 0 || pendingAttachments.length > 0);
  const noteInputRef = useRef<HTMLDivElement | null>(null);
  const {voiceState, toggleVoice} = useVoiceInput({
    lang: locale === 'en' ? 'en-US' : 'ja-JP',
    unsupportedMessage: t('voiceUnsupported'),
    onTranscribed: (spoken) => {
      setVoiceError(null);
      setNote((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
      noteInputRef.current?.focus();
    },
    onError: (msg) => setVoiceError(msg),
  });
  const messagesRef = useRef<HTMLDivElement>(null);
  const itemStoreKey = itemMarker(item.hostId, item.uid);
  const onMessagesScroll = usePersistedScroll(messagesRef, {
    ready: true,
    read: () => readInboxThreadScroll(itemStoreKey),
    write: (px) => writeInboxThreadScroll(itemStoreKey, px),
  });
  const [previewImage, setPreviewImage] = useState<ItemAttachmentImage | null>(null);
  const [openedAt] = useState(() => performance.now());
  const animatedLayout = useAnimatedLayout({containerRef: messagesRef});
  useHistoryOverlay(previewImage !== null, () => setPreviewImage(null), 'image-preview');

  const bot: BotProfile = resolveBotProfile(botProfiles, item.botId, {
    orcaBotId: item.orcaBotId ?? '',
  });

  const decisions: readonly DecisionQuestion[] = useMemo(() => {
    if (item.decisions && item.decisions.length > 0) {
      return item.decisions;
    }
    if (item.options.length > 0) {
      return [{question: item.question, options: item.options}];
    }
    return [];
  }, [item.decisions, item.options, item.question]);

  const [multiPicks, setMultiPicks] = useState<string[]>(() =>
    decisions.map((d) => {
      const rec = d.options.find((o) => o.recommended) ?? d.options[0];
      return rec ? (rec.rawLabel ?? rec.label) : '';
    }),
  );

  const cannotAct = () =>
    isSubmitting || performance.now() - openedAt < IGNORE_TAPS_AFTER_OPEN_MS;

  const submitAnswerAndClearNote = (
    wireText: string,
    displayAnswer?: string,
    attachments?: readonly PendingAttachment[],
  ) => {
    const savedNote = note;
    if (savedNote) setNote('');
    void onAnswer(item, wireText, displayAnswer, attachments)
      .then((ok) => {
        if (!ok && savedNote) setNote(savedNote);
      })
      .catch(() => {
        if (savedNote) setNote(savedNote);
      });
  };

  const submitSingleOption = (option: QuickOption) => {
    if (cannotAct()) return;
    const rawValue = option.rawLabel ?? option.label;
    const trimmed = note.trim();
    const wireText = trimmed ? `${rawValue}\n${trimmed}` : rawValue;
    const display = trimmed ? `${option.label} — ${trimmed}` : option.label;
    submitAnswerAndClearNote(wireText, display, pendingAttachments);
  };

  const submitMultiDecisions = () => {
    if (cannotAct()) return;
    const wireText = composeMultiDecisionComment(decisions, multiPicks, note, t('acknowledgeNote'));
    if (!wireText) return;
    submitAnswerAndClearNote(wireText, wireText, pendingAttachments);
  };

  const submitFreeText = () => {
    if (cannotAct()) return;
    const trimmed = note.trim();
    if (!trimmed && pendingAttachments.length === 0) return;
    submitAnswerAndClearNote(trimmed, trimmed, pendingAttachments);
  };

  const submitAcknowledge = () => {
    if (cannotAct()) return;
    submitAnswerAndClearNote(
      note.trim() || t('acknowledgeNote'),
      undefined,
      pendingAttachments,
    );
  };

  const canStageAttachments = item.status === 'needs_you' && !isSubmitting;
  const handlePaneDrop = (event: DragEvent<HTMLDivElement>) => {
    if (!canStageAttachments) return;
    const files = event.dataTransfer?.files ? Array.from(event.dataTransfer.files) : [];
    if (files.length === 0) return;
    event.preventDefault();
    void stageFiles(files);
  };

  const toggleLater = () => {
    if (cannotAct()) return;
    onToggleLater(item, !item.deferred);
  };

  const isMulti = decisions.length > 1;
  const allMultiPicked = isMulti && multiPicks.every((val) => Boolean(val.trim()));

  const renderLinks = (links: InboxItem['links'], beforeQuestion = false) => {
    const asChips = links.length >= 2;
    const baseClass = asChips ? 'bubble-links bubble-links-chips' : 'bubble-links';
    return (
      <div className={beforeQuestion ? `${baseClass} bubble-links-lead` : baseClass}>
        {links.map((link) => (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className={asChips ? 'context-link-chip' : 'context-link-card'}
            onClick={(event) => handleExternalLinkClick(event, link.url)}>
            <span className="context-link-main">
              <LinkSiteIcon href={link.url} />
              <span className="context-link-text">
                {displayLinkLabel(link.label, link.url) === 'Open link'
                  ? t('linkOpenLabel')
                  : displayLinkLabel(link.label, link.url)}
              </span>
            </span>
            <Icon icon="externalLink" size={asChips ? 'xsm' : 'sm'} />
          </a>
        ))}
      </div>
    );
  };

  const renderFiles = () => {
    if (!item.files || item.files.length === 0) return null;
    return (
      <div className="bubble-files">
        {item.files.map((file, index) => {
          const key = `${file.name}-${index}`;
          if (!file.url) {
            return (
              <div
                key={key}
                className="attachment-file-card attachment-file-card-disabled"
                aria-disabled="true"
                title={file.name}>
                <FileText size={16} aria-hidden="true" className="attachment-file-icon" />
                <span className="attachment-file-name">{file.name}</span>
                <span className="attachment-file-meta">
                  {file.missing ? t('attachmentMissing') : t('attachmentUnavailable')}
                </span>
              </div>
            );
          }
          const sizeLabel = typeof file.size === 'number' ? formatFileSize(file.size) : '';
          const isPdf = /\.pdf$/i.test(file.name);
          return (
            <a
              key={key}
              href={file.url}
              className="attachment-file-card"
              title={file.name}
              {...(isPdf
                ? {target: '_blank', rel: 'noopener noreferrer'}
                : {download: file.name})}>
              <FileText size={16} aria-hidden="true" className="attachment-file-icon" />
              <span className="attachment-file-name">{file.name}</span>
              {sizeLabel && <span className="attachment-file-meta tabular">{sizeLabel}</span>}
            </a>
          );
        })}
      </div>
    );
  };

  const renderMultiDecisions = () => (
    <div className="multi-decisions-box">
      {decisions.map((decision, dIndex) => (
        <div key={decision.question} className="multi-decision-card">
          <p className="multi-decision-q">
            <span className="tabular">{dIndex + 1}.</span>{' '}
            {renderInlineMarkdown(decision.question)}
          </p>
          <div className="multi-options-list">
            {decision.options.map((opt) => {
              const rawVal = opt.rawLabel ?? opt.label;
              const picked = multiPicks[dIndex] === rawVal;
              return (
                <button
                  key={rawVal}
                  type="button"
                  disabled={isSubmitting}
                  aria-pressed={picked}
                  className={picked ? 'multi-opt-btn multi-opt-picked' : 'multi-opt-btn'}
                  onClick={() =>
                    setMultiPicks((prev) => prev.map((v, idx) => (idx === dIndex ? rawVal : v)))
                  }>
                  <span className="reply-choice-inline">
                    <span className="reply-choice-label">{opt.label}</span>
                    {opt.detail && <span className="reply-choice-detail">{opt.detail}</span>}
                  </span>
                  {opt.recommended && <span className="recommended-tag">{t('recommended')}</span>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={compact ? 'thread-pane thread-pane-compact' : 'thread-pane'}
      onDragOver={(event) => {
        if (canStageAttachments && event.dataTransfer?.types?.includes('Files')) {
          event.preventDefault();
        }
      }}
      onDrop={handlePaneDrop}>
      {!compact && (
        <header className="thread-header">
          <div className="thread-header-start">
            {showBackButton && (
              <button
                type="button"
                className="back-pill-btn"
                onClick={onBack}
                aria-label={t('backToList')}>
                <AnimatedIcon icon={ArrowLeftIcon} size={16} />
                {remainingUnreadCount > 0 && (
                  <span className="back-unread-count">{remainingUnreadCount}</span>
                )}
              </button>
            )}
            <BotAvatar bot={bot} size="xs-header" />
            <div className="thread-header-titles">
              <p className="thread-item-title">
                <span className="thread-bot-name">{bot.name}</span>
                <span className="thread-meta-sep"> · </span>
                <span className="tabular">#{item.number}</span> {item.title}
              </p>
            </div>
          </div>
          {item.status === 'needs_you' && (
            <div className="thread-header-end">
              <IconButton
                label={t('markUnread')}
                variant="ghost"
                size="sm"
                tooltip={t('markUnreadTooltip')}
                icon={<AnimatedIcon icon={MailCheckIcon} size={16} />}
                onClick={() => onMarkUnread(item)}
              />
            </div>
          )}
        </header>
      )}

      <div ref={messagesRef} className="thread-messages" onScroll={onMessagesScroll}>
        {compact && (
          <div className="sheet-item-heading">
            <BotAvatar bot={bot} size="sm" />
            <div className="sheet-item-meta">
              <div className="thread-header-top">
                <span className="thread-bot-name">{bot.name}</span>
                <span className="thread-meta-sep">·</span>
                <span className="thread-project">{item.project}</span>
                <span className="thread-meta-sep">·</span>
                <span className="thread-time tabular">{localizeAgeLabel(item.updatedLabel, locale)}</span>
              </div>
              <p className="thread-item-title">
                <span className="tabular">#{item.number}</span> {item.title}
              </p>
            </div>
          </div>
        )}

        <div className="message-row">
          <div className="message-stack">
            {compact ? (
              <>
                <div className="bubble bubble-question">
                  {isMulti && <p className="bubble-summary">{renderInlineMarkdown(item.summary)}</p>}
                  {item.links.length > 0 && renderLinks(item.links, !isMulti)}
                  {renderFiles()}
                  {!isMulti && (
                    <p className="question-main-text">{renderInlineMarkdown(item.question)}</p>
                  )}
                  <div className="bubble-details">
                    <Collapsible
                      defaultIsOpen={false}
                      animatedLayout={animatedLayout}
                      trigger={<span className="details-trigger">{t('summaryAndBg')}</span>}>
                      <div className="details-body">
                        {renderOrcaMarkdown(
                          isMulti || !item.summary || item.fullContext.startsWith(item.summary)
                            ? item.fullContext
                            : `${item.summary}\n\n${item.fullContext}`,
                        )}
                      </div>
                    </Collapsible>
                  </div>
                </div>
                {isMulti && renderMultiDecisions()}
              </>
            ) : (
              <>
                <div className="bubble bubble-context">
                  <p className="bubble-summary">{renderInlineMarkdown(item.summary)}</p>
                  {item.links.length > 0 && renderLinks(item.links)}
                  {item.images && item.images.length > 0 && (
                    <div className="bubble-images">
                      {item.images.map((img) => (
                        <button
                          key={img.url}
                          type="button"
                          className="attachment-thumb"
                          aria-haspopup="dialog"
                          onClick={() => setPreviewImage(img)}>
                          <RetryableImage src={img.url} alt={img.name} loading="lazy" />
                        </button>
                      ))}
                    </div>
                  )}
                  {renderFiles()}
                  <div className="bubble-details">
                    <Collapsible
                      defaultIsOpen={false}
                      animatedLayout={animatedLayout}
                      trigger={<span className="details-trigger">{t('detailsAndBg')}</span>}>
                      <div className="details-body">{renderOrcaMarkdown(item.fullContext)}</div>
                    </Collapsible>
                  </div>
                </div>

                {isMulti ? (
                  renderMultiDecisions()
                ) : (
                  <div className="bubble bubble-question">
                    <div className="question-kicker">
                      <span>{t('questionKicker')}</span>
                      <span className="tabular">{localizeAgeLabel(item.updatedLabel, locale)}</span>
                    </div>
                    <p className="question-main-text">{renderInlineMarkdown(item.question)}</p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {item.status === 'answered' && item.answerText && (
          <div className="message-row message-row-owner">
            <div className="bubble bubble-owner">
              <p className="owner-answer-text">{renderInlineMarkdown(item.answerText)}</p>
              <div className="owner-answer-meta">
                <Icon icon="check" size="xsm" />
                <span>{item.answeredAtLabel ?? t('sentBadge')}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {item.status === 'needs_you' ? (
        <footer className="reply-dock" aria-label={t('replyDockAria')}>
          <div className="reply-dock-inner">
            {(submitError || voiceError || attachmentError) && (
              <div className="submit-error-bar" role="alert">
                <Icon icon="error" size="sm" />
                <span>
                  {submitError
                    ? `${t('sendFailedPrefix')}${submitError}`
                    : attachmentError ?? voiceError}
                </span>
              </div>
            )}

            {isMulti ? (
              <button
                type="button"
                disabled={isSubmitting || !allMultiPicked}
                className="multi-submit-primary-btn"
                onClick={submitMultiDecisions}>
                {isSubmitting ? t('sending') : t('sendAllMulti', {count: decisions.length})}
              </button>
            ) : decisions.length === 1 ? (
              <div className="choice-grid">
                {decisions[0].options.map((option) => (
                  <button
                    key={option.rawLabel ?? option.label}
                    type="button"
                    disabled={isSubmitting}
                    className={
                      option.recommended
                        ? 'reply-choice-btn reply-choice-recommended'
                        : 'reply-choice-btn'
                    }
                    onClick={() => submitSingleOption(option)}>
                    <span className="reply-choice-inline">
                      <span className="reply-choice-label">
                        {isSubmitting ? t('sending') : option.label}
                      </span>
                      {option.detail && (
                        <span className="reply-choice-detail">{option.detail}</span>
                      )}
                    </span>
                    {option.recommended && <span className="recommended-tag">{t('recommended')}</span>}
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                disabled={isSubmitting}
                className="multi-submit-primary-btn"
                onClick={submitAcknowledge}>
                {isSubmitting ? t('sending') : t('acknowledgeBtn')}
              </button>
            )}

            {pendingAttachments.length > 0 && (
              <PendingAttachmentsStrip
                attachments={pendingAttachments}
                onRemove={(id) =>
                  setPendingAttachments((prev) => prev.filter((entry) => entry.id !== id))
                }
              />
            )}

            <form
              className="composer-row"
              onSubmit={(event) => {
                event.preventDefault();
                submitFreeText();
              }}>
              <button
                type="button"
                disabled={isSubmitting}
                className={item.deferred ? 'later-action-btn later-action-active' : 'later-action-btn'}
                onClick={toggleLater}>
                <AnimatedIcon icon={item.deferred ? RotateCCWIcon : ClockIcon} size={14} />
                <span>{item.deferred ? t('backToQueue') : t('filterLater')}</span>
              </button>
              <AttachmentPickerButton
                disabled={isSubmitting}
                accept="image/*"
                onFiles={(files) => void stageFiles(files)}
              />
              <RichComposerInput
                inputRef={noteInputRef}
                value={note}
                onChange={setNote}
                onPasteFiles={(files) => void stageFiles(files)}
                onSubmitShortcut={submitFreeText}
                disabled={isSubmitting}
                placeholder={t('freeNotePlaceholder')}
                ariaLabel={t('freeNoteAria')}
                className="composer-native-input"
                enterKeyHint="send"
                dataInboxComposerInput
              />
              <button
                type="button"
                aria-label={
                  voiceState === 'recording'
                    ? t('voiceStopAria')
                    : voiceState === 'transcribing'
                      ? t('voiceTranscribingAria')
                      : t('voiceStartAria')
                }
                aria-pressed={voiceState === 'recording'}
                disabled={isSubmitting || voiceState === 'transcribing'}
                className={
                  voiceState === 'recording'
                    ? 'composer-mic-btn composer-mic-btn-recording'
                    : 'composer-mic-btn'
                }
                onClick={() => void toggleVoice()}>
                {voiceState === 'recording' ? (
                  <Square size={14} aria-hidden="true" />
                ) : voiceState === 'transcribing' ? (
                  <span className="icon-spin">
                    <LoaderCircle size={15} aria-hidden="true" />
                  </span>
                ) : (
                  <Mic size={15} aria-hidden="true" />
                )}
              </button>
              <button
                type="submit"
                aria-label={t('sendFreeNoteAria')}
                disabled={isSubmitting || (!note.trim() && pendingAttachments.length === 0)}
                className="composer-send-btn">
                <AnimatedIcon icon={SendIcon} size={15} />
              </button>
            </form>
          </div>
        </footer>
      ) : (
        <footer className="reply-dock reply-dock-settled">
          <div className="reply-dock-inner reply-dock-settled-inner">
            <span className="settled-caption">
              {t('settledCaption')}
            </span>
          </div>
        </footer>
      )}

      {previewImage && (
        <Dialog
          isOpen
          onOpenChange={(open) => {
            if (!open) setPreviewImage(null);
          }}
          width={640}
          maxHeight="90dvh">
          <div className="image-preview">
            <DialogHeader
              title={previewImage.name}
              onOpenChange={(open) => {
                if (!open) setPreviewImage(null);
              }}
            />
            <RetryableImage
              className="image-preview-img"
              src={previewImage.url}
              alt={previewImage.name}
            />
          </div>
        </Dialog>
      )}
    </div>
  );
}
