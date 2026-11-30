import { expect, test } from '@playwright/test';
import { fixtureUrl, openFixture, tableResponse } from './data-table-helpers';

test.skip(
  Boolean(process.env.TABLE_PERFORMANCE_BASELINE),
  'Regressions describe the improved behavior.'
);

test('custom actions are prepared once per row when its menu first opens', async ({
  page,
}) => {
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ json: tableResponse() })
  );
  await page.goto(`${fixtureUrl}?actions=1`);
  await expect(page.locator('[data-cell]')).toHaveCount(100);
  expect(await page.evaluate(() => window.tableFixture.metrics.actions)).toBe(
    0
  );
  await page
    .locator('tbody tr')
    .first()
    .getByRole('button', { name: 'actions', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Action 0 for row-0', exact: true })
  ).toBeVisible();
  expect(await page.evaluate(() => window.tableFixture.metrics.actions)).toBe(
    12
  );
  await page
    .getByRole('button', { name: 'Action 0 for row-0', exact: true })
    .click();
  await expect(
    page.getByRole('button', { name: 'Action 0 for row-0', exact: true })
  ).toBeHidden();
});

test('existing bulk menus still render their supplied children', async ({
  page,
}) => {
  await openFixture(page);
  await page.locator('tbody input[type="checkbox"]').first().click();
  await page.locator('[data-cy="bulkActionsTrigger"]').click();
  await expect(
    page
      .locator('[data-cy="bulkActionsDropdown"]')
      .getByRole('button', { name: 'archive', exact: true })
  ).toBeVisible();
  await expect(
    page
      .locator('[data-cy="bulkActionsDropdown"]')
      .getByRole('button', { name: 'delete', exact: true })
  ).toBeVisible();
});

test('date and column filters are removed from the next request when cleared', async ({
  page,
}) => {
  const requests: URL[] = [];
  await page.route('**/api/v1/table-fixture**', (route) => {
    requests.push(new URL(route.request().url()));
    return route.fulfill({ json: tableResponse() });
  });
  await page.goto(`${fixtureUrl}?filters=1`);
  await expect(page.locator('[data-cell]')).toHaveCount(100);
  await page.getByRole('button', { name: 'Set dates', exact: true }).click();
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('created_at'))
    .toBe('field1,2026-11-01,2026-11-30');
  await page.getByRole('button', { name: 'Toggle owner', exact: true }).click();
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('assigned_user_id'))
    .toBe('owner');
  await page.getByRole('button', { name: 'Clear dates', exact: true }).click();
  await expect
    .poll(() => requests.at(-1)?.searchParams.has('created_at'))
    .toBe(false);
  await page.getByRole('button', { name: 'Toggle owner', exact: true }).click();
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('assigned_user_id'))
    .not.toBe('owner');
});

test('a slower superseded filter response cannot replace the current results', async ({
  page,
}) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/table-fixture**', async (route) => {
    const filter = new URL(route.request().url()).searchParams.get('filter');
    if (filter === 'slow') await gate;
    await route.fulfill({ json: tableResponse(100, filter || 'row') });
  });
  await page.goto(fixtureUrl);
  await expect(page.locator('[data-cell="row-0"]')).toBeVisible();
  const slowRequest = page.waitForRequest(
    (request) => new URL(request.url()).searchParams.get('filter') === 'slow'
  );
  await page.getByLabel('Filter', { exact: true }).fill('slow');
  await slowRequest;
  await page.getByLabel('Filter', { exact: true }).fill('fast');
  await expect(page.locator('[data-cell="fast-0"]')).toBeVisible();
  release();
  await expect(page.locator('[data-cy="dataTable"]')).toHaveAttribute(
    'aria-busy',
    'false'
  );
  await expect(page.locator('[data-cell="slow-0"]')).toHaveCount(0);
});

test('locale changes refresh the labels and actions of memoized rows', async ({
  page,
}) => {
  await openFixture(page);
  await page
    .getByRole('button', { name: 'Change language', exact: true })
    .click();
  const firstRow = page.locator('tbody tr').first();
  await firstRow
    .getByRole('button', { name: 'Actions FR', exact: true })
    .click();
  await expect(
    page.getByRole('link', { name: 'Modifier', exact: true })
  ).toBeVisible();
});

test('live resize is scoped to its table and committed widths synchronize other tables', async ({
  page,
}) => {
  await openFixture(page);
  await page
    .getByRole('button', { name: 'Show mirror table', exact: true })
    .click();
  const mirrorCell = page.getByTestId('mirror').locator('td').first();
  await expect(mirrorCell).toHaveCSS('max-width', 'none');
  const header = await page.locator('thead th').nth(1).boundingBox();
  if (!header) throw new Error('Missing header');
  await page.evaluate(() => window.tableFixture.reset());
  await page.mouse.move(header.x + header.width - 2, header.y + 10);
  await page.mouse.down();
  await page.mouse.move(header.x + header.width + 40, header.y + 10, {
    steps: 8,
  });
  await expect
    .poll(() =>
      page
        .locator('tbody tr')
        .first()
        .locator('td')
        .nth(1)
        .evaluate((node) => getComputedStyle(node).maxWidth)
    )
    .not.toBe('none');
  await expect(mirrorCell).toHaveCSS('max-width', 'none');
  expect(await page.evaluate(() => window.tableFixture.metrics.writes)).toBe(0);
  await page.mouse.up();
  const saved = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('columnWidths')!)[
        'v2:["/api/v1/table-fixture","field0"]'
      ]
  );
  await expect
    .poll(() =>
      mirrorCell.evaluate((node) => parseFloat(getComputedStyle(node).maxWidth))
    )
    .toBeCloseTo(saved, 2);
});

test('unchanged refresh preserves focus, edited input, selection, and row identity', async ({
  page,
}) => {
  await openFixture(page, 150);
  const input = page.locator('[data-cell="row-0"]');
  await page.locator('tbody input[type="checkbox"]').first().click();
  await input.fill('unfinished local edit');
  await input.evaluate((node) => {
    (window as any).originalCell = node;
  });
  await page.evaluate(() => {
    void window.tableFixture.refresh();
  });
  await expect(page.getByRole('status')).toBeVisible();
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('unfinished local edit');
  await expect(
    page.locator('tbody input[type="checkbox"]').first()
  ).toBeChecked();
  await expect(page.locator('[data-cy="dataTable"]')).toHaveAttribute(
    'aria-busy',
    'false'
  );
  expect(
    await input.evaluate((node) => node === (window as any).originalCell)
  ).toBe(true);
  await expect(input).toBeFocused();
});

test('refresh updates only the changed record and preserves other rows', async ({
  page,
}) => {
  await openFixture(page);
  await page.unroute('**/api/v1/table-fixture**');
  const response = tableResponse();
  response.data[0].field1 = 'updated amount';
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ json: response })
  );
  await page.evaluate(() => window.tableFixture.reset());
  await page.evaluate(() => window.tableFixture.refresh());
  await expect(
    page.getByText('updated amount v0', { exact: true })
  ).toBeVisible();
  const metrics = await page.evaluate(() => window.tableFixture.metrics);
  expect(metrics.formats).toBe(10);
  expect(metrics.mounts).toBe(0);
  expect(metrics.unmounts).toBe(0);
});

test('refresh error retains usable rows and recovers with retry', async ({
  page,
}) => {
  await openFixture(page);
  await page.unroute('**/api/v1/table-fixture**');
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ status: 500, json: {} })
  );
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('[data-cell]')).toHaveCount(100);
  await page.locator('tbody input[type="checkbox"]').first().click();
  await expect(
    page.locator('tbody input[type="checkbox"]').first()
  ).toBeChecked();
  await page.unroute('**/api/v1/table-fixture**');
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ json: tableResponse() })
  );
  await page
    .getByRole('alert')
    .getByRole('button', { name: 'refresh', exact: true })
    .click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(page.locator('[data-cell]')).toHaveCount(100);
});

test('initial error and empty responses do not display old rows', async ({
  page,
}) => {
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ status: 500, json: {} })
  );
  await page.goto(fixtureUrl);
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.locator('[data-cell]')).toHaveCount(0);
  await page.unroute('**/api/v1/table-fixture**');
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ json: tableResponse(0) })
  );
  await page.getByRole('alert').getByRole('button').click();
  await expect(
    page.getByText('no_records_found', { exact: true })
  ).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('columns and action permissions update without forced remounts', async ({
  page,
}) => {
  await openFixture(page);
  await page
    .getByRole('button', { name: 'Change columns', exact: true })
    .click();
  await expect(
    page.getByText('row 0 column 1 v1', { exact: true })
  ).toBeVisible();
  const firstRow = page.locator('tbody tr').first();
  await firstRow.getByRole('button', { name: 'actions', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'edit', exact: true })
  ).toBeVisible();
  await page
    .getByRole('button', { name: 'Change permissions', exact: true })
    .click();
  await firstRow.getByRole('button', { name: 'actions', exact: true }).click();
  await expect(
    page.getByRole('link', { name: 'edit', exact: true })
  ).toHaveCount(0);
});

test('company and record scope changes clear rows and selection before fetching', async ({
  page,
}) => {
  await openFixture(page);
  await page.locator('tbody input[type="checkbox"]').first().click();
  await page.unroute('**/api/v1/table-fixture**');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/table-fixture**', async (route) => {
    await gate;
    await route.fulfill({ json: tableResponse(100, 'company-b') });
  });
  await page
    .getByRole('button', { name: 'Change company', exact: true })
    .click();
  await expect(page.locator('[data-cell]')).toHaveCount(0);
  release();
  await expect(page.locator('[data-cell="company-b-0"]')).toBeVisible();
  await expect(
    page.locator('tbody input[type="checkbox"]:checked')
  ).toHaveCount(0);

  await page.unroute('**/api/v1/table-fixture**');
  const scopeGate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route('**/api/v1/table-fixture**', async (route) => {
    await scopeGate;
    await route.fulfill({ json: tableResponse(100, 'scope-two') });
  });
  await page.getByRole('button', { name: 'Change scope', exact: true }).click();
  await expect(page.locator('[data-cell]')).toHaveCount(0);
  release();
  await expect(page.locator('[data-cell="scope-two-0"]')).toBeVisible();
});

test('filter, status, sort, and pagination requests match the displayed records', async ({
  page,
}) => {
  const requests: URL[] = [];
  await page.route('**/api/v1/table-fixture**', async (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    const pageNumber = Number(url.searchParams.get('page') || 1);
    const count = Number(url.searchParams.get('per_page') || 100);
    const prefix =
      url.searchParams.get('filter') || url.searchParams.get('status') || 'row';
    await route.fulfill({
      json: tableResponse(count, prefix, (pageNumber - 1) * count),
    });
  });
  await page.goto(fixtureUrl);
  await expect(page.locator('[data-cell]')).toHaveCount(100);
  await page.getByLabel('Filter', { exact: true }).fill('filtered');
  await expect(page.locator('[data-cell="filtered-0"]')).toBeVisible();
  await page.getByRole('button', { name: 'Next page', exact: true }).click();
  await expect(page.locator('[data-cell="filtered-100"]')).toBeVisible();
  await expect(page.getByTestId('page')).toHaveText('2');
  await page.getByLabel('Rows', { exact: true }).selectOption('50');
  await expect(page.locator('[data-cell]')).toHaveCount(50);
  await page.getByLabel('Filter', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Archived', exact: true }).click();
  await expect(page.locator('[data-cell="archived-50"]')).toBeVisible();
  await page
    .locator('thead th')
    .nth(2)
    .getByText('Column 1 v0', { exact: true })
    .click();
  await expect
    .poll(() => requests.at(-1)?.searchParams.get('sort'))
    .toBe('field1|asc');
});

test('resize persists once, restores after reload, and resets on double click', async ({
  page,
}) => {
  await openFixture(page);
  const header = page.locator('thead th').nth(1);
  const before = await header.boundingBox();
  if (!before) throw new Error('Missing resize header');
  await page.evaluate(() => window.tableFixture.reset());
  await page.mouse.move(
    before.x + before.width - 2,
    before.y + before.height / 2
  );
  await page.mouse.down();
  await page.mouse.move(
    before.x + before.width + 90,
    before.y + before.height / 2,
    { steps: 12 }
  );
  expect(await page.evaluate(() => window.tableFixture.metrics.writes)).toBe(0);
  await page.mouse.up();
  await expect
    .poll(() => page.evaluate(() => window.tableFixture.metrics.writes))
    .toBe(1);
  const saved = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem('columnWidths')!)[
        'v2:["/api/v1/table-fixture","field0"]'
      ]
  );
  expect(saved).toBeCloseTo(before.width + 92, 0);
  await page.reload();
  await expect(page.locator('[data-cell]')).toHaveCount(100);
  await expect
    .poll(() =>
      page
        .locator('tbody tr')
        .first()
        .locator('td')
        .nth(1)
        .evaluate((node) => parseFloat(getComputedStyle(node).maxWidth))
    )
    .toBeCloseTo(saved, 2);
  const restored = await header.boundingBox();
  if (!restored) throw new Error('Missing restored header');
  await page.mouse.dblclick(
    restored.x + restored.width - 2,
    restored.y + restored.height / 2
  );
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(localStorage.getItem('columnWidths')!)[
            'v2:["/api/v1/table-fixture","field0"]'
          ]
      )
    )
    .toBe(-1);
  await expect(page.locator('tbody tr').first().locator('td').nth(1)).toHaveCSS(
    'max-width',
    'none'
  );
});

test('resize commits on window blur and cleans up when a table unmounts', async ({
  page,
}) => {
  await openFixture(page);
  const header = await page.locator('thead th').nth(1).boundingBox();
  if (!header) throw new Error('Missing header');
  await page.mouse.move(header.x + header.width - 2, header.y + 10);
  await page.mouse.down();
  await page.mouse.move(header.x + header.width + 50, header.y + 10);
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect
    .poll(() => page.evaluate(() => document.body.style.cursor))
    .toBe('');
  expect(await page.evaluate(() => window.tableFixture.metrics.writes)).toBe(1);
  await page.mouse.up();
  await page.evaluate(() => {
    const header = document.querySelector('thead th:nth-child(2)')!;
    const rect = header.getBoundingClientRect();
    header.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        button: 0,
        clientX: rect.right - 2,
      })
    );
  });
  await page
    .getByRole('button', { name: 'Change scope', exact: true })
    .click({ force: true });
  await expect
    .poll(() => page.evaluate(() => document.body.style.cursor))
    .toBe('');
  await expect(page.locator('table.is-resizing')).toHaveCount(0);
});
