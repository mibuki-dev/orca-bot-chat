import {renderSVG} from 'uqr';

const TAILSCALE_DOWNLOAD = 'https://tailscale.com/download';

export type PhoneState =
  | {state: 'ready'; url: string; host: string}
  | {state: 'needs-install'}
  | {state: 'needs-login'; command: string}
  | {state: 'needs-serve'; command: string};

export type PluginStatus = {
  running: boolean;
  port: number;
  localUrl: string;
  error: string | null;
  phone: PhoneState;
};

type FrameOrca = {
  plugin: {
    request(name: string, input?: unknown, options?: {timeoutMs?: number}): Promise<unknown>;
  };
  shell?: {
    openExternal(url: string): Promise<unknown>;
  };
};

export type PanelController = {
  refresh(): Promise<void>;
  destroy(): void;
};

declare global {
  interface Window {
    orca?: FrameOrca;
  }
}

function parsePhone(value: unknown): PhoneState | null {
  if (!value || typeof value !== 'object' || !('state' in value)) return null;
  if (
    value.state === 'ready' &&
    'url' in value &&
    typeof value.url === 'string' &&
    'host' in value &&
    typeof value.host === 'string'
  ) {
    return {state: 'ready', url: value.url, host: value.host};
  }
  if (value.state === 'needs-install') return {state: 'needs-install'};
  if (
    (value.state === 'needs-login' || value.state === 'needs-serve') &&
    'command' in value &&
    typeof value.command === 'string'
  ) {
    return {state: value.state, command: value.command};
  }
  return null;
}

function parseStatus(value: unknown): PluginStatus | null {
  if (!value || typeof value !== 'object') return null;
  if (!('running' in value) || typeof value.running !== 'boolean') return null;
  if (!('port' in value) || typeof value.port !== 'number') return null;
  if (!('localUrl' in value) || typeof value.localUrl !== 'string') return null;
  if (!('error' in value) || (value.error !== null && typeof value.error !== 'string')) return null;
  if (!('phone' in value)) return null;
  const phone = parsePhone(value.phone);
  if (!phone) return null;
  return {running: value.running, port: value.port, localUrl: value.localUrl, error: value.error, phone};
}

function errorText(code: string | null, port: number): string {
  if (!code) return '';
  if (code === 'port-in-use') return `Port ${port} is in use`;
  if (code === 'stop-failed') return 'Could not stop';
  return 'Could not start';
}

export function mountPanel(root: HTMLElement, orca: FrameOrca, options: {pollMs?: number} = {}): PanelController {
  root.textContent = '';
  const wrap = document.createElement('div');
  wrap.className = 'wrap';

  const head = document.createElement('div');
  head.className = 'head';
  const state = document.createElement('span');
  state.className = 'state';
  state.dataset.state = 'stopped';
  const dot = document.createElement('span');
  dot.className = 'dot';
  const label = document.createElement('span');
  label.className = 'state-label';
  label.textContent = 'Stopped';
  state.append(dot, label);
  const action = document.createElement('button');
  action.className = 'action';
  action.type = 'button';
  action.textContent = 'Start';
  head.append(state, action);

  const error = document.createElement('div');
  error.className = 'error';
  error.setAttribute('role', 'alert');

  const phone = document.createElement('div');
  phone.className = 'phone';

  wrap.append(head, error, phone);
  root.append(wrap);

  let current: PluginStatus | null = null;
  let busy: 'start' | 'stop' | null = null;
  let fetching = false;
  let lastPhoneHtml = '';

  function renderPhone(status: PluginStatus) {
    const info = status.phone;
    const phoneKey = JSON.stringify(info);
    if (phoneKey === lastPhoneHtml) return;
    lastPhoneHtml = phoneKey;
    phone.textContent = '';
    if (info.state === 'ready') {
      const qr = document.createElement('div');
      qr.className = 'qr';
      qr.innerHTML = renderSVG(info.url, {ecc: 'M', border: 2});
      const url = document.createElement('code');
      url.className = 'phone-url';
      url.textContent = info.url;
      phone.append(qr, url);
      return;
    }
    const next = document.createElement('div');
    next.className = 'next';
    const nextLabel = document.createElement('span');
    nextLabel.className = 'next-label';
    nextLabel.textContent = 'Next step';
    next.append(nextLabel);
    if (info.state === 'needs-install') {
      if (orca.shell) {
        const install = document.createElement('button');
        install.className = 'install';
        install.type = 'button';
        install.textContent = 'Install Tailscale';
        install.addEventListener('click', () => {
          void orca.shell?.openExternal(TAILSCALE_DOWNLOAD);
        });
        next.append(install);
      } else {
        const command = document.createElement('code');
        command.className = 'command';
        command.textContent = TAILSCALE_DOWNLOAD;
        next.append(command);
      }
    } else {
      const command = document.createElement('code');
      command.className = 'command';
      command.textContent = info.command;
      next.append(command);
    }
    phone.append(next);
  }

  function render() {
    const running = Boolean(current?.running);
    state.dataset.state = running ? 'running' : 'stopped';
    label.textContent = running ? 'Running' : 'Stopped';
    action.dataset.action = running ? 'stop' : 'start';
    if (busy === 'start') {
      action.textContent = 'Starting…';
      action.disabled = true;
    } else if (busy === 'stop') {
      action.textContent = 'Stopping…';
      action.disabled = true;
    } else {
      action.textContent = running ? 'Stop' : 'Start';
      action.disabled = current === null;
    }
    error.textContent = current ? errorText(current.error, current.port) : '';
    if (current) renderPhone(current);
  }

  function apply(value: unknown) {
    const next = parseStatus(value);
    if (!next) return;
    current = next;
    render();
  }

  async function refresh() {
    if (fetching) return;
    fetching = true;
    try {
      apply(await orca.plugin.request('status', undefined, {timeoutMs: 10_000}));
    } catch {
      // Worker may still be starting; the next poll retries.
    } finally {
      fetching = false;
    }
  }

  action.addEventListener('click', () => {
    if (busy || !current) return;
    const kind: 'start' | 'stop' = current.running ? 'stop' : 'start';
    busy = kind;
    render();
    void (async () => {
      try {
        const result = await orca.plugin.request(kind, undefined, {timeoutMs: 30_000});
        apply(result);
      } catch {
        if (current) {
          current = {...current, error: kind === 'stop' ? 'stop-failed' : 'start-failed'};
        }
      } finally {
        busy = null;
        render();
      }
    })();
  });

  render();
  void refresh();
  const pollMs = options.pollMs ?? 2000;
  const timer = pollMs > 0 ? setInterval(() => void refresh(), pollMs) : undefined;

  return {
    refresh,
    destroy() {
      clearInterval(timer);
      root.textContent = '';
    },
  };
}

const root = document.getElementById('root');
if (root && window.orca) mountPanel(root, window.orca);
