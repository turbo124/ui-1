import { expect, type Page, test } from '@playwright/test';
import {
  entities,
  type Role,
  roles,
  userId,
} from './fixtures/cta-permissions/contract';

async function open(
  page: Page,
  scenario: string,
  role: Role,
  extra: Record<string, string> = {}
) {
  const calls: string[] = [];
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/api/v1/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      route.request().method() === 'POST' &&
      path === '/api/v1/activities/entity'
    ) {
      await route.fulfill({ json: { data: [] } });
      return;
    }
    if (
      route.request().method() === 'POST' &&
      path === '/api/v1/emails/entityHistory'
    ) {
      await route.fulfill({ json: [] });
      return;
    }
    if (route.request().method() === 'POST' && path === '/api/v1/search') {
      await route.fulfill({ json: { data: {} } });
      return;
    }
    if (
      route.request().method() === 'POST' &&
      path === '/api/v1/charts/project_analytics/project-source'
    ) {
      await route.fulfill({
        json: { metadata: { can_view_financials: true } },
      });
      return;
    }
    if (path === '/api/v1/einvoice/quota') {
      await route.fulfill({ json: { data: 100 } });
      return;
    }
    expect(route.request().method(), path).toBe('GET');
    const sources = JSON.parse(
      (await page.locator('html').getAttribute('data-sources')) || '{}'
    );
    const sourceEntity = Object.keys(sources).find(
      (entity) => path === `/api/v1/${entity}s/${entity}-source`
    );
    if (sourceEntity) {
      await route.fulfill({ json: { data: sources[sourceEntity] } });
      return;
    }
    if (path === '/api/v1/company_gateways') {
      await route.fulfill({
        json: {
          data: [
            {
              id: 'gateway-target',
              label: 'Gateway',
              gateway_key: 'stripe',
              config: '{}',
            },
          ],
        },
      });
      return;
    }
    if (path === '/api/v1/bank_integrations/bank-target') {
      await route.fulfill({
        json: { data: { id: 'bank-target', bank_account_name: 'Bank' } },
      });
      return;
    }
    if (path === '/api/v1/expense_categories/category-target') {
      await route.fulfill({
        json: { data: { id: 'category-target', name: 'Category' } },
      });
      return;
    }
    const lists = [
      'bank_integrations',
      'users',
      'tags',
      'payment_terms',
      'tax_rates',
      'task_statuses',
      'expense_categories',
      'designs',
      'projects',
      'invoices',
      'quotes',
      'expenses',
      'bank_transactions',
      'recurring_expenses',
      'clients',
      'vendors',
    ];
    const listEntity = lists.find((entity) => path === `/api/v1/${entity}`);
    if (listEntity) {
      await route.fulfill({
        json: {
          data: ['invoices', 'expenses'].includes(listEntity)
            ? [
                {
                  id: listEntity.slice(0, -1) + '-target',
                  number: 'Target',
                  user_id: role === 'creator' ? userId : 'another-user',
                  assigned_user_id: role === 'assignee' ? userId : '',
                  date: '2026-06-09',
                },
              ]
            : [],
          meta: {
            pagination: {
              total: 0,
              current_page: 1,
              per_page: 20,
              total_pages: 1,
            },
          },
        },
      });
      return;
    }
    if (
      /^\/api\/v1\/(expense_categories|products|clients|vendors|projects|expenses|bank_transactions)\/create$/.test(
        path
      )
    ) {
      await route.fulfill({
        json: { data: { id: '', settings: {}, contacts: [], line_items: [] } },
      });
      return;
    }
    if (path === '/api/v1/invoices/create') {
      await route.fulfill({ json: { data: { id: '', line_items: [] } } });
      return;
    }
    if (
      ['/api/v1/einvoice/health_check', '/api/v1/health_check'].includes(path)
    ) {
      await route.fulfill({ json: { data: {} } });
      return;
    }
    if (path === '/api/v1/group_settings') {
      await route.fulfill({ json: { data: [] } });
      return;
    }
    calls.push(path);
    expect(route.request().method()).toBe('GET');
    const entity = entities.find(
      (entity) => path === `/api/v1/${entity}s/${entity}-target`
    );
    if (!entity) throw new Error(`Unexpected API call: ${path}`);
    if (role === 'none' || extra.status) {
      await route.fulfill({
        status: Number(extra.status || 403),
        json: { message: 'Forbidden' },
      });
    } else {
      const targets = JSON.parse(
        (await page.locator('html').getAttribute('data-targets')) || '{}'
      );
      await route.fulfill({ json: { data: targets[entity] } });
    }
  });
  await page.goto(
    `/tests/browser/fixtures/cta-permissions/expanded.html?${new URLSearchParams({ scenario, role, ...extra })}`
  );
  await expect(page.getByTestId('ready')).toBeAttached();
  await page.waitForLoadState('networkidle');
  expect(errors).toEqual([]);
  return calls;
}
const canRead = (role: Role) => role !== 'none';
const canEdit = (role: Role) =>
  canRead(role) && role !== 'view' && role !== 'view_all';
const privileged = (role: Role) => role === 'admin' || role === 'owner';

for (const role of roles) {
  test(`all resource endpoints: ${role}, full/missing context and deduplication`, async ({
    page,
  }) => {
    const calls = await open(page, 'matrix', role);
    for (const entity of entities) {
      const section = page.getByTestId(entity);
      for (const context of ['full', 'lookup', 'duplicate']) {
        await expect(
          section
            .getByTestId(context)
            .getByRole('link', { name: 'Open', exact: true })
        ).toHaveCount(canRead(role) ? 1 : 0);
        await expect(
          section
            .getByTestId(context)
            .getByRole('link', { name: 'Edit', exact: true })
        ).toHaveCount(canEdit(role) ? 1 : 0);
      }
      const noContext = section.getByTestId('missing-id');
      await expect(
        noContext.getByRole('link', { name: 'Open', exact: true })
      ).toHaveCount(['creator', 'assignee', 'none'].includes(role) ? 0 : 1);
      await expect(
        noContext.getByRole('link', { name: 'Edit', exact: true })
      ).toHaveCount(
        ['admin', 'owner', 'edit', 'edit_all'].includes(role) ? 1 : 0
      );
      // Requests are shared by the two actions and duplicate appearances.
      expect(
        calls.filter((path) => path === `/api/v1/${entity}s/${entity}-target`)
      ).toHaveLength(
        ['admin', 'owner', 'edit', 'edit_all'].includes(role) ? 0 : 1
      );
    }
    if (canRead(role)) {
      await page
        .getByTestId('invoice')
        .getByTestId('lookup')
        .getByRole('link', { name: 'Open', exact: true })
        .click();
      await expect(page.getByTestId('location')).toHaveText(
        '/invoices/invoice-target/edit'
      );
    }
  });

  test(`real list columns and linked documents: ${role}`, async ({ page }) => {
    const calls = await open(page, 'columns', role);
    const cases = [
      [
        'invoice-recurring',
        '/recurring_invoices/recurring_invoice-target/edit',
      ],
      ['expense-transaction', '/transactions/bank_transaction-target/edit'],
      ['invoice-project', '/projects/project-target'],
      ['expense-project', '/projects/project-target'],
      ['po-vendor', '/vendors/vendor-target'],
      ['po-expense', '/expenses/expense-target/edit'],
      ['po-contact', '/vendors/vendor-target'],
      ['transaction-invoice', '/invoices/invoice-target/edit'],
      ['transaction-expense', '/expenses/expense-target/edit'],
      ['document-invoice', '/invoices/invoice-target/edit'],
    ];
    for (const [id, href] of cases) {
      const link = page.getByTestId(id).getByRole('link');
      await expect(link).toHaveCount(canRead(role) ? 1 : 0);
      if (canRead(role)) await expect(link).toHaveAttribute('href', href);
    }
    await expect(
      page.getByTestId('client-group').getByRole('link')
    ).toHaveCount(privileged(role) ? 1 : 0);
    const shortcut = page
      .getByTestId('task-invoice')
      .locator('svg.cursor-pointer');
    await expect(shortcut).toHaveCount(canRead(role) ? 1 : 0);
    if (canRead(role)) {
      await shortcut.click();
      await expect(page.getByTestId('location')).toHaveText(
        '/invoices/invoice-target/edit'
      );
    }
    if (privileged(role)) expect(calls).toEqual([]);
  });

  test(`real activity feeds: ${role}`, async ({ page }) => {
    await open(page, 'activities', role);
    const relationships = [
      [
        'client',
        'invoice',
        'payment',
        'credit',
        'quote',
        'task',
        'recurring_invoice',
        'recurring_expense',
        'purchase_order',
        'expense',
      ],
      ['client', 'recurring_invoice', 'payment', 'credit'],
      ['client', 'invoice', 'recurring_invoice', 'payment'],
      ['client', 'invoice', 'recurring_invoice', 'payment'],
      ['client', 'invoice'],
      ['client'],
      ['client', 'invoice'],
      ['client'],
    ];
    for (const [index, names] of relationships.entries()) {
      const row = page.getByTestId(`activity-${index}`);
      for (const entity of names) {
        await expect(
          row.getByRole('link', { name: `${entity}-label`, exact: true })
        ).toHaveCount(canRead(role) ? 1 : 0);
      }
      if ([0, 1, 2, 3, 4, 5, 7].includes(index)) {
        await expect(
          row.getByRole('link', { name: 'contact-label', exact: true })
        ).toHaveCount((index === 0 ? canRead(role) : canEdit(role)) ? 1 : 0);
      }
    }
    const dashboard = page.getByTestId('activity-0');
    await expect(
      dashboard.getByRole('link', { name: 'Activity note', exact: true })
    ).toHaveCount(canRead(role) ? 1 : 0);
    await expect(
      dashboard.getByRole('link', { name: 'vendor-label', exact: true })
    ).toHaveCount(canEdit(role) ? 1 : 0);
    await expect(
      dashboard.getByRole('link', { name: 'subscription-label', exact: true })
    ).toHaveCount(privileged(role) ? 1 : 0);
    if (canRead(role)) {
      await dashboard
        .getByRole('link', { name: 'invoice-label', exact: true })
        .click();
      await expect(page.getByTestId('location')).toHaveText(
        '/invoices/invoice-target/edit'
      );
    }
  });

  test(`report preview resolves credit access: ${role}`, async ({ page }) => {
    await open(page, 'report', role);
    const link = page.getByTestId('report-credit').getByRole('link');
    await expect(link).toHaveCount(canRead(role) ? 1 : 0);
    if (canRead(role))
      await expect(link).toHaveAttribute('href', '/credits/credit-target');
  });

  test(`payment terms configuration requires edit access: ${role}`, async ({
    page,
  }) => {
    await open(page, 'terms', role);
    await page.getByTestId('terms').locator('svg').hover();
    await expect(
      page.getByRole('link', { name: 'Configure', exact: true })
    ).toHaveCount(canEdit(role) ? 1 : 0);
  });
}

for (const role of roles) {
  test(`all email and reminder wrappers preserve target edit access: ${role}`, async ({
    page,
  }) => {
    test.setTimeout(60000);
    await open(page, 'emails', role);
    for (const id of [
      'email-invoice',
      'email-credit',
      'email-quote',
      'email-purchase-order',
      'bulk-invoice',
      'bulk-credit',
      'bulk-quote',
      'bulk-purchase-order',
      'send-now',
      'reminder',
    ]) {
      const target = id.includes('purchase-order') ? 'vendor' : 'client';
      await page.getByTestId(id).getByRole('button').first().click();
      const modal = page.getByRole('dialog');
      await expect(modal).toBeVisible();
      const edit = modal.getByRole('button', {
        name: `Edit ${target}`,
        exact: true,
      });
      await expect(edit).toHaveCount(canEdit(role) ? 1 : 0);
      if (canEdit(role)) {
        await edit.click();
        await expect(page.getByTestId('location')).toHaveText(
          `/${target}s/${target}-target/edit`
        );
      } else {
        await page.keyboard.press('Escape');
      }
      await expect(modal).toHaveCount(0);
    }
  });

  test(`e-invoice, Verifactu and client settings links: ${role}`, async ({
    page,
  }) => {
    await open(page, 'integrations', role);
    for (const id of [
      'invoice-einvoice',
      'credit-einvoice',
      'recurring-einvoice',
      'verifactu',
    ]) {
      const section = page.getByTestId(id);
      await expect(
        section.getByRole('link', { name: 'Edit client', exact: true })
      ).toHaveCount(canEdit(role) ? 1 : 0);
      await expect(
        section.getByRole('link', { name: 'settings', exact: true })
      ).toHaveCount(privileged(role) ? 1 : 0);
    }
    await expect(
      page
        .getByTestId('client-details')
        .getByRole('link', { name: 'Group', exact: true })
    ).toHaveCount(privileged(role) ? 1 : 0);
  });

  test(`all notification types retain only authorized links: ${role}`, async ({
    page,
  }) => {
    await open(page, 'notifications', role);
    await page.getByTestId('ready').getByRole('button').focus();
    await page.keyboard.press('Enter');
    const links = page.getByRole('link');
    await expect(links).toHaveCount(canRead(role) ? 8 : 0);
    if (canRead(role)) {
      await expect(
        page.getByRole('link', { name: '#PAYMENT-001', exact: true })
      ).toHaveAttribute('href', '/payments/payment-target/edit');
    }
  });
}

const surfaces: Record<string, string[]> = {
  'invoice-slider': [
    '/recurring_invoices/recurring_invoice-target/edit',
    '/expenses/expense-target/edit',
    '/tasks/task-target/edit',
  ],
  'expense-slider': ['/vendors/vendor-target', '/clients/client-target'],
  'recurring-expense-slider': [
    '/vendors/vendor-target',
    '/clients/client-target',
  ],
  'project-slider': [],
  'expense-details': [
    '/vendors/vendor-target',
    '/projects/project-target',
    '/transactions/bank_transaction-target/edit',
  ],
  'recurring-expense-details': [
    '/vendors/vendor-target',
    '/projects/project-target',
  ],
  'task-details': ['/projects/project-target'],
  gateways: [],
  'transaction-details': [
    '/invoices/invoice-target/edit',
    '/payments/payment-target/edit',
  ],
  'project-show': [
    '/invoices/invoice-target/edit',
    '/quotes/quote-target/edit',
    '/expenses/expense-target/edit',
  ],
  'invoice-edit': ['/recurring_invoices/recurring_invoice-target/edit'],
  transactions: [],
};
for (const role of roles) {
  for (const [surface, targets] of Object.entries(surfaces)) {
    test(`detail and slider ${surface}: ${role}`, async ({ page }) => {
      await open(page, 'surface', role, { surface });
      for (const href of targets) {
        const links = page.locator(`a[href="${href}"]`);
        if (canRead(role)) await expect(links.first()).toBeVisible();
        else await expect(links).toHaveCount(0);
      }
      if (surface === 'project-slider') {
        const box = page
          .getByText('client record', { exact: true })
          .locator('..');
        await expect(box.locator('svg')).toHaveCount(canRead(role) ? 1 : 0);
        await box.click();
        await expect(page.getByTestId('location')).toHaveText(
          canRead(role) ? '/clients/client-target' : '/review'
        );
      }
      if (surface === 'gateways') {
        await expect(
          page.locator('a[href="/settings/gateways/gateway-target/edit"]')
        ).toHaveCount(privileged(role) ? 1 : 0);
      }
      if (surface === 'transaction-details') {
        for (const href of [
          '/settings/bank_accounts/bank-target/details',
          '/settings/expense_categories/category-target/edit',
        ]) {
          // Expense categories apply to debit transactions; bank details to both.
          if (!href.includes('expense_categories'))
            await expect(page.locator(`a[href="${href}"]`)).toHaveCount(
              privileged(role) ? 1 : 0
            );
        }
      }
      if (surface === 'transactions') {
        await expect(
          page.getByRole('button', { name: 'rules', exact: true })
        ).toHaveCount(privileged(role) ? 1 : 0);
      }
    });
  }
}

for (const role of [...roles, 'create'] as const) {
  test(`creation actions require create permissions independently of ownership: ${role}`, async ({
    page,
  }) => {
    await open(page, 'surface', role, { surface: 'creation-actions' });
    const allowed = privileged(role) || role === 'create';
    await expect(
      page
        .getByTestId('create-invoice')
        .getByRole('button', { name: 'create_invoice', exact: true })
    ).toHaveCount(allowed ? 1 : 0);
    for (const id of ['convert-expense', 'bulk-convert-expense'])
      await expect(
        page
          .getByTestId(id)
          .getByRole('button', { name: 'convert_to_expense', exact: true })
      ).toHaveCount(allowed ? 1 : 0);
    for (const id of ['view-expense', 'bulk-view-expense'])
      await expect(
        page
          .getByTestId(id)
          .getByRole('button', { name: 'view expense', exact: true })
      ).toHaveCount(canRead(role) && role !== 'create' ? 1 : 0);
    if (allowed) {
      await page.getByTestId('create-invoice').getByRole('button').click();
      await expect(page.getByTestId('location')).toHaveText(
        '/invoices/create?action=invoice_transaction'
      );
    }
  });
}
for (const role of roles) {
  test(`debit transaction vendor, expense and category links: ${role}`, async ({
    page,
  }) => {
    await open(page, 'surface', role, {
      surface: 'transaction-details',
      debit: 'true',
    });
    for (const href of [
      '/vendors/vendor-target',
      '/expenses/expense-target/edit',
    ]) {
      const link = page.locator(`a[href="${href}"]`);
      await expect(link).toHaveCount(canRead(role) ? 1 : 0);
    }
    await expect(
      page.locator(
        'a[href="/settings/expense_categories/category-target/edit"]'
      )
    ).toHaveCount(privileged(role) ? 1 : 0);
  });
  test(`notifications resolve missing ownership metadata: ${role}`, async ({
    page,
  }) => {
    const calls = await open(page, 'notifications', role, {
      'missing-owner': 'true',
    });
    await page.getByTestId('ready').getByRole('button').focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('link')).toHaveCount(canRead(role) ? 8 : 0);
    if (privileged(role)) expect(calls).toEqual([]);
  });
  test(`project slider task box obeys target access: ${role}`, async ({
    page,
  }) => {
    await open(page, 'surface', role, { surface: 'project-slider' });
    const box = page.getByText('task #TASK-001', { exact: true }).locator('..');
    await expect(box.locator('svg')).toHaveCount(canRead(role) ? 1 : 0);
    await box.click();
    await expect(page.getByTestId('location')).toHaveText(
      canRead(role) ? '/tasks/task-target/edit' : '/review'
    );
  });
}
for (const status of [401, 403, 404, 500]) {
  test(`missing context fails closed for every endpoint on HTTP ${status}`, async ({
    page,
  }) => {
    const calls = await open(page, 'matrix', 'none', {
      status: String(status),
    });
    await expect(page.getByRole('link')).toHaveCount(0);
    expect(calls).toHaveLength(entities.length);
    await expect(page.getByTestId('location')).toHaveText('/review');
  });
}
