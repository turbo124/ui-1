import { expect, test, uniqueName } from './fixtures';
import { login } from './helpers';

if (process.env.PROPOSAL_TEST_BASE_URL) {
  test.use({ baseURL: process.env.PROPOSAL_TEST_BASE_URL });
}
if (process.env.PROPOSAL_TEST_API_URL) {
  process.env.VITE_API_URL = process.env.PROPOSAL_TEST_API_URL;
}

test('opens Proposals from navigation, uses the real catalog, groups optional items and retains the tab draft', async ({
  page,
  api,
}) => {
  const errors: string[] = [];
  const writes: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()) &&
      /\/api\/v1\/(quotes|proposals)(\/|$)/.test(
        new URL(request.url()).pathname
      )
    )
      writes.push(request.url());
  });
  const name = uniqueName('proposal-catalog-item');
  await api.createEntity('products', {
    product_key: name,
    notes: 'Catalog scope',
    price: 90,
    cost: 25,
  });
  await login(page);
  await page
    .locator('[data-cy="navigationBar"]')
    .getByRole('link', { name: 'Proposals', exact: true })
    .click();
  await expect(page).toHaveURL(/\/proposals\/create$/);
  await expect(
    page.getByText(
      'Item editor preview · changes are kept in this browser tab.',
      { exact: true }
    )
  ).toBeVisible();
  const editor = page.getByRole('region', { name: 'Item editor', exact: true });
  const preview = page.getByRole('region', {
    name: 'Proposal preview',
    exact: true,
  });
  await editor.locator('[data-cy="comboboxInput"]').fill(name);
  await editor
    .locator('[data-combobox-element-id]')
    .filter({ hasText: name })
    .click();
  await expect(editor.getByRole('textbox', { name: /^Title\*?$/ })).toHaveValue(
    name
  );
  await expect(editor.getByLabel('Notes', { exact: true })).toHaveValue(
    'Catalog scope'
  );
  await expect(editor.getByLabel('Unit price', { exact: true })).toHaveValue(
    '90'
  );
  await editor
    .getByRole('textbox', { name: /^Title\*?$/ })
    .fill('Website design');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  const primary = preview
    .locator('[data-cy="proposalIncludedItem"]')
    .filter({ hasText: 'Website design' });
  await expect(primary).toBeVisible();
  await primary
    .getByRole('button', { name: 'Edit item Website design' })
    .click();
  await expect(editor.locator('[data-cy="comboboxInput"]')).toHaveValue(name);
  await expect(editor.getByRole('textbox', { name: /^Title\*?$/ })).toHaveValue(
    'Website design'
  );
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(
    preview.locator('[data-cy="proposalItemSubtotal"]')
  ).toContainText('90.00');
  await primary
    .getByRole('button', { name: 'Add optional item', exact: true })
    .click();
  await expect(editor.locator('[data-cy="comboboxInput"]')).toBeVisible();
  await expect(editor.getByLabel('Applies to', { exact: true })).toHaveValue(
    `item:${await primary.getAttribute('data-item-id')}`
  );
  await editor.getByRole('textbox', { name: /^Title\*?$/ }).fill('Training');
  await editor.getByLabel('Notes', { exact: true }).fill('A tailored handover');
  await editor.getByLabel('Unit price', { exact: true }).fill('15');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(
    primary.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toBeVisible();
  await primary
    .getByRole('checkbox', { name: 'Include Training', exact: true })
    .check();
  await expect(
    preview.locator('[data-cy="proposalItemSubtotal"]')
  ).toContainText('105.00');
  const global = preview.getByRole('region', {
    name: 'Optional for proposal',
    exact: true,
  });
  await global
    .getByRole('button', { name: 'Add optional item', exact: true })
    .click();
  await expect(editor.getByLabel('Applies to', { exact: true })).toHaveValue(
    'proposal'
  );
  await editor
    .getByRole('textbox', { name: /^Title\*?$/ })
    .fill('Ongoing support');
  await editor.getByLabel('Unit price', { exact: true }).fill('20');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(
    global.getByRole('checkbox', {
      name: 'Include Ongoing support',
      exact: true,
    })
  ).toBeVisible();
  await page.reload();
  await expect(
    primary.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toBeChecked();
  await expect(
    global.getByRole('checkbox', {
      name: 'Include Ongoing support',
      exact: true,
    })
  ).not.toBeChecked();
  await expect(
    preview.locator('[data-cy="proposalItemSubtotal"]')
  ).toContainText('105.00');
  await page.setViewportSize({ width: 390, height: 950 });
  const dimensions = await page
    .locator('[data-cy="proposalItemWorkspace"]')
    .evaluate((element) => ({
      width: element.clientWidth,
      scroll: element.scrollWidth,
    }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
  await page.screenshot({
    path: test.info().outputPath('proposal-item-workspace.png'),
    fullPage: true,
  });
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test('builds a package from scratch in its own window and commits item edits only on Save package', async ({
  page,
  api,
}) => {
  const errors: string[] = [];
  const writes: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => {
    if (
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()) &&
      /\/api\/v1\/(quotes|proposals|products)(\/|$)/.test(
        new URL(request.url()).pathname
      )
    )
      writes.push(request.url());
  });
  const name = uniqueName('package-product');
  await api.createEntity('products', {
    product_key: name,
    notes: 'Catalog scope',
    price: 90,
    cost: 25,
  });
  await login(page);
  await page.goto('/proposals/create');
  await page.setViewportSize({ width: 1600, height: 1050 });
  const preview = page.getByRole('region', {
    name: 'Proposal preview',
    exact: true,
  });
  const editor = page.getByRole('region', { name: 'Item editor', exact: true });
  const packageItems = '[data-cy="proposalPackageEditorItem"]';
  const addProduct = async () => {
    const dialog = page.getByRole('dialog');
    await dialog.locator('[data-cy="comboboxInput"]').fill(name);
    await dialog
      .locator('[data-combobox-element-id]')
      .filter({ hasText: name })
      .click();
    await expect(
      dialog.locator(packageItems).filter({ hasText: name })
    ).toBeVisible();
    await expect(
      dialog.locator('[data-cy="proposalPackageEditorPrice"]')
    ).toContainText('90.00');
  };
  await preview
    .getByRole('button', { name: 'Create package', exact: true })
    .click();
  let dialog = page.getByRole('dialog', { name: 'New package', exact: true });
  await expect(dialog).toBeVisible();
  await dialog
    .getByRole('textbox', { name: /^Package name\*?$/ })
    .fill('Discarded package');
  await addProduct();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(preview.locator('[data-cy="proposalPackage"]')).toHaveCount(0);
  await expect(preview.locator('[data-cy="proposalIncludedItem"]')).toHaveCount(
    0
  );
  await expect(
    preview.locator('[data-cy="proposalItemSubtotal"]')
  ).toContainText('0.00');

  await editor
    .getByRole('textbox', { name: /^Title\*?$/ })
    .fill('Unfinished proposal item');
  await editor.getByLabel('Unit price', { exact: true }).fill('5');
  await preview
    .getByRole('button', { name: 'Create package', exact: true })
    .click();
  dialog = page.getByRole('dialog', { name: 'New package', exact: true });
  await dialog
    .getByRole('textbox', { name: /^Package name\*?$/ })
    .fill('Launch');
  await addProduct();
  await dialog
    .getByRole('button', { name: `Edit package item ${name}`, exact: true })
    .click();
  await expect(dialog.locator('[data-cy="comboboxInput"]')).toHaveValue(name);
  await dialog
    .getByRole('textbox', { name: /^Title\*?$/ })
    .fill('Website design');
  await dialog.getByLabel('Quantity', { exact: true }).fill('2');
  await dialog.getByLabel('Unit price', { exact: true }).fill('100');
  await dialog
    .getByRole('button', { name: 'Update item', exact: true })
    .click();
  await expect(
    dialog.locator('[data-cy="proposalPackageEditorPrice"]')
  ).toContainText('200.00');
  await dialog
    .getByRole('button', { name: 'Add custom item', exact: true })
    .click();
  await expect(dialog.locator('[data-cy="comboboxInput"]')).toBeVisible();
  await dialog.getByRole('textbox', { name: /^Title\*?$/ }).fill('Handover');
  await dialog.getByLabel('Notes', { exact: true }).fill('Client walkthrough');
  await dialog.getByLabel('Unit price', { exact: true }).fill('20');
  await dialog
    .getByRole('button', { name: 'Add to package', exact: true })
    .click();
  await expect(dialog.locator(packageItems)).toHaveCount(2);
  await expect(
    dialog.locator('[data-cy="proposalPackageEditorPrice"]')
  ).toContainText('220.00');
  await page.reload();
  dialog = page.getByRole('dialog', { name: 'New package', exact: true });
  await expect(
    dialog.getByRole('textbox', { name: /^Package name\*?$/ })
  ).toHaveValue('Launch');
  await expect(dialog.locator(packageItems)).toHaveCount(2);
  await expect(
    dialog.locator('[data-cy="proposalPackageEditorPrice"]')
  ).toContainText('220.00');
  await page.screenshot({
    path: test.info().outputPath('package-create-window.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await dialog
    .getByRole('button', { name: 'Save package', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(editor.getByRole('textbox', { name: /^Title\*?$/ })).toHaveValue(
    'Unfinished proposal item'
  );
  const launch = preview
    .locator('[data-cy="proposalPackage"]')
    .filter({ hasText: 'Launch' });
  await expect(
    launch.locator('[data-cy="proposalPackagePrice"]')
  ).toContainText('220.00');
  await preview
    .getByRole('button', { name: 'Select package Launch', exact: true })
    .click();
  await expect(
    preview.locator('[data-cy="proposalItemSubtotal"]')
  ).toContainText('225.00');

  await preview
    .getByRole('button', { name: 'Edit package Launch', exact: true })
    .click();
  dialog = page.getByRole('dialog', { name: 'Edit package', exact: true });
  await dialog
    .getByRole('button', { name: 'Edit package item Handover', exact: true })
    .click();
  await dialog.getByLabel('Unit price', { exact: true }).fill('25');
  await dialog
    .getByRole('button', { name: 'Update item', exact: true })
    .click();
  await expect(
    dialog.locator('[data-cy="proposalPackageEditorPrice"]')
  ).toContainText('225.00');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    launch.locator('[data-cy="proposalPackagePrice"]')
  ).toContainText('220.00');
  await preview
    .getByRole('button', { name: 'Edit package Launch', exact: true })
    .click();
  dialog = page.getByRole('dialog', { name: 'Edit package', exact: true });
  await dialog
    .getByRole('button', { name: 'Edit package item Handover', exact: true })
    .click();
  await dialog.getByLabel('Unit price', { exact: true }).fill('25');
  await dialog
    .getByRole('button', { name: 'Update item', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Save package', exact: true })
    .click();
  await expect(
    launch.locator('[data-cy="proposalPackagePrice"]')
  ).toContainText('225.00');
  await expect(
    preview.locator('[data-cy="proposalItemSubtotal"]')
  ).toContainText('230.00');

  await page.setViewportSize({ width: 390, height: 950 });
  await preview
    .getByRole('button', { name: 'Edit package Launch', exact: true })
    .click();
  dialog = page.getByRole('dialog', { name: 'Edit package', exact: true });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole('heading', { name: 'Edit package', exact: true })
  ).toBeInViewport();
  const size = await dialog
    .getByRole('form', { name: 'Package', exact: true })
    .evaluate((element) => ({
      width: element.clientWidth,
      scroll: element.scrollWidth,
    }));
  expect(size.scroll).toBeLessThanOrEqual(size.width);
  await page.screenshot({
    path: test.info().outputPath('package-edit-mobile.png'),
    fullPage: false,
    animations: 'disabled',
  });
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});

test('edits from the preview, prices real packages consistently across styles, and removes options with undo', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  await page.goto('/proposals/create');
  await page.setViewportSize({ width: 1600, height: 1100 });
  const editor = page.getByRole('region', { name: 'Item editor', exact: true });
  const preview = page.getByRole('region', {
    name: 'Proposal preview',
    exact: true,
  });
  const subtotal = preview.locator('[data-cy="proposalItemSubtotal"]');
  const addItem = async (title: string, price: number) => {
    await preview.getByRole('button', { name: /^Add [Ii]tem$/ }).click();
    await expect(editor.locator('[data-cy="comboboxInput"]')).toBeVisible();
    await editor.getByRole('textbox', { name: /^Title\*?$/ }).fill(title);
    await editor.getByLabel('Unit price', { exact: true }).fill(String(price));
    await editor
      .getByRole('button', { name: 'Save item', exact: true })
      .click();
  };
  await addItem('Discovery', 50);
  await addItem('Website design', 90);
  await addItem('SEO', 30);
  const design = preview
    .locator('[data-cy="proposalIncludedItem"]')
    .filter({ hasText: 'Website design' });
  const designId = await design.getAttribute('data-item-id');
  await design
    .getByRole('button', { name: 'Add optional item', exact: true })
    .click();
  await editor.getByRole('textbox', { name: /^Title\*?$/ }).fill('Training');
  await editor.getByLabel('Unit price', { exact: true }).fill('15');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await preview
    .getByRole('checkbox', { name: 'Include Training', exact: true })
    .check();
  const global = preview.getByRole('region', {
    name: 'Optional for proposal',
    exact: true,
  });
  await global
    .getByRole('button', { name: 'Add optional item', exact: true })
    .click();
  await editor.getByRole('textbox', { name: /^Title\*?$/ }).fill('Support');
  await editor.getByLabel('Unit price', { exact: true }).fill('20');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await global
    .getByRole('checkbox', { name: 'Include Support', exact: true })
    .check();

  const createPackage = async (
    name: string,
    members: string[],
    price: number,
    recommended = false
  ) => {
    await preview
      .getByRole('button', { name: 'Create package', exact: true })
      .first()
      .click();
    const packageDialog = page.getByRole('dialog', {
      name: 'New package',
      exact: true,
    });
    await packageDialog
      .getByRole('textbox', { name: /^Package name\*?$/ })
      .fill(name);
    for (const member of members) {
      const select = packageDialog.getByLabel('Add existing proposal item', {
        exact: true,
      });
      const id = await select
        .getByRole('option', { name: new RegExp(`^${member} ·`) })
        .getAttribute('value');
      await select.selectOption(id!);
    }
    await expect(
      packageDialog.locator('[data-cy="proposalPackageEditorPrice"]')
    ).toContainText(`${price}.00`);
    if (recommended)
      await packageDialog
        .getByRole('checkbox', { name: 'Recommend this package', exact: true })
        .check();
    await packageDialog
      .getByRole('button', { name: 'Save package', exact: true })
      .click();
  };
  await createPackage('Starter', ['Website design'], 90);
  await createPackage('Complete', ['Website design', 'SEO'], 120, true);
  await createPackage('Search', ['SEO'], 30);
  await preview
    .getByRole('button', { name: 'Select package Complete', exact: true })
    .click();
  await expect(subtotal).toContainText('205.00');
  const alwaysIncluded = preview.getByRole('region', {
    name: 'Always included',
    exact: true,
  });
  await expect(
    alwaysIncluded.getByRole('heading', { name: 'Discovery', exact: true })
  ).toBeVisible();
  await expect(
    alwaysIncluded.getByRole('heading', { name: 'Website design', exact: true })
  ).toHaveCount(0);
  const stylePicker = preview.getByRole('group', {
    name: 'Preview style',
    exact: true,
  });
  for (const style of ['Detailed', 'Packages', 'Comparison']) {
    await stylePicker.getByRole('button', { name: style, exact: true }).click();
    await expect(
      stylePicker.getByRole('button', { name: style, exact: true })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(
      preview.getByRole('button', {
        name: 'Select package Complete',
        exact: true,
      })
    ).toHaveAttribute('aria-pressed', 'true');
    await expect(subtotal).toContainText('205.00');
    await expect(
      preview
        .locator('[data-cy="proposalPackage"]')
        .filter({ hasText: 'Complete' })
        .getByText('Recommended', { exact: true })
    ).toBeVisible();
    await page.screenshot({
      path: test
        .info()
        .outputPath(`proposal-${style.toLowerCase()}-desktop.png`),
      fullPage: true,
    });
  }
  await expect(preview.getByRole('table')).toBeVisible();
  await preview
    .getByRole('button', { name: 'Remove Training', exact: true })
    .click();
  await expect(
    preview.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toHaveCount(0);
  await expect(subtotal).toContainText('190.00');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(
    preview.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toBeChecked();
  await expect(subtotal).toContainText('205.00');
  await preview
    .getByRole('button', { name: 'Edit Training', exact: true })
    .click();
  await expect(editor.locator('[data-cy="comboboxInput"]')).toBeVisible();
  await editor
    .getByLabel('Applies to', { exact: true })
    .selectOption('proposal');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(
    global.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toBeChecked();
  await preview
    .getByRole('button', { name: 'Select package Search', exact: true })
    .click();
  await expect(subtotal).toContainText('115.00');
  await global
    .getByRole('button', { name: 'Edit Training', exact: true })
    .click();
  await editor
    .getByLabel('Applies to', { exact: true })
    .selectOption(`item:${designId}`);
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(subtotal).toContainText('100.00');
  await expect(
    preview.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toBeDisabled();
  await preview
    .getByRole('button', { name: 'Select package Complete', exact: true })
    .click();
  await expect(subtotal).toContainText('205.00');

  await page.reload();
  await expect(
    stylePicker.getByRole('button', { name: 'Comparison', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(
    preview.getByRole('button', {
      name: 'Select package Complete',
      exact: true,
    })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(subtotal).toContainText('205.00');
  await page.setViewportSize({ width: 390, height: 950 });
  const dimensions = await page
    .locator('[data-cy="proposalItemWorkspace"]')
    .evaluate((element) => ({
      width: element.clientWidth,
      scroll: element.scrollWidth,
    }));
  expect(dimensions.scroll).toBeLessThanOrEqual(dimensions.width);
  await expect(
    preview.getByRole('region', { name: 'Package comparison', exact: true })
  ).toBeVisible();
  await page.screenshot({
    path: test.info().outputPath('proposal-comparison-mobile.png'),
    fullPage: true,
  });
  const editDiscovery = alwaysIncluded.getByRole('button', {
    name: 'Edit item Discovery',
    exact: true,
  });
  await expect(editDiscovery).toContainText('Edit item');
  await editDiscovery.click();
  await expect(
    editor.getByRole('heading', { name: 'Edit item', exact: true })
  ).toBeVisible();
  await expect(editor.locator('[data-cy="proposalEditingItem"]')).toHaveText(
    'Discovery'
  );
  await expect(
    editor.getByText('Always included', { exact: true })
  ).toBeVisible();
  await editor.getByLabel('Unit price', { exact: true }).fill('60');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await expect(subtotal).toContainText('215.00');
  const removeDiscovery = alwaysIncluded.getByRole('button', {
    name: 'Remove item Discovery',
    exact: true,
  });
  await expect(removeDiscovery).toContainText('Remove item');
  await removeDiscovery.click();
  await expect(
    alwaysIncluded.locator('[data-cy="proposalIncludedItem"]')
  ).toHaveCount(0);
  await expect(
    alwaysIncluded.getByRole('button', { name: /^Add [Ii]tem$/ })
  ).toBeVisible();
  await expect(subtotal).toContainText('155.00');
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(subtotal).toContainText('215.00');
  expect(errors).toEqual([]);
});

test('clones a package and its options into an independently editable package across styles', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await login(page);
  await page.goto('/proposals/create');
  await page.setViewportSize({ width: 1600, height: 1100 });
  const preview = page.getByRole('region', {
    name: 'Proposal preview',
    exact: true,
  });
  const editor = page.getByRole('region', { name: 'Item editor', exact: true });
  const subtotal = preview.locator('[data-cy="proposalItemSubtotal"]');
  await preview
    .getByRole('button', { name: 'Create package', exact: true })
    .click();
  let dialog = page.getByRole('dialog', { name: 'New package', exact: true });
  await dialog
    .getByRole('textbox', { name: /^Package name\*?$/ })
    .fill('Starter');
  await dialog
    .getByLabel('Description', { exact: true })
    .fill('Starter package');
  await dialog
    .getByRole('checkbox', { name: 'Recommend this package', exact: true })
    .check();
  await dialog
    .getByRole('button', { name: 'Add custom item', exact: true })
    .click();
  await dialog
    .getByRole('textbox', { name: /^Title\*?$/ })
    .fill('Website design');
  await dialog.getByLabel('Notes', { exact: true }).fill('Standard scope');
  await dialog.getByLabel('Unit price', { exact: true }).fill('100');
  await dialog
    .getByRole('button', { name: 'Add to package', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Save package', exact: true })
    .click();
  const sourceId = await preview
    .locator('[data-cy="proposalPackage"]')
    .getAttribute('data-package-id');
  const source = preview.locator(
    `[data-cy="proposalPackage"][data-package-id="${sourceId}"]`
  );
  await source
    .getByRole('button', { name: 'Select package Starter', exact: true })
    .click();
  await source
    .getByRole('button', { name: 'Add optional item', exact: true })
    .click();
  await editor.getByRole('textbox', { name: /^Title\*?$/ }).fill('Training');
  await editor.getByLabel('Unit price', { exact: true }).fill('20');
  await editor.getByRole('button', { name: 'Save item', exact: true }).click();
  await source
    .getByRole('checkbox', { name: 'Include Training', exact: true })
    .check();
  await expect(subtotal).toContainText('120.00');
  const cloneSource = source.getByRole('button', {
    name: 'Clone package Starter',
    exact: true,
  });
  await expect(cloneSource).toContainText('Clone');
  await cloneSource.click();
  dialog = page.getByRole('dialog', { name: 'New package', exact: true });
  await expect(
    dialog.getByRole('textbox', { name: /^Package name\*?$/ })
  ).toHaveValue('Starter (copy)');
  await expect(dialog.getByLabel('Description', { exact: true })).toHaveValue(
    'Starter package'
  );
  await expect(
    dialog.locator('[data-cy="proposalPackageEditorPrice"]')
  ).toContainText('100.00');
  await expect(
    dialog.getByRole('checkbox', {
      name: 'Recommend this package',
      exact: true,
    })
  ).not.toBeChecked();
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(preview.locator('[data-cy="proposalPackage"]')).toHaveCount(1);
  await expect(preview.locator('[data-cy="proposalIncludedItem"]')).toHaveCount(
    0
  );
  await expect(subtotal).toContainText('120.00');

  await cloneSource.click();
  dialog = page.getByRole('dialog', { name: 'New package', exact: true });
  await dialog
    .getByRole('textbox', { name: /^Package name\*?$/ })
    .fill('Premium');
  await dialog
    .getByRole('button', {
      name: 'Edit package item Website design',
      exact: true,
    })
    .click();
  await dialog.getByLabel('Unit price', { exact: true }).fill('150');
  await dialog.getByLabel('Notes', { exact: true }).fill('Expanded scope');
  await dialog
    .getByRole('button', { name: 'Update item', exact: true })
    .click();
  await dialog
    .getByRole('button', { name: 'Save package', exact: true })
    .click();
  const premium = preview
    .locator('[data-cy="proposalPackage"]')
    .filter({ hasText: 'Premium' });
  await expect(preview.locator('[data-cy="proposalPackage"]')).toHaveCount(2);
  await expect(
    source.locator('[data-cy="proposalPackagePrice"]')
  ).toContainText('100.00');
  await expect(
    premium.locator('[data-cy="proposalPackagePrice"]')
  ).toContainText('150.00');
  await expect(
    source.getByText('Standard scope', { exact: true })
  ).toBeVisible();
  await expect(
    premium.getByText('Expanded scope', { exact: true })
  ).toBeVisible();
  expect(
    await premium
      .locator('[data-cy="proposalPackageItem"]')
      .getAttribute('data-item-id')
  ).not.toBe(
    await source
      .locator('[data-cy="proposalPackageItem"]')
      .getAttribute('data-item-id')
  );
  expect(
    await premium
      .locator('[data-cy="proposalOptionalItem"]')
      .getAttribute('data-item-id')
  ).not.toBe(
    await source
      .locator('[data-cy="proposalOptionalItem"]')
      .getAttribute('data-item-id')
  );
  await expect(subtotal).toContainText('120.00');
  await premium
    .getByRole('button', { name: 'Select package Premium', exact: true })
    .click();
  await expect(
    premium.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).not.toBeChecked();
  await expect(subtotal).toContainText('150.00');
  await premium
    .getByRole('checkbox', { name: 'Include Training', exact: true })
    .check();
  await expect(subtotal).toContainText('170.00');
  await source
    .getByRole('button', { name: 'Select package Starter', exact: true })
    .click();
  await expect(
    source.getByRole('checkbox', { name: 'Include Training', exact: true })
  ).toBeChecked();
  await expect(subtotal).toContainText('120.00');
  await premium
    .getByRole('button', { name: 'Select package Premium', exact: true })
    .click();
  await expect(subtotal).toContainText('170.00');

  const styles = preview.getByRole('group', {
    name: 'Preview style',
    exact: true,
  });
  for (const style of ['Packages', 'Comparison']) {
    await styles.getByRole('button', { name: style, exact: true }).click();
    await expect(
      source.getByRole('button', { name: 'Clone package Starter', exact: true })
    ).toBeVisible();
    await expect(
      premium.getByRole('button', {
        name: 'Clone package Premium',
        exact: true,
      })
    ).toBeVisible();
    await expect(
      source.locator('[data-cy="proposalPackagePrice"]')
    ).toContainText('100.00');
    await expect(
      premium.locator('[data-cy="proposalPackagePrice"]')
    ).toContainText('150.00');
    await expect(subtotal).toContainText('170.00');
  }
  const comparison = preview.locator('[data-cy="proposalComparisonItem"]');
  await expect(comparison).toHaveCount(1);
  await expect(comparison.getByRole('cell').nth(0)).toContainText('100.00');
  await expect(comparison.getByRole('cell').nth(1)).toContainText('150.00');
  await page.screenshot({
    path: test.info().outputPath('package-clone-comparison.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.reload();
  await expect(comparison).toHaveCount(1);
  await expect(subtotal).toContainText('170.00');
  await page.setViewportSize({ width: 390, height: 950 });
  await styles.getByRole('button', { name: 'Packages', exact: true }).click();
  await expect(
    source.getByRole('button', { name: 'Clone package Starter', exact: true })
  ).toBeVisible();
  const size = await page
    .locator('[data-cy="proposalItemWorkspace"]')
    .evaluate((element) => ({
      width: element.clientWidth,
      scroll: element.scrollWidth,
    }));
  expect(size.scroll).toBeLessThanOrEqual(size.width);
  await page.screenshot({
    path: test.info().outputPath('package-clone-mobile.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 1600, height: 1100 });
  const packages = preview.locator('[data-cy="proposalPackage"]');
  const premiumId = await premium.getAttribute('data-package-id');
  await expect(packages.first()).toHaveAttribute('data-package-id', sourceId!);
  await expect(
    source.getByRole('button', { name: 'Move Starter earlier', exact: true })
  ).toBeDisabled();
  await expect(
    premium.getByRole('button', { name: 'Move Premium later', exact: true })
  ).toBeDisabled();
  const moveEarlier = premium.getByRole('button', {
    name: 'Move Premium earlier',
    exact: true,
  });
  const moveLater = premium.getByRole('button', {
    name: 'Move Premium later',
    exact: true,
  });
  await moveEarlier.focus();
  await moveEarlier.press('Enter');
  await expect(packages.first()).toHaveAttribute('data-package-id', premiumId!);
  await expect(moveEarlier).toBeDisabled();
  await expect(moveLater).toBeFocused();
  await moveLater.press('Enter');
  await expect(packages.first()).toHaveAttribute('data-package-id', sourceId!);
  await expect(moveEarlier).toBeFocused();
  await moveEarlier.press('Enter');
  await expect(packages.first()).toHaveAttribute('data-package-id', premiumId!);
  for (const style of ['Detailed', 'Comparison']) {
    await styles.getByRole('button', { name: style, exact: true }).click();
    await expect(packages.first()).toHaveAttribute(
      'data-package-id',
      premiumId!
    );
    await expect(subtotal).toContainText('170.00');
    await expect(
      source.getByText('Recommended', { exact: true })
    ).toBeVisible();
  }
  await expect(comparison.getByRole('cell').nth(0)).toContainText('150.00');
  await expect(comparison.getByRole('cell').nth(1)).toContainText('100.00');
  await source
    .getByRole('button', { name: 'Move Starter earlier', exact: true })
    .click();
  await expect(packages.first()).toHaveAttribute('data-package-id', sourceId!);
  await moveEarlier.click();
  await expect(packages.first()).toHaveAttribute('data-package-id', premiumId!);
  await page.reload();
  await expect(packages.first()).toHaveAttribute('data-package-id', premiumId!);
  await expect(
    premium.getByRole('button', { name: 'Select package Premium', exact: true })
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(subtotal).toContainText('170.00');
  await page.screenshot({
    path: test.info().outputPath('package-order-comparison.png'),
    fullPage: true,
    animations: 'disabled',
  });
  await page.setViewportSize({ width: 390, height: 950 });
  await styles.getByRole('button', { name: 'Packages', exact: true }).click();
  await moveLater.click();
  await expect(packages.first()).toHaveAttribute('data-package-id', sourceId!);
  await expect(subtotal).toContainText('170.00');
  await page.reload();
  await expect(packages.first()).toHaveAttribute('data-package-id', sourceId!);
  await expect(subtotal).toContainText('170.00');
  await page.screenshot({
    path: test.info().outputPath('package-order-mobile.png'),
    fullPage: true,
    animations: 'disabled',
  });
  expect(errors).toEqual([]);
});
