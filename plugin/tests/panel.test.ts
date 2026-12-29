import {afterEach, describe, expect, it, vi} from 'vitest';
import {mountPanel} from '../src/panel';

type Status = {
  running: boolean;
  port: number;
  localUrl: string;
  error: string | null;
  phone:
    | {state: 'ready'; url: string; host: string}
    | {state: 'needs-install'}
    | {state: 'needs-login'; command: string}
    | {state: 'needs-serve'; command: string};
};

const READY: Status = {
  running: true,
  port: 19900,
  localUrl: 'http://127.0.0.1:19900/',
  error: null,
  phone: {state: 'ready', url: 'https://work-laptop.example.ts.net:9900/', host: 'work-laptop.example.ts.net'},
};

const STOPPED: Status = {...READY, running: false};

function createOrca(initial: Status, options: {pendingStart?: boolean} = {}) {
  let current = initial;
  const requests: string[] = [];
  const opened: string[] = [];
  const pending = Promise.withResolvers<Status>();
  let pendingStart = false;
  const orca = {
    plugin: {
      async request(name: string): Promise<Status> {
        requests.push(name);
        if (name === 'stop') {
          current = {...current, running: false};
          return current;
        }
        if (name === 'start') {
          if (options.pendingStart) {
            pendingStart = true;
            return pending.promise;
          }
          current = {...current, running: true};
          return current;
        }
        return current;
      },
    },
    on() {
      return {dispose() {}};
    },
    shell: {
      async openExternal(url: string) {
        opened.push(url);
        return {opened: true};
      },
    },
  };
  return {
    orca,
    requests,
    opened,
    setStatus(status: Status) {
      current = status;
    },
    finishStart() {
      current = {...current, running: true};
      pending.resolve(current);
    },
    isPending() {
      return pendingStart;
    },
  };
}

function waitFor(check: () => boolean) {
  return vi.waitFor(() => {
    expect(check()).toBe(true);
  });
}

const mounted: {destroy(): void}[] = [];
afterEach(() => {
  for (const panel of mounted.splice(0)) panel.destroy();
  document.body.innerHTML = '';
});

function mount(status: Status, options: Parameters<typeof createOrca>[1] = {}) {
  const root = document.createElement('div');
  document.body.append(root);
  const mock = createOrca(status, options);
  const panel = mountPanel(root, mock.orca as never, {pollMs: 0});
  mounted.push(panel);
  return {root, panel, ...mock};
}

describe('Phone chat panel', () => {
  it('shows Running, Stop, the URL, and a QR code when running', async () => {
    const view = mount(READY);
    await waitFor(() => view.root.textContent?.includes('Running') ?? false);
    expect(view.root.querySelector('.state-label')?.textContent).toBe('Running');
    expect(view.root.querySelector('button.action')?.textContent).toBe('Stop');
    expect(view.root.querySelector('.phone-url')?.textContent).toBe('https://work-laptop.example.ts.net:9900/');
    expect(view.root.querySelector('.qr svg path')).not.toBeNull();
  });

  it('asks the worker to stop on Stop and switches to Stopped and Start', async () => {
    const view = mount(READY);
    await waitFor(() => view.root.querySelector('button.action')?.textContent === 'Stop');
    (view.root.querySelector('button.action') as HTMLButtonElement).click();
    await waitFor(() => view.root.querySelector('.state-label')?.textContent === 'Stopped');
    expect(view.requests).toContain('stop');
    expect(view.root.querySelector('button.action')?.textContent).toBe('Start');
  });

  it('shows Starting… and disables Start while pending, then shows Running when done', async () => {
    const view = mount(STOPPED, {pendingStart: true});
    await waitFor(() => view.root.querySelector('button.action')?.textContent === 'Start');
    const button = view.root.querySelector('button.action') as HTMLButtonElement;
    button.click();
    await waitFor(() => button.textContent === 'Starting…');
    expect(button.disabled).toBe(true);
    view.finishStart();
    await waitFor(() => view.root.querySelector('.state-label')?.textContent === 'Running');
    expect(view.root.querySelector('button.action')?.textContent).toBe('Stop');
    expect(view.requests).toContain('start');
  });

  it('shows only the next command when Tailscale serve is not configured yet', async () => {
    const view = mount({
      ...STOPPED,
      phone: {state: 'needs-serve', command: 'tailscale serve --bg --https=9900 http://127.0.0.1:19900'},
    });
    await waitFor(() => view.root.querySelector('.command') !== null);
    expect(view.root.querySelector('.command')?.textContent).toBe(
      'tailscale serve --bg --https=9900 http://127.0.0.1:19900',
    );
    expect(view.root.querySelector('.qr')).toBeNull();
  });

  it('shows tailscale up when Tailscale is not running yet', async () => {
    const view = mount({...STOPPED, phone: {state: 'needs-login', command: 'tailscale up'}});
    await waitFor(() => view.root.querySelector('.command') !== null);
    expect(view.root.querySelector('.command')?.textContent).toBe('tailscale up');
  });

  it('shows Install Tailscale when missing and opens the download page on click', async () => {
    const view = mount({...STOPPED, phone: {state: 'needs-install'}});
    await waitFor(() => view.root.querySelector('.install') !== null);
    (view.root.querySelector('.install') as HTMLButtonElement).click();
    await waitFor(() => view.opened.length === 1);
    expect(view.opened[0]).toBe('https://tailscale.com/download');
  });

  it('shows when the port is in use', async () => {
    const view = mount({...STOPPED, error: 'port-in-use'});
    await waitFor(() => view.root.querySelector('.error')?.textContent !== '');
    expect(view.root.querySelector('.error')?.textContent).toBe('Port 19900 is in use');
  });

  it('updates the screen on the next poll when the worker state changes', async () => {
    const view = mount(STOPPED);
    await waitFor(() => view.root.querySelector('.state-label')?.textContent === 'Stopped');
    view.setStatus(READY);
    await view.panel.refresh();
    await waitFor(() => view.root.querySelector('.state-label')?.textContent === 'Running');
    expect(view.root.querySelector('.qr svg')).not.toBeNull();
  });
});
