import { afterEach, expect, test, vi } from 'vitest';

vi.mock('$app/common/queries/common/headers', () => ({
  defaultHeaders: () => ({}),
}));
vi.mock('$app/common/helpers', () => ({
  checkJsonObject: () => ({}),
}));
vi.mock('$app/common/hooks/useRefetch', () => ({ $refetch: vi.fn() }));
vi.mock('$app/common/helpers/embed', () => ({
  isEmbedded: () => false,
  postToHost: vi.fn(),
}));
vi.mock('$app/common/helpers/local-storage', () => ({
  clearLocalStorage: vi.fn(),
}));
vi.mock('$app/common/helpers/toast/toast', () => ({
  toast: { error: vi.fn(), processing: vi.fn() },
}));

import { request } from '$app/common/helpers/request';
import { toast } from '$app/common/helpers/toast/toast';

afterEach(() => vi.restoreAllMocks());

test('superseded table requests reject as cancellation without error logging or toasts', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const controller = new AbortController();
  controller.abort();
  await expect(
    request('GET', 'https://example.test/invoices', undefined, {
      signal: controller.signal,
      adapter: () => {
        throw new Error('An aborted request must not reach the network');
      },
    })
  ).rejects.toMatchObject({ code: 'ERR_CANCELED' });
  expect(log).not.toHaveBeenCalled();
  expect(toast.error).not.toHaveBeenCalled();
});
