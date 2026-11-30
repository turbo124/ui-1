import { type APIRequestContext, expect, test } from '@playwright/test';

// Isolated records only: no account reset. Restore the selected test user's
// original membership and delete the records this file creates in teardown.
let owner: APIRequestContext;
let restricted: APIRequestContext;
let originalUser: Record<string, any>;
let userId: string;
let invoice: Record<string, any>;
let otherInvoice: Record<string, any>;
let task: Record<string, any>;
let otherTask: Record<string, any>;
let creatorInvoice: Record<string, any>;
let creatorTask: Record<string, any>;
let ownerInvoice: Record<string, any>;
let ownerTask: Record<string, any>;
const created: Array<[string, string]> = [];

async function login(request: APIRequestContext, email: string) {
  const response = await request.post('/api/v1/login', {
    data: {
      email,
      password: process.env.PLAYWRIGHT_ACCOUNT_PASSWORD || 'password',
    },
  });
  expect(
    response.ok(),
    `Login failed for test account (${response.status()})`
  ).toBeTruthy();
  const body = await response.json();
  const membership = Array.isArray(body.data) ? body.data[0] : body.data;
  return { token: membership.token.token as string, user: membership.user };
}
async function create(endpoint: string, data: object, api = owner) {
  const response = await api.post(`/api/v1/${endpoint}`, { data });
  expect(
    response.ok(),
    `Could not create ${endpoint}: ${response.status()}`
  ).toBeTruthy();
  const resource = (await response.json()).data;
  created.push([endpoint, resource.id]);
  return resource;
}
async function setRole(role: string) {
  invoice = role === 'creator' ? creatorInvoice : ownerInvoice;
  task = role === 'creator' ? creatorTask : ownerTask;
  const flags =
    role === 'view'
      ? ['view_task', 'view_invoice']
      : role === 'edit'
        ? ['view_task', 'edit_invoice']
        : ['view_all', 'edit_all', 'create'].includes(role)
          ? ['view_task', role === 'create' ? 'create_invoice' : role]
          : ['view_task'];
  const update = await owner.put(
    `/api/v1/users/${userId}?include=company_user`,
    {
      data: {
        ...originalUser,
        company_user: {
          ...originalUser.company_user,
          permissions: flags.join(','),
          is_admin: role === 'admin',
        },
      },
    }
  );
  expect(update.ok()).toBeTruthy();
  const response = await owner.put(`/api/v1/invoices/${invoice.id}`, {
    data: {
      ...invoice,
      assigned_user_id: role === 'assignee' ? userId : '',
    },
  });
  expect(response.ok()).toBeTruthy();
}

test.beforeAll(async ({ playwright, baseURL }) => {
  if (!baseURL)
    throw new Error('VITE_API_URL is required for real CTA API contract tests');
  const anonymous = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: { 'X-Requested-With': 'XMLHttpRequest' },
  });
  const ownerLogin = await login(
    anonymous,
    process.env.PLAYWRIGHT_ACCOUNT_1_EMAIL || 'user1@example.com'
  );
  owner = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: {
      'X-Api-Token': ownerLogin.token,
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  const userLogin = await login(
    anonymous,
    process.env.PLAYWRIGHT_CTA_USER_EMAIL || 'permissions1@example.com'
  );
  userId = userLogin.user.id;
  restricted = await playwright.request.newContext({
    baseURL,
    extraHTTPHeaders: {
      'X-Api-Token': userLogin.token,
      'X-Requested-With': 'XMLHttpRequest',
    },
  });
  await anonymous.dispose();
  const userResponse = await owner.get(
    `/api/v1/users/${userId}?include=company_user`
  );
  expect(userResponse.ok()).toBeTruthy();
  originalUser = (await userResponse.json()).data;
  const client = await create('clients', {
    name: `CTA contract ${Date.now()}`,
    contacts: [{ first_name: 'CTA', email: 'cta@example.test' }],
  });
  ownerTask = await create('tasks', {
    client_id: client.id,
    description: 'CTA accessible invoice',
  });
  creatorTask = await create('tasks', {
    client_id: client.id,
    description: 'CTA creator invoice',
  });
  otherTask = await create('tasks', {
    client_id: client.id,
    description: 'CTA unrelated invoice',
  });
  const line = (id: string) => [
    {
      type_id: '2',
      task_id: id,
      product_key: 'CTA test',
      cost: 10,
      quantity: 1,
    },
  ];
  ownerInvoice = await create('invoices', {
    client_id: client.id,
    line_items: line(ownerTask.id),
  });
  otherInvoice = await create('invoices', {
    client_id: client.id,
    line_items: line(otherTask.id),
  });
  const temporaryPermission = await owner.put(
    `/api/v1/users/${userId}?include=company_user`,
    {
      data: {
        ...originalUser,
        company_user: {
          ...originalUser.company_user,
          permissions: 'create_invoice',
          is_admin: false,
        },
      },
    }
  );
  expect(temporaryPermission.ok()).toBeTruthy();
  creatorInvoice = await create(
    'invoices',
    { client_id: client.id, line_items: line(creatorTask.id) },
    restricted
  );
  expect(creatorInvoice.user_id).toBe(userId);
});
test.afterAll(async () => {
  if (owner && originalUser) {
    const restore = await owner.put(
      `/api/v1/users/${userId}?include=company_user`,
      { data: originalUser }
    );
    expect(restore.ok(), 'Restore original test-user permissions').toBeTruthy();
  }
  for (const [endpoint, id] of created.reverse()) {
    const response = await owner.post(`/api/v1/${endpoint}/bulk`, {
      data: { ids: [id], action: 'delete' },
    });
    expect(response.ok(), `Clean up created ${endpoint} record`).toBeTruthy();
  }
  await restricted?.dispose();
  await owner?.dispose();
});
for (const role of [
  'view',
  'edit',
  'view_all',
  'edit_all',
  'create',
  'creator',
  'assignee',
  'none',
  'admin',
  'owner',
]) {
  test(`real tasks include and invoice endpoint agree for ${role}`, async () => {
    await setRole(role);
    const api = role === 'owner' ? owner : restricted;
    const list = await api.get('/api/v1/tasks', {
      params: {
        include: 'status,client,project,user,assigned_user,tags,invoice',
        filter: 'CTA ',
        per_page: '500',
        sort: 'id|desc',
      },
    });
    expect(list.ok()).toBeTruthy();
    const rows = (await list.json()).data as Array<Record<string, any>>;
    const row = rows.find((item) => item.id === task.id);
    const unrelated = rows.find((item) => item.id === otherTask.id);
    expect(row).toBeDefined();
    expect(unrelated).toBeDefined();
    const allowed = !['none', 'create'].includes(role);
    const unrelatedAllowed = [
      'view',
      'edit',
      'view_all',
      'edit_all',
      'admin',
      'owner',
    ].includes(role);
    for (const [item, expected, id] of [
      [row, allowed, invoice.id],
      [unrelated, unrelatedAllowed, otherInvoice.id],
    ] as const) {
      expect(item!.invoice_id).toBe(id);
      expect(
        Boolean(item!.invoice?.id),
        'Only authorized full invoice children are included'
      ).toBe(expected);
      if (expected) {
        expect(item!.invoice.id).toBe(id);
        expect(item!.invoice).toHaveProperty('user_id');
        expect(item!.invoice).toHaveProperty('line_items');
      }
      const detail = await api.get(`/api/v1/invoices/${id}`);
      expect(
        detail.ok(),
        'Related invoice endpoint agrees with include visibility'
      ).toBe(expected);
      if (!expected) expect([401, 403, 404]).toContain(detail.status());
    }
  });
}
