import {
  request,
  type APIRequestContext,
  type Locator,
  type Page,
} from '@playwright/test';
import { test as base, expect, uniqueName, type ApiFixture } from './fixtures';
import { login } from './helpers';

export const invoiceColumns = [
  'number',
  'amount',
  'net_amount',
  'balance',
  'client',
  'client_city',
  'date',
];
const initialSettings = {
  persist_table_filters: true,
  show_table_footer: true,
  table_filters: {},
  react_table_columns: {
    invoice: invoiceColumns,
    client: ['name', 'balance', 'city'],
  },
  table_footer_columns: { invoice: ['amount', 'net_amount', 'balance'] },
};
interface TableApp {
  http: APIRequestContext;
  writes: Record<string, unknown>[];
  open: (path: string, settings?: Record<string, unknown>) => Promise<void>;
}
export const test = base.extend<{ tableApp: TableApp }>({
  tableApp: async ({ page, api }, use) => {
    const http = await request.newContext({
      baseURL: api.context.baseUrl,
      extraHTTPHeaders: api.context.headers,
    });
    const response = await http.post('/api/v1/refresh');
    await expect(response).toBeOK();
    const memberships = (await response.json()).data;
    const membership = memberships.find(
      (entry: { user: { id: string } }) => entry.user.id === api.context.userId
    );
    expect(membership, 'Authenticated test membership exists').toBeTruthy();
    const originalSettings = structuredClone(membership.react_settings ?? {});
    const preferencesUrl = `/api/v1/company_users/${api.context.userId}/preferences`;
    const pending = new Set<unknown>();
    const writes: Record<string, unknown>[] = [];
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('request', (req) => {
      if (
        req.method() === 'PUT' &&
        new URL(req.url()).pathname === preferencesUrl
      ) {
        pending.add(req);
        writes.push(req.postDataJSON().react_settings);
      }
    });
    page.on('requestfinished', (req) => pending.delete(req));
    page.on('requestfailed', (req) => pending.delete(req));
    try {
      await use({
        http,
        writes,
        async open(path, settings = {}) {
          const saved = await http.put(preferencesUrl, {
            data: {
              react_settings: {
                ...originalSettings,
                ...initialSettings,
                ...settings,
              },
            },
          });
          await expect(saved).toBeOK();
          await login(page);
          await page.goto(path);
          await expect(page.locator('[data-cy="dataTable"]')).toBeVisible();
          await expect(page.locator('[data-cy="dataTable"]')).toHaveAttribute(
            'aria-busy',
            'false'
          );
        },
      });
    } finally {
      // Leave the table through the router so pending writes finish, then close
      // the page before restoring the exact settings snapshot. No account purge.
      try {
        if (!page.isClosed()) {
          await page.keyboard.press('Escape');
          await page.keyboard.press('Escape');
          const dashboard = page
            .locator('[data-cy="navigationBar"]')
            .getByRole('link', { name: 'Dashboard', exact: true });
          if (await dashboard.count()) {
            // Cleanup must also work if a failed assertion left a modal open.
            await dashboard.evaluate((link: HTMLElement) => link.click());
          }
          await expect.poll(() => pending.size).toBe(0);
        }
      } finally {
        if (!page.isClosed()) await page.close();
        try {
          const restored = await http.put(preferencesUrl, {
            data: { react_settings: originalSettings },
          });
          await expect(restored).toBeOK();
        } finally {
          await http.dispose();
        }
      }
    }
    expect(errors, 'No application runtime errors').toEqual([]);
  },
});
export { expect, uniqueName };

export function table(page: Page) {
  return page.locator('[data-cy="dataTable"]');
}
export function header(page: Page, label: string) {
  return table(page).getByRole('columnheader', { name: label, exact: true });
}
export function row(page: Page, id: string) {
  return table(page).locator(`tbody tr[row-id="${id}"]`);
}
export async function cell(page: Page, id: string | undefined, label: string) {
  const index = await header(page, label).evaluate(
    (node) => (node as HTMLTableCellElement).cellIndex
  );
  return id
    ? row(page, id).locator('td').nth(index)
    : table(page).locator('tfoot tr').locator('th, td').nth(index);
}
export function listResponse(
  page: Page,
  entity: string,
  matches: (url: URL) => boolean = () => true
) {
  return page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname === `/api/v1/${entity}` &&
      response.request().method() === 'GET' &&
      response.ok() &&
      matches(url)
    );
  });
}
export async function filter(page: Page, entity: string, text: string) {
  const loaded = listResponse(
    page,
    entity,
    (url) => url.searchParams.get('filter') === text
  );
  await table(page).locator('#filter').fill(text);
  await loaded;
  await expect(table(page)).toHaveAttribute('aria-busy', 'false');
}
export async function seedInvoice(
  api: ApiFixture,
  page: Page,
  label = uniqueName('dt-e2e')
) {
  const client = await api.createEntity('clients', {
    name: label,
    city: 'Sydney',
    settings: { currency_id: '1' },
    contacts: [
      {
        first_name: 'Data',
        last_name: 'Table',
        email: `${label}@example.test`,
      },
    ],
  });
  expect(client?.id).toBeTruthy();
  const date = await page.evaluate(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  });
  const invoice = await api.createEntity('invoices', {
    client_id: client.id,
    number: `${label}-invoice`,
    date,
    line_items: [
      {
        product_key: 'Datatable regression',
        notes: label,
        quantity: 1,
        cost: 100,
        tax_name1: 'VAT',
        tax_rate1: 20,
      },
    ],
  });
  expect(invoice?.id).toBeTruthy();
  expect(Number(invoice.amount)).toBe(120);
  expect(Number(invoice.total_taxes)).toBe(20);
  return {
    id: String(invoice.id),
    clientId: String(client.id),
    number: String(invoice.number),
    clientName: label,
    date,
  };
}
export async function openColumns(page: Page) {
  await table(page)
    .getByRole('button', { name: 'Columns', exact: true })
    .click();
  const dialog = page.getByRole('dialog').filter({ hasText: 'Edit Columns' });
  await expect(dialog).toBeVisible();
  return dialog;
}
export async function addColumn(page: Page, label: string) {
  const dialog = await openColumns(page);
  await dialog.getByRole('combobox').click();
  await page.getByRole('option', { name: label, exact: true }).click();
  await saveColumns(page);
}
export async function saveColumns(page: Page) {
  const dialog = page.getByRole('dialog').filter({ hasText: 'Edit Columns' });
  const saved = page.waitForResponse(
    (response) =>
      response.url().includes('/preferences') &&
      response.request().method() === 'PUT' &&
      response.ok()
  );
  await dialog.getByRole('button', { name: 'Save', exact: true }).click();
  await saved;
  await expect(dialog).toBeHidden();
}
export async function removeColumn(page: Page, label: string) {
  const dialog = await openColumns(page);
  const item = dialog
    .locator('[data-rfd-draggable-id]')
    .filter({ has: page.locator('p', { hasText: new RegExp(`^${label}$`) }) });
  await item.locator(':scope > div').last().click();
  await saveColumns(page);
}
export async function expectMoney(target: Locator, amount: number) {
  await expect
    .poll(async () =>
      Number((await target.innerText()).replace(/[^0-9.-]/g, ''))
    )
    .toBe(amount);
}
export async function resize(page: Page, label: string, delta: number) {
  const th = header(page, label);
  await th.scrollIntoViewIfNeeded();
  const box = await th.boundingBox();
  if (!box) throw new Error(`Missing ${label} header`);
  const x = box.x + box.width - 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + delta, y, { steps: 10 });
  await page.mouse.up();
  return box.width + delta;
}
export async function expectWidth(target: Locator, width: number) {
  await expect
    .poll(() =>
      target.evaluate((node) => parseFloat(getComputedStyle(node).maxWidth))
    )
    .toBeCloseTo(width, 2);
}
export async function lifecycle(page: Page, label: string) {
  await table(page).getByText('Lifecycle:', { exact: true }).click();
  const menu = page
    .locator('[class*="-menu"]')
    .filter({ has: page.getByRole('button', { name: 'Apply', exact: true }) })
    .last();
  await menu.getByRole('button', { name: 'Reset', exact: true }).click();
  await menu.getByText(label, { exact: true }).click();
  await menu.getByRole('button', { name: 'Apply', exact: true }).click();
}
