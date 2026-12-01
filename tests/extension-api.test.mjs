import { test } from 'node:test';
import assert from 'node:assert/strict';

test('API preserves ordinary connection failures and explains a revoked extension context', async () => {
  let calls = 0;
  const connectionError = new Error(
    'Could not establish connection. Receiving end does not exist.',
  );
  let failure = connectionError;
  globalThis.chrome = {
    runtime: {
      id: 'margin',
      async sendMessage() {
        calls++;
        if (failure) throw failure;
        return { ok: true, data: 'connected' };
      },
    },
  };
  const { api } = await import('../src/api.js');
  await assert.rejects(api('snapshot'), (error) => error === connectionError);
  failure = null;
  assert.equal(await api('snapshot'), 'connected');
  failure = new Error('Extension context invalidated.');
  await assert.rejects(
    api('snapshot'),
    (error) =>
      error.code === 'EXTENSION_UPDATED' && /Refresh this page to reconnect/.test(error.message),
  );
  await assert.rejects(api('snapshot'), { code: 'EXTENSION_UPDATED' });
  assert.equal(calls, 3, 'no additional revoked runtime call');
  delete globalThis.chrome;
});
