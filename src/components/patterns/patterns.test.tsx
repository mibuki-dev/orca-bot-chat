import {act, fireEvent, render, screen, waitFor} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {QueryClient, QueryClientProvider} from '@tanstack/react-query';
import {describe, expect, it, vi} from 'vitest';
import type {ReactNode} from 'react';
import {SettingsForm} from './SettingsForm';
import {DeleteConfirmDialog} from './DeleteConfirmDialog';
import {ListPage} from './ListPage';

function wrapper({children}: {children: ReactNode}) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

function pending() {
  let resolve!: () => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => {resolve = yes; reject = no;});
  return {promise, resolve, reject};
}

describe('Saving settings', () => {
  it('blocks empty input and duplicate submits during save, keeps input on failure, and allows retry', async () => {
    const user = userEvent.setup();
    const request = pending();
    const onSave = vi.fn().mockReturnValueOnce(request.promise).mockResolvedValue(undefined);
    const {container} = render(<SettingsForm initialName="Original name" onSave={onSave} />, {wrapper});
    const input = screen.getByRole('textbox', {name: /Display name/});
    await user.clear(input);
    fireEvent.submit(container.querySelector('form')!);
    expect(onSave).not.toHaveBeenCalled();
    await user.type(input, 'New name');
    await user.click(screen.getByRole('button', {name: 'Save'}));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    fireEvent.submit(container.querySelector('form')!);
    expect(onSave).toHaveBeenCalledTimes(1);
    expect((input as HTMLInputElement).readOnly).toBe(true);
    await act(async () => request.reject(new Error('Network error')));
    await screen.findByRole('alert');
    expect((input as HTMLInputElement).value).toBe('New name');
    await user.click(screen.getByRole('button', {name: 'Save'}));
    await screen.findByText('Saved');
    expect(onSave).toHaveBeenCalledTimes(2);
    expect(onSave.mock.calls[1][0]).toBe('New name');
  });

  it('reset changes returns to the last saved value', async () => {
    const user = userEvent.setup();
    render(<SettingsForm initialName="Initial" onSave={async () => {}} />, {wrapper});
    const input = screen.getByRole('textbox', {name: /Display name/});
    await user.clear(input);
    await user.type(input, 'Saved name');
    await user.click(screen.getByRole('button', {name: 'Save'}));
    await screen.findByText('Saved');
    await user.type(input, 'Editing');
    await user.click(screen.getByRole('button', {name: 'Reset changes'}));
    expect((input as HTMLInputElement).value).toBe('Saved name');
  });
});

describe('Delete confirmation', () => {
  const item = {id: 'doc-1', name: 'Document'};

  it('cancel does not delete', async () => {
    const onClose = vi.fn();
    const onDelete = vi.fn();
    render(<DeleteConfirmDialog item={item} description="Delete the document."
      onClose={onClose} onDelete={onDelete} />, {wrapper});
    await userEvent.setup().click(screen.getByRole('button', {name: 'Cancel'}));
    expect(onClose).toHaveBeenCalledOnce();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it('blocks duplicate submits and closing while pending, and closes after a retry succeeds', async () => {
    const user = userEvent.setup();
    const request = pending();
    const onDelete = vi.fn().mockReturnValueOnce(request.promise).mockResolvedValue(undefined);
    const onClose = vi.fn();
    render(<DeleteConfirmDialog item={item} description="Delete the document."
      onClose={onClose} onDelete={onDelete} />, {wrapper});
    const deletion = screen.getByRole('button', {name: 'Delete'});
    await user.click(deletion);
    await waitFor(() => expect(onDelete).toHaveBeenCalledTimes(1));
    await user.click(deletion);
    await user.click(screen.getByRole('button', {name: 'Cancel'}));
    fireEvent(screen.getByRole('alertdialog'), new Event('cancel', {cancelable: true}));
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => request.reject(new Error('Network error')));
    await screen.findByRole('alert');
    expect(onClose).not.toHaveBeenCalled();
    await user.click(deletion);
    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onDelete.mock.calls.map(call => call[0])).toEqual(['doc-1', 'doc-1']);
  });

  it('does not carry an old failure over after closing and reopening', async () => {
    const props = {description: 'Delete it.', onClose: vi.fn(), onDelete: vi.fn().mockRejectedValue(new Error('Failed'))};
    const view = render(<DeleteConfirmDialog {...props} item={item} />, {wrapper});
    await userEvent.setup().click(screen.getByRole('button', {name: 'Delete'}));
    await screen.findByRole('alert');
    view.rerender(<DeleteConfirmDialog {...props} item={null} />);
    view.rerender(<DeleteConfirmDialog {...props} item={item} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

it('can retry after a list load failure', async () => {
  const onRetry = vi.fn();
  render(<ListPage title="List" isPending={false} error={new Error('Connection failed')}
    isEmpty={false} onRetry={onRetry}><div>Item</div></ListPage>);
  await userEvent.setup().click(screen.getByRole('button', {name: 'Retry'}));
  expect(onRetry).toHaveBeenCalledOnce();
});
