import { expect, type Page } from '@playwright/test';

export const fixtureUrl = '/tests/browser/fixtures/data-table/index.html';
export function tableResponse(count = 100, prefix = 'row', offset = 0) {
  return {
    data: Array.from({ length: count }, (_, index) => ({
      id: `${prefix}-${index + offset}`,
      field1: `${prefix} ${index + offset} column 1`,
      archived_at: 0,
      amount: 120,
      total_taxes: 20,
      balance: 60,
      client_id: 'client-a',
      client: { name: 'Example client', city: 'Sydney' },
      ...Object.fromEntries(
        Array.from({ length: 10 }, (_, column) => [
          `field${column}`,
          `${prefix} ${index + offset} column ${column}`,
        ])
      ),
    })),
    meta: {
      pagination: {
        total: 200,
        total_pages: 2,
        per_page: count,
        current_page: 1,
      },
    },
  };
}
export async function openFixture(page: Page, delay = 0) {
  await page.route('**/api/v1/table-fixture**', async (route) => {
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    await route.fulfill({ json: tableResponse() });
  });
  await page.goto(fixtureUrl);
  await expect(page.locator('[data-cell]')).toHaveCount(100);
  await expect(page.locator('tbody')).toHaveCSS('pointer-events', 'auto');
}
