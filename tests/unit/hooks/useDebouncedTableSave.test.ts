import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { useDebouncedTableSave } from '$app/common/hooks/useDebouncedTableSave';

let renderer: ReactTestRenderer | undefined;
let value = { filter: 'first', status: ['active'], page: 1 };
let enabled = true;
let activeScope = 'company-a';
let save = vi.fn<(snapshot: typeof value) => unknown>();
const canSave = () => activeScope === 'company-a';
function Harness() {
  useDebouncedTableSave({ value, enabled, save, canSave });
  return null;
}
function render() {
  act(() => {
    if (renderer) renderer.update(createElement(Harness));
    else renderer = create(createElement(Harness));
  });
}
function unmount() {
  act(() => renderer?.unmount());
  renderer = undefined;
}
beforeEach(() => {
  vi.useFakeTimers();
  value = { filter: 'first', status: ['active'], page: 1 };
  enabled = true;
  activeScope = 'company-a';
  save = vi.fn();
});
afterEach(() => {
  unmount();
  vi.useRealTimers();
});

test('debounces superseded edits and flushes only the latest snapshot on unmount', () => {
  render();
  act(() => void vi.advanceTimersByTime(800));
  value = { filter: 'latest', status: ['archived'], page: 2 };
  render();
  act(() => void vi.advanceTimersByTime(800));
  expect(save).not.toHaveBeenCalled();
  unmount();
  expect(save).toHaveBeenCalledExactlyOnceWith(value);
  act(() => void vi.runAllTimers());
  expect(save).toHaveBeenCalledTimes(1);
});

test('a completed save is not repeated on unmount', () => {
  render();
  act(() => void vi.advanceTimersByTime(1499));
  expect(save).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(1));
  expect(save).toHaveBeenCalledExactlyOnceWith(value);
  unmount();
  expect(save).toHaveBeenCalledTimes(1);
});

test('callback updates use current settings without restarting the debounce', () => {
  render();
  const oldSave = save;
  act(() => void vi.advanceTimersByTime(1000));
  save = vi.fn();
  render();
  act(() => void vi.advanceTimersByTime(500));
  expect(oldSave).not.toHaveBeenCalled();
  expect(save).toHaveBeenCalledExactlyOnceWith(value);
});

test.each([
  'timer',
  'unmount',
])('checks the live account at %s even without another render', (action) => {
  render();
  activeScope = 'company-b';
  if (action === 'timer') act(() => void vi.advanceTimersByTime(1500));
  else unmount();
  expect(save).not.toHaveBeenCalled();
});

test('does not save before hydration or when preferences are disabled', () => {
  enabled = false;
  render();
  act(() => void vi.advanceTimersByTime(2000));
  unmount();
  expect(save).not.toHaveBeenCalled();
});

test('disabling persistence discards an outstanding save', () => {
  render();
  enabled = false;
  render();
  unmount();
  act(() => void vi.runAllTimers());
  expect(save).not.toHaveBeenCalled();
});

test('background save rejection is handled on navigation', async () => {
  save.mockRejectedValue(new Error('request failed'));
  render();
  unmount();
  await Promise.resolve();
  expect(save).toHaveBeenCalledTimes(1);
});
