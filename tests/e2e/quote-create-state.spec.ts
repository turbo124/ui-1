import { expect, test, uniqueName } from './fixtures';
import { login } from './helpers';

if (process.env.PROPOSAL_TEST_BASE_URL) {
  test.use({ baseURL: process.env.PROPOSAL_TEST_BASE_URL });
}
if (process.env.PROPOSAL_TEST_API_URL) {
  process.env.VITE_API_URL = process.env.PROPOSAL_TEST_API_URL;
}

test('keeps Save disabled until a new quote draft has loaded', async ({
  page,
}) => {
  await login(page);
  let releaseDraft!: () => void;
  const draftReady = new Promise<void>((resolve) => {
    releaseDraft = resolve;
  });
  let markRequested!: () => void;
  const draftRequested = new Promise<void>((resolve) => {
    markRequested = resolve;
  });
  await page.route('**/api/v1/quotes/create', async (route) => {
    markRequested();
    await draftReady;
    await route.continue();
  });
  try {
    await page.goto('/quotes/create');
    await draftRequested;
    await expect(
      page
        .locator('[data-cy="topNavbar"]')
        .getByRole('button', { name: 'Save', exact: true })
    ).toBeDisabled();
  } finally {
    releaseDraft();
  }
  await expect(
    page.getByRole('link', { name: 'Proposal', exact: true })
  ).toBeVisible();
  await page.getByRole('link', { name: 'Proposal', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Configure proposal', exact: true })
  ).toBeVisible();
  await expect(
    page
      .locator('[data-cy="topNavbar"]')
      .getByRole('button', { name: 'Save', exact: true })
  ).toBeDisabled();
});

test('creates an unsaved proposal from the create page without an undefined quote', async ({
  page,
  api,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const client = await api.createEntity('clients', {
    name: uniqueName('proposal-create-client'),
  });
  await login(page);
  await page.goto(`/quotes/create?client=${client.id}`);
  await page.getByRole('link', { name: 'Proposal', exact: true }).click();
  await page
    .getByRole('button', { name: 'Configure proposal', exact: true })
    .click();
  await page
    .getByLabel('Title', { exact: true })
    .fill('New proposal before first save');
  const created = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/v1/quotes'
  );
  await page
    .locator('[data-cy="topNavbar"]')
    .getByRole('button', { name: 'Save', exact: true })
    .click();
  const response = await created;
  expect(response.ok()).toBeTruthy();
  const result = await response.json();
  api.trackEntity('quotes', result.data.id);
  expect(result.data.proposal.title).toBe('New proposal before first save');
  await expect(page).toHaveURL(new RegExp(`/quotes/${result.data.id}/edit`));
  expect(errors).toEqual([]);
});
