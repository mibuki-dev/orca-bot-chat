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

const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  pdf: 'application/pdf',
  txt: 'text/plain',
};

function guessMimeType(name: string): string {
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  return MIME_BY_EXTENSION[extension] ?? 'application/octet-stream';
}

export type EntryAttachmentSource = {
  images?: Array<{url: string; alt?: string}>;
  files?: Array<{name: string; url?: string}>;
};

export async function attachmentPayloadsFromEntry(
  entry: EntryAttachmentSource,
): Promise<Array<{name: string; mimeType: string; contentBase64: string}>> {
  const sources = [
    ...(entry.images ?? []).map((image) => ({
      name: image.alt || 'image',
      url: image.url,
    })),
    ...(entry.files ?? []).map((file) => {
      if (!file.url) throw new Error('Attachment is unavailable');
      return {name: file.name, url: file.url};
    }),
  ];
  if (sources.length === 0) return [];
  return Promise.all(
    sources.map(async (source) => {
      const response = await fetch(source.url, {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!response.ok) throw new Error('Could not load the attachment');
      const mimeType =
        response.headers.get('content-type')?.split(';')[0]?.trim() ||
        guessMimeType(source.name);
      const bytes = new Uint8Array(await response.arrayBuffer());
      return {
        name: source.name,
        mimeType,
        contentBase64: bytesToBase64(bytes),
      };
    }),
  );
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
  const [stagingCount, setStagingCount] = useState(0);

  const stageFiles = useCallback(
    async (incoming: File[]) => {
      if (incoming.length === 0) return;
      setStagingCount((count) => count + 1);
      try {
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
      } finally {
        setStagingCount((count) => Math.max(0, count - 1));
      }
    },
    [imagesOnly, setError, t],
  );

  return {
    pendingAttachments,
    setPendingAttachments,
    stageFiles,
    stagingAttachments: stagingCount > 0,
  };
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
        className="visually-hidden"
        disabled={disabled}
        onChange={handleChange}
      />
      <Paperclip size={16} aria-hidden="true" />
    </label>
  );
}
