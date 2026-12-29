import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {I18nProvider} from '../../i18n';
import {createBotProfile} from '../inbox/bots';
import type {BotProfile} from '../inbox/types';
import type {BoardCommands} from '../keyboard/boardCommands';
import {scheduleMarker} from '../shared/viewState';
import {ScheduleView} from './ScheduleView';

const NOW = 1_800_000_000_000;

const SCHEDULE_PAYLOAD = {
  ok: true,
  mode: 'demo',
  demo: true,
  updatedAt: NOW,
  running: [
    {
      id: 'worktree:wt-1',
      title: 'Plan the route',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      startedAt: NOW - 600_000,
    },
    {
      id: 'run-2',
      title: 'Check the mailbox',
      repo: 'ops-tools',
      bot: null,
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      startedAt: NOW - 300_000,
    },
  ],
  once: [
    {
      id: 'auto-1',
      title: 'Paused follow-up',
      prompt: 'Paused prompt body',
      repo: 'ops-tools',
      bot: null,
      hostId: 'local',
      hostName: 'local',
      dueAt: NOW + 1_800_000,
      nextRunAt: null,
      enabled: false,
      timezone: null,
    },
    {
      id: 'auto-2',
      title: 'Send packing list',
      prompt: 'Full packing list prompt body',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      dueAt: NOW + 3_600_000,
      nextRunAt: null,
      enabled: true,
      timezone: null,
    },
  ],
  recurring: [
    {
      id: 'auto-3',
      title: 'Hourly check',
      prompt: 'Recurring prompt body',
      repo: 'ops-tools',
      bot: 'Scout',
      hostId: 'local',
      hostName: 'local',
      dueAt: null,
      nextRunAt: NOW + 1_200_000,
      enabled: true,
      timezone: null,
    },
  ],
  offlineHosts: [],
};

function jsonRes(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: {'content-type': 'application/json'},
  });
}

function renderSchedule(
  extra: {
    boardCommandsRef?: {current: BoardCommands | null};
    botProfiles?: Record<string, BotProfile>;
    onBotProfilesChange?: (profiles: Record<string, BotProfile>) => void;
    onOpenConversation?: (target: unknown) => void;
  } = {},
) {
  return render(
    <I18nProvider>
      <ScheduleView
        isActive
        onOpenSettings={() => {}}
        boardCommandsRef={extra.boardCommandsRef}
        botProfiles={extra.botProfiles}
        onBotProfilesChange={extra.onBotProfilesChange}
        onOpenConversation={extra.onOpenConversation}
      />
    </I18nProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/?lang=en');
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ScheduleView', () => {
  it('lists running workers then one-time reservations with paused state and opens the prompt body', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule();

    expect(await screen.findByText('Plan the route')).toBeTruthy();
    expect(screen.getByText('Send packing list')).toBeTruthy();
    expect(screen.queryByText('Hourly check')).toBeNull();
    expect(screen.getAllByRole('img', {name: 'Running'})).toHaveLength(2);
    expect(screen.getAllByRole('img', {name: 'Paused'})).toHaveLength(1);
    expect(screen.getAllByRole('img', {name: 'Scheduled'})).toHaveLength(1);

    const running = screen.getByRole('region', {name: 'Running'});
    expect(within(running).getByText('Plan the route')).toBeTruthy();
    expect(within(running).getByText('coast-guide')).toBeTruthy();
    expect(running.querySelector('.talk-row .bot-avatar')?.textContent).toBe('At');
    expect(within(running).getByText('Check the mailbox')).toBeTruthy();
    expect(within(running).getByText('ops-tools')).toBeTruthy();

    const scheduled = screen.getByRole('region', {name: 'Scheduled'});
    const rows = within(scheduled)
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-pressed') === null);
    expect(rows[0]?.textContent).toContain('Paused follow-up');
    expect(rows[1]?.textContent).toContain('Send packing list');
    expect(scheduled.textContent).toMatch(/\d{1,2}:\d{2}/);
    expect(scheduled.textContent).toContain('Next');

    const recurringChip = screen.getByRole('button', {name: 'Recurring'});
    expect(recurringChip.getAttribute('aria-pressed')).toBe('false');
    await user.click(recurringChip);
    expect(recurringChip.getAttribute('aria-pressed')).toBe('true');
    expect(await screen.findByText('Hourly check')).toBeTruthy();
    expect(screen.getAllByRole('img', {name: 'Scheduled'})).toHaveLength(2);
    await user.click(recurringChip);
    await waitFor(() => expect(screen.queryByText('Hourly check')).toBeNull());

    await user.click(screen.getByRole('button', {name: /Send packing list/}));
    expect(await screen.findByText('Full packing list prompt body')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Pause'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Run now'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Delete'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Change time'})).toBeTruthy();
  });

  it('shows registered bot avatars in the filter tabs, rows, and detail header', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule({
      botProfiles: {
        Atlas: createBotProfile('Atlas', {avatarUrl: './api/bots/Atlas/avatar?rev=2'}),
        Scout: createBotProfile('Scout'),
      },
    });

    expect(await screen.findByText('Plan the route')).toBeTruthy();
    const atlasTab = screen.getByRole('tab', {name: /Atlas/});
    expect(atlasTab.querySelector('img.bot-avatar-img')?.getAttribute('src')).toBe(
      './api/bots/Atlas/avatar?rev=2',
    );
    expect(atlasTab.querySelector('.tab-count')?.textContent).toBe('2');
    const projectTab = screen.getByRole('tab', {name: /Project/});
    expect(projectTab.querySelector('svg, .bot-avatar')).not.toBeNull();
    expect(projectTab.querySelector('.tab-count')?.textContent).toBe('2');
    const scoutTab = screen.getByRole('tab', {name: /Scout/});
    expect(scoutTab.querySelector('img')).toBeNull();
    expect(scoutTab.querySelector('.bot-avatar')?.textContent).toBe('Sc');

    const running = screen.getByRole('region', {name: 'Running'});
    const runningRow = within(running).getByText('Plan the route').closest('.talk-row');
    expect(runningRow?.querySelector('img.bot-avatar-img')?.getAttribute('src')).toBe(
      './api/bots/Atlas/avatar?rev=2',
    );
    const projectRow = within(running).getByText('Check the mailbox').closest('.talk-row');
    expect(projectRow?.querySelector('.bot-avatar svg')).not.toBeNull();

    const scheduled = screen.getByRole('region', {name: 'Scheduled'});
    const scheduledRow = within(scheduled).getByText('Send packing list').closest('.talk-row');
    expect(scheduledRow?.querySelector('img.bot-avatar-img')?.getAttribute('src')).toBe(
      './api/bots/Atlas/avatar?rev=2',
    );
    expect(
      within(scheduled).getByRole('button', {name: /Send packing list.*Atlas/}),
    ).toBeTruthy();

    await user.click(screen.getByRole('button', {name: /Send packing list/}));
    expect(await screen.findByText('Full packing list prompt body')).toBeTruthy();
    const detail = screen.getByRole('region', {name: 'Reservation details'});
    expect(
      detail.querySelector('.thread-header img.bot-avatar-img')?.getAttribute('src'),
    ).toBe('./api/bots/Atlas/avatar?rev=2');
  });

  it('uses monograms when a bot has no picture', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule({
      botProfiles: {
        Atlas: createBotProfile('Atlas'),
        Scout: createBotProfile('Scout'),
      },
    });

    expect(await screen.findByText('Plan the route')).toBeTruthy();
    const atlasTab = screen.getByRole('tab', {name: /Atlas/});
    expect(atlasTab.querySelector('img')).toBeNull();
    expect(atlasTab.querySelector('.bot-avatar')?.textContent).toBe('At');
    const running = screen.getByRole('region', {name: 'Running'});
    const runningRow = within(running).getByText('Plan the route').closest('.talk-row');
    expect(runningRow?.querySelector('img')).toBeNull();
    expect(runningRow?.querySelector('.bot-avatar')?.textContent).toBe('At');

    await user.click(screen.getByRole('button', {name: /Send packing list/}));
    expect(await screen.findByText('Full packing list prompt body')).toBeTruthy();
    const detail = screen.getByRole('region', {name: 'Reservation details'});
    expect(detail.querySelector('.thread-header img')).toBeNull();
    expect(detail.querySelector('.thread-header .bot-avatar')?.textContent).toBe('At');
  });

  it('updates time, pauses and resumes, appends a memo, runs now, and deletes after confirmation', async () => {
    const payload = structuredClone(SCHEDULE_PAYLOAD);
    const requests: Array<{path: string; body: Record<string, unknown>}> = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/schedule') && init?.method === 'POST') {
        const path = new URL(url, 'http://localhost').pathname;
        const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        requests.push({path, body});
        if (path.endsWith('/update')) {
          const row = [...payload.once, ...payload.recurring].find((entry) => entry.id === body.id);
          if (row) {
            if (typeof body.dueAt === 'number') row.dueAt = body.dueAt;
            if (typeof body.enabled === 'boolean') row.enabled = body.enabled;
            if (typeof body.memo === 'string') row.prompt = `${row.prompt}\n\n${body.memo}`;
          }
        } else if (path.endsWith('/remove')) {
          for (const list of [payload.once, payload.recurring]) {
            const index = list.findIndex((entry) => entry.id === body.id);
            if (index !== -1) list.splice(index, 1);
          }
        }
        return jsonRes({ok: true, removed: true});
      }
      if (url.includes('/api/schedule')) return jsonRes(payload);
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Send packing list');
    await user.click(screen.getByRole('button', {name: /Send packing list/}));
    await screen.findByText('Full packing list prompt body');

    const enabledButton = (name: string) =>
      screen.getByRole('button', {name}) as HTMLButtonElement;

    await user.click(screen.getByRole('button', {name: '+30m'}));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      path: '/api/schedule/update',
      body: {
        hostId: 'local',
        id: 'auto-2',
        dueAt: NOW + 3_600_000 + 30 * 60_000,
      },
    });
    await waitFor(() => expect(enabledButton('Pause').disabled).toBe(false));

    await user.click(screen.getByRole('button', {name: '+90m'}));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests[1]?.body.dueAt).toBe(NOW + 3_600_000 + 30 * 60_000 + 90 * 60_000);
    await waitFor(() => expect(enabledButton('Pause').disabled).toBe(false));

    await user.click(screen.getByRole('button', {name: 'Pause'}));
    await waitFor(() => expect(requests).toHaveLength(3));
    expect(requests[2]).toEqual({
      path: '/api/schedule/update',
      body: {hostId: 'local', id: 'auto-2', enabled: false},
    });
    expect(await screen.findByRole('button', {name: 'Resume'})).toBeTruthy();
    await waitFor(() => expect(enabledButton('Resume').disabled).toBe(false));

    await user.click(screen.getByRole('button', {name: 'Resume'}));
    await waitFor(() => expect(requests).toHaveLength(4));
    expect(requests[3]).toEqual({
      path: '/api/schedule/update',
      body: {hostId: 'local', id: 'auto-2', enabled: true},
    });
    expect(await screen.findByRole('button', {name: 'Pause'})).toBeTruthy();
    await waitFor(() => expect(enabledButton('Pause').disabled).toBe(false));

    const memoInput = screen.getByRole('textbox', {name: 'Add a note'});
    await user.type(memoInput, 'Keep it short');
    fireEvent.keyDown(memoInput, {key: 'Enter', isComposing: true});
    expect(requests).toHaveLength(4);
    await user.click(screen.getByRole('button', {name: 'Add note'}));
    await waitFor(() => expect(requests).toHaveLength(5));
    expect(requests[4]).toEqual({
      path: '/api/schedule/update',
      body: {hostId: 'local', id: 'auto-2', memo: 'Keep it short'},
    });
    await waitFor(() => expect((memoInput as HTMLInputElement).value).toBe(''));

    await user.click(screen.getByRole('button', {name: 'Run now'}));
    await waitFor(() => expect(requests).toHaveLength(6));
    expect(requests[5]).toEqual({
      path: '/api/schedule/run',
      body: {hostId: 'local', id: 'auto-2'},
    });
    await waitFor(() => expect(enabledButton('Run now').disabled).toBe(false));

    await user.click(screen.getByRole('button', {name: 'Delete'}));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Delete "Send packing list"?')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', {name: 'Cancel'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(requests.some((request) => request.path.endsWith('/remove'))).toBe(false);

    await user.click(screen.getByRole('button', {name: 'Delete'}));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', {name: 'Delete'}));
    await waitFor(() => expect(requests).toHaveLength(7));
    expect(requests[6]).toEqual({
      path: '/api/schedule/remove',
      body: {hostId: 'local', id: 'auto-2'},
    });
    await waitFor(() => expect(screen.queryByText('Full packing list prompt body')).toBeNull());
    expect(await screen.findByText('Paused follow-up')).toBeTruthy();
    expect(screen.queryByText('Send packing list')).toBeNull();
  });

  it('changes a one-time reservation time from the datetime picker', async () => {
    const payload = structuredClone(SCHEDULE_PAYLOAD);
    const requests: Array<{path: string; body: Record<string, unknown>}> = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/schedule') && init?.method === 'POST') {
        const path = new URL(url, 'http://localhost').pathname;
        const body = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        requests.push({path, body});
        if (path.endsWith('/update')) {
          const row = payload.once.find((entry) => entry.id === body.id);
          if (row && typeof body.dueAt === 'number') row.dueAt = body.dueAt;
        }
        return jsonRes({ok: true});
      }
      if (url.includes('/api/schedule')) return jsonRes(payload);
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Send packing list');
    await user.click(screen.getByRole('button', {name: /Send packing list/}));
    await screen.findByText('Full packing list prompt body');

    const future = new Date(NOW + 24 * 3_600_000);
    const pad = (value: number) => String(value).padStart(2, '0');
    const value = `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}T${pad(
      future.getHours(),
    )}:${pad(future.getMinutes())}`;
    const expected = new Date(value).getTime();
    fireEvent.change(screen.getByLabelText('New time'), {target: {value}});
    const changeButton = screen.getByRole('button', {name: 'Change time'}) as HTMLButtonElement;
    await waitFor(() => expect(changeButton.disabled).toBe(false));
    await user.click(changeButton);
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      path: '/api/schedule/update',
      body: {hostId: 'local', id: 'auto-2', dueAt: expected},
    });
  });

  it('offers no time change for recurring reservations and keeps recurring actions available', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Send packing list');
    await user.click(screen.getByRole('button', {name: 'Recurring'}));
    await user.click(await screen.findByRole('button', {name: /Hourly check/}));
    expect(await screen.findByText('Recurring prompt body')).toBeTruthy();
    expect(screen.queryByRole('button', {name: '+30m'})).toBeNull();
    expect(screen.queryByRole('button', {name: 'Change time'})).toBeNull();
    expect(screen.getByRole('button', {name: 'Pause'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Run now'})).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Delete'})).toBeTruthy();
  });

  it('keeps the delete dialog open with an error when removal fails', async () => {
    vi.spyOn(window, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes('/api/schedule/remove') && init?.method === 'POST') {
        return new Response(JSON.stringify({ok: false, error: 'Remove failed'}), {
          status: 502,
          headers: {'content-type': 'application/json'},
        });
      }
      if (url.includes('/api/schedule')) return jsonRes(SCHEDULE_PAYLOAD);
      return jsonRes({ok: true});
    });
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Send packing list');
    await user.click(screen.getByRole('button', {name: /Send packing list/}));
    await screen.findByText('Full packing list prompt body');
    await user.click(screen.getByRole('button', {name: 'Delete'}));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', {name: 'Delete'}));
    expect(await within(dialog).findByText('Remove failed')).toBeTruthy();
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', {name: 'Cancel'}));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('filters rows by Project and by bot across running and scheduled sections', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Plan the route');

    await user.click(screen.getByRole('tab', {name: /Project/}));
    await waitFor(() => expect(screen.queryByText('Plan the route')).toBeNull());
    expect(screen.getByText('Check the mailbox')).toBeTruthy();
    expect(screen.getByText('Paused follow-up')).toBeTruthy();
    expect(screen.queryByText('Send packing list')).toBeNull();

    await user.click(screen.getByRole('tab', {name: /Atlas/}));
    await waitFor(() => expect(screen.getByText('Plan the route')).toBeTruthy());
    expect(screen.getByText('Send packing list')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('Check the mailbox')).toBeNull());
    await waitFor(() => expect(screen.queryByText('Paused follow-up')).toBeNull());
  });

  it('restores the open reservation from a hashed marker and stores only markers', async () => {
    const stored = {
      version: 1,
      activeTab: 'schedule',
      lastVisibleAt: NOW - 1000,
      schedule: {open: scheduleMarker('local', 'auto-2')},
    };
    window.localStorage.setItem('orca-bot-chat:view-state:v1', JSON.stringify(stored));
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule();

    expect(await screen.findByText('Full packing list prompt body')).toBeTruthy();
    const raw = window.localStorage.getItem('orca-bot-chat:view-state:v1') ?? '';
    expect(raw).toContain(scheduleMarker('local', 'auto-2'));
    expect(raw).not.toContain('auto-2');
    expect(raw).not.toContain('Send packing list');
    expect(raw).not.toContain('Full packing list prompt body');
    expect(raw).not.toContain('local');
    expect(raw).not.toContain('work-laptop');

    await user.click(screen.getByRole('button', {name: 'Back to list'}));
    await waitFor(() => expect(screen.queryByText('Full packing list prompt body')).toBeNull());
    const afterClose = JSON.parse(
      window.localStorage.getItem('orca-bot-chat:view-state:v1') ?? '{}',
    ) as {schedule?: {open?: string}};
    expect(afterClose.schedule?.open).toBeUndefined();
  });

  it('shows offline hosts, connect guide, and load errors without stale schedule data', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(
      jsonRes({...SCHEDULE_PAYLOAD, offlineHosts: ['work-laptop']}),
    );
    const {unmount} = renderSchedule();
    expect(await screen.findByText('work-laptop offline')).toBeTruthy();
    expect(screen.getByRole('button', {name: 'Retry'})).toBeTruthy();
    unmount();

    vi.restoreAllMocks();
    vi.spyOn(window, 'fetch').mockResolvedValue(
      jsonRes({ok: true, needsPairing: true, running: [], once: [], recurring: [], offlineHosts: []}),
    );
    const paired = renderSchedule();
    expect(await screen.findByText('Connect to your Orca')).toBeTruthy();
    paired.unmount();

    vi.restoreAllMocks();
    vi.spyOn(window, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ok: false, error: 'Network down'}), {
        status: 502,
        headers: {'content-type': 'application/json'},
      }),
    );
    renderSchedule();
    expect(await screen.findByText('Could not load the schedule')).toBeTruthy();
    expect(screen.getByText('Network down')).toBeTruthy();
  });

  it('handles board keyboard commands for row focus, opening, closing, and filter cycling', async () => {
    vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const commandsRef: {current: BoardCommands | null} = {current: null};
    renderSchedule({boardCommandsRef: commandsRef});
    await screen.findByText('Send packing list');

    act(() => commandsRef.current?.moveSelection(1));
    expect(document.activeElement?.textContent).toContain('Paused follow-up');
    act(() => commandsRef.current?.moveSelection(1));
    expect(document.activeElement?.textContent).toContain('Send packing list');
    act(() => commandsRef.current?.moveEdge('first'));
    expect(document.activeElement?.textContent).toContain('Paused follow-up');

    act(() => commandsRef.current?.cycleFilter(1));
    await waitFor(() => expect(screen.getByRole('tab', {name: /Project/}).getAttribute('aria-selected')).toBe('true'));
    act(() => commandsRef.current?.cycleFilter(-1));
    await waitFor(() => expect(screen.getByRole('tab', {name: /All/}).getAttribute('aria-selected')).toBe('true'));

    act(() => commandsRef.current?.activatePrimary());
    expect(await screen.findByText('Paused prompt body')).toBeTruthy();
    act(() => {
      expect(commandsRef.current?.backToList?.()).toBe(true);
    });
    await waitFor(() => expect(screen.queryByText('Paused prompt body')).toBeNull());
  });

  it('keeps list scroll position while switching bot filters and refreshes manually', async () => {
    const scheduleFetch = vi.spyOn(window, 'fetch').mockResolvedValue(jsonRes(SCHEDULE_PAYLOAD));
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Plan the route');
    const panel = document.querySelector<HTMLElement>('.list-tab-panel');
    expect(panel).not.toBeNull();
    panel!.scrollTop = 42;
    fireEvent.scroll(panel!);
    await user.click(screen.getByRole('button', {name: 'Refresh schedule'}));
    await waitFor(() =>
      expect(scheduleFetch.mock.calls.some(([input]) => String(input).includes('fresh=1'))).toBe(true),
    );
  });
});

describe('#111 task details and finished tasks', () => {
  const RUNNING_DETAIL = {
    id: 'worktree:wt-1',
    kind: 'worktree',
    state: 'running',
    outcome: null,
    title: 'Plan the route',
    repo: 'coast-guide',
    bot: 'Atlas',
    hostId: 'local',
    hostName: 'local',
    startedAt: NOW - 600_000,
    endedAt: null,
    lastReport: 'Checking the route now',
    prompt: 'Plan the route with the scenic stops',
    pr: {number: 12, url: 'https://github.com/example/coast-guide/pull/12'},
    conversation: {
      hostId: 'local',
      hostName: 'local',
      sessionId: 'sess-route-1',
      bot: 'Atlas',
      orcaBotId: 'bot-atlas',
    },
  };
  const FINISHED_ROW = {
    id: 'worktree:wt-1',
    kind: 'worktree',
    title: 'Plan the route',
    repo: 'coast-guide',
    bot: 'Atlas',
    hostId: 'local',
    hostName: 'local',
    outcome: 'success',
    endedAt: NOW - 1000,
  };
  const FINISHED_DETAIL = {
    ...RUNNING_DETAIL,
    state: 'finished',
    outcome: 'success',
    endedAt: NOW - 1000,
    lastReport: 'Route finished successfully',
  };

  it('opens a running task detail with last report, collapsed request, PR link, and conversation target', async () => {
    const itemCalls: string[] = [];
    let finishedCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/item')) {
        itemCalls.push(url);
        return jsonRes({ok: true, item: RUNNING_DETAIL});
      }
      if (url.includes('/api/schedule/finished')) {
        finishedCalls += 1;
        return jsonRes({ok: true, finished: [], offlineHosts: []});
      }
      return jsonRes(SCHEDULE_PAYLOAD);
    });
    const onOpenConversation = vi.fn();
    const user = userEvent.setup();
    renderSchedule({onOpenConversation});
    await screen.findByText('Plan the route');

    expect(finishedCalls).toBe(0);
    await user.click(screen.getByRole('button', {name: /Plan the route/}));
    const detail = await screen.findByRole('region', {name: 'Task details'});
    expect(await within(detail).findByText('Checking the route now')).toBeTruthy();
    expect(within(detail).getByText('Atlas')).toBeTruthy();
    expect(within(detail).getAllByText('coast-guide').length).toBeGreaterThan(0);
    expect(within(detail).getByText(/Started/)).toBeTruthy();
    expect(within(detail).getByText(/10 min/)).toBeTruthy();
    expect(within(detail).getByText('Last report')).toBeTruthy();
    expect(within(detail).getByRole('img', {name: 'Running'})).toBeTruthy();

    const requestToggle = within(detail).getByRole('button', {name: /Requested/});
    expect(requestToggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(detail).queryByText('Plan the route with the scenic stops')).toBeNull();
    await user.click(requestToggle);
    expect(requestToggle.getAttribute('aria-expanded')).toBe('true');
    expect(within(detail).getByText('Plan the route with the scenic stops')).toBeTruthy();

    const prLink = within(detail).getByRole('link', {name: 'PR #12'});
    expect(prLink.getAttribute('href')).toBe('https://github.com/example/coast-guide/pull/12');
    expect(prLink.getAttribute('target')).toBe('_blank');
    expect(prLink.getAttribute('rel')).toContain('noopener');

    await user.click(within(detail).getByRole('button', {name: 'Open conversation'}));
    expect(onOpenConversation).toHaveBeenCalledWith({
      ...RUNNING_DETAIL.conversation,
      title: 'Plan the route',
    });

    expect(itemCalls).toHaveLength(1);
    const itemUrl = new URL(itemCalls[0]!, 'http://localhost');
    expect(itemUrl.pathname).toBe('/api/schedule/item');
    expect(itemUrl.searchParams.get('hostId')).toBe('local');
    expect(itemUrl.searchParams.get('id')).toBe('worktree:wt-1');
    expect(finishedCalls).toBe(0);
  });

  it('keeps the running detail open and changes it to the finished result when the task ends', async () => {
    const payload = structuredClone(SCHEDULE_PAYLOAD) as typeof SCHEDULE_PAYLOAD & {
      finished?: unknown[];
    };
    let detailCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/item')) {
        detailCalls += 1;
        return jsonRes({ok: true, item: detailCalls === 1 ? RUNNING_DETAIL : FINISHED_DETAIL});
      }
      if (url.includes('/api/schedule/finished')) {
        return jsonRes({ok: true, finished: [], offlineHosts: []});
      }
      return jsonRes(payload);
    });
    const user = userEvent.setup();
    const boardCommandsRef = {current: null as BoardCommands | null};
    renderSchedule({boardCommandsRef});
    await screen.findByText('Plan the route');
    await user.click(screen.getByRole('button', {name: /Plan the route/}));
    const detail = await screen.findByRole('region', {name: 'Task details'});
    expect(await within(detail).findByText('Checking the route now')).toBeTruthy();

    payload.running = [];
    payload.finished = [FINISHED_ROW];
    await act(async () => {
      boardCommandsRef.current?.refresh();
    });
    expect(await within(detail).findByText('Route finished successfully')).toBeTruthy();
    expect(within(detail).queryByText('Checking the route now')).toBeNull();
    expect(within(detail).getByRole('img', {name: 'Done'})).toBeTruthy();
    expect(within(detail).getByText('Result')).toBeTruthy();
    expect(within(detail).getByText(/Ended/)).toBeTruthy();
    expect(detailCalls).toBe(2);
  });

  it('loads finished tasks only after opening the section, sorts them newest first with distinct marks, and filters by bot', async () => {
    const preview = {...FINISHED_ROW, id: 'worktree:wt-preview', title: 'Preview task'};
    const finishedRows = [
      {
        id: 'run:auto-9:r1',
        kind: 'run',
        title: 'Ship report',
        repo: 'coast-guide',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        outcome: 'failure',
        endedAt: NOW - 1000,
      },
      {
        id: 'worktree:wt-preview',
        kind: 'worktree',
        title: 'Preview task',
        repo: 'ops-tools',
        bot: 'Scout',
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        outcome: 'success',
        endedAt: NOW - 5000,
      },
    ];
    const finishedCalls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/finished')) {
        finishedCalls.push(url);
        return jsonRes({ok: true, finished: finishedRows, offlineHosts: []});
      }
      return jsonRes({...structuredClone(SCHEDULE_PAYLOAD), finished: [preview]});
    });
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Plan the route');

    const toggle = screen.getByRole('button', {name: /Finished/});
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(finishedCalls).toHaveLength(0);

    await user.click(toggle);
    await waitFor(() => expect(finishedCalls).toHaveLength(1));
    expect(new URL(finishedCalls[0]!, 'http://localhost').pathname).toBe('/api/schedule/finished');
    expect(screen.getByRole('button', {name: /Finished/}).getAttribute('aria-expanded')).toBe('true');
    const finished = await screen.findByRole('region', {name: 'Finished'});
    await waitFor(() => expect(within(finished).getAllByRole('listitem')).toHaveLength(2));
    expect(screen.getByRole('tab', {name: /All/}).textContent).toContain('6');
    expect(screen.getByRole('tab', {name: /Atlas/}).textContent).toContain('3');
    const items = within(finished).getAllByRole('listitem');
    expect(items[0]!.textContent).toContain('Ship report');
    expect(items[1]!.textContent).toContain('Preview task');
    expect(items[0]!.textContent).toContain('Atlas');
    expect(items[0]!.textContent).toContain('coast-guide');
    expect(items[1]!.textContent).toContain('Scout');
    expect(items[1]!.textContent).toContain('ops-tools');
    expect(items[0]!.textContent).toMatch(/\d{1,2}:\d{2}/);

    const failedMark = within(items[0] as HTMLElement).getByRole('img', {name: 'Failed'});
    const doneMark = within(items[1] as HTMLElement).getByRole('img', {name: 'Done'});
    expect(failedMark.innerHTML).not.toBe(doneMark.innerHTML);
    expect(failedMark.className).toContain('failed');
    expect(doneMark.className).toContain('done');

    await user.click(screen.getByRole('tab', {name: /Atlas/}));
    await waitFor(() => expect(screen.queryByText('Preview task')).toBeNull());
    const filtered = screen.getByRole('region', {name: 'Finished'});
    expect(within(filtered).getByText('Ship report')).toBeTruthy();
    await user.click(screen.getByRole('tab', {name: /All/}));
    expect(await screen.findByText('Preview task')).toBeTruthy();
  });

  it('opens a finished task detail with its result, PR, and conversation', async () => {
    const finishedRow = {
      id: 'run:auto-9:r1',
      kind: 'run',
      title: 'Ship report',
      repo: 'coast-guide',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      outcome: 'failure',
      endedAt: NOW - 1000,
    };
    const detail = {
      ...RUNNING_DETAIL,
      id: finishedRow.id,
      kind: 'run',
      state: 'finished',
      outcome: 'failure',
      title: finishedRow.title,
      endedAt: finishedRow.endedAt,
      lastReport: 'Could not start the bot',
      prompt: 'Send the finished report',
      conversation: {
        hostId: 'local',
        hostName: 'local',
        sessionId: 'sess-finished-1',
        bot: 'Atlas',
        orcaBotId: 'bot-atlas',
      },
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/item')) return jsonRes({ok: true, item: detail});
      if (url.includes('/api/schedule/finished')) {
        return jsonRes({ok: true, finished: [finishedRow], offlineHosts: []});
      }
      return jsonRes({...structuredClone(SCHEDULE_PAYLOAD), finished: [finishedRow]});
    });
    const onOpenConversation = vi.fn();
    const user = userEvent.setup();
    renderSchedule({onOpenConversation});
    await screen.findByText('Plan the route');
    await user.click(screen.getByRole('button', {name: /Finished/}));
    await screen.findByRole('region', {name: 'Finished'});
    await user.click(screen.getByRole('button', {name: /Ship report/}));
    const region = await screen.findByRole('region', {name: 'Task details'});
    expect(await within(region).findByText('Could not start the bot')).toBeTruthy();
    expect(within(region).getByText('Result')).toBeTruthy();
    expect(within(region).getByRole('img', {name: 'Failed'})).toBeTruthy();
    expect(within(region).getByText(/Ended/)).toBeTruthy();
    const toggle = within(region).getByRole('button', {name: /Requested/});
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(within(region).queryByText('Send the finished report')).toBeNull();
    await user.click(toggle);
    expect(within(region).getByText('Send the finished report')).toBeTruthy();
    expect(within(region).getByRole('link', {name: 'PR #12'})).toBeTruthy();
    await user.click(within(region).getByRole('button', {name: 'Open conversation'}));
    expect(onOpenConversation).toHaveBeenCalledWith({...detail.conversation, title: 'Ship report'});
  });

  it('restores a running remote detail from its hashed marker and keeps its text out of browser storage', async () => {
    const remoteRow = {
      id: 'worktree:wt-remote',
      title: 'Remote audit',
      repo: 'ops-tools',
      bot: 'Scout',
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      startedAt: NOW - 120_000,
    };
    const remoteDetail = {
      ...RUNNING_DETAIL,
      id: remoteRow.id,
      title: remoteRow.title,
      repo: remoteRow.repo,
      bot: remoteRow.bot,
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      startedAt: remoteRow.startedAt,
      lastReport: 'Remote-only report body',
      prompt: 'Remote-only request body',
      conversation: {
        hostId: 'work-laptop',
        hostName: 'work-laptop',
        sessionId: 'remote-session-id',
        bot: 'Scout',
        orcaBotId: 'bot-scout',
      },
    };
    const marker = scheduleMarker('work-laptop', remoteRow.id);
    window.localStorage.setItem(
      'orca-bot-chat:view-state:v1',
      JSON.stringify({
        version: 1,
        activeTab: 'schedule',
        lastVisibleAt: NOW - 1000,
        schedule: {open: marker},
      }),
    );
    const idbOpen =
      typeof indexedDB !== 'undefined' && typeof indexedDB.open === 'function'
        ? vi.spyOn(indexedDB, 'open')
        : null;
    const itemCalls: string[] = [];
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/item')) {
        itemCalls.push(url);
        return jsonRes({ok: true, item: remoteDetail});
      }
      if (url.includes('/api/schedule/finished')) {
        throw new Error('should not read finished tasks');
      }
      return jsonRes({...structuredClone(SCHEDULE_PAYLOAD), running: [remoteRow]});
    });
    renderSchedule();

    const region = await screen.findByRole('region', {name: 'Task details'});
    expect(await within(region).findByText('Remote-only report body')).toBeTruthy();
    await userEvent.setup().click(within(region).getByRole('button', {name: /Requested/}));
    expect(within(region).getByText('Remote-only request body')).toBeTruthy();
    const itemUrl = new URL(itemCalls[0]!, 'http://localhost');
    expect(itemUrl.searchParams.get('hostId')).toBe('work-laptop');
    expect(itemUrl.searchParams.get('id')).toBe(remoteRow.id);

    const stored = JSON.stringify(window.localStorage);
    expect(stored).toContain(marker);
    expect(stored).not.toContain('work-laptop');
    expect(stored).not.toContain(remoteRow.id);
    expect(stored).not.toContain('Remote audit');
    expect(stored).not.toContain('Remote-only report body');
    expect(stored).not.toContain('Remote-only request body');
    expect(stored).not.toContain('remote-session-id');
    expect(stored).not.toContain('sess-route-1');
    if (idbOpen) expect(idbOpen).not.toHaveBeenCalled();
  });

  it('restores an open finished run detail by reading finished tasks only for the stored marker', async () => {
    const finishedRow = {
      id: 'run:auto-9:r1',
      kind: 'run',
      title: 'Finished remote run',
      repo: 'ops-tools',
      bot: 'Atlas',
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      outcome: 'success',
      endedAt: NOW - 2000,
    };
    const detail = {
      ...FINISHED_DETAIL,
      id: finishedRow.id,
      kind: 'run',
      title: finishedRow.title,
      hostId: 'work-laptop',
      hostName: 'work-laptop',
      endedAt: finishedRow.endedAt,
      lastReport: 'Restored finished result body',
    };
    const marker = scheduleMarker('work-laptop', finishedRow.id);
    window.localStorage.setItem(
      'orca-bot-chat:view-state:v1',
      JSON.stringify({
        version: 1,
        activeTab: 'schedule',
        lastVisibleAt: NOW - 1000,
        schedule: {open: marker},
      }),
    );
    let finishedCalls = 0;
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/item')) return jsonRes({ok: true, item: detail});
      if (url.includes('/api/schedule/finished')) {
        finishedCalls += 1;
        return jsonRes({ok: true, finished: [finishedRow], offlineHosts: []});
      }
      return jsonRes({...structuredClone(SCHEDULE_PAYLOAD), running: [], finished: []});
    });
    renderSchedule();

    const region = await screen.findByRole('region', {name: 'Task details'});
    expect(await within(region).findByText('Restored finished result body')).toBeTruthy();
    expect(finishedCalls).toBe(1);
    const stored = JSON.stringify(window.localStorage);
    expect(stored).toContain(marker);
    expect(stored).not.toContain('work-laptop');
    expect(stored).not.toContain('Finished remote run');
    expect(stored).not.toContain('Restored finished result body');
  });

  it('adds a bot tab for a bot that only appears in finished tasks and filters by it', async () => {
    const finishedRow = {
      id: 'run:auto-nova:r-1',
      kind: 'run',
      title: 'Send the report',
      repo: 'ops-tools',
      bot: 'Nova',
      hostId: 'local',
      hostName: 'local',
      outcome: 'success',
      endedAt: NOW - 500,
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/finished')) {
        return jsonRes({ok: true, finished: [finishedRow], offlineHosts: []});
      }
      return jsonRes(SCHEDULE_PAYLOAD);
    });
    const user = userEvent.setup();
    renderSchedule();
    await screen.findByText('Plan the route');
    expect(screen.queryByRole('tab', {name: /Nova/})).toBeNull();

    await user.click(screen.getByRole('button', {name: /Finished/}));
    await screen.findByText('Send the report');
    const novaTab = await screen.findByRole('tab', {name: /Nova/});
    expect(novaTab.textContent).toContain('1');
    await user.click(novaTab);
    await waitFor(() => expect(screen.queryByText('Plan the route')).toBeNull());
    expect((await screen.findAllByText('Send the report')).length).toBeGreaterThan(0);
  });
});

describe('#120 schedule row titles', () => {
  const MID_DOT = '\u30fb';
  const TITLE_RUNNING = `[#281] Sample app: finish the harbor survey`;
  const TITLE_FINISHED = `[#153${MID_DOT}#88] Sample app: archive the harbor report`;
  const TITLE_UPCOMING = `#145${MID_DOT}#146 Sample app: prepare tomorrow`;
  const TITLE_MID = `Fix bug in #145${MID_DOT}#146 later`;
  const TITLE_PLAIN = 'Plan the route';

  async function rowForText(title: string) {
    return await screen.findByRole('button', {
      name: new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`),
    });
  }

  it('moves leading ticket refs to the bottom line while keeping full titles and middle refs', async () => {
    const payload = structuredClone(SCHEDULE_PAYLOAD) as typeof SCHEDULE_PAYLOAD & {
      finished?: unknown[];
    };
    payload.running = [
      {
        id: 'run-ref',
        title: TITLE_RUNNING,
        repo: 'harbor-notes',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        startedAt: NOW - 120_000,
      },
      {
        id: 'run-mid',
        title: TITLE_MID,
        repo: 'harbor-notes',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        startedAt: NOW - 90_000,
      },
      {
        id: 'run-plain',
        title: TITLE_PLAIN,
        repo: 'harbor-notes',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        startedAt: NOW - 60_000,
      },
    ];
    payload.once = [
      {
        id: 'once-ref',
        title: TITLE_UPCOMING,
        prompt: 'Sample upcoming prompt',
        repo: 'coast-guide',
        bot: 'Atlas',
        hostId: 'local',
        hostName: 'local',
        dueAt: NOW + 60_000,
        nextRunAt: null,
        enabled: true,
        timezone: null,
      },
    ];
    payload.recurring = [];
    const finishedRow = {
      id: 'run:auto-finish:r-1',
      kind: 'run',
      title: TITLE_FINISHED,
      repo: 'ops-tools',
      bot: 'Scout',
      hostId: 'local',
      hostName: 'local',
      outcome: 'success',
      endedAt: NOW - 30_000,
    };
    const detailItem = {
      id: 'run-ref',
      kind: 'run',
      state: 'running',
      outcome: null,
      title: TITLE_RUNNING,
      repo: 'harbor-notes',
      bot: 'Atlas',
      hostId: 'local',
      hostName: 'local',
      startedAt: NOW - 120_000,
      endedAt: null,
      lastReport: 'Sample report body',
      prompt: 'Sample prompt body',
      pr: null,
      conversation: null,
    };
    vi.spyOn(window, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/api/schedule/item')) return jsonRes({ok: true, item: detailItem});
      if (url.includes('/api/schedule/finished')) {
        return jsonRes({ok: true, finished: [finishedRow], offlineHosts: []});
      }
      return jsonRes(payload);
    });
    const user = userEvent.setup();
    renderSchedule();

    const runningRow = await rowForText(TITLE_RUNNING);
    expect(runningRow.className).toContain('schedule-row');
    expect(runningRow.querySelector('.schedule-row-title-text')?.textContent).toBe(
      'Sample app: finish the harbor survey',
    );
    const runningRef = runningRow.querySelector('.schedule-row-ref');
    expect(runningRef?.textContent).toBe('#281');
    expect(runningRef?.closest('.talk-line-bottom')).not.toBeNull();
    expect(runningRow.querySelector('.talk-line-top .talk-time')).toBeNull();
    expect(runningRow.querySelector('.talk-line-bottom .talk-time')).not.toBeNull();
    expect(runningRow.querySelector('.talk-line-top .schedule-row-ref')).toBeNull();

    const midRow = await rowForText(TITLE_MID);
    expect(midRow.querySelector('.schedule-row-title-text')?.textContent).toBe(TITLE_MID);
    expect(midRow.querySelector('.schedule-row-ref')).toBeNull();

    const plainRow = await rowForText(TITLE_PLAIN);
    expect(plainRow.querySelector('.schedule-row-title-text')?.textContent).toBe(TITLE_PLAIN);
    expect(plainRow.querySelector('.schedule-row-ref')).toBeNull();

    const upcomingRow = await rowForText(TITLE_UPCOMING);
    expect(upcomingRow.querySelector('.schedule-row-title-text')?.textContent).toBe(
      'Sample app: prepare tomorrow',
    );
    const upcomingRef = upcomingRow.querySelector('.schedule-row-ref');
    expect(upcomingRef?.textContent).toBe(`#145${MID_DOT}#146`);
    expect(upcomingRef?.closest('.talk-line-bottom')).not.toBeNull();
    expect(upcomingRow.querySelector('.schedule-row-next')?.closest('.talk-line-bottom')).not.toBeNull();
    expect(upcomingRow.querySelector('.talk-line-top .talk-time')).toBeNull();

    await user.click(upcomingRow);
    await waitFor(() =>
      expect(document.querySelector('.thread-item-title')?.textContent).toBe(TITLE_UPCOMING),
    );
    await user.click(screen.getByRole('button', {name: 'Back to list'}));

    await user.click(await rowForText(TITLE_RUNNING));
    await waitFor(() =>
      expect(document.querySelector('.thread-item-title')?.textContent).toBe(TITLE_RUNNING),
    );
    await user.click(screen.getByRole('button', {name: 'Back to list'}));

    await user.click(screen.getByRole('button', {name: /Finished/}));
    const finishedRegion = await screen.findByRole('region', {name: 'Finished'});
    const finishedRowButton = await within(finishedRegion).findByRole('button', {
      name: new RegExp(`^\\[#153${MID_DOT}#88\\] Sample app: archive the harbor report`),
    });
    expect(finishedRowButton.querySelector('.schedule-row-title-text')?.textContent).toBe(
      'Sample app: archive the harbor report',
    );
    const finishedRef = finishedRowButton.querySelector('.schedule-row-ref');
    expect(finishedRef?.textContent).toBe(`#153${MID_DOT}#88`);
    expect(finishedRef?.closest('.talk-line-bottom')).not.toBeNull();
    expect(finishedRowButton.querySelector('.talk-line-bottom .talk-time')).not.toBeNull();
    expect(finishedRowButton.textContent).toContain('Scout');
  });
});
