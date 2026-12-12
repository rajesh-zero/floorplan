import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';

function createInMemoryRepos() {
  let nextUserId = 1;
  let nextTokenId = 1;
  let nextPlanId = 1;
  const users = [];
  const apiTokens = [];
  const plans = [];

  const userRepository = {
    async findByEmail(email) {
      return users.find((u) => u.email === email) || null;
    },
    async findById(id) {
      const u = users.find((x) => x.id === id);
      if (!u) return null;
      const { password_hash: _ph, ...rest } = u;
      return rest;
    },
    async findWithPasswordById(id) {
      return users.find((x) => x.id === id) || null;
    },
    async createUser({ email, name, passwordHash, role = 'user' }) {
      const now = new Date().toISOString();
      const user = { id: nextUserId++, email, name, password_hash: passwordHash, role, created_at: now, updated_at: now };
      users.push(user);
      return this.findById(user.id);
    },
    async updatePasswordHash(userId, passwordHash) {
      const u = users.find((x) => x.id === userId);
      if (u) u.password_hash = passwordHash;
    },
    async createApiToken({ userId, name, tokenHash }) {
      const rec = { id: nextTokenId++, user_id: userId, name, token_hash: tokenHash, last_used_at: null, revoked_at: null, created_at: new Date().toISOString() };
      apiTokens.push(rec);
      return { id: rec.id, name: rec.name, last_used_at: rec.last_used_at, created_at: rec.created_at };
    },
    async listApiTokensByUser(userId) {
      return apiTokens.filter((t) => t.user_id === userId && !t.revoked_at);
    },
    async revokeApiToken(tokenId, userId) {
      const t = apiTokens.find((x) => x.id === tokenId && x.user_id === userId && !x.revoked_at);
      if (!t) return false;
      t.revoked_at = new Date().toISOString();
      return true;
    },
    async findUserByTokenHash(tokenHash) {
      const t = apiTokens.find((x) => x.token_hash === tokenHash && !x.revoked_at);
      if (!t) return null;
      const u = users.find((x) => x.id === t.user_id);
      if (!u) return null;
      return { id: u.id, email: u.email, name: u.name, role: u.role, token_id: t.id };
    },
    async touchApiToken(tokenId) {
      const t = apiTokens.find((x) => x.id === tokenId);
      if (t) t.last_used_at = new Date().toISOString();
    },
  };

  const planRepository = {
    async listByUser(userId) {
      return plans.filter((p) => p.user_id === userId);
    },
    async findByIdForUser(id, userId) {
      return plans.find((p) => p.id === id && p.user_id === userId) || null;
    },
    async createForUser(userId, plan) {
      const now = new Date().toISOString();
      const row = {
        id: nextPlanId++,
        user_id: userId,
        title: plan.title,
        design_mode: plan.designMode,
        unit: plan.unit,
        plot_width: plan.plotWidth,
        plot_depth: plan.plotDepth,
        plot_area: plan.plotArea,
        built_area: plan.builtArea,
        estimated_cost: plan.estimatedCost,
        block_count: plan.blockCount,
        plan_data: plan.planData,
        created_at: now,
        updated_at: now,
      };
      plans.push(row);
      return row;
    },
    async updateForUser(id, userId, plan) {
      const row = plans.find((p) => p.id === id && p.user_id === userId);
      if (!row) return null;
      Object.assign(row, {
        title: plan.title,
        design_mode: plan.designMode,
        unit: plan.unit,
        plot_width: plan.plotWidth,
        plot_depth: plan.plotDepth,
        plot_area: plan.plotArea,
        built_area: plan.builtArea,
        estimated_cost: plan.estimatedCost,
        block_count: plan.blockCount,
        plan_data: plan.planData,
        updated_at: new Date().toISOString(),
      });
      return row;
    },
    async deleteForUser(id, userId) {
      const idx = plans.findIndex((p) => p.id === id && p.user_id === userId);
      if (idx === -1) return false;
      plans.splice(idx, 1);
      return true;
    },
    async duplicateForUser(id, userId) {
      const source = plans.find((p) => p.id === id && p.user_id === userId);
      if (!source) return null;
      const copy = {
        ...source,
        id: nextPlanId++,
        title: `${source.title} (Copy)`,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      plans.push(copy);
      return copy;
    },
  };

  const pool = {
    async query(sql) {
      if (sql.includes('SELECT 1')) return [[{ ok: 1 }]];
      return [[]];
    },
  };

  return { pool, userRepository, planRepository };
}

async function startTestServer(envOverrides = {}) {
  const config = loadConfig({
    NODE_ENV: 'test',
    COOKIE_SECURE: 'false',
    ALLOW_REGISTRATION: 'true',
    JWT_SECRET: 'test_secret_key_for_integration_tests_at_least_32_characters',
    ...envOverrides,
  });
  const repos = createInMemoryRepos();
  const app = createApp({ config, ...repos });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  return { server, baseUrl };
}

test('API auth, cookie-only sessions, plan CRUD, user scoping, CSV export, and API keys', async (t) => {
  const { server, baseUrl } = await startTestServer();
  t.after(() => server.close());

  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthBody = await healthRes.json();
  assert.equal(healthBody.status, 'ok');
  assert.equal(healthBody.database, 'connected');
  assert.equal(healthRes.headers.get('strict-transport-security'), null);

  const cfgRes = await fetch(`${baseUrl}/api/auth/config`);
  assert.deepEqual(await cfgRes.json(), { allowRegistration: true });

  // Register User A
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice', email: 'alice@example.com', password: 'password123' }),
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  assert.equal(regJson.user.email, 'alice@example.com');
  assert.equal(regJson.token, undefined);
  assert.equal(regJson.accessToken, undefined);

  const setCookie = regRes.headers.get('set-cookie');
  assert.ok(setCookie && setCookie.includes('fd_session=') && setCookie.includes('HttpOnly'));
  const cookieA = setCookie.split(';')[0];

  // Create a floor plan with a staircase & potential formula payload in notes
  const createRes = await fetch(`${baseUrl}/api/plans`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({
      title: 'Villa 40x60',
      designMode: 'plot',
      unit: 'ft',
      plotWidth: 40,
      plotDepth: 60,
      builtArea: 360,
      planData: {
        version: 1,
        floors: [1],
        activeFloor: 1,
        plot: { widthFt: 40, depthFt: 60, roadFacing: 'south', setbackFrontFt: 0, setbackBackFt: 0, setbackLeftFt: 0, setbackRightFt: 0 },
        blocks: [
          {
            id: 'b1',
            type: 'staircase',
            label: '=Hall Stair',
            floor: 1,
            xFt: 0,
            yFt: 0,
            widthFt: 10,
            depthFt: 10,
            rotation: 0,
            stairVariant: 'split_3',
            notes: '+check clearance',
          },
        ],
      },
    }),
  });
  assert.equal(createRes.status, 201);
  const createdPlan = (await createRes.json()).plan;
  assert.equal(createdPlan.plotArea, 2400);

  // Duplicate plan
  const dupRes = await fetch(`${baseUrl}/api/plans/${createdPlan.id}/duplicate`, {
    method: 'POST',
    headers: { Cookie: cookieA },
  });
  assert.equal(dupRes.status, 201);
  const dupPlan = (await dupRes.json()).plan;
  assert.match(dupPlan.title, /\(Copy\)$/);

  // Export CSV and verify formula neutralization
  const csvRes = await fetch(`${baseUrl}/api/plans/${createdPlan.id}/export.csv`, {
    headers: { Cookie: cookieA },
  });
  assert.equal(csvRes.status, 200);
  const csvText = await csvRes.text();
  assert.ok(csvText.includes("'=Hall Stair"));
  assert.ok(csvText.includes("'+check clearance"));

  // Register User B and verify User A's plan is isolated
  const regB = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bob', email: 'bob@example.com', password: 'password123' }),
  });
  const cookieB = regB.headers.get('set-cookie').split(';')[0];

  const getForbidden = await fetch(`${baseUrl}/api/plans/${createdPlan.id}`, {
    headers: { Cookie: cookieB },
  });
  assert.equal(getForbidden.status, 404);

  // Create API key as Alice and test Bearer auth + requireSessionAuth block
  const tokenRes = await fetch(`${baseUrl}/api/auth/tokens`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookieA },
    body: JSON.stringify({ name: 'CLI Script' }),
  });
  assert.equal(tokenRes.status, 201);
  const { token: rawApiKey } = await tokenRes.json();
  assert.ok(rawApiKey.startsWith('fd_live_'));

  const listViaApiKey = await fetch(`${baseUrl}/api/plans`, {
    headers: { Authorization: `Bearer ${rawApiKey}` },
  });
  assert.equal(listViaApiKey.status, 200);
  assert.equal((await listViaApiKey.json()).plans.length, 2);

  const blockedPasswordViaApiKey = await fetch(`${baseUrl}/api/auth/password`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${rawApiKey}` },
    body: JSON.stringify({ currentPassword: 'password123', newPassword: 'newpassword123' }),
  });
  assert.equal(blockedPasswordViaApiKey.status, 403);
});

test('ALLOW_REGISTRATION=false disables signup endpoint', async (t) => {
  const { server, baseUrl } = await startTestServer({ ALLOW_REGISTRATION: 'false' });
  t.after(() => server.close());

  const cfgRes = await fetch(`${baseUrl}/api/auth/config`);
  assert.deepEqual(await cfgRes.json(), { allowRegistration: false });

  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Test', email: 't@example.com', password: 'password123' }),
  });
  assert.equal(regRes.status, 403);
});
