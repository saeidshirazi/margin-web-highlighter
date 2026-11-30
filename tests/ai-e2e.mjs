import { chromium, expect } from '@playwright/test';
import { build } from 'esbuild';
import assert from 'node:assert/strict';

// Test real UI modules with deterministic native API doubles; no model download required.
const bundle = async (source) =>
  (
    await build({
      stdin: { contents: source, resolveDir: process.cwd(), loader: 'js' },
      bundle: true,
      write: false,
      format: 'iife',
      platform: 'browser',
    })
  ).outputFiles[0].text;
const ui = await bundle(`import { createAnnotator } from './src/annotator.js';
import { openResearchTool } from './src/research-tools-ui.js';
Object.assign(globalThis, { createAnnotator, openResearchTool });`);
const panel = await bundle(`import './src/panel.js';`);
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.error(e.stack);
  });
  await page.setContent('<main><p>Source quote.</p></main><div id="app"></div>');
  await page.evaluate(() => {
    const attach = globalThis.Element.prototype.attachShadow;
    globalThis.Element.prototype.attachShadow = function (options) {
      return attach.call(this, { ...options, mode: 'open' });
    };
    globalThis.sessions = [];
    globalThis.saved = [];
    globalThis.mode = 'normal';
    globalThis.hold = null;
    globalThis.release = null;
    const make = (summary) => ({
      availability: async () => 'available',
      create: async () => {
        const record = { destroyed: 0, summary };
        globalThis.sessions.push(record);
        const stream = async function* (_text, { signal } = {}) {
          globalThis.lastSignal = signal;
          yield summary ? 'Summary' : globalThis.citeAnswer ? 'Answer' : 'Hello';
          if (globalThis.hold) await globalThis.hold;
          if (globalThis.mode === 'error') throw new Error('Inference failed');
          yield summary ? ' complete.' : globalThis.citeAnswer ? ' [S1].' : ' world.';
        };
        return {
          promptStreaming: stream,
          summarizeStreaming: stream,
          prompt: async () => 'topic, source',
          destroy() {
            record.destroyed++;
          },
        };
      },
    });
    globalThis.LanguageModel = make(false);
    globalThis.Summarizer = make(true);
    globalThis.chrome = {
      runtime: {
        getURL: (file) => 'chrome-extension://fixture/' + file,
        sendMessage: async ({ type, payload }) => {
          if (type === 'append-note') globalThis.saved.push(payload);
          return {
            ok: true,
            data:
              type === 'page-data'
                ? {
                    settings: {},
                    highlights: [],
                    page: { id: 'page', title: 'Source', text: 'Source quote.' },
                  }
                : {},
          };
        },
      },
      tabs: {
        create: async (options) => {
          globalThis.openedTab = options;
        },
        query: async () => [{ id: 1, url: 'https://example.test', title: 'Source' }],
        sendMessage: async () => ({ data: { url: 'https://example.test' } }),
        onActivated: { addListener() {} },
        onUpdated: { addListener() {} },
      },
      storage: { onChanged: { addListener() {} } },
    };
  });
  await page.addScriptTag({ content: ui });
  await page.evaluate(async () => {
    globalThis.annotation = globalThis.createAnnotator({
      root: document.querySelector('main'),
      load: async () => ({
        highlights: [
          {
            id: 'h',
            text: 'Source quote.',
            note: '',
            tags: [],
            color: '#ffe08a',
            anchor: { exact: 'Source quote.', start: 0, end: 13 },
          },
        ],
        settings: { colors: ['#ffe08a'] },
      }),
      update: async () => {
        if (globalThis.failSave) throw new Error('Save failed');
      },
    });
    await globalThis.annotation.refresh();
    globalThis.annotation.focus('h');
  });
  const editor = page.getByRole('dialog', { name: 'Edit highlight' });
  await expect(editor).toBeVisible();
  await expect.poll(() => page.evaluate(() => globalThis.sessions.length)).toBe(1);
  await editor.locator('[data-ai-toggle]').click();
  await expect.poll(() => page.evaluate(() => globalThis.sessions.length)).toBe(2);
  await page.evaluate(() => {
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await editor.locator('[data-ai="explain"]').click();
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Hello');
  await expect(editor.locator('[data-ai-add-to-note]')).toBeDisabled();
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Hello world.');
  await expect(editor.locator('[data-ai-add-to-note]')).toBeEnabled();
  await editor.locator('[data-ai-add-to-note]').click();
  await expect(editor.locator('textarea')).toHaveValue('Hello world.');
  await editor.locator('[data-ai="summary"]').click();
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Summary complete.');
  await editor.locator('[data-ai="tags"]').click();
  await expect(editor.locator('[data-tags]')).toHaveValue('topic, source');
  await page.evaluate(() => {
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await editor.locator('[data-ai="explain"]').click();
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Hello');
  await page.evaluate(() => {
    globalThis.failSave = true;
  });
  await editor.getByRole('button', { name: 'Save note', exact: true }).click();
  await expect.poll(() => page.evaluate(() => globalThis.lastSignal.aborted)).toBe(true);
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(editor.locator('[data-ai="explain"]')).toBeEnabled();
  await editor.locator('[data-ai="explain"]').click();
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Hello world.');
  await page.evaluate(() => {
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await editor.locator('[data-ai="explain"]').click();
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Hello');
  await editor.getByRole('button', { name: 'Stop generation', exact: true }).click();
  await expect.poll(() => page.evaluate(() => globalThis.lastSignal.aborted)).toBe(true);
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(editor.locator('[data-ai="explain"]')).toBeEnabled();
  await page.evaluate(() => {
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await editor.locator('[data-ai="explain"]').click();
  await expect(editor.locator('[data-ai-result-text]')).toHaveText('Hello');
  await editor.getByRole('button', { name: 'Close annotation' }).click();
  await expect.poll(() => page.evaluate(() => globalThis.lastSignal.aborted)).toBe(true);
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });

  await expect
    .poll(() => page.evaluate(() => globalThis.sessions.every((s) => s.destroyed === 1)))
    .toBe(true);
  console.log('PASS: annotation streaming, summary, tags, add to note, warm sessions and cleanup');

  await page.evaluate(() => {
    globalThis.openResearchTool(
      'explain',
      { id: 'page', text: 'Source quote.' },
      { id: 'h', text: 'Source quote.' },
      async () => {},
    );
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await page.getByRole('button', { name: 'Generate explanation' }).click();
  await expect(page.locator('[data-explanation-result]')).toHaveText('Hello');
  await expect(page.getByRole('button', { name: 'Save to note' })).toBeDisabled();
  await expect(page.locator('[data-ai-readiness]')).toContainText('Text: ready');
  await page.getByRole('button', { name: 'Stop generation', exact: true }).click();
  await expect.poll(() => page.evaluate(() => globalThis.lastSignal.aborted)).toBe(true);
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(page.getByRole('button', { name: 'Generate explanation' })).toBeEnabled();
  await page.evaluate(() => {
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await page.getByRole('button', { name: 'Generate explanation' }).click();
  await expect(page.locator('[data-explanation-result]')).toHaveText('Hello');

  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(page.locator('[data-explanation-result]')).toHaveText('Hello world.');
  await page.getByRole('button', { name: 'Save to note' }).click();
  assert.equal(
    await page.evaluate(() => globalThis.saved.at(-1).text),
    '### Explain highlight\n\nHello world.',
  );
  await page.evaluate(() => {
    globalThis.mode = 'error';
    globalThis.openResearchTool(
      'explain',
      { id: 'page', text: 'Source quote.' },
      { id: 'h', text: 'Source quote.' },
      async () => {},
    );
  });
  await page.getByRole('button', { name: 'Generate explanation' }).click();
  await expect(page.locator('[data-explanation-status]')).toHaveText('Inference failed');
  await expect(page.getByRole('button', { name: 'Save to note' })).toBeDisabled();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await page.evaluate(() => {
    globalThis.mode = 'normal';
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
    globalThis.openResearchTool(
      'explain',
      { id: 'page', text: 'Source quote.' },
      { id: 'h', text: 'Source quote.' },
      async () => {},
    );
  });
  await page.getByRole('button', { name: 'Generate explanation' }).click();
  await expect(page.locator('[data-explanation-result]')).toHaveText('Hello');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect.poll(() => page.evaluate(() => globalThis.lastSignal.aborted)).toBe(true);
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
    globalThis.annotation.dispose();
  });
  console.log(
    'PASS: library explanation streaming, completed saves, errors and close cancellation',
  );

  await page.addScriptTag({ content: panel });
  await expect(page.locator('#ai-page-summary')).toBeVisible();
  await page.evaluate(() => {
    globalThis.hold = new Promise((r) => {
      globalThis.release = r;
    });
  });
  await page.locator('#ai-page-summary').click();
  await expect(page.locator('#ai-output-content')).toHaveText('Summary');
  await expect(page.locator('#ai-save-output')).toBeDisabled();
  await page.locator('#ai-stop').click();
  await expect.poll(() => page.evaluate(() => globalThis.lastSignal.aborted)).toBe(true);
  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(page.locator('#ai-page-summary')).toBeEnabled();
  await page.locator('#ai-page-summary').click();

  await page.evaluate(() => {
    globalThis.release();
    globalThis.hold = null;
  });
  await expect(page.locator('#ai-output-content')).toHaveText('Summary complete.');
  await page.evaluate(() => {
    globalThis.citeAnswer = true;
  });
  await page.locator('#ai-page-query').fill('What does it say?');
  await page.locator('#ai-page-ask').click();
  await expect(page.locator('#ai-output-content')).toContainText('Answer');
  await page.getByRole('button', { name: 'Open source S1:', exact: false }).click();
  await expect
    .poll(() => page.evaluate(() => globalThis.openedTab?.url))
    .toContain('reader.html?id=page');
  await page.locator('#ai-save-output').click();
  await expect
    .poll(() => page.evaluate(() => globalThis.saved.at(-1).text))
    .toContain('Source quote.');
  assert.deepEqual(errors, []);
  console.log('PASS: panel streaming summary, Q&A and save to note; no browser errors');
} finally {
  await browser.close();
}
