import { expect, test, uniqueName } from './fixtures';
import { login } from './helpers';

if (process.env.PROPOSAL_TEST_API_URL) {
  process.env.VITE_API_URL = process.env.PROPOSAL_TEST_API_URL;
}

if (process.env.PROPOSAL_TEST_BASE_URL) {
  test.use({ baseURL: process.env.PROPOSAL_TEST_BASE_URL });
}

test('configures packages from normal line items, saves, reopens and previews customer choices', async ({
  page,
  api,
}) => {
  const runtimeErrors: string[] = [];
  page.on('pageerror', (error) => runtimeErrors.push(error.message));
  await page.exposeFunction('recordProposalBrowserError', (message: string) =>
    runtimeErrors.push(message)
  );
  await page.addInitScript(() =>
    window.addEventListener('error', (event) => {
      const report = (
        window as unknown as Window & {
          recordProposalBrowserError: (message: string) => Promise<void>;
        }
      ).recordProposalBrowserError;
      void report(`${location.href}: ${event.message}`);
    })
  );
  const client = await api.createEntity('clients', {
    name: uniqueName('proposal-client'),
  });
  const quote = await api.createEntity('quotes', {
    client_id: client.id,
    discount: 0,
    tax_rate1: 10,
    tax_name1: 'GST',
    partial: 20,
    line_items: [
      { product_key: 'Discovery', cost: 100, quantity: 1, is_optional: false },
      { product_key: 'Design', cost: 40, quantity: 1 },
      { product_key: 'Development', cost: 20, quantity: 1 },
      {
        product_key: 'Growth design',
        cost: 90,
        quantity: 1,
      },
      { product_key: 'Training', cost: 15, quantity: 1, is_optional: true },
    ],
  });
  await login(page);
  await page.goto(`/quotes/${quote.id}/proposal`);
  await page
    .getByRole('button', { name: 'Configure proposal', exact: true })
    .click();
  await page.getByLabel('Title', { exact: true }).fill('A better website');
  const liveFrame = page.locator('iframe[title="Customer proposal preview"]');
  await expect(liveFrame).toBeVisible();
  await page
    .getByRole('button', { name: 'Add option group', exact: true })
    .click();
  await expect(
    page.getByText('Showing the last complete version.', { exact: true })
  ).toBeVisible();
  await expect(liveFrame).toBeVisible();
  const packages = page.locator('[data-cy="proposalPackage"]');
  const preview = page.frameLocator(
    'iframe[title="Customer proposal preview"]'
  );
  await packages
    .nth(0)
    .getByLabel('Package name', { exact: true })
    .fill('Essential');
  await packages
    .getByRole('button', { name: 'Link quote items', exact: true })
    .click();
  const picker = page.getByRole('dialog');
  await expect(
    picker.getByRole('group', { name: 'Design', exact: true })
  ).toContainText('40.00');
  await picker
    .getByRole('button', { name: 'Move Design into Essential', exact: true })
    .click();
  await picker
    .getByRole('button', {
      name: 'Move Development into Essential',
      exact: true,
    })
    .click();
  await picker.getByRole('button', { name: 'Done', exact: true }).click();
  await packages
    .nth(0)
    .getByLabel('Selected initially', { exact: true })
    .check();
  await page.getByRole('button', { name: 'Add package', exact: true }).click();
  await packages
    .nth(0)
    .getByLabel('Package name', { exact: true })
    .fill('Growth');
  await packages
    .getByRole('button', { name: 'Link quote items', exact: true })
    .click();
  await expect(
    picker
      .getByRole('group', { name: 'Design', exact: true })
      .getByRole('button')
  ).toBeDisabled();
  await picker
    .getByRole('button', {
      name: 'Move Growth design into Growth',
      exact: true,
    })
    .click();
  await picker.getByRole('button', { name: 'Done', exact: true }).click();
  await packages.nth(0).getByLabel('Recommended', { exact: true }).check();
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes(`/quotes/${quote.id}`)
  );
  await page
    .locator('[data-cy="topNavbar"]')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  expect((await saved).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByLabel('Title', { exact: true })).toHaveValue(
    'A better website'
  );
  await page
    .getByLabel('Edit section', { exact: true })
    .selectOption({ label: 'Service packages' });
  await expect(packages).toHaveCount(1);
  await expect(
    packages.getByRole('group', { name: 'Design', exact: true })
  ).toBeVisible();
  await expect(
    packages.locator('[data-cy="proposalPackageAmount"]')
  ).toContainText('60.00');
  await page.getByRole('button', { name: 'Edit Growth', exact: true }).click();
  await expect(
    packages.locator('[data-cy="proposalPackageAmount"]')
  ).toContainText('90.00');
  await expect(
    packages.getByRole('group', { name: 'Growth design', exact: true })
  ).toBeVisible();
  await expect(page.locator('[data-cy="proposalEditor"]')).toBeVisible();
  await expect(liveFrame).toBeVisible();
  await expect(
    preview.getByText('A better website', { exact: true })
  ).toBeVisible();
  await expect(preview.getByText('Discovery', { exact: true })).toBeVisible();
  const switchResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/quotes/proposal/preview') &&
      response.request().postDataJSON()?.selected_options?.includes(3)
  );
  await preview
    .getByRole('button', { name: 'Select Growth', exact: true })
    .click();
  expect((await switchResponse).ok()).toBeTruthy();
  const extrasResponse = page.waitForResponse(
    (response) =>
      response.url().includes('/quotes/proposal/preview') &&
      response.request().postDataJSON()?.selected_options?.includes(4)
  );
  await preview.locator('[data-proposal-extra="4"]').check();
  const result = await (await extrasResponse).json();
  expect(result.data.amount).toBe(225.5);
  await expect(preview.locator('[data-proposal-extra="4"]')).toBeChecked();
  const growthPrice = preview.locator('[data-package-price]').nth(1);
  await expect(growthPrice).toContainText('90.00');
  await expect(preview.locator('[data-package-price]').nth(0)).toContainText(
    '60.00'
  );
  await packages
    .getByRole('group', { name: 'Growth design', exact: true })
    .getByLabel('Unit price', { exact: true })
    .fill('95');
  await expect(
    packages.locator('[data-cy="proposalPackageAmount"]')
  ).toContainText('95.00');
  await expect(growthPrice).toContainText('95.00');
  await expect(preview.locator('[data-proposal-extra="4"]')).toBeChecked();
  await expect(preview.locator('.qp-summary .qp-price')).toContainText(
    '231.00'
  );
  const savePrice = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes(`/quotes/${quote.id}`)
  );
  await page
    .locator('[data-cy="topNavbar"]')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  const updated = await (await savePrice).json();
  expect(updated.data.line_items[3].cost).toBe(95);
  expect(updated.data.line_items[3].is_optional).toBe(true);
  await page
    .locator('[data-cy="proposalPreviewScroll"]')
    .evaluate((element) => element.scrollTo({ top: 0 }));
  await page
    .getByRole('heading', { name: 'Proposal', exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: test.info().outputPath('proposal-workspace.png'),
    fullPage: true,
  });
  await page
    .getByRole('button', { name: 'Customer preview', exact: true })
    .click();
  await expect(page.locator('[data-cy="proposalEditor"]')).toBeHidden();
  await expect(growthPrice).toContainText('95.00');
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByRole('button', { name: 'Mobile', exact: true }).click();
  await expect
    .poll(() =>
      preview
        .locator('html')
        .evaluate((element) => element.ownerDocument.defaultView?.innerWidth)
    )
    .toBe(390);
  const width = await preview
    .locator('.quote-proposal')
    .evaluate((element) => ({
      width: element.clientWidth,
      content: element.scrollWidth,
    }));
  expect(width.content).toBeLessThanOrEqual(width.width);
  await page.screenshot({
    path: test.info().outputPath('proposal-mobile.png'),
    fullPage: true,
  });
  expect(runtimeErrors).toEqual([]);
});

test('links prices from a quote with no optional items and keeps unrelated required work included', async ({
  page,
  api,
}) => {
  await page.addInitScript(() => {
    const toasts: string[] = [];
    Object.defineProperty(window, 'proposalValidationToasts', {
      value: toasts,
    });
    window.addEventListener('display.error.toaster', (event) => {
      const error = (
        event as CustomEvent<{ error?: { config?: { url?: string } } }>
      ).detail?.error;
      const url = error?.config?.url;
      if (url?.includes('/quotes/proposal/')) toasts.push(url);
    });
  });
  const client = await api.createEntity('clients', {
    name: uniqueName('proposal-link-client'),
  });
  const quote = await api.createEntity('quotes', {
    client_id: client.id,
    discount: 0,
    is_amount_discount: false,
    tax_rate1: 10,
    tax_name1: 'GST',
    line_items: [
      { product_key: 'Site survey', cost: 75, quantity: 2, discount: 10 },
      { product_key: 'Permit', cost: 40, quantity: 1 },
    ],
  });
  expect(quote.line_items).toMatchObject([
    { is_optional: false },
    { is_optional: false },
  ]);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  await page.goto(`/quotes/${quote.id}/proposal`);
  await page
    .getByRole('button', { name: 'Configure proposal', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Add option group', exact: true })
    .click();
  const editor = page.locator('[data-cy="proposalPackage"]');
  await expect(
    editor.getByText('Not priced yet', { exact: true })
  ).toBeVisible();
  await editor
    .getByLabel('Package name', { exact: true })
    .fill('Survey package');
  await editor
    .getByRole('button', { name: 'Link quote items', exact: true })
    .click();
  const picker = page.getByRole('dialog');
  await expect(
    picker.getByRole('group', { name: 'Site survey', exact: true })
  ).toContainText('135.00');
  await expect(
    picker.getByRole('group', { name: 'Permit', exact: true })
  ).toContainText('Always included');
  await page.screenshot({
    path: test.info().outputPath('link-quote-item-prices.png'),
  });
  await picker
    .getByRole('button', {
      name: 'Move Site survey into Survey package',
      exact: true,
    })
    .click();
  await picker.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(
    editor.locator('[data-cy="proposalPackageAmount"]')
  ).toContainText('135.00');
  await editor.getByLabel('Selected initially', { exact: true }).check();
  const frame = page.frameLocator('iframe[title="Customer proposal preview"]');
  await expect(frame.locator('[data-package-price]')).toContainText('135.00');
  await expect(frame.locator('.qp-summary .qp-price')).toContainText('192.50');
  await editor
    .getByRole('group', { name: 'Site survey', exact: true })
    .getByLabel('Quantity', { exact: true })
    .fill('3');
  await expect(
    editor.locator('[data-cy="proposalPackageAmount"]')
  ).toContainText('202.50');
  await expect(frame.locator('.qp-summary .qp-price')).toContainText('266.75');
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === 'PUT' &&
      response.url().includes(`/quotes/${quote.id}`)
  );
  await page
    .locator('[data-cy="topNavbar"]')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  const response = await saved;
  expect(response.ok()).toBe(true);
  const result = (await response.json()).data;
  expect(result.line_items).toHaveLength(2);
  expect(result.line_items[0]).toMatchObject({
    cost: 75,
    quantity: 3,
    discount: 10,
    is_optional: true,
  });
  expect(result.line_items[1]).toMatchObject({
    cost: 40,
    quantity: 1,
    is_optional: false,
  });
  expect(result.proposal.groups[0].options[0].item_ids).toEqual([
    result.line_items[0].quote_item_id,
  ]);
  await page.reload();
  await page
    .getByLabel('Edit section', { exact: true })
    .selectOption({ label: 'Service packages' });
  await expect(
    editor.locator('[data-cy="proposalPackageAmount"]')
  ).toContainText('202.50');
  await page
    .getByLabel('Edit section', { exact: true })
    .selectOption('required');
  await expect(page.locator('[data-cy="proposalEditor"]')).toContainText(
    'Permit'
  );
  await expect(page.locator('[data-cy="proposalEditor"]')).not.toContainText(
    'Site survey'
  );
  expect(errors).toEqual([]);
  expect(
    await page.evaluate(
      () =>
        (window as unknown as Window & { proposalValidationToasts: string[] })
          .proposalValidationToasts
    )
  ).toEqual([]);
});
