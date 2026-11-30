import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { browserTarget, extensionFolder, launchOptions } from './chromium-target.mjs';
import { closeTestBrowser } from './browser-cleanup.mjs';

const results = path.resolve('test-results', browserTarget, 'research-assistant');
await mkdir(results, { recursive: true });
const context = await chromium.launchPersistentContext('', {
  ...launchOptions,
  headless: true,
  args: [`--disable-extensions-except=${extensionFolder}`, `--load-extension=${extensionFolder}`],
});
let passed = false;
try {
  await context.addInitScript(() => {
    const attach = globalThis.Element.prototype.attachShadow;
    globalThis.Element.prototype.attachShadow = function (options) {
      return attach.call(this, { ...options, mode: 'open' });
    };
    globalThis.prompts = [];
    globalThis.answer = 'Shared theme [S1]. Supporting evidence [S2]. Unknown [S999].';
    globalThis.LanguageModel = {
      availability: async () => 'available',
      create: async () => ({
        prompt: async () => {
          globalThis.cardPrompts = (globalThis.cardPrompts || 0) + 1;
          return globalThis.cardDraft;
        },
        async *promptStreaming(prompt, { signal }) {
          globalThis.prompts.push(prompt);
          globalThis.lastAISignal = signal;
          yield globalThis.answer.slice(0, 15);
          if (globalThis.holdAI) await globalThis.holdAI;
          yield globalThis.answer.slice(15);
        },
        destroy() {},
      }),
    };
  });
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const base = worker.url().replace('background.js', '');
  const library = await context.newPage();
  const errors = [];
  context.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)));
  library.on('pageerror', (e) => errors.push(e.message));
  await library.goto(base + 'library.html');
  const api = (type, payload = {}) =>
    library.evaluate(
      async ({ type, payload }) => {
        const response = await chrome.runtime.sendMessage({ type, payload });
        if (!response.ok) throw new Error(response.error);
        return response.data;
      },
      { type, payload },
    );
  const old = Date.now() - 30 * 86400000;
  const pages = [
    {
      id: 'p1',
      title: 'Evidence one',
      url: 'https://example.test/one',
      collection: 'Research/One',
      text: 'First evidence quote.',
      article: '<p>First evidence quote.</p>',
      createdAt: old,
      updatedAt: old,
    },
    {
      id: 'p2',
      title: 'Evidence two',
      url: 'https://example.test/two',
      collection: 'Research/Two',
      text: 'Second evidence quote.',
      createdAt: old,
      updatedAt: old,
    },
    {
      id: 'outside',
      title: 'Outside source',
      url: 'https://example.test/outside',
      collection: 'Other',
      text: 'Secret outside excerpt.',
      createdAt: old,
      updatedAt: old,
    },
  ];
  await api('import', {
    format: 'margin-backup',
    version: 2,
    pages,
    cards: [],
    settings: {},
    highlights: pages.map((p, i) => ({
      id: `h${i}`,
      pageId: p.id,
      text: p.text,
      anchor: { exact: p.text, start: 0, end: p.text.length },
      color: '#ffe08a',
      note: '',
      tags: [],
      createdAt: old,
      updatedAt: old,
    })),
  });
  await library.reload();
  await library.getByRole('button', { name: 'Highlights', exact: false }).first().click();
  await library.getByRole('button', { name: 'Compare highlights', exact: true }).click();
  let modal = library.getByRole('dialog', { name: 'Compare highlights' });
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.locator('[data-research-status]')).toContainText('Select 2');
  await modal.locator('[data-compare-id]').nth(0).check();
  await modal.locator('[data-compare-id]').nth(1).check();
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.getByRole('button', { name: 'Open source S1:', exact: false })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Open source S999:', exact: false })).toHaveCount(
    0,
  );
  await expect(modal.locator('[data-research-status]')).toContainText('1 unrecognized');
  await modal.locator('[data-compare-id]').nth(1).uncheck();
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeDisabled();
  await expect(modal.locator('[data-research-result]')).toBeEmpty();
  await modal.locator('[data-compare-id]').nth(1).check();
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeEnabled();
  await library.screenshot({ path: path.join(results, 'comparison.png') });
  assert.match(
    await library.evaluate(() => globalThis.prompts.at(-1)),
    /agreements, contradictions/,
  );
  await modal.getByRole('button', { name: 'Save as note' }).click();
  await expect
    .poll(
      async () => (await api('snapshot')).pages.find((p) => p.title === 'Compare highlights')?.note,
    )
    .toContain('Supplied sources cited by AI');
  console.log(
    'PASS: comparison selection validation, streaming, valid clickable citations and attributed note saving',
  );

  await library.getByRole('button', { name: 'Ask with sources', exact: true }).click();
  modal = library.getByRole('dialog', { name: 'Ask with sources' });
  await modal.getByLabel('Question').fill('What do these passages share?');
  await library.evaluate(() => {
    globalThis.holdAI = new Promise((r) => {
      globalThis.resumeAI = r;
    });
  });
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.locator('[data-research-result]')).toContainText('Shared theme');
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Stop generation' }).click();
  assert.equal(await library.evaluate(() => globalThis.lastAISignal.aborted), true);
  await library.evaluate(() => {
    globalThis.resumeAI();
    globalThis.holdAI = null;
  });
  await expect(modal.getByRole('button', { name: 'Generate locally' })).toBeEnabled();
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  const referenced = await modal
    .getByRole('button', { name: 'Open source S1:', exact: false })
    .getAttribute('title');
  await modal.getByRole('button', { name: 'Open source S1:', exact: false }).click();
  await expect(library.locator('.drawer h1')).toHaveText(referenced);
  await expect(library.locator('.drawer [data-annotation]:focus')).toHaveCount(1);
  await library.getByRole('button', { name: 'Close details', exact: true }).click();
  console.log('PASS: grounded question, stop/retry, and citation navigation to original highlight');
  await library.getByRole('button', { name: 'Ask with sources', exact: true }).click();
  modal = library.getByRole('dialog', { name: 'Ask with sources' });
  await modal.getByLabel('Question').fill('Why keep source notes?');
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeEnabled();
  await modal.getByLabel('Question').fill('How do source notes help?');
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeDisabled();
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeEnabled();
  await modal.getByRole('button', { name: 'Save as note' }).click();
  await expect
    .poll(
      async () => (await api('snapshot')).pages.find((p) => p.title === 'Ask with sources')?.note,
    )
    .toContain('How do source notes help?');

  await library.goto(base + 'library.html#collection=Research');
  await library.reload();
  await library.getByRole('button', { name: 'Draft research brief' }).click();
  modal = library.getByRole('dialog', { name: 'Research brief: Research' });
  await modal.getByRole('button', { name: 'Generate locally' }).click();
  await expect(modal.getByRole('button', { name: 'Save as note' })).toBeEnabled();
  await library.screenshot({ path: path.join(results, 'collection-brief.png') });
  const prompt = await library.evaluate(() => globalThis.prompts.at(-1));
  assert.ok(prompt.includes('First evidence quote.') && prompt.includes('Second evidence quote.'));
  assert.ok(!prompt.includes('Secret outside excerpt.'));
  assert.ok(prompt.includes('Unanswered questions'));
  await library.evaluate(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    globalThis.draftSaveURLs = [];
    let failSave = true,
      failRefresh = false;
    chrome.runtime.sendMessage = async (request) => {
      if (request.type === 'save-page' && request.payload?.title === 'Research brief: Research') {
        globalThis.draftSaveURLs.push(request.payload.url);
        if (failSave) {
          failSave = false;
          return { ok: false, error: 'Temporary storage failure' };
        }
        const response = await original(request);
        failRefresh = true;
        return response;
      }
      if (request.type === 'snapshot' && failRefresh) {
        failRefresh = false;
        return { ok: false, error: 'Temporary refresh failure' };
      }
      return original(request);
    };
  });
  await modal.getByRole('button', { name: 'Save as note' }).click();
  await expect(modal.locator('[data-dialog-error]')).toContainText('Temporary storage failure');
  await modal.getByRole('button', { name: 'Save as note' }).click();
  await expect(modal).toHaveCount(0);
  assert.equal(await library.evaluate(() => new Set(globalThis.draftSaveURLs).size), 1);
  await expect
    .poll(
      async () =>
        (await api('snapshot')).pages.find((p) => p.title === 'Research brief: Research')
          ?.collection,
    )
    .toBe('Research');
  console.log(
    'PASS: collection brief includes child collections, excludes unrelated sources, and saves an attributed draft',
  );

  await library.getByRole('button', { name: 'Review highlights', exact: false }).click();
  await library.getByRole('button', { name: 'Start highlight review' }).click();
  modal = library.getByRole('dialog', { name: 'Review highlights' });
  await expect(modal.locator('[data-review-items] [role=status]')).toContainText('3 ready');
  await library.screenshot({ path: path.join(results, 'review-queue.png') });
  await modal.getByRole('button', { name: 'Archive from review' }).first().click();
  await expect(modal.locator('[data-review-items] [role=status]')).toContainText('2 ready');
  await modal.getByRole('button', { name: 'Show archived' }).click();
  await expect(modal.locator('[data-review-items] [role=status]')).toContainText('1 archived');
  await modal.getByRole('button', { name: 'Restore to review' }).click();
  await modal.getByRole('button', { name: 'Show review queue' }).click();
  await modal.getByRole('button', { name: 'Mark reviewed' }).first().click();
  await expect(modal.locator('[data-review-items] [role=status]')).toContainText('2 ready');
  await modal.getByRole('button', { name: 'Create flashcard' }).first().click();
  const card = library.getByRole('dialog', { name: 'Create flashcard', exact: true });
  await card.getByLabel('Question').fill('What evidence should I recall?');
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(async () => (await api('snapshot')).cards.length).toBe(1);
  await expect(modal.locator('[data-review-items] [role=status]')).toContainText('1 ready');
  await modal.getByRole('button', { name: 'Done', exact: true }).click();
  await library.reload();
  await library.getByRole('button', { name: 'Start highlight review' }).click();
  await expect(library.locator('[data-review-items] [role=status]')).toContainText('1 ready');
  await library.getByRole('button', { name: 'Done', exact: true }).click();
  assert.equal((await api('snapshot')).highlights.length, 3);
  console.log(
    'PASS: review age filter, mark reviewed, reversible archive, flashcards and persistence without deleting highlights',
  );

  const snapshot = await api('snapshot');
  const first = snapshot.pages.find((p) => p.url === 'https://example.test/one');
  const reader = await context.newPage();
  await reader.goto(base + 'reader.html?id=' + first.id);
  const selectQuote = async () =>
    reader.evaluate(() => {
      const node = document.querySelector('article p');
      const range = document.createRange();
      range.selectNodeContents(node);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
  await expect(reader.locator('article')).toContainText('First evidence quote.');
  await selectQuote();
  await reader
    .getByRole('toolbar', { name: 'Highlight selection' })
    .locator('.swatch')
    .first()
    .click();
  const duplicate = reader.getByRole('dialog', { name: 'Passage already saved' });
  await expect(duplicate).toBeVisible();
  await duplicate.getByRole('button', { name: 'Open existing note' }).click();
  await expect(reader.getByRole('dialog', { name: 'Edit highlight' })).toBeVisible();
  assert.equal((await api('snapshot')).highlights.length, 3);
  await reader.getByRole('button', { name: 'Close annotation' }).click();
  await selectQuote();
  await reader
    .getByRole('toolbar', { name: 'Highlight selection' })
    .locator('.swatch')
    .first()
    .click();
  await duplicate.getByRole('button', { name: 'Save separately' }).click();
  await expect.poll(async () => (await api('snapshot')).highlights.length).toBe(4);
  await library.goto(base + 'library.html#page=' + first.id);
  await library.reload();
  const cardsBefore = (await api('snapshot')).cards.length;
  await library.evaluate(() => {
    globalThis.cardDraft = JSON.stringify([
      { question: 'Valid?', answer: 'Yes' },
      { question: 'Invalid?' },
    ]);
  });
  await library.locator('.drawer [data-action=ai-cards]').click();
  await expect.poll(() => library.evaluate(() => globalThis.cardPrompts)).toBe(1);
  await expect(library.locator('.drawer [data-action=ai-cards]')).toBeEnabled();
  assert.equal((await api('snapshot')).cards.length, cardsBefore);
  await library.evaluate(() => {
    globalThis.cardDraft = JSON.stringify([
      { question: 'First?', answer: 'First answer' },
      { question: 'Second?', answer: 'Second answer' },
    ]);
  });
  await library.locator('.drawer [data-action=ai-cards]').click();
  await expect.poll(async () => (await api('snapshot')).cards.length).toBe(cardsBefore + 2);
  await library.getByRole('button', { name: 'Close details', exact: true }).click();
  await library.getByRole('button', { name: 'Review highlights', exact: false }).click();
  const many = {
    id: 'many',
    url: 'https://example.test/many',
    title: 'Long review queue',
    createdAt: old,
    updatedAt: old,
  };
  await api('import', {
    format: 'margin-backup',
    version: 2,
    pages: [many],
    cards: [],
    settings: {},
    highlights: Array.from({ length: 22 }, (_, n) => ({
      id: `many-${n}`,
      pageId: 'many',
      text: `Passage ${n}`,
      anchor: { exact: `Passage ${n}` },
      color: '#ffe08a',
      createdAt: old,
      updatedAt: old,
    })),
  });
  await library.reload();
  await library.getByRole('button', { name: 'Start highlight review' }).click();
  modal = library.getByRole('dialog', { name: 'Review highlights' });
  await expect(modal.locator('.annotation')).toHaveCount(20);
  await modal.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(modal.locator('.annotation')).toHaveCount(3);
  await expect(modal.getByRole('button', { name: 'Next', exact: true })).toBeDisabled();
  await modal.getByRole('button', { name: 'Previous', exact: true }).click();
  await expect(modal.locator('.annotation')).toHaveCount(20);
  await modal.getByRole('button', { name: 'Done', exact: true }).click();
  assert.deepEqual(errors, []);
  console.log(
    'PASS: duplicate passage warning opens existing note or explicitly saves a separate occurrence; no browser errors',
  );
  passed = true;
} finally {
  await closeTestBrowser(context, passed);
}
