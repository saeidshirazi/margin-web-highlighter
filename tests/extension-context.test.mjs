import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExtensionContext, isInvalidatedContextError } from '../src/extension-context.js';

test('active runtime and a suspended worker keep the extension context usable', () => {
  const runtime = {
    id: 'margin',
    sendMessage() {
      throw new Error('Could not establish connection. Receiving end does not exist.');
    },
  };
  const context = createExtensionContext(() => runtime);
  assert.equal(context.check(), true);
  assert.throws(() => runtime.sendMessage());
  assert.equal(context.check(), true);
  assert.equal(
    isInvalidatedContextError(
      new Error('Could not establish connection. Receiving end does not exist.'),
    ),
    false,
  );
  assert.equal(isInvalidatedContextError(new Error('Extension context invalidated.')), true);
});

test('revoked runtime invalidates once and cleans up every subscriber', () => {
  let runtime = { id: 'margin', sendMessage() {} };
  const context = createExtensionContext(() => runtime);
  const events = [];
  context.subscribe(() => {
    events.push('first');
    throw new Error('cleanup failed');
  });
  context.subscribe(() => events.push('second'));
  runtime = { sendMessage() {} };
  assert.equal(context.check(), false);
  context.invalidate();
  assert.equal(context.check(), false);
  context.subscribe(() => events.push('late'));
  assert.deepEqual(events, ['first', 'second', 'late']);
});

test('revoked getters and missing runtime stop calls before using the extension API', () => {
  for (const read of [
    () => undefined,
    () => {
      throw new Error('Extension context invalidated.');
    },
  ]) {
    const context = createExtensionContext(read);
    assert.equal(context.check(), false);
  }
  const context = createExtensionContext(() => ({ sendMessage() {} }));
  const unsubscribe = context.subscribe(() => assert.fail('unsubscribed callback ran'));
  unsubscribe();
  assert.equal(context.check(), true);
  context.invalidate();
});

test('watch stops polling after invalidation or explicit disposal', (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let reads = 0;
  let active = true;
  const context = createExtensionContext(() => {
    reads++;
    return active ? { id: 'margin', sendMessage() {} } : undefined;
  });
  context.watch();
  active = false;
  t.mock.timers.tick(800);
  const stoppedReads = reads;
  t.mock.timers.tick(8000);
  assert.equal(reads, stoppedReads);
  const another = createExtensionContext(() => {
    reads++;
    return { sendMessage() {} };
  });
  const stop = another.watch();
  stop();
  const disposedReads = reads;
  t.mock.timers.tick(8000);
  assert.equal(reads, disposedReads);
});
