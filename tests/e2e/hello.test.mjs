// hello's end-to-end check, through the running platform: create and publish a greeting with
// the private API, read it with the public API, find its events on the broker, and find one
// trace from the gateway through hello to the broker.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { accessToken, admin, eventQueue, newTrace, publicQuery, readTrace, waitFor } from './helpers.mjs';

test('a greeting created and published through the API is public, announced and traced', async (t) => {
  const { token, request } = await accessToken(t);
  const events = await eventQueue(t, 'hello.#');

  const message = `Hello from hello's e2e (${Date.now()})`;
  const created = await admin(request, token, 'mutation($m: String!) { createGreeting(input: { message: $m }) { greeting { id } userErrors { code } } }', { m: message });
  assert.deepEqual(created.createGreeting.userErrors, []);
  const id = created.createGreeting.greeting.id;

  const { traceId, traceparent } = newTrace();
  const published = await admin(request, token, 'mutation($id: ID!) { publishGreeting(id: $id) { greeting { publishedAt } userErrors { code } } }', { id }, { traceparent });
  assert.deepEqual(published.publishGreeting.userErrors, []);

  const publicData = await publicQuery(request, '{ publicGreetings(first: 50) { nodes { id message } } }');
  assert.ok(publicData.publicGreetings.nodes.some((g) => g.id === id && g.message === message), 'in the public read model');

  const types = [];
  await waitFor(15_000, async () => {
    types.push(...(await events.take()).filter((e) => e.subject === id).map((e) => e.type));
    return types.includes('hello.greeting.published');
  });
  assert.deepEqual(types, ['hello.greeting.created', 'hello.greeting.published']);

  let trace = { services: [], spans: [] };
  await waitFor(30_000, async () => {
    trace = await readTrace(request, traceId);
    return trace.services.includes('gateway-admin') && trace.spans.includes('publish hello.greeting.published');
  }).catch((error) => t.diagnostic(String(error)));
  assert.ok(trace.services.includes('gateway-admin') && trace.services.includes('hello'), `trace ${traceId} has ${trace.services.join(', ')}`);
  assert.ok(trace.spans.includes('publish hello.greeting.published'), `trace ${traceId} has the broker publish span`);
});
