import {useCallback, useState, type ChangeEvent} from 'react';
import {FileText, Paperclip, X} from 'lucide-react';
import {useI18n} from '../../i18n';

export type PendingAttachment = {
  id: string;
  name: string;
  mimeType: string;
  contentBase64: string;
  previewDataUrl: string | null;
};

const MAX_ATTACHMENTS = 8;
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const IMAGE_FILE_RE = /\.(png|jpe?g|gif|svg|webp|bmp|ico)$/i;

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return window.btoa(parts.join(''));
}

function isImageAttachment(file: File): boolean {
  return file.type.toLowerCase().startsWith('image/') || IMAGE_FILE_RE.test(file.name);
}

export function useAttachmentStaging({
  imagesOnly = false,
  setError,
}: {
  imagesOnly?: boolean;
  setError: (message: string | null) => void;
}) {
  const {t} = useI18n();
  const [pendingAttachments, setPendingAttachments] = useState<PendingAttachment[]>([]);

  const stageFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return;
      setError(null);
      const nextItems: PendingAttachment[] = [];
      for (const file of incoming) {
        const isImage = isImageAttachment(file);
        if (imagesOnly && !isImage) continue;
        if (file.size > MAX_ATTACHMENT_BYTES) {
          setError(t('attachmentTooLarge', {name: file.name || 'attachment'}));
          continue;
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (bytes.byteLength === 0) continue;
        const contentBase64 = bytesToBase64(bytes);
        const mimeType = file.type || (isImage ? 'image/png' : 'application/octet-stream');
        nextItems.push({
          id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          name: file.name || (isImage ? 'image.png' : 'attachment'),
          mimeType,
          contentBase64,
          previewDataUrl: isImage ? `data:${mimeType};base64,${contentBase64}` : null,
        });
      }
      if (nextItems.length === 0) return;
      setPendingAttachments((prev) => {
        const merged = [...prev, ...nextItems];
        if (merged.length > MAX_ATTACHMENTS) {
          setError(t('attachmentLimitExceeded'));
          return merged.slice(0, MAX_ATTACHMENTS);
        }
        return merged;
      });
    },
    [imagesOnly, setError, t],
  );

  return {pendingAttachments, setPendingAttachments, stageFiles};
}

export function PendingAttachmentsStrip({
  attachments,
  onRemove,
}: {
  attachments: readonly PendingAttachment[];
  onRemove: (id: string) => void;
}) {
  const {t} = useI18n();
  return (
    <div
      role="list"
      aria-label={t('pendingAttachmentsAria')}
      className="chat-attachment-strip"
      data-no-swipe-back="true">
      {attachments.map((att) => (
        <div
          key={att.id}
          role="listitem"
          className={att.previewDataUrl ? 'chat-pending-thumb-item' : 'chat-pending-file-item'}>
          {att.previewDataUrl ? (
            <img src={att.previewDataUrl} alt={att.name} className="chat-pending-thumb" />
          ) : (
            <span className="chat-pending-file-label">
              <FileText size={14} aria-hidden="true" />
              <span className="chat-pending-file-name">{att.name}</span>
            </span>
          )}
          <button
            type="button"
            className="chat-pending-remove-btn"
            aria-label={t('removeAttachmentAria', {name: att.name})}
            onClick={() => onRemove(att.id)}>
            <X size={12} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function AttachmentPickerButton({
  disabled = false,
  onFiles,
  accept,
  className = 'composer-attach-btn',
}: {
  disabled?: boolean;
  onFiles: (files: File[]) => void;
  accept?: string;
  className?: string;
}) {
  const {t} = useI18n();
  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    onFiles(files);
  };
  return (
    <label
      title={t('attachFilesAria')}
      className={
        disabled ? `${className} composer-attach-btn-disabled` : className
      }>
      <input
        type="file"
        multiple
        accept={accept}
        aria-label={t('attachFilesAria')}
        className="sr-only-file-input"
        disabled={disabled}
        onChange={handleChange}
      />
      <Paperclip size={16} aria-hidden="true" />
    </label>
  );
}
