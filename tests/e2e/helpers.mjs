// Shared steps for hello's end-to-end check, which runs against the platform on this machine.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { chromium } from 'playwright-core';

export const env = process.env;

/** Logs in through the platform's admin app and returns its access token. */
export async function accessToken(t) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  const page = await context.newPage();
  await page.goto(`https://${env.ADMIN_HOST}/`);
  await page.getByRole('button', { name: 'Log in' }).click();
  await page.locator('input[name=login]').fill(env.ADMIN_EMAIL);
  await page.locator('input[name=password]').fill(env.ADMIN_PASSWORD);
  await page.locator('button[type=submit]').click();
  await page.getByRole('button', { name: 'Log out' }).waitFor();
  const stored = await page.evaluate(() => Object.entries(localStorage).find(([key]) => key.startsWith('oidc.user:'))?.[1]);
  return { token: JSON.parse(stored).access_token, request: context.request };
}

/** A W3C traceparent that starts a new trace; returns it with its trace id. */
export function newTrace() {
  const traceId = randomBytes(16).toString('hex');
  return { traceId, traceparent: `00-${traceId}-${randomBytes(8).toString('hex')}-01` };
}

/** One operation on the private API (gateway-admin) with the token. */
export async function admin(request, token, query, variables = {}, headers = {}) {
  const response = await request.post(`https://${env.ADMIN_HOST}/graphql`, {
    headers: { authorization: `Bearer ${token}`, ...headers },
    data: { query, variables },
  });
  assert.equal(response.status(), 200, await response.text());
  return (await response.json()).data;
}

/** One query on the public API (locally it also accepts query text). */
export async function publicQuery(request, query) {
  const response = await request.post(`https://${env.API_HOST}/graphql`, { data: { query } });
  return (await response.json()).data;
}

/** A durable queue bound to the events exchange, read through the broker's management API. */
export async function eventQueue(t, routingKey) {
  const api = 'http://127.0.0.1:15672/api';
  const authorization = `Basic ${Buffer.from(`${env.MESSAGE_BROKER_USER}:${env.MESSAGE_BROKER_PASSWORD}`).toString('base64')}`;
  const name = `hello-e2e-${Date.now()}`;
  const call = (method, path, body) =>
    fetch(`${api}${path}`, { method, headers: { authorization, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  assert.ok((await call('PUT', `/queues/%2f/${name}`, { durable: true })).ok, 'queue created');
  assert.ok((await call('POST', `/bindings/%2f/e/events/q/${name}`, { routing_key: routingKey })).ok, 'queue bound');
  t.after(() => call('DELETE', `/queues/%2f/${name}`));
  return {
    async take() {
      const response = await call('POST', `/queues/%2f/${name}/get`, { count: 50, ackmode: 'ack_requeue_false', encoding: 'auto' });
      return (await response.json()).map((message) => JSON.parse(message.payload));
    },
  };
}

/** The service names and span names in a trace, read from Tempo through the local Grafana. */
export async function readTrace(request, traceId) {
  const response = await request.get(`https://${env.GRAFANA_HOST}/api/datasources/proxy/uid/tempo/api/traces/${traceId}`, { headers: { accept: 'application/json' } });
  if (!response.ok()) return { services: [], spans: [] };
  const batches = JSON.parse(await response.text()).batches ?? [];
  const services = batches.flatMap((b) => b.resource.attributes.filter((a) => a.key === 'service.name').map((a) => a.value.stringValue));
  const spans = batches.flatMap((b) => (b.scopeSpans ?? []).flatMap((s) => s.spans.map((span) => span.name)));
  return { services: [...new Set(services)], spans };
}

export async function waitFor(timeoutMs, check) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await check()) return;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`not true within ${timeoutMs / 1000}s`);
}
