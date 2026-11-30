import { expect, test, type Locator, type Page } from '@playwright/test';
import { getDataTableColumnWidthKey } from '../../src/common/helpers/data-table';
import { fixtureUrl, tableResponse } from './data-table-helpers';

test.skip(
  Boolean(process.env.TABLE_PERFORMANCE_BASELINE),
  'Remediation regressions describe the optimized table behavior.'
);

const tablePath = '/api/v1/table-fixture';
const widthKey = (column: string) =>
  getDataTableColumnWidthKey(tablePath, column);
async function open(page: Page, params: string) {
  const requests: URL[] = [];
  await page.route('**/api/v1/table-fixture**', (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    return route.fulfill({
      json: tableResponse(Number(url.searchParams.get('per_page') || 10)),
    });
  });
  await page.goto(`${fixtureUrl}?rows=10&${params}`);
  await expect(page.locator('tbody tr[row-id]')).toHaveCount(10);
  return requests;
}
async function drag(page: Page, label: string, delta: number) {
  const header = page.getByRole('columnheader', { name: label, exact: true });
  await header.scrollIntoViewIfNeeded();
  const box = await header.boundingBox();
  if (!box) throw new Error('Missing resize header');
  const x = box.x + box.width - 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + delta, y, { steps: 8 });
  await page.mouse.up();
  return box.width + delta;
}
async function savedWidths(page: Page) {
  return page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('columnWidths') || '{}') as Record<
        string,
        number
      >
  );
}
async function expectWidth(cell: Locator, width: number) {
  await expect
    .poll(() =>
      cell.evaluate((node) => parseFloat(getComputedStyle(node).maxWidth))
    )
    .toBeCloseTo(width, 2);
}

test('duplicate field IDs keep correct headers, values and totals through reorder, removal and addition', async ({
  page,
}) => {
  await open(page, 'duplicates=1');
  const headers = page.locator('thead th');
  const cells = page.locator('tbody tr').first().locator('td');
  const footers = page.locator('tfoot td');
  await expect(headers).toHaveText([
    '',
    'Amount',
    'Net Amount',
    'Balance',
    'Client',
    'City',
    '',
  ]);
  await expect(cells).toHaveText([
    '',
    '120',
    '100',
    '60',
    'Example client',
    'Sydney',
    'actions',
  ]);
  await expect(footers).toHaveText([
    'Total amount',
    'Total net_amount',
    'Total balance',
    'Total client',
    'Total client_city',
  ]);
  await page
    .getByRole('button', { name: 'Reorder duplicate columns', exact: true })
    .click();
  await expect(headers).toHaveText([
    '',
    'Balance',
    'Net Amount',
    'Amount',
    'City',
    'Client',
    '',
  ]);
  await expect(cells).toHaveText([
    '',
    '60',
    '100',
    '120',
    'Sydney',
    'Example client',
    'actions',
  ]);
  await expect(footers).toHaveText([
    'Total balance',
    'Total net_amount',
    'Total amount',
    'Total client_city',
    'Total client',
  ]);
  await page
    .getByRole('button', { name: 'Remove duplicate columns', exact: true })
    .click();
  await expect(headers).toHaveText(['', 'Balance', 'Amount', 'City', '']);
  await expect(cells).toHaveText(['', '60', '120', 'Sydney', 'actions']);
  await expect(footers).toHaveText([
    'Total balance',
    'Total amount',
    'Total client_city',
  ]);
  await page
    .getByRole('button', { name: 'Show all duplicate columns', exact: true })
    .click();
  await expect(cells).toHaveText([
    '',
    '120',
    '100',
    '60',
    'Example client',
    'Sydney',
    'actions',
  ]);
  // Field ID still controls API sorting, regardless of display identity.
  const sortRequest = page.waitForRequest(
    (request) =>
      new URL(request.url()).searchParams.get('sort') === 'amount|asc'
  );
  await page
    .getByRole('columnheader', { name: 'Net Amount', exact: true })
    .getByText('Net Amount', { exact: true })
    .click();
  await sortRequest;
});

test('formerly colliding widths resize independently and survive header removal and reload', async ({
  page,
}) => {
  await open(page, 'duplicates=1');
  await drag(page, 'Amount', 40);
  const amount = (await savedWidths(page))[widthKey('amount')];
  await expectWidth(
    page.locator('tbody tr').first().locator('td').nth(1),
    amount
  );
  await expect(page.locator('tbody tr').first().locator('td').nth(2)).toHaveCSS(
    'max-width',
    'none'
  );
  await drag(page, 'Net Amount', 75);
  const net = (await savedWidths(page))[widthKey('net_amount')];
  expect(net).not.toBe(amount);
  expect((await savedWidths(page))[widthKey('amount')]).toBe(amount);
  await expectWidth(page.locator('tfoot td').nth(1), net);
  await page
    .getByRole('button', { name: 'Remove duplicate columns', exact: true })
    .click();
  await expectWidth(
    page.locator('tbody tr').first().locator('td').nth(2),
    amount
  );
  await expectWidth(page.locator('tfoot td').nth(1), amount);
  await page.reload();
  await expectWidth(
    page.locator('tbody tr').first().locator('td').nth(1),
    amount
  );
  await expectWidth(page.locator('tbody tr').first().locator('td').nth(2), net);
});

test('legacy widths migrate once, preserve new widths and resets, and become independent', async ({
  page,
}) => {
  await page.addInitScript(
    ({ amount, net }) => {
      if (!localStorage.getItem('reviewWidthsSeeded')) {
        localStorage.setItem(
          'columnWidths',
          JSON.stringify({
            '/api/v1/table-fixture.amount': 180,
            [amount]: 240,
            [net]: -1,
          })
        );
        localStorage.setItem('reviewWidthsSeeded', '1');
      }
    },
    { amount: widthKey('amount'), net: widthKey('net_amount') }
  );
  await open(page, 'duplicates=1');
  await expect(page.locator('tbody tr').first().locator('td').nth(1)).toHaveCSS(
    'max-width',
    '240px'
  );
  await expect(page.locator('tbody tr').first().locator('td').nth(2)).toHaveCSS(
    'max-width',
    'none'
  );
  await page.evaluate(() =>
    localStorage.setItem(
      'columnWidths',
      JSON.stringify({ '/api/v1/table-fixture.amount': 180 })
    )
  );
  await page.reload();
  await expect(page.locator('tbody tr').first().locator('td').nth(1)).toHaveCSS(
    'max-width',
    '180px'
  );
  await expect(page.locator('tbody tr').first().locator('td').nth(2)).toHaveCSS(
    'max-width',
    '180px'
  );
  const migrated = await savedWidths(page);
  expect(migrated[widthKey('amount')]).toBe(180);
  expect(migrated[widthKey('net_amount')]).toBe(180);
  await drag(page, 'Amount', 40);
  expect((await savedWidths(page))[widthKey('net_amount')]).toBe(180);
  await page.reload();
  expect((await savedWidths(page))[widthKey('net_amount')]).toBe(180);
});

for (const persist of ['1', '0']) {
  test(`include changes preserve table state with persist_table_filters=${persist}`, async ({
    page,
  }) => {
    const requests = await open(
      page,
      `preferences=1&filters=1&persist=${persist}`
    );
    await page.getByRole('button', { name: 'Archived', exact: true }).click();
    await page.getByRole('button', { name: 'Paid', exact: true }).click();
    await page
      .locator('thead th')
      .nth(2)
      .getByText('Column 1 v0', { exact: true })
      .click();
    await page.getByRole('button', { name: 'Next page', exact: true }).click();
    await page.getByRole('button', { name: 'Set dates', exact: true }).click();
    await page.getByLabel('Filter', { exact: true }).fill('customer');
    await expect(page.locator('tbody tr[row-id]')).toHaveCount(10);
    await page.locator('tbody input[type="checkbox"]').first().click();
    await page.locator('[data-cy="dataTable"]').evaluate((node) => {
      (window as any).tableBeforeInclude = node;
    });
    await page
      .getByRole('button', { name: 'Toggle included columns', exact: true })
      .click();
    await expect
      .poll(() => requests.at(-1)?.searchParams.get('include'))
      .toBe('tags');
    await expect(page.locator('tbody tr[row-id]')).toHaveCount(10);
    const last = requests.at(-1)!;
    expect(last.searchParams.get('filter')).toBe('customer');
    expect(last.searchParams.get('status')).toBe('archived');
    expect(last.searchParams.get('sort')).toBe('field1|asc');
    expect(last.searchParams.get('page')).toBe('2');
    expect(last.searchParams.get('created_at')).toBe(
      'field1,2026-11-01,2026-11-30'
    );
    if (persist === '1')
      expect(last.searchParams.get('client_status')).toBe('paid');
    await expect(
      page.locator('tbody input[type="checkbox"]').first()
    ).toBeChecked();
    expect(
      await page
        .locator('[data-cy="dataTable"]')
        .evaluate((node) => node === (window as any).tableBeforeInclude)
    ).toBe(true);
  });
}

test('navigation before debounce expires flushes search, status, sort, page size, page and custom filters', async ({
  page,
}) => {
  const requests = await open(page, 'preferences=1');
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await page.getByRole('button', { name: 'Paid', exact: true }).click();
  await page
    .locator('thead th')
    .nth(2)
    .getByText('Column 1 v0', { exact: true })
    .click();
  await page.getByLabel('Rows', { exact: true }).selectOption('50');
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await page.getByLabel('Filter', { exact: true }).fill('latest search');
  await page.getByRole('button', { name: 'Open result', exact: true }).click();
  await expect(page.locator('[data-cy="dataTable"]')).toHaveCount(0);
  const saves = await page.evaluate(() => window.tableFixture.preferenceSaves);
  expect(saves.at(-1)?.value).toEqual({
    sortedBy: 'field1',
    sort: 'field1|asc',
    status: ['archived'],
    perPage: '50',
    customFilter: ['paid'],
  });
  await page.goBack();
  await expect(page.getByLabel('Filter', { exact: true })).toHaveValue(
    'latest search'
  );
  await expect(page.getByLabel('Rows', { exact: true })).toHaveValue('50');
  await expect(page.getByTestId('page')).toHaveText('2');
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('client_status'))
    .toBe('paid');
  expect(requests.at(-1)?.searchParams.get('status')).toBe('archived');
  expect(requests.at(-1)?.searchParams.get('sort')).toBe('field1|asc');
});

test('session text survives quick navigation when server persistence is disabled', async ({
  page,
}) => {
  await open(page, 'preferences=1&persist=0');
  await page.getByLabel('Filter', { exact: true }).fill('session search');
  await page.getByRole('button', { name: 'Open result', exact: true }).click();
  await page.goBack();
  await expect(page.getByLabel('Filter', { exact: true })).toHaveValue(
    'session search'
  );
  expect(
    await page.evaluate(() => window.tableFixture.preferenceSaves)
  ).toEqual([]);
});

test('scoped filters survive quick navigation but do not enter a different record', async ({
  page,
}) => {
  const requests = await open(page, 'preferences=1&scoped=1');
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await page.getByLabel('Filter', { exact: true }).fill('record one search');
  await page.getByRole('button', { name: 'Open result', exact: true }).click();
  await page.goBack();
  await expect(page.getByLabel('Filter', { exact: true })).toHaveValue(
    'record one search'
  );
  await page.getByRole('button', { name: 'Change scope', exact: true }).click();
  await expect(page.getByLabel('Filter', { exact: true })).toHaveValue('');
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('scope'))
    .toBe('two');
  expect(requests.at(-1)?.searchParams.get('status')).toBe('active');
  expect(
    await page.evaluate(() => window.tableFixture.preferenceSaves)
  ).toEqual([]);
});

for (const action of [
  'Change company',
  'Change user',
  'Revoke permissions',
  'Change authorization',
]) {
  test(`${action} cancels pending old preferences and resets selection`, async ({
    page,
  }) => {
    await open(page, 'preferences=1');
    await page.getByRole('button', { name: 'Archived', exact: true }).click();
    await expect(page.locator('tbody tr[row-id]')).toHaveCount(10);
    await page.locator('tbody input[type="checkbox"]').first().click();
    await page.getByRole('button', { name: action, exact: true }).click();
    await expect(page.locator('tbody tr[row-id]')).toHaveCount(10);
    await expect(
      page.locator('tbody input[type="checkbox"]:checked')
    ).toHaveCount(0);
    await expect(page.getByLabel('Filter', { exact: true })).toHaveValue('');
    expect(
      await page.evaluate(() => window.tableFixture.preferenceSaves)
    ).toEqual([]);
    await page.waitForTimeout(1600);
    expect(
      await page.evaluate(() => window.tableFixture.preferenceSaves)
    ).toEqual([]);
  });
}

test('method changes construct a new request and cannot reuse the GET cache', async ({
  page,
}) => {
  await open(page, '');
  const request = page.waitForRequest(
    (request) =>
      request.url().includes(tablePath) && request.method() === 'POST'
  );
  await page
    .getByRole('button', { name: 'Change method', exact: true })
    .click();
  await request;
  await expect(page.locator('tbody tr[row-id]')).toHaveCount(10);
});

test('a fully selected page remains selected while an include request is pending and after it completes', async ({
  page,
}) => {
  await open(page, '');
  await page.locator('thead input[type="checkbox"]').click();
  await expect(
    page.locator('tbody input[type="checkbox"]:checked')
  ).toHaveCount(10);
  await page.unroute('**/api/v1/table-fixture**');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/table-fixture**', async (route) => {
    await gate;
    await route.fulfill({ json: tableResponse(10) });
  });
  await page
    .getByRole('button', { name: 'Toggle included columns', exact: true })
    .click();
  await expect(page.locator('[data-cy="dataTable"]')).toHaveAttribute(
    'aria-busy',
    'true'
  );
  release();
  await expect(
    page.locator('tbody input[type="checkbox"]:checked')
  ).toHaveCount(10);
  await expect(page.locator('thead input[type="checkbox"]')).toBeChecked();
});

test('logout cannot flush old preferences into a reset account even when the table unmounts immediately', async ({
  page,
}) => {
  await open(page, 'preferences=1');
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await page.getByRole('button', { name: 'Logout', exact: true }).click();
  await expect(page.locator('[data-cy="dataTable"]')).toHaveCount(0);
  await page.waitForTimeout(1600);
  expect(
    await page.evaluate(() => window.tableFixture.preferenceSaves)
  ).toEqual([]);
});

test('a restored sort without sortedBy is not mistaken for the endpoint default and deleted', async ({
  page,
}) => {
  const requests = await open(page, 'preferences=1&savedSort=1');
  expect(requests.at(-1)?.searchParams.get('sort')).toBe('field1|desc');
  await page.getByRole('button', { name: 'Open result', exact: true }).click();
  expect(
    await page.evaluate(() => window.tableFixture.preferenceSaves)
  ).toEqual([]);
  await page.goBack();
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('sort'))
    .toBe('field1|desc');
});

test('credential replacement before Redux catches up cancels the pending unmount save', async ({
  page,
}) => {
  await open(page, 'preferences=1');
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await page
    .getByRole('button', { name: 'Change API token and leave', exact: true })
    .click();
  await expect(page.locator('[data-cy="dataTable"]')).toHaveCount(0);
  expect(
    await page.evaluate(() => window.tableFixture.preferenceSaves)
  ).toEqual([]);
});
