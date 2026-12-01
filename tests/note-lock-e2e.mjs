import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { browserTarget, extensionFolder, launchOptions } from './chromium-target.mjs';
import { closeTestBrowser } from './browser-cleanup.mjs';

const results = path.resolve('test-results', browserTarget, 'private-notes');
await mkdir(results, { recursive: true });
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
  const errors = [];
  library.on('pageerror', (error) => errors.push(error.message));
  await library.goto(base + 'library.html');
  await library.bringToFront();
  const api = (type, payload = {}) =>
    library.evaluate(
      async ({ type, payload }) => {
        const response = await chrome.runtime.sendMessage({ type, payload });
        if (!response.ok) throw new Error(response.error);
        return response.data;
      },
      { type, payload },
    );
  const password = 'a unique master password for this test';
  const newPassword = 'a newly rotated master password for testing';
  const authenticate = async (value) => {
    const unlock = library.getByRole('dialog', { name: 'Unlock private notes', exact: true });
    await expect(unlock).toBeVisible();
    await expect(library.getByRole('dialog', { name: 'Private note', exact: true })).toHaveCount(0);
    await unlock.getByLabel('Master password', { exact: true }).fill(value);
    await unlock.getByRole('button', { name: 'Unlock', exact: true }).click();
  };
  const page = await api('save-page', {
    url: 'local://note/crypto-e2e',
    title: 'Private journal',
    type: 'note',
    note: 'PRIVATE-ORIGINAL',
    article: '<p>PRIVATE-ORIGINAL</p>',
    summary: 'PRIVATE-ORIGINAL',
  });
  const h = await api('add-highlight', {
    pageId: page.id,
    text: 'Visible quote',
    note: 'PRIVATE-HIGHLIGHT',
    anchor: { exact: 'Visible quote' },
    color: '#ffe08a',
  });
  const stale = await context.newPage();
  await stale.goto(base + 'library.html#page=' + page.id);
  await stale.locator('.drawer [data-action=edit-page]').click();
  await expect(stale.getByRole('dialog', { name: 'Edit page' }).locator('[name=note]')).toHaveValue(
    'PRIVATE-ORIGINAL',
  );
  await library.evaluate(async () => {
    const tab = await chrome.tabs.getCurrent();
    await chrome.tabs.update(tab.id, { active: true });
  });
  await library.bringToFront();
  await library.reload();
  await library.locator(`[data-page="${page.id}"]`).click();
  await expect(library.locator(`[data-note-privacy="${page.id}"]`)).toHaveText('Lock note');
  await library.locator(`[data-note-privacy="${page.id}"]`).click();
  let prompt = library.getByRole('dialog', { name: 'Set up private notes' });
  await prompt.getByLabel('Master password', { exact: true }).fill(password);
  const master = prompt.getByLabel('Master password', { exact: true });
  await prompt.getByRole('button', { name: 'Show master password', exact: true }).click();
  await expect(master).toHaveAttribute('type', 'text');
  await expect(prompt.getByLabel('Confirm master password', { exact: true })).toHaveAttribute(
    'type',
    'password',
  );
  await prompt.getByRole('button', { name: 'Hide master password', exact: true }).press('Space');
  await expect(master).toHaveAttribute('type', 'password');
  await expect(master).toHaveValue(password);
  await library.setViewportSize({ width: 390, height: 844 });
  await expect(
    prompt.getByRole('button', { name: 'Show master password', exact: true }),
  ).toBeVisible();
  assert.equal(
    await library.evaluate(() => document.documentElement.scrollWidth > innerWidth),
    false,
  );
  await library.screenshot({ path: path.join(results, 'password-controls-mobile.png') });
  await library.setViewportSize({ width: 1280, height: 720 });

  await prompt.getByLabel('Confirm master password', { exact: true }).fill(password);
  await prompt.getByRole('button', { name: 'Create master password' }).click();
  await expect
    .poll(async () => !!(await api('snapshot')).pages.find((p) => p.id === page.id)?.noteLock)
    .toBe(true);
  let state = await api('snapshot');
  assert.equal(state.pages.find((p) => p.id === page.id).note, '');
  assert.equal(state.pages.find((p) => p.id === page.id).text, '');
  assert.equal(state.pages.find((p) => p.id === page.id).article, '');
  const originalVault = state.pages.find((p) => p.id === page.id).noteLock.vault.id;
  await expect(stale.getByRole('dialog', { name: 'Edit page' })).toHaveCount(0);
  assert.ok(!(await stale.locator('body').innerText()).includes('PRIVATE-ORIGINAL'));
  await stale.close();

  await library.locator(`[data-protect-note="${h.id}"]`).click();
  await expect
    .poll(
      async () => !!(await api('snapshot')).highlights.find((item) => item.id === h.id)?.noteLock,
    )
    .toBe(true);
  assert.equal(await library.getByRole('dialog', { name: 'Unlock private notes' }).count(), 0);
  state = await api('snapshot');
  assert.equal(state.highlights.find((item) => item.id === h.id).noteLock.vault.id, originalVault);

  // Privacy is visible before opening a note, without rendering decrypted text.
  const privateCard = library
    .locator('.page-card')
    .filter({ has: library.locator(`[data-page="${page.id}"]`) });
  await expect(privateCard.getByText('Private note', { exact: true })).toBeVisible();
  await expect(privateCard.getByRole('button', { name: 'Unlock note', exact: true })).toBeVisible();
  await expect(library.locator(`[data-private-placeholder="${h.id}"]`)).toBeVisible();
  assert.ok(!(await privateCard.innerHTML()).includes('PRIVATE-ORIGINAL'));
  assert.ok(
    !(await library.locator(`[data-private-placeholder="${h.id}"]`).innerHTML()).includes(
      'PRIVATE-HIGHLIGHT',
    ),
  );
  await expect(library.locator('#toast')).not.toHaveClass(/show/);
  await privateCard.screenshot({ path: path.join(results, 'locked-note-card.png') });
  await library
    .locator(`[data-private-placeholder="${h.id}"]`)
    .screenshot({ path: path.join(results, 'locked-highlight-note.png') });
  await library.getByRole('button', { name: 'List view', exact: true }).click();
  await expect(privateCard.getByRole('button', { name: 'Unlock note', exact: true })).toBeVisible();
  await library.evaluate(() => {
    document.documentElement.dataset.theme = 'dark';
  });
  await expect(async () => {
    await privateCard.screenshot({ path: path.join(results, 'locked-note-list-dark.png') });
  }).toPass({ timeout: 10000 });
  await library.setViewportSize({ width: 390, height: 844 });
  await expect(privateCard.getByRole('button', { name: 'Unlock note', exact: true })).toBeVisible();
  await library.locator(`[data-open-private="${h.id}"]`).scrollIntoViewIfNeeded();
  assert.equal(
    await library.evaluate(() => document.documentElement.scrollWidth > window.innerWidth),
    false,
  );
  await library.screenshot({ path: path.join(results, 'locked-notes-mobile.png') });
  await library.setViewportSize({ width: 1280, height: 720 });
  await library.evaluate(() => {
    delete document.documentElement.dataset.theme;
  });
  await library.getByRole('button', { name: 'Grid view', exact: true }).click();
  await library.locator(`[data-open-private="${h.id}"]`).click();
  await authenticate(password);
  const highlightEditor = library.getByRole('dialog', { name: 'Private note', exact: true });
  await expect(highlightEditor.getByText('Unlocked for editing', { exact: true })).toBeVisible();
  await expect(highlightEditor.getByLabel('Private note text')).toHaveValue('PRIVATE-HIGHLIGHT');
  await highlightEditor.getByRole('button', { name: 'Close', exact: true }).click();
  let backup = await api('backup');
  assert.ok(!JSON.stringify(backup).includes('PRIVATE-ORIGINAL'));
  assert.ok(!JSON.stringify(backup).includes('PRIVATE-HIGHLIGHT'));
  assert.ok(!JSON.stringify(backup).includes(password));
  const stored = await library.evaluate(async () => {
    const database = await new Promise((resolve, reject) => {
      const req = globalThis.indexedDB.open('margin-local', 2);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      const names = [...database.objectStoreNames];
      const tx = database.transaction(names, 'readonly');
      const values = await Promise.all(
        names.map(
          (name) =>
            new Promise((resolve, reject) => {
              const req = tx.objectStore(name).getAll();
              req.onsuccess = () => resolve(req.result);
              req.onerror = () => reject(req.error);
            }),
        ),
      );
      return JSON.stringify({
        values,
        local: await chrome.storage.local.get(null),
        session: await chrome.storage.session.get(null),
      });
    } finally {
      database.close();
    }
  });
  assert.ok(!stored.includes('PRIVATE-ORIGINAL'));
  assert.ok(!stored.includes('PRIVATE-HIGHLIGHT'));
  assert.ok(!stored.includes(password));
  console.log(
    'PASS: real WebCrypto master vault protects page and highlight notes and removes duplicate plaintext fields',
  );

  await library.locator(`[data-page="${page.id}"]`).click();
  await authenticate(password);
  let editor = library.getByRole('dialog', { name: 'Private note', exact: true });
  await expect(editor.getByLabel('Private note text')).toHaveValue('PRIVATE-ORIGINAL');
  await expect(editor.locator('[data-private-save-state]')).toHaveText('No unsaved changes');
  await editor.getByLabel('Private note text').fill('PRIVATE-EDITED');
  await expect(editor.locator('[data-private-save-state]')).toHaveText('Unsaved changes');
  await library.screenshot({ path: path.join(results, 'private-unsaved-changes.png') });
  await editor.getByLabel('Private note text').fill('PRIVATE-ORIGINAL');
  await expect(editor.locator('[data-private-save-state]')).toHaveText('No unsaved changes');
  await editor.getByLabel('Private note text').fill('PRIVATE-EDITED');
  await editor.getByRole('button', { name: 'Save & lock' }).click();
  await expect(editor).toHaveCount(0);
  backup = await api('backup');
  assert.ok(!JSON.stringify(backup).includes('PRIVATE-EDITED'));
  await library.getByRole('button', { name: 'Lock private notes', exact: true }).click();
  await library.locator(`[data-note-privacy="${page.id}"]`).click();
  prompt = library.getByRole('dialog', { name: 'Unlock private notes' });
  await prompt.getByLabel('Master password', { exact: true }).fill('wrong password');
  await prompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(prompt.locator('[data-dialog-error]')).toContainText('Incorrect master password');
  await prompt.getByLabel('Master password', { exact: true }).fill(password);
  await prompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  editor = library.getByRole('dialog', { name: 'Private note', exact: true });
  await expect(editor.getByLabel('Private note text')).toHaveValue('PRIVATE-EDITED');
  await library.screenshot({ path: path.join(results, 'private-editor.png') });
  await library.evaluate(() => {
    globalThis.privateFieldProbe = document.querySelector('textarea[name=privateText]');
  });
  await editor.getByRole('button', { name: 'Lock now', exact: true }).click();
  await expect(editor).toHaveCount(0);
  assert.ok(!(await library.locator('body').innerText()).includes('PRIVATE-EDITED'));
  assert.deepEqual(
    await library.evaluate(() => ({
      value: globalThis.privateFieldProbe.value,
      defaultValue: globalThis.privateFieldProbe.defaultValue,
      text: globalThis.privateFieldProbe.textContent,
    })),
    { value: '', defaultValue: '', text: '' },
  );
  await library.evaluate(() => {
    delete globalThis.privateFieldProbe;
  });
  console.log(
    'PASS: encrypted editing, wrong-password rejection, one-password unlock and manual locking',
  );

  await library.getByRole('button', { name: 'Settings & backups', exact: true }).click();
  await library.locator('[data-vault-change]').click();
  prompt = library.getByRole('dialog', { name: 'Change master password' });
  await prompt.getByLabel('Current master password', { exact: true }).fill(password);
  await prompt.getByLabel('New master password', { exact: true }).fill(newPassword);
  await prompt.getByLabel('Confirm new password', { exact: true }).fill(newPassword);
  await prompt.getByRole('button', { name: 'Change password', exact: true }).click();
  await expect(prompt).toHaveCount(0);
  state = await api('snapshot');
  const newVault = state.pages.find((p) => p.id === page.id).noteLock.vault.id;
  assert.notEqual(newVault, originalVault);
  assert.equal(state.highlights.find((item) => item.id === h.id).noteLock.vault.id, newVault);
  await library.goto(base + 'library.html#page=' + page.id);
  await library.reload();
  await library.locator(`[data-protect-note="${page.id}"]`).click();
  prompt = library.getByRole('dialog', { name: 'Unlock private notes' });
  await prompt.getByLabel('Master password', { exact: true }).fill(password);
  await prompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(prompt.locator('[data-dialog-error]')).toContainText('Incorrect master password');
  await prompt.getByLabel('Master password', { exact: true }).fill(newPassword);
  await prompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  editor = library.getByRole('dialog', { name: 'Private note', exact: true });
  await expect(editor.getByLabel('Private note text')).toHaveValue('PRIVATE-EDITED');
  console.log('PASS: changing the master password rotates keys and preserves all protected notes');

  await library.clock.install();
  await editor.getByLabel('Private note text').click();
  await library.clock.fastForward(5 * 60000 + 1);
  await expect(editor).toHaveCount(0);
  await library.locator(`[data-protect-note="${page.id}"]`).click();
  prompt = library.getByRole('dialog', { name: 'Unlock private notes' });
  await prompt.getByLabel('Master password', { exact: true }).fill(newPassword);
  await prompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(editor.getByLabel('Private note text')).toHaveValue('PRIVATE-EDITED');
  const tabs = await library.evaluate(async () => ({
    current: (await chrome.tabs.getCurrent()).id,
    other: (await chrome.tabs.create({ url: 'about:blank', active: true })).id,
  }));
  await expect(editor).toHaveCount(0);
  await library.evaluate(async ({ current, other }) => {
    await chrome.tabs.remove(other);
    await chrome.tabs.update(current, { active: true });
  }, tabs);
  await library.bringToFront();
  await library.locator(`[data-protect-note="${page.id}"]`).click();
  prompt = library.getByRole('dialog', { name: 'Unlock private notes' });
  await prompt.getByLabel('Master password', { exact: true }).fill(newPassword);
  await prompt.getByRole('button', { name: 'Unlock', exact: true }).click();
  await expect(editor.getByLabel('Private note text')).toHaveValue('PRIVATE-EDITED');
  await editor.getByRole('button', { name: 'Remove password protection' }).click();
  const confirm = library.getByRole('dialog', { name: 'Remove password protection?' });
  await confirm.getByRole('button', { name: 'Remove protection', exact: true }).click();
  await expect
    .poll(async () => (await api('snapshot')).pages.find((p) => p.id === page.id)?.note)
    .toBe('PRIVATE-EDITED');
  assert.equal((await api('snapshot')).pages.find((p) => p.id === page.id).noteLock, undefined);
  assert.equal(
    !!(await api('snapshot')).highlights.find((item) => item.id === h.id).noteLock,
    true,
  );
  await library.getByRole('button', { name: 'Add to library', exact: true }).click();
  await library.getByRole('button', { name: 'New private note', exact: true }).click();
  await authenticate(newPassword);
  const fresh = library.getByRole('dialog', { name: 'New private note', exact: true });
  await expect(fresh.locator('[data-private-save-state]')).toHaveText('Not saved yet');
  await fresh
    .getByLabel('Title (visible without password)', { exact: true })
    .fill('Private from first save');
  await fresh.getByLabel('Private note text', { exact: true }).fill('PRIVATE-FIRST-SAVE');
  await expect(fresh.locator('[data-private-save-state]')).toHaveText('Unsaved changes');
  await fresh.getByRole('button', { name: 'Save & lock' }).click();
  await expect(fresh).toHaveCount(0);
  state = await api('snapshot');
  const newNote = state.pages.find((p) => p.title === 'Private from first save');
  assert.ok(newNote.noteLock);
  assert.equal(newNote.note, '');
  assert.equal(newNote.text, '');
  assert.ok(!JSON.stringify(await api('backup')).includes('PRIVATE-FIRST-SAVE'));
  await library.locator('[data-view=highlights]').click();
  const protectedHighlight = library
    .locator('.library-highlight')
    .filter({ has: library.locator(`[data-private-placeholder="${h.id}"]`) });
  await expect(protectedHighlight.getByText('Private highlight', { exact: true })).toBeVisible();
  await protectedHighlight.getByRole('button', { name: 'Unlock to read', exact: true }).click();
  await authenticate(newPassword);
  await expect(editor.getByLabel('Private note text')).toHaveValue('PRIVATE-HIGHLIGHT');
  await editor.getByRole('button', { name: 'Lock now', exact: true }).click();
  assert.ok(!(await protectedHighlight.innerHTML()).includes('PRIVATE-HIGHLIGHT'));
  assert.deepEqual(errors, []);
  console.log(
    'PASS: inactivity and hidden-tab auto-lock, explicit removal of protection, no browser errors',
  );
  passed = true;
} finally {
  await closeTestBrowser(context, passed);
}
