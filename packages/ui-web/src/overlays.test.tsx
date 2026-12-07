/**
 * Overlays on the web: Dialog, ConfirmDialog, BottomSheet, Popover, Tooltip.
 *
 * The rules being pinned: an overlay is named by its title and moves focus
 * inside; the page behind is hidden from screen readers while it is open;
 * there is always a visible, named way out (Escape alone is not enough for
 * someone who does not know it); a confirmation is an alertdialog that starts
 * on the SAFE choice and is not dismissed by a stray click outside; a tooltip
 * also appears on keyboard focus and describes its trigger.
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { BottomSheetProps, ComponentContract, ConfirmDialogProps } from '@marzi/ui-core';

import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { ConfirmDialog } from './ConfirmDialog';
import { Dialog } from './Dialog';
import { Popover } from './Popover';
import { Tooltip } from './Tooltip';
import { useConfirm } from './useConfirm';

const contracts: [ComponentContract<ConfirmDialogProps>, ComponentContract<BottomSheetProps>] = [
  ConfirmDialog,
  BottomSheet,
];
void contracts;

describe('Dialog', () => {
  it('is a modal named by its title, described by its description, with focus inside', () => {
    render(
      <>
        <p>Behind the dialog</p>
        <Dialog
          open
          onClose={vi.fn()}
          title="Edit notice"
          description="Residents see the change at once."
        >
          <p>Form</p>
        </Dialog>
      </>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Edit notice' });
    expect(dialog).toHaveAccessibleDescription('Residents see the change at once.');
    expect(dialog).toContainElement(document.activeElement as HTMLElement);
    // The page behind is hidden from screen readers while the dialog is open.
    expect(screen.getByText('Behind the dialog').closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('closes from a visible, named button and from Escape', async () => {
    const onClose = vi.fn();
    render(
      <Dialog open onClose={onClose} title="Edit notice">
        <p>Form</p>
      </Dialog>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('renders nothing while closed', () => {
    render(
      <Dialog open={false} onClose={vi.fn()} title="Edit notice">
        <p>Form</p>
      </Dialog>,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

describe('ConfirmDialog', () => {
  const props = {
    visible: true,
    title: 'Remove this resident?',
    body: 'They will be signed out on every phone.',
    confirmLabel: 'Remove',
    destructive: true,
  };

  it('is an alertdialog that starts on the safe choice', () => {
    render(<ConfirmDialog {...props} onConfirm={vi.fn()} onCancel={vi.fn()} />);
    const dialog = screen.getByRole('alertdialog', { name: 'Remove this resident?' });
    expect(dialog).toHaveAccessibleDescription('They will be signed out on every phone.');
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Remove' })).toHaveClass('bg-destructive');
  });

  it('is answered only by its buttons — Escape cancels', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(<ConfirmDialog {...props} onConfirm={onConfirm} onCancel={onCancel} />);

    await userEvent.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  // NOT covered here: that a press OUTSIDE does not answer it (DialogShell's
  // `onInteractOutside` for `alert`). jsdom never delivers that press to
  // Radix's dismiss layer — even a plain Dialog is not dismissed by one in
  // this environment, so an assertion here would pass with the protection
  // removed. It needs a real browser: the admin catalog's Playwright run.
});

describe('BottomSheet', () => {
  it('is named by its title and always has a visible, named close', async () => {
    const onClose = vi.fn();
    render(
      <BottomSheet visible title="Choose a flat" onClose={onClose} closeLabel="Done">
        <p>Flats</p>
      </BottomSheet>,
    );
    expect(screen.getByRole('dialog', { name: 'Choose a flat' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Popover', () => {
  it('opens from its trigger, says so on the trigger, and is named by its title', async () => {
    render(
      <Popover title="Filters" trigger={<Button tone="outline">Filters</Button>}>
        <p>Choose filters</p>
      </Popover>,
    );
    const trigger = screen.getByRole('button', { name: 'Filters' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Filters' })).toHaveTextContent('Choose filters');
  });
});

describe('Tooltip', () => {
  it('appears on keyboard focus too, and describes its trigger', async () => {
    render(
      <Tooltip content="Sends a test notification to your phones">
        <Button tone="outline">Test</Button>
      </Tooltip>,
    );
    await userEvent.tab();
    const trigger = screen.getByRole('button', { name: 'Test' });
    expect(trigger).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'Sends a test notification to your phones',
    );
    expect(trigger).toHaveAccessibleDescription('Sends a test notification to your phones');
  });
});

describe('useConfirm', () => {
  /** A page that asks before closing a poll, the way admin pages do. */
  function Ask({ onAnswer }: { onAnswer: (ok: boolean) => void }) {
    const [confirm, dialog] = useConfirm();
    const ask = async () =>
      onAnswer(
        await confirm({
          title: 'Close this poll?',
          body: 'Residents will no longer be able to vote.',
          confirmLabel: 'Close poll',
          destructive: true,
        }),
      );
    return (
      <>
        <Button onPress={() => void ask()}>Ask</Button>
        {dialog}
      </>
    );
  }

  it('asks in the design system’s alertdialog and answers yes on confirm', async () => {
    const onAnswer = vi.fn();
    render(<Ask onAnswer={onAnswer} />);
    expect(screen.queryByRole('alertdialog')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Close this poll?' });
    expect(dialog).toHaveAccessibleDescription('Residents will no longer be able to vote.');

    await userEvent.click(screen.getByRole('button', { name: 'Close poll' }));
    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith(true));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('answers no on Cancel and on Escape', async () => {
    const onAnswer = vi.fn();
    render(<Ask onAnswer={onAnswer} />);

    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(onAnswer).toHaveBeenLastCalledWith(false));

    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(onAnswer).toHaveBeenCalledTimes(2));
    expect(onAnswer).toHaveBeenLastCalledWith(false);
  });

  it('never leaves an earlier question waiting', async () => {
    let confirmFn!: ReturnType<typeof useConfirm>[0];
    function Bare() {
      const [confirm, dialog] = useConfirm();
      confirmFn = confirm;
      return dialog;
    }
    render(<Bare />);

    const first = confirmFn({ title: 'First?', confirmLabel: 'Yes' });
    const second = confirmFn({ title: 'Second?', confirmLabel: 'Yes' });
    await expect(first).resolves.toBe(false);
    await screen.findByRole('alertdialog', { name: 'Second?' });
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    await expect(second).resolves.toBe(true);
  });
});
