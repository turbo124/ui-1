import { expect, type Page, test } from '@playwright/test';

type Access =
  | 'creator'
  | 'assignee'
  | 'permission'
  | 'edit'
  | 'view'
  | 'admin'
  | 'owner'
  | 'unrelated';

async function render(
  page: Page,
  scenario: 'payment' | 'expense' | 'email',
  entity: 'invoice' | 'credit' | 'client' | 'vendor',
  access: Access
) {
  // No account setup, reset, real API calls, or mutation of customer data.
  await page.route('**/api/v1/**', async (route) => {
    const target = JSON.parse(
      (await page.locator('html').getAttribute('data-target'))!
    );
    const url = new URL(route.request().url());
    const path = url.pathname;
    expect(route.request().method()).toBe('GET');
    if (path === `/api/v1/${entity}s/${entity}-target`) {
      await route.fulfill({ json: { data: target } });
    } else if (path === '/api/v1/invoices/create' && scenario === 'expense') {
      await route.fulfill({ json: { data: target } });
    } else if (path === '/api/v1/invoices' && scenario === 'expense') {
      await route.fulfill({
        json: {
          data: [
            target,
            {
              ...target,
              id: 'unrelated-invoice',
              number: 'UNRELATED-002',
              user_id: 'another-user',
              assigned_user_id: '',
            },
          ],
        },
      });
    } else {
      throw new Error(
        `Unexpected API call: ${route.request().method()} ${url}`
      );
    }
  });
  await page.goto(
    `/tests/browser/fixtures/cta-permissions/index.html?${new URLSearchParams({ scenario, entity, access })}`
  );
  await expect(page.getByTestId('ready')).toBeAttached();
  // Establish the route is actually authorized before asserting its CTA.
  await expect(page.getByTestId('route-access')).toHaveText(
    access === 'unrelated' ? 'denied' : 'allowed'
  );
}

for (const access of [
  'creator',
  'assignee',
  'permission',
  'admin',
  'owner',
] as const) {
  test(`expense can be added to an invoice by ${access}`, async ({ page }) => {
    await render(page, 'expense', 'invoice', access);
    await page
      .getByRole('button', { name: 'Add to invoice', exact: true })
      .click({ timeout: 5000 });
    const modal = page.getByRole('dialog');
    await expect(modal.getByText('INVOICE-001', { exact: true })).toBeVisible();
    if (access === 'creator' || access === 'assignee') {
      await expect(
        modal.getByText('UNRELATED-002', { exact: true })
      ).toHaveCount(0);
    }
    await modal.getByText('INVOICE-001', { exact: true }).click();
    await expect(page.getByTestId('location')).toHaveText(
      '/invoices/invoice-target/edit?action=invoice_expense&table=products'
    );
    await expect(page.getByTestId('invoice-expense-ids')).toHaveText(
      '["expense-target"]'
    );
  });

  for (const entity of ['invoice', 'credit'] as const) {
    test(`payment retains the ${entity} link for ${access}`, async ({
      page,
    }) => {
      await render(page, 'payment', entity, access);
      const link = page.getByRole('link', {
        name: `${entity.toUpperCase()}-001`,
        exact: true,
      });
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute(
        'href',
        `/${entity}s/${entity}-target/edit`
      );
      await link.click();
      await expect(page.getByTestId('location')).toHaveText(
        `/${entity}s/${entity}-target/edit`
      );
    });
  }

  for (const entity of ['client', 'vendor'] as const) {
    test(`missing-email modal lets ${access} edit the ${entity}`, async ({
      page,
    }) => {
      await render(page, 'email', entity, access);
      await expect(page.getByRole('dialog')).toBeVisible();
      await page
        .getByRole('button', { name: `Edit ${entity}`, exact: true })
        .click({ timeout: 5000 });
      await expect(page.getByTestId('location')).toHaveText(
        `/${entity}s/${entity}-target/edit`
      );
      await expect(page.getByRole('dialog')).toHaveCount(0);
    });
  }
}

for (const entity of ['invoice', 'credit'] as const) {
  test(`payment does not link an unrelated ${entity}`, async ({ page }) => {
    await render(page, 'payment', entity, 'unrelated');
    await expect(
      page.getByText(`${entity.toUpperCase()}-001`, { exact: true })
    ).toBeVisible();
    await expect(page.getByRole('link')).toHaveCount(0);
  });
}

for (const entity of ['client', 'vendor'] as const) {
  test(`missing-email modal does not offer to edit an unrelated ${entity}`, async ({
    page,
  }) => {
    await render(page, 'email', entity, 'unrelated');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(
      page.getByRole('button', { name: `Edit ${entity}`, exact: true })
    ).toHaveCount(0);
  });
}
