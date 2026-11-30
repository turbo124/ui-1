import { getDataTableColumnWidthKey } from '../../src/common/helpers/data-table';
import { setStatusFilter } from './status-filter-helpers';
import {
  test,
  expect,
  uniqueName,
  table,
  header,
  row,
  cell,
  filter,
  listResponse,
  seedInvoice,
  openColumns,
  saveColumns,
  addColumn,
  removeColumn,
  expectMoney,
  resize,
  expectWidth,
  lifecycle,
} from './data-table-production-helpers';

test.use({ actionTimeout: 10_000, viewport: { width: 1600, height: 1000 } });
test.describe.configure({ timeout: 60_000 });

const key = (name: string) =>
  getDataTableColumnWidthKey('/api/v1/invoices', name);

test('real invoice column picker reorders, removes and restores duplicate-field displays and totals', async ({
  page,
  api,
  tableApp,
}) => {
  const invoice = await seedInvoice(api, page);
  await tableApp.open('/invoices');
  await filter(page, 'invoices', invoice.number);
  const labels = () =>
    table(page)
      .locator('thead th')
      .allTextContents()
      .then((items) => items.map((item) => item.trim()).filter(Boolean));
  await expect
    .poll(labels)
    .toEqual([
      'Number',
      'Amount',
      'Net Amount',
      'Balance',
      'Client',
      'Client City',
      'Date',
    ]);
  await expectMoney(await cell(page, invoice.id, 'Amount'), 120);
  await expectMoney(await cell(page, invoice.id, 'Net Amount'), 100);
  await expectMoney(await cell(page, undefined, 'Net Amount'), 100);
  const dialog = await openColumns(page);
  const handle = dialog
    .locator('[data-rfd-drag-handle-draggable-id]')
    .filter({ has: page.locator('p', { hasText: /^Net Amount$/ }) });
  await handle.focus();
  await handle.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await saveColumns(page);
  await expect
    .poll(labels)
    .toEqual([
      'Number',
      'Net Amount',
      'Amount',
      'Balance',
      'Client',
      'Client City',
      'Date',
    ]);
  await expectMoney(await cell(page, invoice.id, 'Net Amount'), 100);
  await expectMoney(await cell(page, undefined, 'Amount'), 120);
  await removeColumn(page, 'Net Amount');
  await removeColumn(page, 'Client');
  await expect
    .poll(labels)
    .toEqual(['Number', 'Amount', 'Balance', 'Client City', 'Date']);
  await expect(row(page, invoice.id).locator('td')).toHaveCount(7);
  await expect(await cell(page, invoice.id, 'Client City')).toHaveText(
    'Sydney'
  );
  await addColumn(page, 'Net Amount');
  await expectMoney(await cell(page, invoice.id, 'Net Amount'), 100);
  await expectMoney(await cell(page, undefined, 'Net Amount'), 100);
});

test('real invoice widths migrate, resize independently, survive removal and reload, and reset', async ({
  page,
  api,
  tableApp,
}) => {
  const invoice = await seedInvoice(api, page);
  await page.addInitScript(() => {
    if (!localStorage.getItem('dt-widths-seeded')) {
      localStorage.setItem(
        'columnWidths',
        JSON.stringify({ '/api/v1/invoices.amount': 180 })
      );
      localStorage.setItem('dt-widths-seeded', '1');
    }
  });
  await tableApp.open('/invoices');
  await filter(page, 'invoices', invoice.number);
  await expectWidth(await cell(page, invoice.id, 'Amount'), 180);
  await expectWidth(await cell(page, invoice.id, 'Net Amount'), 180);
  const expectedAmountWidth = await resize(page, 'Amount', 40);
  const widths = () =>
    page.evaluate(
      () =>
        JSON.parse(localStorage.getItem('columnWidths') || '{}') as Record<
          string,
          number
        >
    );
  const amount = (await widths())[key('amount')];
  expect(amount).toBeCloseTo(expectedAmountWidth, 1);
  expect((await widths())[key('net_amount')]).toBe(180);
  await resize(page, 'Net Amount', 75);
  const net = (await widths())[key('net_amount')];
  await expectWidth(await cell(page, undefined, 'Net Amount'), net);
  await removeColumn(page, 'Net Amount');
  await expectWidth(await cell(page, invoice.id, 'Amount'), amount);
  await page.reload();
  await expectWidth(await cell(page, invoice.id, 'Amount'), amount);
  await addColumn(page, 'Net Amount');
  await expectWidth(await cell(page, invoice.id, 'Net Amount'), net);
  const th = header(page, 'Net Amount');
  const box = await th.boundingBox();
  if (!box) throw new Error('Missing Net Amount header');
  await page.mouse.dblclick(box.x + box.width - 2, box.y + box.height / 2);
  await expect(await cell(page, invoice.id, 'Net Amount')).toHaveCSS(
    'max-width',
    'none'
  );
  expect((await widths())[key('amount')]).toBe(amount);
  await page.reload();
  await expect(await cell(page, invoice.id, 'Net Amount')).toHaveCSS(
    'max-width',
    'none'
  );
});

for (const persist of [true, false]) {
  test(`real column-picker endpoint changes preserve dates, sort, search and selection (persist=${persist})`, async ({
    page,
    api,
    tableApp,
  }) => {
    const invoice = await seedInvoice(api, page);
    await tableApp.open('/invoices', { persist_table_filters: persist });
    await filter(page, 'invoices', invoice.number);
    await setStatusFilter(page, 'Draft');
    const sorted = listResponse(
      page,
      'invoices',
      (url) => url.searchParams.get('sort') === 'amount|asc'
    );
    await header(page, 'Amount').getByText('Amount', { exact: true }).click();
    await sorted;
    await header(page, 'Date').locator('svg').first().click();
    const picker = page.locator('.ant-picker:visible');
    await picker.locator('input').first().click();
    const calendar = page.locator('.ant-picker-dropdown:visible');
    await calendar.locator(`td[title="${invoice.date}"]`).first().click();
    const dated = listResponse(
      page,
      'invoices',
      (url) =>
        url.searchParams.get('date_range') === `${invoice.date},${invoice.date}`
    );
    await calendar.locator(`td[title="${invoice.date}"]`).first().click();
    await dated;
    await table(page).locator('#filter').click();
    await row(page, invoice.id).locator('input[type="checkbox"]').click();
    await table(page).evaluate((node) => {
      (window as any).tableBeforeColumns = node;
    });
    const included = listResponse(page, 'invoices', (url) =>
      (url.searchParams.get('include') || '').split(',').includes('tags')
    );
    await addColumn(page, 'Tags');
    const response = await included;
    const url = new URL(response.url());
    expect(url.searchParams.get('filter')).toBe(invoice.number);
    expect(url.searchParams.get('sort')).toBe('amount|asc');
    expect(url.searchParams.get('client_status')).toBe('draft');
    expect(url.searchParams.get('date_range')).toBe(
      `${invoice.date},${invoice.date}`
    );
    await expect(
      row(page, invoice.id).locator('input[type="checkbox"]')
    ).toBeChecked();
    expect(
      await table(page).evaluate(
        (node) => node === (window as any).tableBeforeColumns
      )
    ).toBe(true);
    await removeColumn(page, 'Tags');
    await expect(
      row(page, invoice.id).locator('input[type="checkbox"]')
    ).toBeChecked();
  });
}

for (const persist of [true, false]) {
  test(`real navigation before filter debounce completes restores search on Back (persist=${persist})`, async ({
    page,
    api,
    tableApp,
  }) => {
    const invoice = await seedInvoice(api, page);
    await tableApp.open('/invoices', { persist_table_filters: persist });
    await filter(page, 'invoices', invoice.number);
    // Establish that the save is still pending, rather than hiding this bug by
    // waiting for the old 1.5-second timer before navigating.
    expect(
      await page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem('dataTableFilters') || '{}')
            .invoices?.filter
      )
    ).not.toBe(invoice.number);
    await row(page, invoice.id)
      .getByRole('link', { name: invoice.number, exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`/invoices/${invoice.id}/edit$`));
    expect(
      await page.evaluate(
        () =>
          JSON.parse(sessionStorage.getItem('dataTableFilters') || '{}')
            .invoices?.filter
      )
    ).toBe(invoice.number);
    await page.goBack();
    await expect(table(page).locator('#filter')).toHaveValue(invoice.number);
    await expect(row(page, invoice.id)).toBeVisible();
  });
}

test('real list refresh retains row identity, focus and selection while updated invoice values reach the UI', async ({
  page,
  api,
  tableApp,
}) => {
  const invoice = await seedInvoice(api, page);
  await tableApp.open('/invoices');
  await filter(page, 'invoices', invoice.number);
  const record = row(page, invoice.id);
  const link = record.getByRole('link', { name: invoice.number, exact: true });
  await record.locator('input[type="checkbox"]').click();
  await link.focus();
  await record.evaluate((node) => {
    (window as any).invoiceRowBeforeRefresh = node;
  });
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/invoices?**', async (route) => {
    const response = await route.fetch();
    await gate;
    await route.fulfill({ response });
  });
  const refreshed = listResponse(page, 'invoices');
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('refetch', { detail: { property: ['invoices'] } })
    )
  );
  await expect(table(page)).toHaveAttribute('aria-busy', 'true');
  await expect(record).toBeVisible();
  await expect(link).toBeFocused();
  release();
  await refreshed;
  await expect(table(page)).toHaveAttribute('aria-busy', 'false');
  expect(
    await record.evaluate(
      (node) => node === (window as any).invoiceRowBeforeRefresh
    )
  ).toBe(true);
  await expect(record.locator('input[type="checkbox"]')).toBeChecked();
  await page.unroute('**/api/v1/invoices?**');
  const updated = await tableApp.http.put(`/api/v1/invoices/${invoice.id}`, {
    data: {
      line_items: [
        {
          quantity: 1,
          cost: 200,
          tax_name1: 'VAT',
          tax_rate1: 20,
          product_key: 'Updated regression',
        },
      ],
    },
  });
  await expect(updated).toBeOK();
  const changed = listResponse(page, 'invoices');
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('refetch', { detail: { property: ['invoices'] } })
    )
  );
  await changed;
  await expectMoney(await cell(page, invoice.id, 'Amount'), 240);
  await expectMoney(await cell(page, invoice.id, 'Net Amount'), 200);
  await expectMoney(await cell(page, undefined, 'Amount'), 240);
  expect(
    await record.evaluate(
      (node) => node === (window as any).invoiceRowBeforeRefresh
    )
  ).toBe(true);
  await record.getByRole('button', { name: 'Actions', exact: true }).click();
  await expect(
    page
      .locator('[data-tippy-root]:visible')
      .getByText('View PDF', { exact: true })
  ).toBeVisible();
});

test('real clients pagination and immediate detail navigation preserve the current page and sorting', async ({
  page,
  api,
  tableApp,
}) => {
  const prefix = uniqueName('dt-pages');
  for (let index = 0; index < 12; index++) {
    const client = await api.createEntity('clients', {
      name: `${prefix}-${String(index).padStart(2, '0')}`,
    });
    expect(client?.id).toBeTruthy();
  }
  await tableApp.open('/clients');
  await filter(page, 'clients', prefix);
  await expect(table(page).locator('tbody tr[row-id]')).toHaveCount(10);
  const sorted = listResponse(
    page,
    'clients',
    (url) => url.searchParams.get('sort') === 'display_name|asc'
  );
  await header(page, 'Name').getByText('Name', { exact: true }).click();
  await sorted;
  const next = listResponse(
    page,
    'clients',
    (url) => url.searchParams.get('page') === '2'
  );
  await page.locator('[data-cy="paginationNextPage"]').click();
  await next;
  await expect(table(page).locator('tbody tr[row-id]')).toHaveCount(2);
  await table(page)
    .getByRole('link', { name: `${prefix}-10`, exact: true })
    .click();
  await expect(page).toHaveURL(/\/clients\/[^/]+$/);
  await page.goBack();
  await expect(table(page).locator('#filter')).toHaveValue(prefix);
  await expect(table(page).locator('tbody tr[row-id]')).toHaveCount(2);
  await expect(
    table(page).getByRole('link', { name: `${prefix}-10`, exact: true })
  ).toBeVisible();
  await expect(
    table(page).getByRole('link', { name: `${prefix}-00`, exact: true })
  ).toHaveCount(0);
});

test('real default bulk menus archive and restore exactly the selected clients', async ({
  page,
  api,
  tableApp,
}) => {
  const prefix = uniqueName('dt-bulk');
  const clients = [];
  for (let index = 0; index < 2; index++) {
    const client = await api.createEntity('clients', {
      name: `${prefix}-${index}`,
    });
    expect(client?.id).toBeTruthy();
    clients.push(String(client.id));
  }
  await tableApp.open('/clients');
  await filter(page, 'clients', prefix);
  await table(page).locator('thead input[type="checkbox"]').click();
  await expect(table(page).locator('tbody input:checked')).toHaveCount(2);
  const bulk = page.waitForRequest(
    (req) =>
      req.method() === 'POST' &&
      new URL(req.url()).pathname === '/api/v1/clients/bulk'
  );
  await page.locator('[data-cy="bulkActionsTrigger"]').click();
  await page
    .locator('[data-cy="bulkActionsDropdown"]')
    .getByRole('button', { name: 'Archive', exact: true })
    .click();
  const payload = (await bulk).postDataJSON();
  expect(payload.action).toBe('archive');
  expect([...payload.ids].sort()).toEqual([...clients].sort());
  await expect(
    table(page).getByText('No records found', { exact: true })
  ).toBeVisible();
  await lifecycle(page, 'Archived');
  await expect(table(page).locator('tbody tr[row-id]')).toHaveCount(2);
  await table(page).locator('thead input[type="checkbox"]').click();
  await page.locator('[data-cy="bulkActionsTrigger"]').click();
  await page
    .locator('[data-cy="bulkActionsDropdown"]')
    .getByRole('button', { name: 'Restore', exact: true })
    .click();
  await expect(
    table(page).getByText('No records found', { exact: true })
  ).toBeVisible();
  await lifecycle(page, 'Active');
  await expect(table(page).locator('tbody tr[row-id]')).toHaveCount(2);
});

test('real client record scopes retain filters on Back and clear them for another client', async ({
  page,
  api,
  tableApp,
}) => {
  const first = await seedInvoice(api, page);
  const second = await seedInvoice(api, page);
  await tableApp.open(`/clients/${first.clientId}`);
  await filter(page, 'invoices', first.number);
  await row(page, first.id)
    .getByRole('link', { name: first.number, exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/invoices/${first.id}/edit$`));
  await page.goBack();
  await expect(table(page).locator('#filter')).toHaveValue(first.number);
  await expect(row(page, first.id)).toBeVisible();
  await page
    .locator('[data-cy="navigationBar"]')
    .getByRole('link', { name: 'Clients', exact: true })
    .click();
  await filter(page, 'clients', second.clientName);
  await table(page)
    .getByRole('link', { name: second.clientName, exact: true })
    .click();
  await expect(page).toHaveURL(new RegExp(`/clients/${second.clientId}$`));
  await expect(table(page).locator('#filter')).toHaveValue('');
  await expect(row(page, second.id)).toBeVisible();
  await expect(row(page, first.id)).toHaveCount(0);
});

test('a slow superseded real API filter response cannot replace the latest results', async ({
  page,
  api,
  tableApp,
}) => {
  const prefix = uniqueName('dt-race');
  const slowName = `${prefix}-slow`;
  const fastName = `${prefix}-fast`;
  for (const name of [slowName, fastName]) {
    const client = await api.createEntity('clients', { name });
    expect(client?.id).toBeTruthy();
  }
  await tableApp.open('/clients');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/clients?**', async (route) => {
    const response = await route.fetch();
    if (new URL(route.request().url()).searchParams.get('filter') === slowName)
      await gate;
    await route.fulfill({ response });
  });
  const slow = page.waitForRequest(
    (req) =>
      new URL(req.url()).pathname === '/api/v1/clients' &&
      new URL(req.url()).searchParams.get('filter') === slowName
  );
  await table(page).locator('#filter').fill(slowName);
  await slow;
  await filter(page, 'clients', fastName);
  await expect(
    table(page).getByRole('link', { name: fastName, exact: true })
  ).toBeVisible();
  release();
  await expect(table(page)).toHaveAttribute('aria-busy', 'false');
  await expect(
    table(page).getByRole('link', { name: slowName, exact: true })
  ).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });
});

test('real request errors preserve usable rows and recover through the table retry control', async ({
  page,
  api,
  tableApp,
}) => {
  const invoice = await seedInvoice(api, page);
  await tableApp.open('/invoices');
  await filter(page, 'invoices', invoice.number);
  await page.route('**/api/v1/invoices?**', (route) =>
    route.fulfill({ status: 500, json: { message: 'E2E transient failure' } })
  );
  await page.evaluate(() =>
    window.dispatchEvent(
      new CustomEvent('refetch', { detail: { property: ['invoices'] } })
    )
  );
  const alert = table(page).locator('tbody').getByRole('alert');
  await expect(alert).toBeVisible();
  await expect(row(page, invoice.id)).toBeVisible();
  await row(page, invoice.id).locator('input[type="checkbox"]').click();
  await page.unroute('**/api/v1/invoices?**');
  const retried = listResponse(page, 'invoices');
  await alert.getByRole('button', { name: 'Refresh', exact: true }).click();
  await retried;
  await expect(alert).toHaveCount(0);
  await expectMoney(await cell(page, invoice.id, 'Amount'), 120);
  await expect(
    row(page, invoice.id).locator('input[type="checkbox"]')
  ).toBeChecked();
});
