import assert from 'node:assert/strict';
import test from 'node:test';
import { loadConfig } from '../src/config/env.js';
import { buildCsv, sanitizeCsvCell } from '../src/utils/csv.js';
import { validatePlanPayload } from '../src/utils/planValidation.js';

test('production config fails fast when JWT_SECRET is missing, short, or dev fallback', () => {
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', JWT_SECRET: '' }),
    /JWT_SECRET is required/
  );
  assert.throws(
    () => loadConfig({ NODE_ENV: 'production', JWT_SECRET: 'short_secret' }),
    /at least 32 characters/
  );
  assert.throws(
    () =>
      loadConfig({
        NODE_ENV: 'production',
        JWT_SECRET: 'replace_with_a_long_random_secret_at_least_32_characters',
      }),
    /cannot use a development/
  );

  const valid = loadConfig({
    NODE_ENV: 'production',
    JWT_SECRET: '9c8a7b6e5d4f3a2b1c0e9d8f7a6b5c4d3e2f1a0b9c8d7e6f5a4b3c2d1e0f9a8b',
  });
  assert.equal(valid.isProduction, true);
  assert.equal(valid.cookieSecure, true);
});

test('CSV sanitizer neutralizes spreadsheet formula injection prefixes', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(sanitizeCsvCell('+cmd|calc'), "'+cmd|calc");
  assert.equal(sanitizeCsvCell('-1+1'), "'-1+1");
  assert.equal(sanitizeCsvCell('@HYPERLINK'), "'@HYPERLINK");
  assert.equal(sanitizeCsvCell('\t123'), "'\t123");
  assert.equal(sanitizeCsvCell('\r123'), '"\'\r123"');
  assert.equal(sanitizeCsvCell('Bedroom, Master'), '"Bedroom, Master"');

  const csv = buildCsv(['Name', 'Notes'], [['=CMD()', 'Safe']]);
  assert.equal(csv, "Name,Notes\r\n'=CMD(),Safe");
});

test('validatePlanPayload enforces plot bounds in plot mode and allows open floorplan mode', () => {
  assert.throws(
    () =>
      validatePlanPayload({
        title: 'Test',
        designMode: 'plot',
        unit: 'ft',
        plotWidth: 0,
        plotDepth: 40,
        planData: { blocks: [] },
      }),
    /Plot width and depth/
  );

  const openPlan = validatePlanPayload({
    title: 'Open Layout',
    designMode: 'floorplan',
    unit: 'm',
    plotWidth: null,
    plotDepth: null,
    builtArea: 120.5,
    planData: { blocks: [{ id: '1', type: 'hall', widthFt: 16, depthFt: 14 }] },
  });
  assert.equal(openPlan.designMode, 'floorplan');
  assert.equal(openPlan.unit, 'm');
  assert.equal(openPlan.plotArea, null);
  assert.equal(openPlan.blockCount, 1);
});
