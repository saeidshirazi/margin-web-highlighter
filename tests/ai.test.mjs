import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localAI, createAISession, aiReadiness } from '../src/ai.js';

for (const kind of ['explain', 'summary']) {
  const method = kind === 'summary' ? 'summarizeStreaming' : 'promptStreaming';
  const type = kind === 'summary' ? 'Summarizer' : 'LanguageModel';
  test(`${kind} accumulates deltas, including repeated tokens, and destroys its session`, async () => {
    let destroyed = 0;
    const controller = new AbortController();
    const updates = [];
    const env = {
      [type]: {
        availability: async () => 'available',
        create: async (options) => {
          assert.equal(options.signal, controller.signal);
          return {
            async *[method](_text, options) {
              assert.equal(options.signal, controller.signal);
              yield 'Hello';
              yield ' ';
              yield 'Hello';
              yield '!';
            },
            destroy() {
              destroyed++;
            },
          };
        },
      },
    };
    assert.equal(
      await localAI(kind, 'source', '', () => {}, controller.signal, env, {
        onChunk: (text) => updates.push(text),
      }),
      'Hello Hello!',
    );
    assert.deepEqual(updates, ['Hello', 'Hello ', 'Hello Hello', 'Hello Hello!']);
    assert.equal(destroyed, 1);
  });
  test(`${kind} rejects cancellation after a chunk rather than returning a partial success`, async () => {
    const controller = new AbortController();
    let destroyed = 0;
    const session = {
      async *[method]() {
        yield 'partial';
        yield ' late';
      },
      destroy() {
        destroyed++;
      },
    };
    const env = { [type]: { create: async () => session } };
    const updates = [];
    await assert.rejects(
      localAI(kind, 'source', '', () => {}, controller.signal, env, {
        onChunk: (text) => {
          updates.push(text);
          controller.abort();
        },
      }),
      { name: 'AbortError' },
    );
    assert.deepEqual(updates, ['partial']);
    assert.equal(destroyed, 1);
  });
  test(`${kind} supports batch fallback and forwards cancellation`, async () => {
    const controller = new AbortController();
    const method = kind === 'summary' ? 'summarize' : 'prompt';
    const session = {
      async [method](_text, options) {
        assert.equal(options.signal, controller.signal);
        return 'Complete';
      },
    };
    assert.equal(
      await localAI(
        kind,
        'source',
        '',
        () => {},
        controller.signal,
        {},
        {
          session,
          onChunk() {
            assert.fail('batch fallback must not invent stream updates');
          },
        },
      ),
      'Complete',
    );
  });
}

test('cancelled session creation is cleaned up before any prompt runs', async () => {
  const controller = new AbortController();
  let destroyed = 0;
  const env = {
    LanguageModel: {
      create: async () => {
        controller.abort();
        return {
          prompt() {
            assert.fail('cancelled prompt');
          },
          destroy() {
            destroyed++;
          },
        };
      },
    },
  };
  await assert.rejects(
    localAI('explain', 'source', '', () => {}, controller.signal, env),
    { name: 'AbortError' },
  );
  assert.equal(destroyed, 1);
});

test('pre-warming cleans up a session that completes after the editor closes', async () => {
  const controller = new AbortController();
  let destroyed = 0;
  const env = {
    LanguageModel: {
      create: async () => {
        controller.abort();
        return {
          destroy() {
            destroyed++;
          },
        };
      },
    },
  };
  assert.equal(await createAISession('text', () => {}, controller.signal, env), null);
  assert.equal(destroyed, 1);
});

test('pre-warming waits for user action when a model download is needed', async () => {
  const env = {
    LanguageModel: {
      availability: async () => 'downloadable',
      create() {
        assert.fail('background warm-up must not trigger downloads');
      },
    },
  };
  assert.equal(await createAISession('text', () => {}, undefined, env), null);
});

test('empty output and failed streams reject and free owned sessions', async () => {
  for (const fail of [false, true]) {
    let destroyed = 0;
    const env = {
      LanguageModel: {
        create: async () => ({
          async *promptStreaming() {
            if (fail) throw new Error('inference failed');
            yield ' ';
          },
          destroy() {
            destroyed++;
          },
        }),
      },
    };
    await assert.rejects(
      localAI('explain', 'source', '', () => {}, undefined, env, { onChunk() {} }),
      /no response|inference failed/,
    );
    assert.equal(destroyed, 1);
  }
});

test('pre-aborted reused sessions never run a prompt and remain caller-owned', async () => {
  const controller = new AbortController();
  controller.abort();
  const session = {
    prompt() {
      assert.fail('must not prompt');
    },
    destroy() {
      assert.fail('caller owns session');
    },
  };
  await assert.rejects(
    localAI('explain', 'source', '', () => {}, controller.signal, {}, { session }),
    { name: 'AbortError' },
  );
});

test('availability failures preserve the original error without retrying', async () => {
  let probes = 0;
  const error = new DOMException('Permission denied', 'NotAllowedError');
  const env = {
    LanguageModel: {
      availability: async () => {
        probes++;
        throw error;
      },
    },
  };
  await assert.rejects(
    localAI('explain', 'source', '', () => {}, undefined, env),
    (e) => e === error,
  );
  assert.equal(probes, 1);
});

for (const [native, expected] of [
  ['available', 'ready'],
  ['readily', 'ready'],
  ['downloadable', 'download required'],
  ['after-download', 'download required'],
  ['downloading', 'downloading'],
  ['unavailable', 'unavailable'],
]) {
  test(`AI readiness reports ${native} without starting a download`, async () => {
    assert.equal(
      await aiReadiness('text', {
        LanguageModel: {
          availability: async () => native,
          create() {
            assert.fail('Readiness must not create a session');
          },
        },
      }),
      expected,
    );
  });
}
