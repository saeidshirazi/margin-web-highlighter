import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as db from '../src/db.js';
import {
  createNoteVault,
  unlockNoteVault,
  encryptNote,
  encryptNoteFields,
  decryptNote,
  privateNoteFields,
} from '../src/note-lock.js';
import { validateBackup, searchPages, toMarkdown, toHTML } from '../src/core.js';
import { researchMarkdown, researchBundle } from '../src/transfer.js';
import {
  captureState,
  emptyState,
  validateState,
  mergeStates,
  projectState,
} from '../src/sync-state.js';
const password = 'master password for tests only';
async function protect(kind, id, vault, key) {
  await db.put('settings', { id: 'private-note-vault', value: vault });
  const data = await db.noteProtectionData({ kind, id });
  const noteLock = await encryptNoteFields(
    {
      ...privateNoteFields(data.record),
      ...(kind === 'highlights'
        ? { cards: data.cards.map((c) => ({ id: c.id, question: c.question, answer: c.answer })) }
        : {}),
    },
    vault,
    key,
  );
  const cacheLocks = await Promise.all(
    data.caches.map(async (cache) => ({
      ...cache,
      noteLock: await encryptNoteFields(cache.fields, vault, key),
    })),
  );
  return db.saveProtectedNote({
    kind,
    id,
    expectedUpdatedAt: data.record.updatedAt,
    cardVersion: data.cardVersion,
    noteLock,
    cacheLocks,
  });
}

test('protected notes encrypt duplicate fields and local sync history while guarding other write paths', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  await db.saveNoteVault(vault);
  const page = await db.savePage({
    url: 'local://note/protected',
    title: 'Public title',
    type: 'note',
    note: 'PAGE-SECRET',
    article: '<p>PAGE-SECRET</p>',
    summary: 'PAGE-SECRET',
    transcript: [{ text: 'PAGE-SECRET' }],
  });
  const highlight = await db.addHighlight({
    pageId: page.id,
    text: 'Public quote',
    note: 'HIGHLIGHT-SECRET',
    color: '#ffe08a',
    anchor: { exact: 'Public quote' },
  });
  const journal = await captureState(await db.backupSnapshot(), emptyState('local'));
  const pageKey = JSON.stringify(['pages', page.url]);
  journal.conflicts['recovered-page'] = {
    ...structuredClone(journal.entries[pageKey]),
    key: pageKey,
  };
  await db.put('settings', { id: 'drive-journal', value: journal });
  const lockedPage = await protect('pages', page.id, vault, key);
  const lockedHighlight = await protect('highlights', highlight.id, vault, key);
  const backup = await db.backupSnapshot();
  assert.ok(!JSON.stringify(backup).includes('PAGE-SECRET'));
  assert.ok(!JSON.stringify(backup).includes('HIGHLIGHT-SECRET'));
  const privateJournal = (await db.get('settings', 'drive-journal')).value;
  assert.ok(!JSON.stringify(privateJournal).includes('PAGE-SECRET'));
  assert.ok(!JSON.stringify(privateJournal).includes('HIGHLIGHT-SECRET'));
  await validateState(privateJournal);
  assert.ok(privateJournal.conflicts['recovered-page'].value.noteLock);
  assert.equal(lockedPage.text, '');
  assert.equal(lockedPage.article, '');
  assert.equal(lockedPage.summary, '');
  assert.deepEqual(lockedPage.transcript, []);
  assert.equal(JSON.parse(await decryptNote(lockedPage.noteLock, key)).note, 'PAGE-SECRET');
  assert.equal(
    JSON.parse(await decryptNote(lockedHighlight.noteLock, key)).note,
    'HIGHLIGHT-SECRET',
  );
  await assert.rejects(db.savePage({ url: page.url, note: 'overwrite' }), /locked/);
  await assert.rejects(db.savePage({ url: page.url, text: 'overwrite' }), /locked/);
  await assert.rejects(db.updateHighlight(highlight.id, { note: 'overwrite' }), /locked/);
  await assert.rejects(
    db.noteDraft(highlight.id, { action: 'write', token: 'old-editor', text: 'overwrite' }),
    /locked/,
  );
  await assert.rejects(db.appendNote({ pageId: page.id, text: 'overwrite' }), /locked/);
  await assert.rejects(
    db.appendNote({ pageId: page.id, highlightId: highlight.id, text: 'overwrite' }),
    /locked/,
  );
  const saved = await db.updateHighlight(highlight.id, { tags: ['visible'], color: '#a8e6cf' });
  assert.deepEqual(saved.noteLock, lockedHighlight.noteLock);
  assert.equal(searchPages(backup.pages, backup.highlights, { query: 'PAGE-SECRET' }).length, 0);
  for (const exported of [
    toMarkdown(backup.pages, backup.highlights),
    toHTML(backup.pages, backup.highlights),
    researchMarkdown(backup.pages, backup.highlights),
    JSON.stringify(researchBundle(backup.pages, backup.highlights, { includeSource: true }, true)),
  ]) {
    assert.ok(!exported.includes('PAGE-SECRET'));
    assert.ok(!exported.includes('HIGHLIGHT-SECRET'));
    assert.match(exported, /Locked note/);
  }
  const invalid = structuredClone(backup);
  invalid.pages[0].text = 'leaked duplicate';
  assert.throws(() => validateBackup(invalid), /unencrypted text/);
});

test('encrypted full backups survive ID remapping and repeated import', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  const page = await db.savePage({
    url: 'local://note/restore-private',
    title: 'Restore private',
    type: 'note',
    note: 'RESTORE-SECRET',
  });
  const h = await db.addHighlight({
    pageId: page.id,
    text: 'public restore quote',
    note: 'RESTORE-HIGHLIGHT',
    color: '#ffe08a',
    anchor: { exact: 'public restore quote' },
  });
  await protect('pages', page.id, vault, key);
  await protect('highlights', h.id, vault, key);
  const full = await db.backupSnapshot();
  const backup = {
    ...full,
    pages: full.pages.filter((p) => p.id === page.id),
    highlights: full.highlights.filter((item) => item.pageId === page.id),
    cards: [],
    assets: [],
  };
  const wire = await captureState(backup, emptyState('encrypted-replica'));
  const remote = projectState(wire, { pages: [{ id: 'remote-page-id', url: page.url }] });
  assert.equal(remote.pages[0].id, 'remote-page-id');
  const remoteKey = await unlockNoteVault(remote.pages[0].noteLock.vault, password);
  assert.equal(
    JSON.parse(await decryptNote(remote.pages[0].noteLock, remoteKey)).note,
    'RESTORE-SECRET',
  );
  assert.ok(!JSON.stringify(wire).includes('RESTORE-SECRET'));
  await db.removePage(page.id);
  await db.importBackup(backup);
  const restored = (await db.snapshot()).pages.find((p) => p.url === page.url);
  assert.notEqual(restored.id, page.id);
  const restoredKey = await unlockNoteVault(restored.noteLock.vault, password);
  assert.equal(
    JSON.parse(await decryptNote(restored.noteLock, restoredKey)).note,
    'RESTORE-SECRET',
  );
  const before = (await db.snapshot()).highlights.length;
  await db.importBackup(backup);
  assert.equal((await db.snapshot()).highlights.length, before);
});

test('password rotation re-encrypts notes atomically with a new data key', async () => {
  const oldVault = await createNoteVault(password),
    oldKey = await unlockNoteVault(oldVault, password);
  const page = await db.savePage({
    url: 'local://note/rotation',
    title: 'Rotation',
    type: 'note',
    note: 'ROTATION-SECRET',
  });
  await protect('pages', page.id, oldVault, oldKey);
  const highlight = await db.addHighlight({
    pageId: page.id,
    text: 'ROTATION-QUOTE',
    note: 'ROTATION-ANNOTATION',
    anchor: { exact: 'ROTATION-QUOTE' },
    color: '#ffe08a',
  });
  const linked = await db.addCard({
    pageId: page.id,
    highlightId: highlight.id,
    question: 'ROTATION-QUESTION',
    answer: highlight.text,
  });
  await protect('highlights', highlight.id, oldVault, oldKey);

  const data = await db.noteVaultRotationData(oldVault.id);
  const next = await createNoteVault('a different master password');
  const nextKey = await unlockNoteVault(next, 'a different master password');
  const records = await Promise.all(
    data.records.map(async (record) => ({
      ...record,
      noteLock: await encryptNote(
        await decryptNote(record.noteLock, oldKey),
        next,
        nextKey,
        record.noteLock.version,
      ),
    })),
  );
  await assert.rejects(
    db.replaceNoteVault({
      previousId: oldVault.id,
      vault: next,
      expectedEpoch: oldVault.epoch,
      records: [],
    }),
    /vault changed/i,
  );
  assert.equal((await db.get('pages', page.id)).noteLock.vault.id, oldVault.id);
  await db.replaceNoteVault({
    previousId: oldVault.id,
    vault: next,
    expectedEpoch: oldVault.epoch,
    records,
    cacheLocks: [],
  });
  const rotatedHighlight = await db.get('highlights', highlight.id);
  const rotatedCard = await db.get('cards', linked.id);
  assert.equal(rotatedHighlight.noteLock.version, 2);
  assert.equal(rotatedCard.noteLock.version, 2);
  assert.ok(Number.isFinite(rotatedCard.updatedAt));
  assert.equal(JSON.parse(await decryptNote(rotatedCard.noteLock, nextKey)).text, 'ROTATION-QUOTE');
  await assert.rejects(decryptNote(rotatedCard.noteLock, oldKey), /different vault/);
  const updated = await db.get('pages', page.id);
  assert.equal(JSON.parse(await decryptNote(updated.noteLock, nextKey)).note, 'ROTATION-SECRET');
  await assert.rejects(decryptNote(updated.noteLock, oldKey), /different vault/);
  await assert.rejects(
    unlockNoteVault(updated.noteLock.vault, password),
    /Incorrect master password/,
  );
  assert.ok(!JSON.stringify(await db.backupSnapshot()).includes('ROTATION-SECRET'));
});

test('locking rejects stale editors and unsaved drafts instead of losing their text', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  const page = await db.savePage({ url: 'https://example.test/draft-lock', title: 'Draft lock' });
  const h = await db.addHighlight({
    pageId: page.id,
    text: 'public',
    note: 'saved note',
    color: '#ffe08a',
    anchor: { exact: 'public' },
  });
  await db.noteDraft(h.id, { action: 'write', token: 'draft', text: 'unsaved text' });
  await assert.rejects(db.noteProtectionData({ kind: 'highlights', id: h.id }), /Save or discard/);
  await db.noteDraft(h.id, { action: 'discard', token: 'draft' });
  await db.put('settings', { id: 'private-note-vault', value: vault });
  const sealed = await encryptNote(JSON.stringify({ note: h.note }), vault, key);
  await db.updateHighlight(h.id, { note: 'newer edit' });
  await assert.rejects(
    db.saveProtectedNote({
      kind: 'highlights',
      id: h.id,
      expectedUpdatedAt: h.updatedAt,
      noteLock: sealed,
    }),
    /changed/,
  );
  assert.equal((await db.get('highlights', h.id)).note, 'newer edit');
});

test('sync refuses an unencrypted concurrent edit to a protected note', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  const page = {
    id: 'wire-private',
    url: 'https://example.test/sync-private',
    title: 'Sync',
    type: 'note',
    note: 'plain before lock',
    text: 'plain before lock',
    tags: [],
    collection: '',
    createdAt: 1,
    updatedAt: 1,
  };
  const backup = {
    format: 'margin-backup',
    version: 2,
    pages: [page],
    highlights: [],
    cards: [],
    assets: [],
    settings: {},
  };
  const base = await captureState(backup, emptyState('first'));
  const locked = {
    ...page,
    note: '',
    text: '',
    noteLock: await encryptNote(JSON.stringify(privateNoteFields(page)), vault, key),
    updatedAt: 2,
  };
  const local = await captureState({ ...backup, pages: [locked] }, base);
  const remoteBase = { ...structuredClone(base), device: 'second' };
  const remote = await captureState(
    {
      ...backup,
      pages: [
        { ...page, note: 'concurrent private edit', text: 'concurrent private edit', updatedAt: 2 },
      ],
    },
    remoteBase,
  );
  assert.throws(() => mergeStates(local, remote), /unencrypted sync conflict/);
});

test('new private notes never write their plaintext into ordinary fields', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  await db.put('settings', { id: 'private-note-vault', value: vault });
  const noteLock = await encryptNote(
    JSON.stringify({ note: 'NEVER-PLAIN', text: 'NEVER-PLAIN' }),
    vault,
    key,
  );
  const created = await db.createProtectedNote({
    url: 'local://note/always-encrypted',
    title: 'Visible title',
    noteLock,
  });
  assert.equal(created.note, '');
  assert.equal(created.text, '');
  assert.ok(!JSON.stringify(await db.backupSnapshot()).includes('NEVER-PLAIN'));
  const again = await db.createProtectedNote({
    url: created.url,
    title: 'Visible title',
    noteLock,
  });
  assert.equal(again.id, created.id);
  await assert.rejects(
    db.createProtectedNote({ url: 'https://example.test', title: 'Wrong target', noteLock }),
    /local private-note/,
  );
});

test('explicit removal of protection can sync without mistaking it for a stale plaintext writer', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  const page = await db.savePage({
    url: 'local://note/remove-for-sync',
    title: 'Remove for sync',
    type: 'note',
    note: 'explicitly public now',
  });
  await protect('pages', page.id, vault, key);
  const before = await db.backupSnapshot();
  const state = await captureState(before, emptyState('unprotect'));
  const recordKey = JSON.stringify(['pages', page.url]);
  state.conflicts['older-encrypted'] = {
    ...structuredClone(state.entries[recordKey]),
    key: recordKey,
  };
  const current = await db.get('pages', page.id);
  const fields = JSON.parse(await decryptNote(current.noteLock, key));
  await db.removeNoteProtection({
    kind: 'pages',
    id: page.id,
    expectedUpdatedAt: current.updatedAt,
    fields,
  });
  const next = await captureState(await db.backupSnapshot(), state);
  await validateState(next);
  assert.equal(next.entries[recordKey].value.noteProtectionRemoved, true);
  assert.equal(next.entries[recordKey].value.note, 'explicitly public now');
  const protectedAgain = await protect('pages', page.id, vault, key);
  assert.equal(protectedAgain.noteProtectionRemoved, undefined);
});

test('private highlight quotes, anchors and repair history stay encrypted through backup, sync and restore', async () => {
  const vault = await createNoteVault(password),
    key = await unlockNoteVault(vault, password);
  const page = await db.savePage({
    url: 'https://private-quotes.example.test',
    title: 'Visible source',
  });
  const h = await db.addHighlight({
    pageId: page.id,
    text: 'SECRET-QUOTE',
    note: 'SECRET-ANNOTATION',
    color: '#ffe08a',
    anchor: {
      exact: 'SECRET-QUOTE',
      prefix: 'SECRET-CONTEXT',
      suffix: 'SECRET-END',
      start: 1,
      end: 13,
    },
  });
  const original = {
    ...h,
    originalText: 'SECRET-OLD-QUOTE',
    repairHistory: [
      { text: 'SECRET-OLD-QUOTE', anchor: { exact: 'SECRET-OLD-QUOTE' }, repairedAt: Date.now() },
    ],
  };
  await db.put('highlights', original);
  const linkedCard = await db.addCard({
    pageId: page.id,
    highlightId: h.id,
    question: 'SECRET-CARD-QUESTION',
    answer: original.text,
  });
  await protect('highlights', h.id, vault, key);
  const sealed = await db.get('highlights', h.id);
  assert.equal(sealed.noteLock.version, 2);
  const encryptedCard = await db.get('cards', linkedCard.id);
  assert.equal(encryptedCard.question, '');
  assert.equal(encryptedCard.answer, '');
  assert.equal(encryptedCard.noteLock.version, 2);
  await assert.rejects(
    db.addCard({ pageId: page.id, highlightId: h.id, question: 'Copy', answer: 'quote' }),
    /locked/,
  );
  assert.equal(sealed.text, '');
  assert.deepEqual(sealed.anchor, {});
  assert.equal(sealed.originalText, undefined);
  const fields = JSON.parse(await decryptNote(sealed.noteLock, key));
  assert.equal(fields.text, original.text);
  assert.deepEqual(fields.anchor, original.anchor);
  assert.deepEqual(fields.repairHistory, original.repairHistory);
  await assert.rejects(decryptNote({ ...sealed.noteLock, version: 1 }, key), /damaged/);
  const backup = await db.backupSnapshot();
  for (const text of [
    'SECRET-QUOTE',
    'SECRET-CONTEXT',
    'SECRET-ANNOTATION',
    'SECRET-OLD-QUOTE',
    'SECRET-CARD-QUESTION',
  ])
    assert.ok(!JSON.stringify(backup).includes(text));
  assert.equal(searchPages([page], [sealed], { query: 'SECRET-QUOTE' }).length, 0);
  assert.doesNotThrow(() => validateBackup(backup));
  const state = await captureState(backup, emptyState('private-quote-test'));
  assert.doesNotThrow(() => projectState(state, { pages: [] }));
  for (const patch of [
    { text: original.text },
    { anchor: original.anchor },
    { originalText: original.originalText },
    { repairHistory: original.repairHistory },
  ]) {
    const tampered = structuredClone(backup);
    Object.assign(
      tampered.highlights.find((item) => item.id === h.id),
      patch,
    );
    assert.throws(() => validateBackup(tampered), /unencrypted/);
  }
  await assert.rejects(
    db.repairHighlight(h.id, {
      text: 'replacement',
      anchor: { exact: 'replacement', start: 0, end: 11, prefix: '', suffix: '' },
      expectedUpdatedAt: sealed.updatedAt,
    }),
    /locked/,
  );
  const copy = {
    ...backup,
    pages: backup.pages
      .filter((p) => p.id === page.id)
      .map((p) => ({ ...p, url: p.url + '/copy' })),
    highlights: backup.highlights.filter((item) => item.id === h.id),
    cards: backup.cards.filter((c) => c.id === linkedCard.id),
    assets: [],
  };
  await db.importBackup(copy);
  const clonePage = await db.pageByUrl(page.url + '/copy');
  const clone = (await db.snapshot()).highlights.find((item) => item.pageId === clonePage.id);
  const cloneFields = JSON.parse(await decryptNote(clone.noteLock, key));
  await db.removeNoteProtection({
    kind: 'highlights',
    id: clone.id,
    expectedUpdatedAt: clone.updatedAt,
    fields: cloneFields,
  });
  const cloneCard = (await db.snapshot()).cards.find((c) => c.highlightId === clone.id);
  assert.equal(
    cloneCard.answer,
    original.text,
    'linked card survives encrypted backup ID remapping',
  );
  assert.equal(cloneCard.question, 'SECRET-CARD-QUESTION');
  await db.removeNoteProtection({
    kind: 'highlights',
    id: h.id,
    expectedUpdatedAt: sealed.updatedAt,
    fields,
  });
  const restored = await db.get('highlights', h.id);
  assert.equal(restored.text, original.text);
  assert.deepEqual(restored.anchor, original.anchor);
  assert.deepEqual(restored.repairHistory, original.repairHistory);
  assert.equal((await db.get('cards', linkedCard.id)).answer, original.text);
  assert.equal((await db.get('cards', linkedCard.id)).question, 'SECRET-CARD-QUESTION');
});
