export type KeyboardMode = 'board' | 'input';

export type BoardCommands = {
  moveSelection: (delta: 1 | -1) => void;
  moveEdge: (edge: 'first' | 'last') => void;
  cycleFilter: (delta: 1 | -1) => void;
  focusInput: () => void;
  activatePrimary: () => void;
  newConversation?: () => void;
  closeSelected?: () => void;
  toggleDefer?: () => void;
  openExternal?: () => void;
  scrollDetail?: (deltaRatio: number) => void;
  backToList?: () => boolean;
  refresh: () => void;
};

const NON_TEXT_INPUT_TYPES = new Set([
  'button',
  'checkbox',
  'color',
  'file',
  'hidden',
  'image',
  'radio',
  'range',
  'reset',
  'submit',
]);

export function isEditableElement(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') return true;
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) {
    return !el.disabled && !el.hasAttribute('readonly');
  }
  if (el instanceof HTMLInputElement) {
    if (el.disabled || el.readOnly) return false;
    return !NON_TEXT_INPUT_TYPES.has((el.type || 'text').toLowerCase());
  }
  return false;
}
