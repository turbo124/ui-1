import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

import { fixtureUrl, openFixture, tableResponse } from './data-table-helpers';

const resultsDirectory =
  process.env.TABLE_PERFORMANCE_RESULTS_DIR || 'test-results/table-performance';

test('benchmark startup with twelve custom row actions', async ({
  page,
  browserName,
}, testInfo) => {
  await page.route('**/api/v1/table-fixture**', (route) =>
    route.fulfill({ json: tableResponse() })
  );
  const samples = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    await page.goto(`${fixtureUrl}?actions=1`);
    await page.waitForFunction(() => window.tableFixture);
    const result = await page.evaluate(() => window.tableFixture.ready);
    samples.push(result);
    if (!process.env.TABLE_PERFORMANCE_BASELINE) expect(result.actions).toBe(0);
  }
  const label = process.env.TABLE_PERFORMANCE_BASELINE ? 'baseline' : 'after';
  mkdirSync(resultsDirectory, { recursive: true });
  writeFileSync(
    `${resultsDirectory}/data-table-actions-${browserName}-${label}.json`,
    JSON.stringify(samples, null, 2)
  );
  await testInfo.attach(`table-actions-${label}`, {
    body: JSON.stringify(samples, null, 2),
    contentType: 'application/json',
  });
});

test('benchmark initial rendering at each supported page size', async ({
  page,
  browserName,
}, testInfo) => {
  await page.route('**/api/v1/table-fixture**', (route) => {
    const size = Number(
      new URL(route.request().url()).searchParams.get('per_page')
    );
    return route.fulfill({ json: tableResponse(size) });
  });
  const samples = [];
  for (const rows of [10, 50, 100]) {
    for (let attempt = 0; attempt < 5; attempt++) {
      await page.goto(`${fixtureUrl}?rows=${rows}`);
      await page.waitForFunction(() => window.tableFixture);
      const result = await page.evaluate(() => window.tableFixture.ready);
      samples.push({ rows, ...result });
      if (!process.env.TABLE_PERFORMANCE_BASELINE)
        expect(result.formats).toBe(rows * 10);
    }
  }
  const label = process.env.TABLE_PERFORMANCE_BASELINE ? 'baseline' : 'after';
  mkdirSync(resultsDirectory, { recursive: true });
  writeFileSync(
    `${resultsDirectory}/data-table-startup-${browserName}-${label}.json`,
    JSON.stringify(samples, null, 2)
  );
  await testInfo.attach(`table-startup-${label}`, {
    body: JSON.stringify(samples, null, 2),
    contentType: 'application/json',
  });
});

test('benchmark unchanged refresh, selection, and column drag', async ({
  page,
  browserName,
  browser,
}, testInfo) => {
  await openFixture(page, 100);
  const refreshes = [];
  for (let attempt = 0; attempt < 5; attempt++) {
    refreshes.push(
      await page.evaluate(async () => {
        window.tableFixture.reset();
        const started = performance.now();
        await window.tableFixture.refresh();
        // Let fetch notification, effects, and the legacy readiness timer settle.
        await new Promise((resolve) => setTimeout(resolve, 200));
        return {
          ...window.tableFixture.metrics,
          elapsedMs: performance.now() - started - 200,
        };
      })
    );
  }
  await page.evaluate(() => window.tableFixture.reset());
  await page.locator('tbody input[type="checkbox"]').first().click();
  await expect(
    page.locator('tbody input[type="checkbox"]').first()
  ).toBeChecked();
  const selection = await page.evaluate(() => ({
    ...window.tableFixture.metrics,
  }));
  await page.evaluate(() => window.tableFixture.reset());
  const drag = await page.evaluate(async () => {
    const header = document.querySelector('thead th:nth-child(2)')!;
    const rectangle = header.getBoundingClientRect();
    const x = rectangle.right - 2;
    const y = rectangle.top + rectangle.height / 2;
    header.dispatchEvent(
      new MouseEvent('mousedown', {
        bubbles: true,
        button: 0,
        clientX: x,
        clientY: y,
      })
    );
    await new Promise(requestAnimationFrame);
    const frames: number[] = [];
    for (let step = 1; step <= 30; step++) {
      const started = performance.now();
      document.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          clientX: x + step * 3,
          clientY: y,
        })
      );
      await new Promise(requestAnimationFrame);
      frames.push(performance.now() - started);
    }
    const writesDuringDrag = window.tableFixture.metrics.writes;
    document.dispatchEvent(
      new MouseEvent('mouseup', { bubbles: true, clientX: x + 90, clientY: y })
    );
    await new Promise(requestAnimationFrame);
    return { ...window.tableFixture.metrics, writesDuringDrag, frames };
  });
  const result = {
    browserName,
    browserVersion: browser.version(),
    refreshes,
    selection,
    drag,
  };
  const label = process.env.TABLE_PERFORMANCE_BASELINE ? 'baseline' : 'after';
  mkdirSync(resultsDirectory, { recursive: true });
  writeFileSync(
    `${resultsDirectory}/data-table-${browserName}-${label}.json`,
    JSON.stringify(result, null, 2)
  );
  await testInfo.attach(`table-${label}`, {
    body: JSON.stringify(result, null, 2),
    contentType: 'application/json',
  });
  console.log(
    JSON.stringify({
      browserName,
      label,
      refresh: refreshes[4],
      selection,
      drag: { ...drag, frames: undefined },
    })
  );
  if (!process.env.TABLE_PERFORMANCE_BASELINE) {
    for (const refresh of refreshes) {
      expect(refresh.mounts).toBe(0);
      expect(refresh.unmounts).toBe(0);
      expect(refresh.formats).toBe(0);
    }
    expect(selection.formats).toBeLessThanOrEqual(10);
    expect(drag.writesDuringDrag).toBe(0);
    expect(drag.writes).toBe(1);
  }
});
