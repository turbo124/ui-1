import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const session = vi.hoisted(() => ({
  user: { id: 'user-a' } as { id: string } | undefined,
  membership: {
    company: { id: 'company-a' },
    permissions: '',
    is_admin: false,
    is_owner: false,
  },
  request: vi.fn(),
}));
vi.mock('$app/common/hooks/useCurrentUser', () => ({
  useCurrentUser: () => session.user,
}));
vi.mock('$app/common/hooks/useCurrentCompanyUser', () => ({
  useCurrentCompanyUser: () => session.membership,
}));
vi.mock('$app/common/helpers', () => ({
  endpoint: (path: string, values: { id: string }) =>
    path.replace(':id', values.id),
}));
vi.mock('$app/common/helpers/request', () => ({ request: session.request }));

import { useHasPermission } from '$app/common/hooks/permissions/useHasPermission';
import { useDisableNavigation } from '$app/common/hooks/useDisableNavigation';
import type { NavigationProbe } from '$tests/helpers/cta-navigation';

let client: QueryClient;
let renderer: ReactTestRenderer | undefined;
let disabled: boolean[];
function Links() {
  const guard: NavigationProbe = useDisableNavigation();
  disabled = [
    guard('invoice', null, 'target'),
    guard('invoice', null, 'target', 'edit'),
  ];
  return null;
}
async function render() {
  await act(async () => {
    const tree = createElement(
      QueryClientProvider,
      { client },
      createElement(Links)
    );
    if (renderer) renderer.update(tree);
    else renderer = create(tree);
  });
}
beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  session.user = { id: 'user-a' };
  session.membership = {
    company: { id: 'company-a' },
    permissions: '',
    is_admin: false,
    is_owner: false,
  };
  session.request
    .mockReset()
    .mockResolvedValue({ data: { data: { id: 'target', user_id: 'user-a' } } });
});
afterEach(() => {
  act(() => renderer?.unmount());
  renderer = undefined;
  client.clear();
});

test('deduplicates view/edit checks and stores only authorization context', async () => {
  session.request.mockResolvedValue({
    data: {
      data: { id: 'target', user_id: 'user-a', line_items: ['large payload'] },
    },
  });
  await render();
  expect(disabled).toEqual([false, false]);
  expect(session.request).toHaveBeenCalledTimes(1);
  expect(session.request).toHaveBeenCalledWith(
    'GET',
    '/api/v1/invoices/target',
    undefined,
    { skipIntercept: true }
  );
  expect(client.getQueryCache().getAll()[0].state.data).toEqual({
    id: 'target',
    user_id: 'user-a',
  });
  await render();
  expect(session.request).toHaveBeenCalledTimes(1);
});
test.each([
  401,
  403,
  404,
  500,
  'network',
])('fails closed without throwing on %s', async (status) => {
  session.request.mockRejectedValue({ response: { status } });
  await render();
  expect(disabled).toEqual([true, true]);
  expect(session.request).toHaveBeenCalledTimes(1);
});
test('malformed successful responses do not enable navigation', async () => {
  session.request.mockResolvedValue({ data: { data: {} } });
  await render();
  expect(disabled).toEqual([true, true]);
});
test('server-authorized reads do not grant edit permission without ownership', async () => {
  session.request.mockResolvedValue({
    data: { data: { id: 'target', user_id: 'someone-else' } },
  });
  await render();
  expect(disabled).toEqual([false, true]);
});
test('cache is isolated across company, user and permission changes', async () => {
  await render();
  expect(disabled).toEqual([false, false]);
  session.request.mockRejectedValue({ response: { status: 403 } });
  session.membership.company = { id: 'company-b' };
  await render();
  expect(disabled).toEqual([true, true]);
  session.user = { id: 'user-b' };
  await render();
  session.membership.permissions = 'create_invoice';
  await render();
  expect(disabled).toEqual([true, true]);
  expect(session.request).toHaveBeenCalledTimes(4);
});
test('entity invalidation rechecks access on the next render', async () => {
  await render();
  session.request.mockRejectedValue({ response: { status: 403 } });
  await client.invalidateQueries({ queryKey: ['/api/v1/invoices'] });
  await render();
  expect(disabled).toEqual([true, true]);
  expect(session.request).toHaveBeenCalledTimes(2);
});
test('unknown users cannot trigger an authorization lookup', async () => {
  session.user = undefined;
  await render();
  expect(disabled).toEqual([true, true]);
  expect(session.request).not.toHaveBeenCalled();
});
test('navigation stays disabled while authorization is pending', async () => {
  let resolve!: (value: object) => void;
  session.request.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  await render();
  expect(disabled).toEqual([true, true]);
  await act(async () =>
    resolve({ data: { data: { id: 'target', assigned_user_id: 'user-a' } } })
  );
  expect(disabled).toEqual([false, false]);
});
test('unmounting a pending lookup does not prevent reuse after remount', async () => {
  let resolve!: (value: object) => void;
  session.request.mockImplementation(
    () =>
      new Promise((done) => {
        resolve = done;
      })
  );
  await render();
  act(() => renderer?.unmount());
  renderer = undefined;
  await act(async () =>
    resolve({ data: { data: { id: 'target', user_id: 'user-a' } } })
  );
  await render();
  expect(disabled).toEqual([false, false]);
  expect(session.request).toHaveBeenCalledTimes(1);
});
test('ownership never grants create, report, dashboard or document permissions', () => {
  function Permissions() {
    const check = useHasPermission();
    const own = { user_id: 'user-a' };
    expect(check('view_invoice', own)).toBe(true);
    expect(check('edit_invoice', own)).toBe(true);
    for (const flag of [
      'create_invoice',
      'view_reports',
      'view_dashboard',
      'view_documents',
    ] as const)
      expect(check(flag, own)).toBe(false);
    return null;
  }
  act(() => {
    renderer = create(createElement(Permissions));
  });
});

// Invoice editing mounts this ownership check beside its related-project CTA.
// A denied related resource must leave the page functional.
import { Assigned } from '$app/components/Assigned';

for (const status of [401, 403, 404, 500]) {
  test(`related-resource assignment checks fail closed on HTTP ${status}`, async () => {
    session.request.mockRejectedValue({ response: { status } });
    await act(async () => {
      renderer = create(
        createElement(
          QueryClientProvider,
          { client },
          createElement(Assigned, {
            apiEndpoint: '/api/v1/projects/:id',
            cacheEndpoint: '/api/v1/projects',
            entityId: 'project-target',
            component: createElement('span', null, 'Allowed'),
          })
        )
      );
    });
    expect(renderer!.toJSON()).toBeNull();
    expect(session.request).toHaveBeenCalledTimes(1);
  });
}
