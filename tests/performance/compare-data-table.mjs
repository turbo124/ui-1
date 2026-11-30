import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const [beforeDirectory, afterDirectory, output] = process.argv.slice(2);
if (!beforeDirectory || !afterDirectory || !output) {
  throw new Error(
    'Usage: node tests/performance/compare-data-table.mjs BASELINE_DIR AFTER_DIR OUTPUT.json'
  );
}
const require = createRequire(import.meta.url);
const round = (value) => Math.round(value * 1000) / 1000;
const median = (values) => {
  const sorted = [...values].sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
};
const percentile95 = (values) =>
  [...values].sort((left, right) => left - right)[
    Math.ceil(values.length * 0.95) - 1
  ];
const read = (directory, name) =>
  JSON.parse(readFileSync(path.join(directory, name), 'utf8'));
const report = {
  baselineRevision: process.env.TABLE_PERFORMANCE_BASELINE_REVISION || null,
  optimizedRevision: 'working tree',
  environment: {
    node: process.version,
    platform: process.platform,
    architecture: process.arch,
    react: require('react/package.json').version,
    playwright: require('@playwright/test/package.json').version,
  },
  method: {
    build:
      'Production build with React profiling enabled, real shared table/query/resize components and table preference/filter hooks, synthetic HTTP data and account services.',
    workload:
      '10 columns; startup at 10, 50, and 100 rows; additional startup at 100 rows with 12 custom actions per row; unchanged refresh and selection at 100 rows; one column drag with 30 moves, one per animation frame.',
    samples:
      'Five startup samples per size and five refresh samples per browser. Selection and drag are single diagnostic runs.',
    timing:
      'Startup measures parsed HTTP response to an animation frame with rows present and pointer events enabled. Render timings sum React Profiler actualDuration; they exclude layout, paint, and network. Drag frame intervals include browser scheduling and layout.',
    limitation:
      'Controlled component measurements on one host, not production telemetry or an external industry benchmark. No API business logic is exercised.',
    reproduce:
      'Use TABLE_PERFORMANCE_SOURCE pointing to the baseline checkout and TABLE_PERFORMANCE_BASELINE=1 for the baseline. Set TABLE_PERFORMANCE_RESULTS_DIR for each run, then invoke this script with the two directories and an output path.',
  },
  browsers: {},
};
for (const browser of ['chromium', 'firefox']) {
  report.browsers[browser] = {};
  for (const [label, directory] of [
    ['baseline', beforeDirectory],
    ['after', afterDirectory],
  ]) {
    const startup = read(
      directory,
      `data-table-startup-${browser}-${label}.json`
    );
    const actionStartup = read(
      directory,
      `data-table-actions-${browser}-${label}.json`
    );
    const interactions = read(directory, `data-table-${browser}-${label}.json`);
    report.browsers[browser][label] = {
      version: interactions.browserVersion,
      startup: Object.fromEntries(
        [10, 50, 100].map((rows) => {
          const samples = startup.filter((sample) => sample.rows === rows);
          return [
            rows,
            {
              responseToInteractiveMedianMs: round(
                median(samples.map((sample) => sample.responseToInteractiveMs))
              ),
              reactRenderMedianMs: round(
                median(samples.map((sample) => sample.renderMs))
              ),
              formatterCallsMedian: median(
                samples.map((sample) => sample.formats)
              ),
            },
          ];
        })
      ),
      startupWithTwelveCustomActions: {
        responseToInteractiveMedianMs: round(
          median(actionStartup.map((sample) => sample.responseToInteractiveMs))
        ),
        reactRenderMedianMs: round(
          median(actionStartup.map((sample) => sample.renderMs))
        ),
        actionFactoryCallsMedian: median(
          actionStartup.map((sample) => sample.actions)
        ),
      },
      unchangedRefresh: {
        reactRenderMedianMs: round(
          median(interactions.refreshes.map((sample) => sample.renderMs))
        ),
        mountsMedian: median(
          interactions.refreshes.map((sample) => sample.mounts)
        ),
        unmountsMedian: median(
          interactions.refreshes.map((sample) => sample.unmounts)
        ),
        formatterCallsMedian: median(
          interactions.refreshes.map((sample) => sample.formats)
        ),
        reactCommitsMedian: median(
          interactions.refreshes.map((sample) => sample.commits)
        ),
      },
      selection: interactions.selection,
      drag: {
        reactRenderMs: round(interactions.drag.renderMs),
        reactCommits: interactions.drag.commits,
        writesDuringDrag: interactions.drag.writesDuringDrag,
        totalStorageWrites: interactions.drag.writes,
        frameMedianMs: round(median(interactions.drag.frames)),
        frameP95Ms: round(percentile95(interactions.drag.frames)),
      },
    };
  }
}
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(output);
