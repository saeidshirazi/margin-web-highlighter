import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { extensionFolder, launchOptions } from './chromium-target.mjs';
import { closeTestBrowser } from './browser-cleanup.mjs';

await using server = createServer((_req, response) => {
  response.setHeader('content-type', 'text/html');
  response.end(
    '<!doctype html><title>Update recovery</title><main><h1>Update recovery</h1><p>Keep this saved quote after an extension update.</p><input aria-label="Website draft"></main>',
  );
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/article`;
const context = await chromium.launchPersistentContext('', {
  ...launchOptions,
  headless: true,
  args: [`--disable-extensions-except=${extensionFolder}`, `--load-extension=${extensionFolder}`],
});
let passed = false;
try {
  let worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const base = worker.url().replace('background.js', '');
  let library = await context.newPage();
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
  const quote = 'Keep this saved quote after an extension update.';
  const page = await api('save-page', { url, title: 'Update recovery' });
  const h = await api('add-highlight', {
    pageId: page.id,
    text: quote,
    color: '#ffe08a',
    anchor: { exact: quote, start: 0, end: quote.length },
  });
  const article = await context.newPage();
  await article.goto(url);
  await expect(article.locator('div[data-margin-ui]')).toHaveCount(1);
  await article
    .getByRole('textbox', { name: 'Website draft' })
    .fill('Do not reload the website automatically');
  const tabId = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0].id,
  );
  await worker.evaluate(
    ({ tabId, id }) => chrome.tabs.sendMessage(tabId, { action: 'focus', id }),
    { tabId, id: h.id },
  );
  const cdp = await context.newCDPSession(article);
  function findShadow(node, attribute = 'data-margin-ui') {
    if (node.attributes?.includes(attribute) && node.shadowRoots?.length)
      return node.shadowRoots[0];
    for (const child of node.children || []) {
      const found = findShadow(child, attribute);
      if (found) return found;
    }
  }
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const { object } = await cdp.send('DOM.resolveNode', {
    backendNodeId: findShadow(root).backendNodeId,
  });
  const inEditor = async (fn) => {
    const response = await cdp.send('Runtime.callFunctionOn', {
      objectId: object.objectId,
      functionDeclaration: fn.toString(),
      returnByValue: true,
      awaitPromise: true,
    });
    if (response.exceptionDetails) throw new Error(response.exceptionDetails.text);
    return response.result.value;
  };
  await expect
    .poll(() =>
      inEditor(function () {
        return !!this.querySelector('[data-note]');
      }),
    )
    .toBe(true);
  await inEditor(function () {
    const field = this.querySelector('[data-note]');
    field.value = 'Annotation draft before update';
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect
    .poll(async () => (await api('note-draft', { id: h.id, action: 'get' }))?.text)
    .toBe('Annotation draft before update');
  // Command-line loading bypasses the developer-mode switch on first install only.
  // Enable it in this temporary profile so Chrome allows the unpacked reload too.
  const extensions = await context.newPage();
  await extensions.goto('chrome://extensions');
  await extensions.evaluate(() =>
    chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }),
  );
  await extensions.close();
  const previousWorker = worker;
  const stopped = new Promise((resolve) => worker.once('close', resolve));
  console.log('Reloading the actual extension with the article still open');
  await worker.evaluate(() => {
    setTimeout(() => chrome.runtime.reload(), 50);
    return true;
  });
  await stopped;
  console.log('Old worker stopped; testing the stale page');
  await expect(article.locator('[data-margin-update-notice]')).toBeVisible();
  await expect(article.getByRole('textbox', { name: 'Website draft' })).toHaveValue(
    'Do not reload the website automatically',
  );
  const noticeDocument = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const notice = await cdp.send('DOM.resolveNode', {
    backendNodeId: findShadow(noticeDocument.root, 'data-margin-update-notice').backendNodeId,
  });
  const noticeState = await cdp.send('Runtime.callFunctionOn', {
    objectId: notice.object.objectId,
    functionDeclaration: `function () { return {
      draft: this.querySelector('textarea').value,
      refresh: this.querySelector('[data-refresh]').textContent,
      hidden: this.querySelector('[data-draft-area]').hidden
    }; }`,
    returnByValue: true,
  });
  assert.deepEqual(noticeState.result.value, {
    draft: 'Annotation draft before update',
    refresh: 'Refresh page to reconnect Margin',
    hidden: false,
  });
  const oldLibrary = library;
  library = await context.newPage();
  const nextWorker =
    context.serviceWorkers().find((candidate) => candidate !== previousWorker) ||
    context.waitForEvent('serviceworker', {
      predicate: (candidate) => candidate !== previousWorker,
      timeout: 20000,
    });
  if (nextWorker instanceof Promise) nextWorker.catch(() => {});
  await library.goto(base + 'library.html');
  worker = await nextWorker;
  await oldLibrary.close().catch(() => {});
  assert.equal((await api('snapshot')).highlights.find((item) => item.id === h.id).note, '');
  await Promise.all([
    article.waitForNavigation(),
    cdp.send('Runtime.callFunctionOn', {
      objectId: notice.object.objectId,
      functionDeclaration: "function () { this.querySelector('[data-refresh]').click(); }",
    }),
  ]);
  await expect(article.locator('[data-margin-update-notice]')).toHaveCount(0);
  await expect(article.locator('div[data-margin-ui]')).toHaveCount(1);
  assert.equal(
    (await api('note-draft', { id: h.id, action: 'get' })).text,
    'Annotation draft before update',
  );
  const response = await worker.evaluate(
    ({ tabId }) => chrome.tabs.sendMessage(tabId, { action: 'status' }),
    { tabId },
  );
  assert.equal(response.ok, true);
  assert.equal(response.data.url, url);
  assert.equal((await api('snapshot')).highlights.length, 1);
  console.log(
    'PASS: real extension reload shows a reconnect notice, preserves page state and annotation draft, and reconnects after explicit refresh',
  );
  passed = true;
} finally {
  await closeTestBrowser(context, passed);
}
