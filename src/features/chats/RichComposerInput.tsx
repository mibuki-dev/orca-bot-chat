import {
  useCallback,
  useLayoutEffect,
  useRef,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';

type RichComposerInputProps = {
  inputRef?: RefObject<HTMLDivElement | null>;
  value: string;
  disabled?: boolean;
  placeholder: string;
  ariaLabel: string;
  className?: string;
  enterKeyHint?: 'enter' | 'done' | 'go' | 'next' | 'previous' | 'search' | 'send';
  dataInboxComposerInput?: boolean;
  onChange: (nextText: string) => void;
  onPasteFiles: (files: File[]) => void;
  onSubmitShortcut?: () => void;
  onCompositionStateChange?: (composing: boolean) => void;
};

function mimeToExt(mime: string): string {
  const sub = (mime.split('/')[1] || 'png').toLowerCase();
  if (sub === 'jpeg') return 'jpg';
  if (sub === 'svg+xml') return 'svg';
  return sub.replace(/[^a-z0-9]/g, '') || 'png';
}

function dataUrlToFile(dataUrl: string, index = 0): File | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+_-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match || !match[1] || !match[2]) return null;
  try {
    const mime = match[1].toLowerCase();
    const binary = window.atob(match[2].replace(/\s+/g, ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    if (bytes.byteLength === 0) return null;
    return new File([bytes], `pasted-${Date.now()}-${index}.${mimeToExt(mime)}`, {
      type: mime,
    });
  } catch {
    return null;
  }
}

function extractFilesFromTransfer(
  dt: Pick<DataTransfer, 'files' | 'items' | 'getData'> | null | undefined,
): File[] {
  if (!dt) return [];
  const direct = dt.files ? Array.from(dt.files).filter((f) => f && f.size > 0) : [];
  if (direct.length > 0) return direct;

  const fromItems: File[] = [];
  if (dt.items) {
    for (const item of Array.from(dt.items)) {
      if (item && item.kind === 'file') {
        const file = item.getAsFile();
        if (file && file.size > 0) {
          fromItems.push(file);
        }
      }
    }
  }
  if (fromItems.length > 0) return fromItems;

  const html = typeof dt.getData === 'function' ? dt.getData('text/html') : '';
  if (html && html.includes('data:image/')) {
    const htmlFiles: File[] = [];
    const imgRe = /<img[^>]+src=["'](data:image\/[^"']+)["']/gi;
    let m: RegExpExecArray | null;
    let idx = 0;
    while ((m = imgRe.exec(html)) !== null) {
      const f = m[1] ? dataUrlToFile(m[1], idx++) : null;
      if (f) htmlFiles.push(f);
    }
    if (htmlFiles.length > 0) return htmlFiles;
  }
  return [];
}

function readEditablePlainText(root: HTMLElement): string {
  const pieces: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      pieces.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const tag = (node as HTMLElement).tagName;
    if (tag === 'IMG') return;
    if (tag === 'BR') {
      pieces.push('\n');
      return;
    }
    const isBlock = tag === 'DIV' || tag === 'P';
    if (isBlock && pieces.length > 0 && !pieces[pieces.length - 1]!.endsWith('\n')) {
      pieces.push('\n');
    }
    for (const child of Array.from(node.childNodes)) {
      walk(child);
    }
  };
  for (const child of Array.from(root.childNodes)) {
    walk(child);
  }
  const joined = pieces.join('').replace(/\u00a0/g, ' ');
  if (joined === '\n') return '';
  if (
    joined.endsWith('\n') &&
    root.lastChild &&
    root.lastChild.nodeType === Node.ELEMENT_NODE &&
    (root.lastChild as HTMLElement).tagName === 'BR'
  ) {
    return joined.slice(0, -1);
  }
  return joined;
}

function insertPlainTextAtSelection(el: HTMLElement, text: string) {
  const sel = window.getSelection?.();
  if (!sel || sel.rangeCount === 0 || !el.contains(sel.anchorNode)) {
    el.appendChild(document.createTextNode(text));
    return;
  }
  const range = sel.getRangeAt(0);
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.collapse(true);
  sel.removeAllRanges();
  sel.addRange(range);
}

function moveCaretToEnd(el: HTMLElement) {
  const sel = window.getSelection?.();
  if (!sel) return;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  sel.removeAllRanges();
  sel.addRange(range);
}

export function RichComposerInput({
  inputRef,
  value,
  disabled = false,
  placeholder,
  ariaLabel,
  className = 'chat-composer-input',
  enterKeyHint,
  dataInboxComposerInput = false,
  onChange,
  onPasteFiles,
  onSubmitShortcut,
  onCompositionStateChange,
}: RichComposerInputProps) {
  const localRef = useRef<HTMLDivElement | null>(null);
  const composingRef = useRef(false);
  const compositionDiscardRef = useRef<string | null>(null);
  const latestValueRef = useRef(value);
  latestValueRef.current = value;

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      localRef.current = node;
      if (inputRef) {
        inputRef.current = node;
      }
    },
    [inputRef],
  );

  useLayoutEffect(() => {
    const el = localRef.current;
    if (!el) return;
    const currentText = readEditablePlainText(el);
    if (composingRef.current) {
      if (value === '' && currentText !== '') {
        compositionDiscardRef.current = currentText;
        el.textContent = '';
      }
      return;
    }
    if (currentText === value) return;
    el.textContent = value;
    if (value && document.activeElement === el) {
      moveCaretToEnd(el);
    }
  }, [value]);

  const harvestInsertedImagesAndSync = useCallback(
    (el: HTMLElement) => {
      const imgs = Array.from(el.querySelectorAll('img'));
      if (imgs.length > 0) {
        const syncFiles: File[] = [];
        imgs.forEach((img, idx) => {
          const src = img.getAttribute('src') ?? '';
          img.remove();
          if (src.startsWith('data:image/')) {
            const decoded = dataUrlToFile(src, idx);
            if (decoded) syncFiles.push(decoded);
          } else if (src.startsWith('blob:')) {
            void window
              .fetch(src)
              .then((res) => res.blob())
              .then((blob) => {
                if (blob.size > 0) {
                  const mime = blob.type || 'image/png';
                  onPasteFiles([
                    new File([blob], `pasted-${Date.now()}.${mimeToExt(mime)}`, {
                      type: mime,
                    }),
                  ]);
                }
              })
              .catch(() => {});
          }
        });
        if (syncFiles.length > 0) {
          onPasteFiles(syncFiles);
        }
      }

      const nextText = readEditablePlainText(el);
      if (!nextText && !composingRef.current && el.innerHTML !== '') {
        el.innerHTML = '';
      }
      onChange(nextText);
    },
    [onChange, onPasteFiles],
  );

  const handleInput = (event: FormEvent<HTMLDivElement>) => {
    const el = event.currentTarget;
    const discarded = compositionDiscardRef.current;
    if (
      composingRef.current &&
      discarded !== null &&
      readEditablePlainText(el).trim() === discarded.trim()
    ) {
      return;
    }
    harvestInsertedImagesAndSync(el);
  };

  const handleBeforeInput = (event: FormEvent<HTMLDivElement>) => {
    const native = event.nativeEvent as InputEvent;
    const files = extractFilesFromTransfer(native.dataTransfer);
    if (files.length === 0) return;
    event.preventDefault();
    onPasteFiles(files);
  };

  const handlePaste = (event: ClipboardEvent<HTMLDivElement>) => {
    const files = extractFilesFromTransfer(event.clipboardData);
    if (files.length > 0) {
      event.preventDefault();
      onPasteFiles(files);
      return;
    }
    const plain = event.clipboardData?.getData('text/plain') ?? '';
    if (plain) {
      event.preventDefault();
      const el = event.currentTarget;
      insertPlainTextAtSelection(el, plain);
      onChange(readEditablePlainText(el));
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !composingRef.current &&
      !event.nativeEvent.isComposing &&
      onSubmitShortcut
    ) {
      event.preventDefault();
      onSubmitShortcut();
    }
  };

  return (
    <div
      ref={setRefs}
      role="textbox"
      aria-multiline="true"
      aria-label={ariaLabel}
      aria-disabled={disabled ? 'true' : undefined}
      contentEditable={disabled ? 'false' : 'true'}
      data-placeholder={placeholder}
      data-empty={value.length === 0 ? 'true' : undefined}
      {...(dataInboxComposerInput ? {'data-inbox-composer-input': 'true'} : {})}
      enterKeyHint={enterKeyHint}
      className={className}
      onBeforeInput={handleBeforeInput}
      onInput={handleInput}
      onPaste={handlePaste}
      onKeyDown={handleKeyDown}
      onCompositionStart={() => {
        composingRef.current = true;
        compositionDiscardRef.current = null;
        onCompositionStateChange?.(true);
      }}
      onCompositionEnd={(e) => {
        composingRef.current = false;
        onCompositionStateChange?.(false);
        const el = e.currentTarget;
        const discarded = compositionDiscardRef.current;
        compositionDiscardRef.current = null;
        if (discarded !== null) {
          const desired = latestValueRef.current;
          if (desired === '') {
            if (el.textContent !== '') el.textContent = '';
            onChange('');
            return;
          }
          if (readEditablePlainText(el) !== desired) {
            el.textContent = desired;
            if (document.activeElement === el) moveCaretToEnd(el);
          }
          onChange(desired);
          return;
        }
        harvestInsertedImagesAndSync(el);
      }}
    />
  );
}
