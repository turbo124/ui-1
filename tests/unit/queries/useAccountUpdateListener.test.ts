import { createElement } from 'react';
import type { Account } from '../../../src/common/interfaces/account';
import { act, create } from 'react-test-renderer';
import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  dispatch: vi.fn(),
  useSocketEvent: vi.fn(),
  account: { id: 'account-1' } as { id: string } | undefined,
}));

vi.mock('react-redux', () => ({ useDispatch: () => mocks.dispatch }));
vi.mock('../../../src/common/hooks/useCurrentAccount', () => ({
  useCurrentAccount: () => mocks.account,
}));
vi.mock('../../../src/common/queries/sockets', () => ({
  useSocketEvent: mocks.useSocketEvent,
}));
vi.mock('$app/common/helpers/company-session', () => ({
  currentIndexValue: () => null,
}));

import { useAccountUpdateListener } from '../../../src/common/hooks/useAccountUpdateListener';
import { updateAccount } from '../../../src/common/stores/slices/company-users';

function Harness() {
  useAccountUpdateListener();
  return null;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.account = { id: 'account-1' };
});

function listener() {
  let renderer: ReturnType<typeof create>;
  act(() => { renderer = create(createElement(Harness)); });
  const options = mocks.useSocketEvent.mock.calls[0][0];
  act(() => renderer.unmount());
  return options;
}

test('subscribes to account updates and dispatches the complete account', () => {
  const { on, callback } = listener();
  expect(on).toBe('App\\Events\\Account\\AccountWasUpdated');
  const account = { id: 'account-1', plan: 'pro', updated_at: 20 };
  callback({ data: { account } });
  expect(mocks.dispatch).toHaveBeenCalledWith(updateAccount(account as Account));
});

test('ignores unrelated accounts and missing or invalid payloads', () => {
  const { callback } = listener();
  for (const data of [null, {}, { account: null }, { account: { id: 'other', updated_at: 20 } }, { account: { id: 'account-1' } }]) {
    callback({ data });
  }
  expect(mocks.dispatch).not.toHaveBeenCalled();
});

test('ignores updates without an active account', () => {
  mocks.account = undefined;
  listener().callback({ data: { account: { id: 'account-1', updated_at: 20 } } });
  expect(mocks.dispatch).not.toHaveBeenCalled();
});
