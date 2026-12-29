import {useEffect, useRef} from 'react';

type OverlayLayer = {
  id: string;
  key?: string;
};

const STATE_KEY = '__orcaOverlay';

let nextId = 0;
let logicalStack: OverlayLayer[] = [];
const callbacks = new Map<string, () => void>();
const skippedDismiss = new Set<string>();
let reconcileScheduled = false;
let popListenerInstalled = false;
let reloadedOverlayEntryPending = false;
let adoptReloadedOverlayEntry = false;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function readHistoryState(): Record<string, unknown> {
  const state = window.history.state;
  return isRecord(state) ? state : {};
}

function readHistoryLayers(): OverlayLayer[] {
  const raw = readHistoryState()[STATE_KEY];
  if (!isRecord(raw) || !Array.isArray(raw.layers)) return [];
  return raw.layers.flatMap((layer) => {
    if (!isRecord(layer) || typeof layer.id !== 'string') return [];
    return [
      typeof layer.key === 'string' && layer.key
        ? {id: layer.id, key: layer.key}
        : {id: layer.id},
    ];
  });
}

function writeHistoryLayers(layers: OverlayLayer[], replace: boolean) {
  const state = {...readHistoryState(), [STATE_KEY]: {layers}};
  if (replace) {
    window.history.replaceState(state, '', window.location.href);
  } else {
    window.history.pushState(state, '', window.location.href);
  }
}

function makeLayer(id: string, key?: string): OverlayLayer {
  return key ? {id, key} : {id};
}

function sameLayer(a: OverlayLayer, b: OverlayLayer): boolean {
  return a.id === b.id && (a.key ?? '') === (b.key ?? '');
}

function reconcile() {
  reconcileScheduled = false;
  if (adoptReloadedOverlayEntry && reloadedOverlayEntryPending && logicalStack.length > 0) {
    writeHistoryLayers(logicalStack, true);
    adoptReloadedOverlayEntry = false;
    reloadedOverlayEntryPending = false;
    return;
  }
  const browser = readHistoryLayers();
  if (browser.length === logicalStack.length && browser.every((layer, i) => sameLayer(layer, logicalStack[i]!))) {
    return;
  }
  let common = 0;
  while (
    common < browser.length &&
    common < logicalStack.length &&
    browser[common]!.id === logicalStack[common]!.id
  ) {
    common += 1;
  }
  if (browser.length === logicalStack.length) {
    writeHistoryLayers(logicalStack, true);
    return;
  }
  if (logicalStack.length < browser.length && common === logicalStack.length) {
    window.history.go(-(browser.length - logicalStack.length));
    return;
  }
  if (logicalStack.length > browser.length && common === browser.length) {
    writeHistoryLayers(logicalStack, false);
    return;
  }
  writeHistoryLayers(logicalStack, true);
}

function scheduleReconcile() {
  if (reconcileScheduled) return;
  reconcileScheduled = true;
  queueMicrotask(reconcile);
}

function clearReloadedOverlayHistory() {
  if (typeof window === 'undefined') return;
  const layers = readHistoryLayers();
  if (layers.length === 0) return;
  reloadedOverlayEntryPending = true;
  const state = {...readHistoryState()};
  delete state[STATE_KEY];
  window.history.replaceState(
    Object.keys(state).length > 0 ? state : null,
    '',
    window.location.href,
  );
}

clearReloadedOverlayHistory();

function onPopState() {
  const actual = readHistoryLayers();
  let common = 0;
  while (
    common < logicalStack.length &&
    common < actual.length &&
    logicalStack[common]!.id === actual[common]!.id
  ) {
    common += 1;
  }
  const removed = logicalStack.slice(common);
  logicalStack = actual.map((layer) => ({...layer}));
  for (const layer of removed) {
    const callback = callbacks.get(layer.id);
    callbacks.delete(layer.id);
    if (!skippedDismiss.delete(layer.id)) callback?.();
  }
  for (const id of Array.from(skippedDismiss)) {
    if (!logicalStack.some((layer) => layer.id === id)) skippedDismiss.delete(id);
  }
}

function ensurePopListener() {
  if (popListenerInstalled || typeof window === 'undefined') return;
  window.addEventListener('popstate', onPopState);
  popListenerInstalled = true;
}

function attachLayer(id: string, onDismiss: () => void, key?: string, adopt?: boolean) {
  ensurePopListener();
  callbacks.set(id, onDismiss);
  const index = logicalStack.findIndex((layer) => layer.id === id);
  if (index === -1) {
    logicalStack = [...logicalStack, makeLayer(id, key)];
    if (adopt && reloadedOverlayEntryPending && logicalStack.length === 1) {
      adoptReloadedOverlayEntry = true;
    }
    scheduleReconcile();
    return;
  }
  if ((logicalStack[index]!.key ?? '') !== (key ?? '')) {
    logicalStack = logicalStack.map((layer, i) => (i === index ? makeLayer(id, key) : layer));
    scheduleReconcile();
  }
}

function dismissLayerById(id: string) {
  const index = logicalStack.findIndex((layer) => layer.id === id);
  if (index === -1) return;
  for (const layer of logicalStack.slice(index)) {
    callbacks.delete(layer.id);
    skippedDismiss.add(layer.id);
  }
  logicalStack = logicalStack.slice(0, index);
  scheduleReconcile();
}

export function useHistoryOverlay(
  active: boolean,
  onDismiss: () => void,
  key?: string,
  adoptReloadedEntry = false,
) {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const layerIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (active) {
      if (!layerIdRef.current) {
        nextId += 1;
        layerIdRef.current = `ovl-${nextId}-${Date.now().toString(36)}`;
      }
      attachLayer(layerIdRef.current, () => onDismissRef.current(), key, adoptReloadedEntry);
      return;
    }
    if (layerIdRef.current) {
      const id = layerIdRef.current;
      layerIdRef.current = null;
      dismissLayerById(id);
    }
  }, [active, adoptReloadedEntry, key]);

  useEffect(
    () => () => {
      const id = layerIdRef.current;
      layerIdRef.current = null;
      if (id) dismissLayerById(id);
    },
    [],
  );
}
