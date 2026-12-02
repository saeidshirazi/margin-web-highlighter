import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir } from 'node:fs/promises';
import { extensionFolder, launchOptions, browserTarget } from './chromium-target.mjs';
import { closeTestBrowser } from './browser-cleanup.mjs';
import { encryptNote, unlockNoteVault, decryptNote } from '../src/note-lock.js';
import { captureState, emptyState } from '../src/sync-state.js';

await using server = createServer((_req, res) => {
  res.setHeader('content-type', 'text/html');
  res.end(
    '<!doctype html><title>Source privacy test</title><main><p>PRIVATE-QUOTE-CONTENT</p></main>',
  );
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const url = `http://127.0.0.1:${server.address().port}/source`;
const context = await chromium.launchPersistentContext('', {
  ...launchOptions,
  headless: true,
  args: [`--disable-extensions-except=${extensionFolder}`, `--load-extension=${extensionFolder}`],
});
let passed = false;
try {
  const worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'));
  const base = worker.url().replace('background.js', '');
  const library = await context.newPage();
  await library.goto(base + 'library.html');
  const errors = [];
  context.on('page', (page) => page.on('pageerror', (error) => errors.push(error.message)));
  library.on('pageerror', (error) => errors.push(error.message));
  const api = (type, payload = {}) =>
    library.evaluate(
      async ({ type, payload }) => {
        const response = await chrome.runtime.sendMessage({ type, payload });
        if (!response.ok) throw new Error(response.error);
        return response.data;
      },
      { type, payload },
    );
  await library.locator('#search').fill('No private items have been created yet');
  await expect(library.locator('[data-private-search-hint]')).toHaveCount(0);
  await library.locator('#search').fill('');
  const password = 'a master password for all privacy surfaces';
  const source = await api('save-page', {
    url,
    title: 'Source privacy test',
    note: 'PRIVATE-PAGE-NOTE',
  });
  const h = await api('add-highlight', {
    pageId: source.id,
    text: 'PRIVATE-QUOTE-CONTENT',
    note: 'PRIVATE-ANNOTATION-CONTENT',
    anchor: {
      exact: 'PRIVATE-QUOTE-CONTENT',
      prefix: 'PRIVATE-CONTEXT',
      suffix: '',
      start: 0,
      end: 21,
    },
    color: '#ffe08a',
  });
  const card = await api('add-card', {
    pageId: source.id,
    highlightId: h.id,
    question: 'PRIVATE-CARD-QUESTION',
    answer: h.text,
  });
  const standalone = await api('save-page', {
    url: 'local://note/surfaces',
    title: 'Standalone private note',
    type: 'note',
    note: 'PRIVATE-STANDALONE',
  });
  await library.goto(base + 'library.html#page=' + source.id);
  await library.reload();
  await library.locator(`[data-protect-note="${source.id}"]`).click();
  let prompt = library.getByRole('dialog', { name: 'Set up private notes', exact: true });
  await prompt.getByLabel('Master password', { exact: true }).fill(password);
  await prompt.getByLabel('Confirm master password', { exact: true }).fill(password);
  await prompt.getByRole('button', { name: 'Create master password', exact: true }).click();
  await expect
    .poll(async () => !!(await api('snapshot')).pages.find((p) => p.id === source.id).noteLock)
    .toBe(true);
  await library.locator(`[data-protect-note="${h.id}"]`).click();
  await expect
    .poll(
      async () =>
        (await api('snapshot')).highlights.find((item) => item.id === h.id).noteLock?.version,
    )
    .toBe(2);
  await library.locator(`[data-note-privacy="${standalone.id}"]`).click();
  await expect
    .poll(async () => !!(await api('snapshot')).pages.find((p) => p.id === standalone.id).noteLock)
    .toBe(true);

  const quoteOnlyPage = await api('save-page', {
    url: url + '/quote-only',
    title: 'Private highlight source',
  });
  const quoteOnly = await api('add-highlight', {
    pageId: quoteOnlyPage.id,
    text: 'ONLY-QUOTE-SECRET',
    note: 'ONLY-ANNOTATION-SECRET',
    anchor: { exact: 'ONLY-QUOTE-SECRET' },
    color: '#ffe08a',
  });
  await library.reload();
  await library.locator(`[data-page="${quoteOnlyPage.id}"]`).click();
  await library.locator(`[data-protect-note="${quoteOnly.id}"]`).click();
  const protectPrompt = library.getByRole('dialog', { name: 'Unlock private notes', exact: true });
  await protectPrompt.getByLabel('Master password', { exact: true }).fill(password);
  await protectPrompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect
    .poll(
      async () =>
        (await api('snapshot')).highlights.find((item) => item.id === quoteOnly.id).noteLock
          ?.version,
    )
    .toBe(2);
  const hidden = [
    'PRIVATE-ANNOTATION-CONTENT',
    'PRIVATE-PAGE-NOTE',
    'PRIVATE-STANDALONE',
    'PRIVATE-QUOTE-CONTENT',
    'PRIVATE-CARD-QUESTION',
    'PRIVATE-CONTEXT',
    'ONLY-QUOTE-SECRET',
    'ONLY-ANNOTATION-SECRET',
  ];
  for (const secret of hidden) assert.ok(!JSON.stringify(await api('backup')).includes(secret));
  assert.equal((await api('snapshot')).cards.find((c) => c.id === card.id).question, '');

  const authenticate = async (page) => {
    const auth = page.getByRole('dialog', { name: 'Unlock private notes', exact: true });
    await expect(auth).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Private note', exact: true })).toHaveCount(0);
    await auth.getByLabel('Master password', { exact: true }).fill(password);
    await auth.getByRole('button', { name: 'Unlock', exact: true }).click();
    return page.getByRole('dialog', { name: 'Private note', exact: true });
  };
  const exercise = async (page, trigger, expected, quote = '') => {
    // This checks DOM text and form values, not just visual blur.
    const content = await page.evaluate(
      () =>
        document.body.innerText +
        '\n' +
        [...document.querySelectorAll('input,textarea')].map((f) => f.value).join('\n'),
    );
    for (const secret of hidden)
      assert.ok(!content.includes(secret), `secret rendered before password: ${secret}`);
    await trigger();
    let auth = page.getByRole('dialog', { name: 'Unlock private notes', exact: true });
    await expect(auth).toBeVisible();
    await auth.getByLabel('Master password', { exact: true }).fill('wrong password');
    await auth.getByRole('button', { name: 'Show master password', exact: true }).click();
    await expect(auth.getByLabel('Master password', { exact: true })).toHaveAttribute(
      'type',
      'text',
    );
    await auth.getByRole('button', { name: 'Unlock', exact: true }).click();
    await expect(auth.locator('[data-dialog-error]')).toContainText('Incorrect master password');
    await expect(auth.getByLabel('Master password', { exact: true })).toHaveAttribute(
      'type',
      'password',
    );
    await expect(auth.getByLabel('Master password', { exact: true })).toHaveValue('');
    await expect(page.getByRole('dialog', { name: 'Private note', exact: true })).toHaveCount(0);
    await auth.getByLabel('Master password', { exact: true }).fill(password);
    await auth.getByRole('button', { name: 'Show master password', exact: true }).click();
    const revealedField = await auth.getByLabel('Master password', { exact: true }).elementHandle();
    await auth.getByRole('button', { name: 'Close', exact: true }).click();
    // dialog.close() queues its close event; await cleanup even on faster CI runners.
    // Retain the handle so removal cannot hide an uncleared password field.
    await expect
      .poll(() =>
        revealedField.evaluate((input) => ({
          value: input.value,
          defaultValue: input.defaultValue,
          type: input.type,
        })),
      )
      .toEqual({ value: '', defaultValue: '', type: 'password' });
    await revealedField.dispose();
    await trigger();
    const editor = await authenticate(page);
    await expect(editor.getByLabel('Private note text')).toHaveValue(expected);
    if (quote) await expect(editor.locator('[data-private-quote]')).toHaveText(quote);
    await editor.getByRole('button', { name: 'Close', exact: true }).click();
    // Closing and immediately reopening must ask again, without waiting for idle timeout.
    await trigger();
    auth = page.getByRole('dialog', { name: 'Unlock private notes', exact: true });
    await expect(auth).toBeVisible();
    await auth.getByRole('button', { name: 'Close', exact: true }).click();
  };
  await library.goto(base + 'library.html');
  await library.reload();
  await library.locator('#search').fill('PRIVATE-ANNOTATION-CONTENT');
  await expect(library.locator('.page-card')).toHaveCount(0);
  await expect(library.locator('[data-private-search-hint]')).toHaveText(
    "Private text isn't searched. Try its title or tags.",
  );
  await library.locator('#search').fill('Private highlight source');
  await expect(library.locator('.page-card')).toHaveCount(1);
  await expect(library.locator('[data-private-search-hint]')).toHaveCount(0);
  await library.locator('#search').fill('');
  await expect(library.locator('[data-private-search-hint]')).toHaveCount(0);
  const quoteCard = library
    .locator('.page-card')
    .filter({ has: library.locator(`[data-page="${quoteOnlyPage.id}"]`) });
  await expect(quoteCard.getByText('Private highlight', { exact: true })).toBeVisible();
  await mkdir(`test-results/${browserTarget}/private-notes`, { recursive: true });
  await quoteCard.screenshot({
    path: `test-results/${browserTarget}/private-notes/all-pages-private-highlight.png`,
  });
  assert.ok(!(await quoteCard.innerHTML()).includes(quoteOnly.text));
  await exercise(
    library,
    () => quoteCard.locator(`[data-note-privacy="${quoteOnly.id}"]`).click(),
    quoteOnly.note,
    quoteOnly.text,
  );
  await exercise(
    library,
    () => library.locator(`[data-page="${standalone.id}"]`).click(),
    'PRIVATE-STANDALONE',
  );
  await library.locator('[data-view=highlights]').click();
  await library.locator('#search').fill('PRIVATE-ANNOTATION-CONTENT');
  await expect(library.locator('.library-highlight')).toHaveCount(0);
  await expect(library.locator('[data-private-search-hint]')).toBeVisible();
  await library.locator('#search').fill('');
  await expect(library.locator('[data-private-search-hint]')).toHaveCount(0);

  await exercise(
    library,
    () => library.locator(`[data-open-highlight="${h.id}"]`).click(),
    'PRIVATE-ANNOTATION-CONTENT',
    h.text,
  );
  await library.locator('[data-view=study]').click();
  await exercise(
    library,
    () => library.locator('.study-card [data-open-private]').click(),
    'PRIVATE-ANNOTATION-CONTENT',
    h.text,
  );
  console.log(
    'PASS: All pages, Highlights and Flashcards require a fresh password; wrong passwords and Cancel reveal nothing',
  );

  const reader = await context.newPage();
  await reader.goto(base + 'reader.html?id=' + standalone.id);
  await exercise(
    reader,
    () => reader.locator(`[data-open-private="${standalone.id}"]`).click(),
    'PRIVATE-STANDALONE',
  );
  const capture = await context.newPage();
  await capture.goto(base + 'capture.html?id=' + source.id + '&highlight=' + h.id);
  await expect(capture.locator('#quick-form')).toBeHidden();
  await exercise(
    capture,
    () => capture.locator(`[data-open-private="${h.id}"]`).click(),
    'PRIVATE-ANNOTATION-CONTENT',
    h.text,
  );
  console.log(
    'PASS: Reader and Quick note unlock directly with a fresh password, without a library detour',
  );

  const article = await context.newPage();
  await article.goto(url);
  await expect(article.locator('div[data-margin-ui]')).toHaveCount(1);
  const articleTab = await worker.evaluate(
    async () => (await chrome.tabs.query({ active: true, currentWindow: true }))[0],
  );
  const panel = await context.newPage();
  // Model the sidebar's active website tab. Encryption and runtime messages remain real.
  await panel.addInitScript(
    ({ articleTab }) => {
      chrome.tabs.query = async () => [articleTab];
    },
    { articleTab },
  );
  await panel.goto(base + 'panel.html');
  await exercise(
    panel,
    () => panel.locator(`[data-open-private="${h.id}"]`).click(),
    'PRIVATE-ANNOTATION-CONTENT',
    h.text,
  );
  await exercise(panel, () => panel.locator('#note').click(), 'PRIVATE-PAGE-NOTE');
  console.log('PASS: Sidebar page notes and highlights use the same password-gated editor');

  const opened = context.waitForEvent('page');
  await worker.evaluate(
    ({ tabId, id }) => chrome.tabs.sendMessage(tabId, { action: 'focus', id }),
    { tabId: articleTab.id, id: h.id },
  );
  const linked = await opened;
  await linked.waitForLoadState();
  const linkedEditor = await authenticate(linked);
  await expect(linkedEditor.locator('[data-private-quote]')).toHaveText(h.text);
  await linkedEditor.getByRole('button', { name: 'Close', exact: true }).click();
  console.log('PASS: Website focus opens the exact private annotation at its password prompt');

  // Simulate a note-only protected highlight written by 0.9.19-0.9.21.
  const legacy = await api('add-highlight', {
    pageId: source.id,
    text: 'LEGACY-PRIVATE-QUOTE',
    note: 'LEGACY-PRIVATE-ANNOTATION',
    anchor: { exact: 'LEGACY-PRIVATE-QUOTE', prefix: 'LEGACY-CONTEXT', suffix: '' },
    color: '#ffe08a',
  });
  const [vault] = await api('note-vaults');
  const key = await unlockNoteVault(vault, password);
  const legacyBackup = await api('backup');
  const legacyLock = await encryptNote(JSON.stringify({ note: legacy.note }), vault, key);
  await library.evaluate(
    async ({ legacy, legacyLock }) => {
      const db = await new Promise((resolve, reject) => {
        const r = globalThis.indexedDB.open('margin-local', 2);
        r.onsuccess = () => resolve(r.result);
        r.onerror = () => reject(r.error);
      });
      const tx = db.transaction('highlights', 'readwrite');
      tx.objectStore('highlights').put({ ...legacy, note: '', noteLock: legacyLock });
      await new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    },
    { legacy, legacyLock },
  );
  await assert.rejects(api('backup'), /master password.*upgrade/);
  legacyBackup.highlights = legacyBackup.highlights.filter((item) => item.id !== legacy.id);
  legacyBackup.highlights.push({ ...legacy, note: '', noteLock: legacyLock });
  const journal = await captureState(legacyBackup, emptyState('legacy-device'));
  journal.conflicts['orphan-private-quote'] = {
    ...structuredClone(journal.entries[JSON.stringify(['highlights', legacy.id])]),
    key: JSON.stringify(['highlights', 'orphan-private-quote']),
    value: {
      ...legacy,
      id: 'orphan-private-quote',
      text: 'ORPHAN-SECRET-QUOTE',
      anchor: { exact: 'ORPHAN-SECRET-QUOTE' },
      note: '',
      noteLock: legacyLock,
    },
  };
  await library.evaluate(async (journal) => {
    const db = await new Promise((resolve) => {
      const r = globalThis.indexedDB.open('margin-local', 2);
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction('settings', 'readwrite');
    tx.objectStore('settings').put({ id: 'drive-journal', value: journal });
    await new Promise((resolve) => {
      tx.oncomplete = resolve;
    });
    db.close();
  }, journal);
  await library.goto(base + 'library.html#highlights');
  await library.reload();
  await library.evaluate(async () => {
    const tab = await chrome.tabs.getCurrent();
    await chrome.tabs.update(tab.id, { active: true });
  });
  assert.ok(!(await library.locator('body').innerText()).includes(legacy.text));
  await library.locator(`[data-open-private="${legacy.id}"]`).click();
  const legacyEditor = await authenticate(library);
  await expect(legacyEditor.locator('[data-private-quote]')).toHaveText(legacy.text);
  const upgraded = (await api('snapshot')).highlights.find((item) => item.id === legacy.id);
  assert.equal(upgraded.noteLock.version, 2);
  assert.equal(upgraded.text, '');
  assert.equal(JSON.parse(await decryptNote(upgraded.noteLock, key)).text, legacy.text);
  const stored = await library.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const r = globalThis.indexedDB.open('margin-local', 2);
      r.onsuccess = () => resolve(r.result);
    });
    const tx = db.transaction([...db.objectStoreNames]);
    const data = await Promise.all(
      [...db.objectStoreNames].map(
        (name) =>
          new Promise((resolve) => {
            const r = tx.objectStore(name).getAll();
            r.onsuccess = () => resolve(r.result);
          }),
      ),
    );
    db.close();
    return JSON.stringify(data);
  });
  for (const secret of [
    ...hidden,
    legacy.text,
    legacy.note,
    'LEGACY-CONTEXT',
    'ORPHAN-SECRET-QUOTE',
  ])
    assert.ok(!stored.includes(secret), `plaintext remains in storage: ${secret}`);
  await legacyEditor.getByRole('button', { name: 'Close', exact: true }).click();
  // A reload must wipe an already-open private editor without any further API call.
  await library.locator(`[data-open-private="${legacy.id}"]`).click();
  const reloadEditor = await authenticate(library);
  await expect(reloadEditor.locator('[data-private-quote]')).toHaveText(legacy.text);
  await library.evaluate(() => {
    globalThis.privateReloadProbe = {
      note: document.querySelector('textarea[name=privateText]'),
      quote: document.querySelector('[data-private-quote]'),
    };
  });
  const extensions = await context.newPage();
  await extensions.goto('chrome://extensions');
  await extensions.evaluate(() =>
    chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }),
  );
  await extensions.close();
  // Reopening after the tab switch also needs authentication.
  await library.locator(`[data-open-private="${legacy.id}"]`).click();
  await authenticate(library);
  await library.evaluate(() => {
    globalThis.privateReloadProbe = {
      note: document.querySelector('textarea[name=privateText]'),
      quote: document.querySelector('[data-private-quote]'),
    };
  });
  const stopped = new Promise((resolve) => worker.once('close', resolve));
  await worker.evaluate(() => {
    setTimeout(() => chrome.runtime.reload(), 50);
    return true;
  });
  await stopped;
  await expect
    .poll(async () => {
      if (library.isClosed()) return true;
      try {
        return await library.evaluate(
          () =>
            !globalThis.privateReloadProbe ||
            (!globalThis.privateReloadProbe.note.value &&
              !globalThis.privateReloadProbe.quote.textContent),
        );
      } catch (error) {
        if (library.isClosed()) return true;
        throw error;
      }
    })
    .toBe(true);
  console.log(
    'PASS: Extension reload closes or clears open private quote and annotation fields without user interaction',
  );
  assert.deepEqual(errors, []);
  console.log(
    'PASS: Legacy private annotations upgrade their quote and sync-history copies after password verification; all stores stay encrypted',
  );
  passed = true;
} finally {
  await closeTestBrowser(context, passed);
}
