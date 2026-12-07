/**
 * Home asks once whether to make text and buttons bigger.
 *
 * Senior mode is opt-in (the store's default is off), and its switch lives in
 * Profile and Settings → Accessibility, where the people it is for are least
 * likely to look. So Home asks, once, in plain words.
 *
 * What would make these fail: asking someone who already has it on or has
 * already answered; asking before the saved answer has loaded (a flash on
 * every launch); an answer that does not stick; "yes" not turning it on, or
 * turning it on without saying where to change it back.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { View } from 'react-native';

import { ToastHost } from '@marzi/ui-native';

import { SeniorModePrompt } from '../src/components/home/SeniorModePrompt';
import { useAccessibilityStore } from '../src/store/accessibility.store';

const QUESTION = 'Make text and buttons bigger?';

// A View around it: the test renderer cannot hold a tree that is entirely
// empty, which is what the prompt renders when it should not ask.
const renderPrompt = () =>
  render(
    <ToastHost>
      <View>
        <SeniorModePrompt />
      </View>
    </ToastHost>,
  );

beforeEach(() => {
  useAccessibilityStore.setState({
    hydrated: true,
    seniorMode: false,
    seniorPromptAnswered: false,
  });
});

it('asks, once the saved settings have loaded, when senior mode is off', () => {
  renderPrompt();
  expect(screen.getByText(QUESTION)).toBeTruthy();
});

it('does not ask before the saved settings have loaded', async () => {
  useAccessibilityStore.setState({ hydrated: false });
  renderPrompt();
  expect(screen.queryByText(QUESTION)).toBeNull();
  await act(async () => {
    useAccessibilityStore.setState({ hydrated: true });
  });
  expect(screen.getByText(QUESTION)).toBeTruthy();
});

it('does not ask someone who already has it on', () => {
  useAccessibilityStore.setState({ seniorMode: true });
  renderPrompt();
  expect(screen.queryByText(QUESTION)).toBeNull();
});

it('does not ask again once answered', () => {
  useAccessibilityStore.setState({ seniorPromptAnswered: true });
  renderPrompt();
  expect(screen.queryByText(QUESTION)).toBeNull();
});

it('on yes, turns it on and says where to change it back', async () => {
  renderPrompt();
  fireEvent.press(screen.getByRole('button', { name: 'Make them bigger' }));

  expect(useAccessibilityStore.getState().seniorMode).toBe(true);
  expect(useAccessibilityStore.getState().seniorPromptAnswered).toBe(true);
  expect(screen.queryByText(QUESTION)).toBeNull();
  expect(
    await screen.findByText('Text and buttons are bigger now. You can change this in Profile.'),
  ).toBeTruthy();
});

it('on no, leaves it off and does not ask again', () => {
  renderPrompt();
  fireEvent.press(screen.getByRole('button', { name: 'Keep them as they are' }));

  expect(useAccessibilityStore.getState().seniorMode).toBe(false);
  expect(useAccessibilityStore.getState().seniorPromptAnswered).toBe(true);
  expect(screen.queryByText(QUESTION)).toBeNull();
});

it('saves the answer, and not whether the settings had loaded', () => {
  const persisted = useAccessibilityStore.persist
    .getOptions()
    .partialize?.(useAccessibilityStore.getState());
  expect(persisted).toEqual({ seniorMode: false, seniorPromptAnswered: false });
});
