import { getDefaultStore } from 'jotai';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const session = vi.hoisted(() => ({
  token: 'token-a' as string | null,
  user: {
    id: 'user-a',
    company_user: { company: { id: 'company-a' }, react_settings: {} },
  },
  request: vi.fn(),
}));
vi.mock('$app/common/hooks/useCurrentUser', () => ({
  useCurrentUser: () => session.user,
}));
vi.mock('react-redux', () => ({ useSelector: () => session.user.id }));
vi.mock('$app/common/helpers', () => ({ endpoint: (url: string) => url }));
vi.mock('$app/common/helpers/request', () => ({ request: session.request }));
vi.mock('$app/common/helpers/company-session', () => ({
  currentToken: () => session.token,
}));

import {
  reactSettingsAtom,
  ReactSettingsIdentityChangedError,
  useFetchReactSettings,
  useSaveReactSettings,
} from '$app/common/hooks/useReactSettings';

let renderer: ReactTestRenderer | undefined;
let save!: ReturnType<typeof useSaveReactSettings>;
function Harness() {
  useFetchReactSettings();
  save = useSaveReactSettings();
  return null;
}
beforeEach(() => {
  session.token = 'token-a';
  session.request.mockReset().mockResolvedValue({ data: {} });
  act(() => {
    renderer = create(createElement(Harness));
  });
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  getDefaultStore().set(reactSettingsAtom, null);
});

test('ordinary preference saves flush the current account snapshot', async () => {
  await act(async () => {
    await save('table_filters.invoices', {
      sort: 'amount|desc',
      status: ['active'],
    });
  });
  expect(session.request).toHaveBeenCalledExactlyOnceWith(
    'PUT',
    '/api/v1/company_users/user-a/preferences',
    {
      react_settings: getDefaultStore().get(reactSettingsAtom),
    }
  );
});

test.each([
  'token-b',
  null,
])('queued preferences cannot use replaced or cleared credentials (%s)', async (token) => {
  let pending!: Promise<unknown>;
  act(() => {
    pending = save('table_filters.invoices', {
      sort: 'amount|desc',
      status: ['active'],
    });
    // This is the logout ordering: table cleanup queues a save, then the next
    // route clears credentials before the request's promise callback executes.
    renderer?.unmount();
    renderer = undefined;
    session.token = token;
  });
  await expect(pending).rejects.toBeInstanceOf(
    ReactSettingsIdentityChangedError
  );
  expect(session.request).not.toHaveBeenCalled();
});
